"use server";
// Az admin szerveroldali műveletei. FONTOS: minden művelet ELEJÉN újra ellenőrizzük a
// bejelentkezést – a Server Action egy nyilvános végpont, bárki meghívhatja, akkor is,
// ha az oldalon nem látja a gombot.

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { after } from "next/server";
import {
  adminBeallitva,
  jelszoHelyes,
  munkamenetIndit,
  munkamenetZar,
  bejelentkezve,
} from "@/lib/auth";
import {
  foglalasLemondasa,
  belepesiProbaRogzitese,
  vanAdatbazis,
  letiltasMentese,
  letiltasTorlese,
  type UtkozoFoglalas,
  foglalasBizonylathoz,
  bizonylatLefoglalasa,
  bizonylatEredmeny,
  keziBizonylatRogzitese,
  bizonytalanLezarasa,
} from "@/lib/adatbazis";
import { bizonylatKiallitas, szamlazasBeallitva, bizonylatAzonosito } from "@/lib/szamlazas";
import { latogatoIp } from "@/lib/ip";
import { hibaNaplo } from "@/lib/naplo";
import { vendegLemondasSzalonAltal } from "@/lib/email";
import { marLetezikHiba } from "@/lib/szamlazasXml";
import { letiltasEllenorzes } from "@/lib/letiltas";
import { budapestiMost } from "@/lib/idopontok";

export type BelepesAllapot = { hiba: string | null };

// Rate limiting: egy IP-címről legfeljebb ennyi belépési próbálkozás ennyi percen belül
const MAX_PROBA = 5;
const IDOABLAK_PERC = 15;

// A látogató IP-címét a lib/ip.ts adja (tárhelyenként más fejlécben van a valódi cím).

export async function belepes(_elozo: BelepesAllapot, urlap: FormData): Promise<BelepesAllapot> {
  if (!adminBeallitva()) {
    return {
      hiba: "Az admin még nincs beállítva. A projekt mappájában futtasd: npm run admin:jelszo, majd indítsd újra a szervert.",
    };
  }

  // Rate limiting – MÉG a jelszó ellenőrzése ELŐTT. (Adatbázis nélkül, tesztüzemben nincs közös
  // füzet, ezért ott kimarad; élesben mindig van adatbázis.)
  if (vanAdatbazis) {
    let probak: number;
    try {
      probak = await belepesiProbaRogzitese(await latogatoIp(), IDOABLAK_PERC);
    } catch (hiba) {
      // Ha a számlálás nem sikerül, inkább NEM engedünk be (biztonságos irányba hibázunk).
      hibaNaplo("A belépési próbálkozás rögzítése sikertelen", hiba);
      return { hiba: "Most nem lehet belépni. Próbáld újra néhány perc múlva." };
    }
    if (probak > MAX_PROBA) {
      return { hiba: `Túl sok próbálkozás. Próbáld újra ${IDOABLAK_PERC} perc múlva.` };
    }
  }

  const jelszo = urlap.get("jelszo");
  if (typeof jelszo !== "string" || !jelszoHelyes(jelszo)) {
    // Szándékos várakozás: lassítja a jelszó-találgatást
    await new Promise((r) => setTimeout(r, 1000));
    return { hiba: "Hibás jelszó." };
  }
  await munkamenetIndit();
  redirect("/admin"); // a redirect "kivételt dob", ezért ez után már nem fut semmi
}

export async function kilepes(): Promise<void> {
  await munkamenetZar();
  redirect("/admin/belepes");
}

export type LemondasEredmeny = { ok: true; uzenet?: string } | { ok: false; uzenet: string };

export async function lemondas(id: unknown): Promise<LemondasEredmeny> {
  if (!(await bejelentkezve())) {
    return { ok: false, uzenet: "Lejárt a bejelentkezés. Kérlek, lépj be újra." };
  }
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) {
    return { ok: false, uzenet: "Hibás azonosító." };
  }
  try {
    const lemondott = await foglalasLemondasa(id);
    refresh(); // az admin oldal friss adatokkal töltődik újra
    if (!lemondott) {
      return { ok: false, uzenet: "Ez a foglalás már le van mondva, vagy nem létezik." };
    }
    // Ha van e-mail-címe, a vendég levelet kap a lemondásról (a válasz után megy ki)
    if (lemondott.email) {
      after(() => vendegLemondasSzalonAltal(lemondott));
      return { ok: true, uzenet: "Lemondva. A vendég e-mailben értesítést kap." };
    }
    return { ok: true, uzenet: `Lemondva. A vendégnek nincs e-mail-címe – kérlek, hívd fel: ${lemondott.telefon}` };
  } catch (hiba) {
    hibaNaplo("Lemondás sikertelen", hiba);
    return { ok: false, uzenet: "Váratlan hiba történt. Kérlek, próbáld újra." };
  }
}

// --- Letiltott időszakok ---

export type LetiltasEredmeny =
  | { ok: true; utkozoFoglalasok: UtkozoFoglalas[] }
  | { ok: false; uzenet: string };

export async function letiltasFelvetele(bemenet: unknown): Promise<LetiltasEredmeny> {
  // 1. Bejelentkezés – MINDIG elsőként
  if (!(await bejelentkezve())) {
    return { ok: false, uzenet: "Lejárt a bejelentkezés. Kérlek, lépj be újra." };
  }
  // 2. Formai ellenőrzés: a böngészőből érkező adatban nem bízunk
  const b = bemenet as Record<string, unknown> | null;
  if (
    typeof b?.tolDatum !== "string" ||
    typeof b.igDatum !== "string" ||
    typeof b.egeszNap !== "boolean" ||
    typeof b.tolIdo !== "string" ||
    typeof b.igIdo !== "string" ||
    typeof b.ok !== "string"
  ) {
    return { ok: false, uzenet: "Hibás kérés. Töltsd újra az oldalt." };
  }
  if (!vanAdatbazis) {
    return { ok: false, uzenet: "Nincs adatbázis beállítva (tesztüzem) – letiltást nem lehet menteni." };
  }
  // 3. Tartalmi ellenőrzés (ugyanaz a függvény, amit a tesztek is ellenőriznek)
  const e = letiltasEllenorzes(
    { tolDatum: b.tolDatum, igDatum: b.igDatum, egeszNap: b.egeszNap, tolIdo: b.tolIdo, igIdo: b.igIdo, ok: b.ok },
    budapestiMost().datum
  );
  if (!e.ok) return { ok: false, uzenet: e.hiba };

  // 4. Mentés
  try {
    const utkozoFoglalasok = await letiltasMentese(e.idoszak);
    refresh();
    return { ok: true, utkozoFoglalasok };
  } catch (hiba) {
    hibaNaplo("Letiltás mentése sikertelen", hiba);
    return { ok: false, uzenet: "Váratlan hiba történt. Kérlek, próbáld újra." };
  }
}

export async function letiltasFeloldasa(id: unknown): Promise<LemondasEredmeny> {
  if (!(await bejelentkezve())) {
    return { ok: false, uzenet: "Lejárt a bejelentkezés. Kérlek, lépj be újra." };
  }
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) {
    return { ok: false, uzenet: "Hibás azonosító." };
  }
  try {
    const sikerult = await letiltasTorlese(id);
    refresh();
    return sikerult ? { ok: true } : { ok: false, uzenet: "Ez a letiltás már nem létezik." };
  } catch (hiba) {
    hibaNaplo("Letiltás törlése sikertelen", hiba);
    return { ok: false, uzenet: "Váratlan hiba történt. Kérlek, próbáld újra." };
  }
}

// =====================================================================
// Számla / nyugta kiállítása egy lezajlott foglalásról
// =====================================================================

export type BizonylatEredmeny = { ok: true; uzenet: string } | { ok: false; uzenet: string };

const MAX_OSSZEG_FT = 1_000_000;

export async function bizonylatKiallitasa(bemenet: unknown): Promise<BizonylatEredmeny> {
  // 1. Bejelentkezés – mindig ELSŐKÉNT
  if (!(await bejelentkezve())) {
    return { ok: false, uzenet: "Lejárt a bejelentkezés. Kérlek, lépj be újra." };
  }

  // 2. A beérkező adatok ellenőrzése (a böngészőből bármi jöhet)
  const b = bemenet as Record<string, unknown> | null;
  const id = b?.id;
  const osszegFt = b?.osszegFt;
  const fizmod = b?.fizmod;
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) {
    return { ok: false, uzenet: "Hibás azonosító." };
  }
  if (typeof osszegFt !== "number" || !Number.isInteger(osszegFt) || osszegFt < 1 || osszegFt > MAX_OSSZEG_FT) {
    return { ok: false, uzenet: "Az összeg 1 és 1 000 000 Ft közötti egész szám lehet." };
  }
  if (fizmod !== "keszpenz" && fizmod !== "atutalas") {
    return { ok: false, uzenet: "Válassz fizetési módot (készpénz vagy átutalás)." };
  }
  if (!vanAdatbazis || !szamlazasBeallitva()) {
    return {
      ok: false,
      uzenet:
        "A számlázás nincs beállítva: kell az adatbázis, a SZAMLAZZ_AGENT_KULCS, " +
        'és a SZAMLAZZ_UZEM ("teszt" vagy "eles") a .env.local-ban.',
    };
  }

  // Jelzi, hogy a Számlázz.hu-hívás már elindulhatott – ha ezután történik váratlan hiba,
  // NEM tudjuk, elkészült-e a bizonylat, ezért 'bizonytalan' állapotba tesszük.
  let lefoglalva = false;
  try {
    // 3. Létező, aktív, már lezajlott foglalás?
    const foglalas = await foglalasBizonylathoz(id);
    if (!foglalas) {
      return { ok: false, uzenet: "Ehhez a foglaláshoz most nem állítható ki bizonylat (lemondva, vagy még nem kezdődött el)." };
    }
    const tipus = foglalas.szamlaCim ? "szamla" : "nyugta";
    const nev = tipus === "szamla" ? "számla" : "nyugta";

    // 4. ELŐBB lefoglaljuk az adatbázisban – ha már van (vagy épp készül) bizonylat, itt megállunk
    const mehet = await bizonylatLefoglalasa({ foglalasId: id, tipus, fizmod, osszegFt });
    if (!mehet) {
      refresh();
      return { ok: false, uzenet: "Ehhez a foglaláshoz már van bizonylat, vagy épp most készül." };
    }
    lefoglalva = true;

    // 5. CSAK EZUTÁN hívjuk a Számlázz.hu-t
    const e = await bizonylatKiallitas(foglalas, osszegFt, fizmod);

    if (e.ok) {
      await bizonylatEredmeny(id, { statusz: "kesz", bizonylatszam: e.szam, uzenet: e.figyelmeztetes });
      refresh();
      return {
        ok: true,
        uzenet:
          e.figyelmeztetes ??
          (foglalas.email.trim()
            ? `A ${nev} elkészült (${e.szam}), és a Számlázz.hu elküldte a vendégnek.`
            : `A ${nev} elkészült (${e.szam}). A vendégnek nincs e-mail-címe, ezért nem ment ki levél.`),
      };
    }

    // Két eset van:
    //  - BIZONYTALAN (nem jött válasz, vagy a Számlázz.hu szerint már van ilyen bizonylat): lehet, hogy
    //    elkészült. 'bizonytalan' állapotba tesszük: az admin megnézi a Számlázz.hu-ban, és ott lezárja.
    //    Addig se újrapróbálni, se kézi nyugtát rögzíteni nem lehet (nehogy két bizonylat legyen).
    //  - BIZTOS HIBA (pl. hibás adat): 'hiba' állapot, nyugodtan újra lehet próbálni.
    const azonosito = bizonylatAzonosito(id);
    const bizonytalan = e.bizonytalan || marLetezikHiba(e.hibakod);
    const uzenet = marLetezikHiba(e.hibakod)
      ? `A Számlázz.hu szerint ehhez a foglaláshoz már van bizonylat (${azonosito}). Keresd meg a Számlázz.hu-ban, és írd be a számát.`
      : e.bizonytalan
        ? `${e.uzenet} Lehet, hogy a ${nev} mégis elkészült – nézd meg a Számlázz.hu-ban (${azonosito}).`
        : `A Számlázz.hu hibát jelzett${e.hibakod ? ` (${e.hibakod})` : ""}: ${e.uzenet}`;
    await bizonylatEredmeny(id, { statusz: bizonytalan ? "bizonytalan" : "hiba", bizonylatszam: null, uzenet });
    refresh();
    return { ok: false, uzenet };
  } catch (hiba) {
    hibaNaplo("Bizonylat kiállítása sikertelen", hiba);
    if (lefoglalva) {
      // A hívás elindulhatott – a bizonylatot bizonytalannak jelöljük (ha ez is sikerül)
      await bizonylatEredmeny(id, {
        statusz: "bizonytalan",
        bizonylatszam: null,
        uzenet: `Váratlan hiba a kiállítás közben. Nézd meg a Számlázz.hu-ban (${bizonylatAzonosito(id)}).`,
      }).catch(() => {});
      refresh();
    }
    return { ok: false, uzenet: "Váratlan hiba történt. Nézd meg a Számlázz.hu-ban, mielőtt újrapróbálod." };
  }
}

// =====================================================================
// Bizonytalan / beragadt bizonylat lezárása (az admin megnézte a Számlázz.hu-ban)
// =====================================================================

export async function bizonytalanLezarasAction(bemenet: unknown): Promise<BizonylatEredmeny> {
  // 1. Bejelentkezés – mindig ELSŐKÉNT
  if (!(await bejelentkezve())) {
    return { ok: false, uzenet: "Lejárt a bejelentkezés. Kérlek, lépj be újra." };
  }
  const b = bemenet as Record<string, unknown> | null;
  const id = b?.id;
  const elkeszult = b?.elkeszult;
  const bizonylatszam = typeof b?.bizonylatszam === "string" ? b.bizonylatszam.trim() : "";
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0 || typeof elkeszult !== "boolean") {
    return { ok: false, uzenet: "Hibás kérés." };
  }
  if (elkeszult && (bizonylatszam.length < 3 || bizonylatszam.length > 50)) {
    return { ok: false, uzenet: "Írd be a bizonylat számát úgy, ahogy a Számlázz.hu-ban látod (pl. NYGT-2026-12)." };
  }
  if (!vanAdatbazis) {
    return { ok: false, uzenet: "Nincs adatbázis beállítva (tesztüzem)." };
  }
  try {
    const sikerult = await bizonytalanLezarasa(
      id,
      elkeszult ? { elkeszult: true, bizonylatszam } : { elkeszult: false }
    );
    refresh();
    if (!sikerult) return { ok: false, uzenet: "Ez a bizonylat közben már lezárult. Frissítsd az oldalt." };
    return {
      ok: true,
      uzenet: elkeszult ? "Rögzítve: a bizonylat elkészült." : "Rögzítve: nem készült el – most újra kiállíthatod.",
    };
  } catch (hiba) {
    hibaNaplo("Bizonytalan bizonylat lezárása sikertelen", hiba);
    return { ok: false, uzenet: "Váratlan hiba történt. Kérlek, próbáld újra." };
  }
}

// =====================================================================
// Kézi bizonylat rögzítése (papír nyugta, vagy kézzel a Számlázz.hu-ban kiállított
// nyugta / számla) – a program csak feljegyzi, a Számlázz.hu-hoz NEM megy kérés
// =====================================================================

export async function keziBizonylatRogzitesAction(bemenet: unknown): Promise<BizonylatEredmeny> {
  // 1. Bejelentkezés – mindig ELSŐKÉNT
  if (!(await bejelentkezve())) {
    return { ok: false, uzenet: "Lejárt a bejelentkezés. Kérlek, lépj be újra." };
  }

  // 2. A beérkező adatok ellenőrzése
  const b = bemenet as Record<string, unknown> | null;
  const id = b?.id;
  const osszegFt = b?.osszegFt;
  const fizmod = b?.fizmod;
  const sorszam = b?.sorszam;
  const tipus = b?.tipus;
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) {
    return { ok: false, uzenet: "Hibás azonosító." };
  }
  if (tipus !== "kezi_nyugta" && tipus !== "kezi_szamla") {
    return { ok: false, uzenet: "Hibás bizonylattípus." };
  }
  const nev = tipus === "kezi_szamla" ? "számla" : "nyugta";
  if (typeof osszegFt !== "number" || !Number.isInteger(osszegFt) || osszegFt < 1 || osszegFt > MAX_OSSZEG_FT) {
    return { ok: false, uzenet: "Az összeg 1 és 1 000 000 Ft közötti egész szám lehet." };
  }
  if (fizmod !== "keszpenz" && fizmod !== "atutalas") {
    return { ok: false, uzenet: "Válassz fizetési módot (készpénz vagy átutalás)." };
  }
  if (typeof sorszam !== "string" || sorszam.trim().length > 50) {
    return { ok: false, uzenet: `A ${nev} sorszáma legfeljebb 50 karakter lehet.` };
  }
  if (!vanAdatbazis) {
    return { ok: false, uzenet: "Nincs adatbázis beállítva (tesztüzem)." };
  }

  try {
    // 3. Létező, aktív, már lezajlott foglalás?
    const foglalas = await foglalasBizonylathoz(id);
    if (!foglalas) {
      return { ok: false, uzenet: `Ehhez a foglaláshoz most nem rögzíthető ${nev} (lemondva, vagy még nem kezdődött el).` };
    }
    // 4. Rögzítés (ha már van bizonylat, nem sikerül → nincs két bizonylat egy foglaláshoz)
    const sikerult = await keziBizonylatRogzitese({ foglalasId: id, tipus, fizmod, osszegFt, sorszam });
    refresh();
    return sikerult
      ? { ok: true, uzenet: `Kézi ${nev} rögzítve.` }
      : { ok: false, uzenet: "Ehhez a foglaláshoz már van bizonylat, vagy épp most készül." };
  } catch (hiba) {
    hibaNaplo("Kézi bizonylat rögzítése sikertelen", hiba);
    return { ok: false, uzenet: "Váratlan hiba történt. Kérlek, próbáld újra." };
  }
}
