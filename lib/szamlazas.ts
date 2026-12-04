// A Számlázz.hu hívása: számla vagy nyugta kiállítása, és a nyugta elküldése e-mailben.
// "server-only": az Agent-kulcs (SZAMLAZZ_AGENT_KULCS) soha nem kerülhet a böngészőbe.
import "server-only";
import { szalon } from "./salon";
import { budapestiMost, napHozzaad } from "./idopontok";
import type { BizonylathozFoglalas } from "./adatbazis";
import {
  szamlaXml,
  nyugtaXml,
  nyugtaKuldesXml,
  szamlaValasz,
  nyugtaValasz,
  tetelNev,
  type AgentValasz,
  type Fizmod,
} from "./szamlazasXml";

const VEGPONT = "https://www.szamlazz.hu/szamla/";
const IDOKORLAT_MS = 20_000; // timeout: ennyi ideig várunk a válaszra
const ATUTALAS_HATARIDO_NAP = 8;

// Melyik Számlázz.hu-fiók kulcsa van beállítva? A kód ezt magától nem tudja kitalálni,
// ezért a SZAMLAZZ_UZEM-ben ki kell mondani ("teszt" vagy "eles").
//  - "nincs":      nincs kulcs → a számlázás ki van kapcsolva
//  - "teszt":      tesztfiók kulcsa → a bizonylatok nem valódiak, nem mennek a NAV-hoz
//  - "eles":       éles fiók kulcsa → VALÓDI bizonylat készül
//  - "ismeretlen": van kulcs, de nincs megmondva, melyik → biztonságból NEM állítunk ki semmit
export type SzamlazasUzem = "nincs" | "teszt" | "eles" | "ismeretlen";

export function szamlazasUzem(): SzamlazasUzem {
  if (!process.env.SZAMLAZZ_AGENT_KULCS) return "nincs";
  const uzem = process.env.SZAMLAZZ_UZEM?.trim().toLowerCase();
  if (uzem === "teszt" || uzem === "eles") return uzem;
  return "ismeretlen";
}

// A bizonylat azonosítója a Számlázz.hu-ban (rendelésszám / hívásazonosító), pl. "FOGLALAS-42".
// Ez alapján szűri ki a Számlázz.hu az ismétlést. Ha egyszer újra kellene építeni az adatbázist
// (a sorszámozás 1-től újraindul), állíts be új előtagot (SZAMLAZZ_AZONOSITO_ELOTAG, pl. "FOGL2"),
// különben az új foglalások a régiek azonosítóját kapnák, és a Számlázz.hu elutasítaná őket.
export function bizonylatAzonosito(foglalasId: number): string {
  const elotag = (process.env.SZAMLAZZ_AZONOSITO_ELOTAG || "FOGLALAS").trim().replace(/[^A-Za-z0-9_-]/g, "");
  return `${elotag || "FOGLALAS"}-${foglalasId}`;
}

// Csak akkor számlázunk, ha van kulcs ÉS tudjuk, melyik fiókhoz tartozik
export function szamlazasBeallitva(): boolean {
  const uzem = szamlazasUzem();
  return uzem === "teszt" || uzem === "eles";
}

// Egy XML elküldése a Számlázz.hu-nak. A mezőnév mondja meg, melyik műveletet kérjük.
// Ha a hívás NEM ér véget rendesen (nincs internet, lejárt az időkorlát), "bizonytalan" eredményt
// adunk vissza: ilyenkor nem tudjuk, elkészült-e a bizonylat.
async function kuldes(
  mezo: string,
  xml: string
): Promise<{ bizonytalan: false; valasz: Response; torzs: string } | { bizonytalan: true; uzenet: string }> {
  const urlap = new FormData();
  urlap.append(mezo, new Blob([xml], { type: "text/xml" }), "keres.xml");
  try {
    const valasz = await fetch(VEGPONT, {
      method: "POST",
      body: urlap,
      signal: AbortSignal.timeout(IDOKORLAT_MS),
    });
    const torzs = await valasz.text();
    if (valasz.status >= 500) {
      return { bizonytalan: true, uzenet: `A Számlázz.hu szerverhibát jelzett (${valasz.status}).` };
    }
    return { bizonytalan: false, valasz, torzs };
  } catch (hiba) {
    console.error("Számlázz.hu hívás sikertelen:", hiba instanceof Error ? hiba.name : "ismeretlen");
    return { bizonytalan: true, uzenet: "Nem érkezett válasz a Számlázz.hu-tól (időtúllépés vagy hálózati hiba)." };
  }
}

export type KiallitasEredmeny =
  | { ok: true; szam: string; figyelmeztetes: string | null }
  | { ok: false; hibakod: string | null; uzenet: string; bizonytalan: boolean };

export async function bizonylatKiallitas(
  f: BizonylathozFoglalas,
  osszegFt: number,
  fizmod: Fizmod
): Promise<KiallitasEredmeny> {
  const agentKulcs = process.env.SZAMLAZZ_AGENT_KULCS;
  if (!agentKulcs) {
    return { ok: false, hibakod: null, uzenet: "A számlázás nincs beállítva.", bizonytalan: false };
  }

  const ma = budapestiMost().datum;
  const adatok = {
    agentKulcs,
    // Ez köti össze a bizonylatot a foglalással – a Számlázz.hu ez alapján szűri ki az ismétlést
    azonosito: bizonylatAzonosito(f.id),
    megnevezes: tetelNev(f.szolgaltatasNev),
    osszegFt,
    fizmod,
    keltDatum: ma,
    teljesitesDatum: f.datum,
    szalonNev: szalon.nev,
  };

  // --- Számla: ha a vendég kérte (és megadta a címét) ---
  if (f.szamlaCim) {
    const hatarido = fizmod === "atutalas" ? napHozzaad(ma, ATUTALAS_HATARIDO_NAP) : ma;
    const xml = szamlaXml(adatok, { nev: f.nev, email: f.email, ...f.szamlaCim }, hatarido);
    const h = await kuldes("action-xmlagentxmlfile", xml);
    if (h.bizonytalan) return { ok: false, hibakod: null, uzenet: h.uzenet, bizonytalan: true };
    return eredmeny(szamlaValasz((nev) => h.valasz.headers.get(nev), h.torzs), null);
  }

  // --- Nyugta: 1) kiállítás, 2) elküldés e-mailben ---
  const elotag = process.env.SZAMLAZZ_NYUGTA_ELOTAG || "NYGT";
  const h = await kuldes("action-szamla_agent_nyugta_create", nyugtaXml(adatok, elotag));
  if (h.bizonytalan) return { ok: false, hibakod: null, uzenet: h.uzenet, bizonytalan: true };
  const letrehozas = nyugtaValasz(h.torzs);
  if (!letrehozas.ok || !letrehozas.szam) return eredmeny(letrehozas, null);

  // A nyugta MÁR ELKÉSZÜLT. E-mailt csak akkor küldünk, ha a foglalásnál van e-mail-cím
  // (az adminban felvitt telefonos foglalásnál lehet, hogy nincs) – ez nem hiba.
  if (!f.email.trim()) return eredmeny(letrehozas, null);

  // Ha az e-mail nem megy ki, az nem hiba, csak figyelmeztetés –
  // a nyugtát a Számlázz.hu felületén később is el lehet küldeni.
  let figyelmeztetes: string | null = null;
  const k = await kuldes(
    "action-szamla_agent_nyugta_send",
    nyugtaKuldesXml(agentKulcs, letrehozas.szam, f.email, szalon.nev)
  );
  if (k.bizonytalan) {
    figyelmeztetes = "A nyugta elkészült, de az e-mail küldése bizonytalan – nézd meg a Számlázz.hu-ban.";
  } else {
    const kuldesValasz = nyugtaValasz(k.torzs);
    if (!kuldesValasz.ok) {
      figyelmeztetes = `A nyugta elkészült, de az e-mail nem ment ki: ${kuldesValasz.uzenet}`;
    }
  }
  return eredmeny(letrehozas, figyelmeztetes);
}

function eredmeny(v: AgentValasz, figyelmeztetes: string | null): KiallitasEredmeny {
  if (v.ok && v.szam) return { ok: true, szam: v.szam, figyelmeztetes };
  if (v.ok) {
    return { ok: false, hibakod: null, uzenet: "A Számlázz.hu nem adott vissza bizonylatszámot.", bizonytalan: true };
  }
  return { ok: false, hibakod: v.hibakod, uzenet: v.uzenet, bizonytalan: false };
}
