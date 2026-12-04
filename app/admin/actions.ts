"use server";
// Az admin szerveroldali műveletei. FONTOS: minden művelet ELEJÉN újra ellenőrizzük a
// bejelentkezést – a Server Action egy nyilvános végpont, bárki meghívhatja, akkor is,
// ha az oldalon nem látja a gombot.

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { headers } from "next/headers";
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
  keziNyugtaRogzitese,
} from "@/lib/adatbazis";
import { bizonylatKiallitas, szamlazasBeallitva } from "@/lib/szamlazas";
import { marLetezikHiba } from "@/lib/szamlazasXml";
import { letiltasEllenorzes } from "@/lib/letiltas";
import { budapestiMost } from "@/lib/idopontok";

export type BelepesAllapot = { hiba: string | null };

// Rate limiting: egy IP-címről legfeljebb ennyi belépési próbálkozás ennyi percen belül
const MAX_PROBA = 5;
const IDOABLAK_PERC = 15;

// A látogató IP-címe. A Vercel ezt az x-forwarded-for fejléc ELSŐ elemébe írja.
// A saját gépen (npm run dev) ez általában "::1"; ha a fejléc hiányzik, "helyi".
async function latogatoIp(): Promise<string> {
  const fejlecek = await headers();
  return fejlecek.get("x-forwarded-for")?.split(",")[0].trim() || "helyi";
}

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
      console.error("A belépési próbálkozás rögzítése sikertelen:", hiba);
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

export type LemondasEredmeny = { ok: true } | { ok: false; uzenet: string };

export async function lemondas(id: unknown): Promise<LemondasEredmeny> {
  if (!(await bejelentkezve())) {
    return { ok: false, uzenet: "Lejárt a bejelentkezés. Kérlek, lépj be újra." };
  }
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) {
    return { ok: false, uzenet: "Hibás azonosító." };
  }
  try {
    const sikerult = await foglalasLemondasa(id);
    refresh(); // az admin oldal friss adatokkal töltődik újra
    return sikerult
      ? { ok: true }
      : { ok: false, uzenet: "Ez a foglalás már le van mondva, vagy nem létezik." };
  } catch (hiba) {
    console.error("Lemondás sikertelen:", hiba);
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
    console.error("Letiltás mentése sikertelen:", hiba);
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
    console.error("Letiltás törlése sikertelen:", hiba);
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

    // Hiba: a bizonylat 'hiba' állapotba kerül, így később újra lehet próbálni.
    // Az újrapróbálás azért biztonságos, mert a Számlázz.hu is kiszűri az ismétlést
    // (ugyanaz a rendelésszám / hívásazonosító) – ez a második védelmi vonal.
    const uzenet = marLetezikHiba(e.hibakod)
      ? `A Számlázz.hu szerint ehhez a foglaláshoz már van bizonylat (FOGLALAS-${id}). Nézd meg a Számlázz.hu felületén.`
      : e.bizonytalan
        ? `${e.uzenet} Lehet, hogy a ${nev} mégis elkészült – újrapróbálás előtt nézd meg a Számlázz.hu-ban.`
        : `A Számlázz.hu hibát jelzett${e.hibakod ? ` (${e.hibakod})` : ""}: ${e.uzenet}`;
    await bizonylatEredmeny(id, { statusz: "hiba", bizonylatszam: null, uzenet });
    refresh();
    return { ok: false, uzenet };
  } catch (hiba) {
    console.error("Bizonylat kiállítása sikertelen:", hiba);
    return { ok: false, uzenet: "Váratlan hiba történt. Nézd meg a Számlázz.hu-ban, mielőtt újrapróbálod." };
  }
}

// =====================================================================
// Kézi (papír) nyugta rögzítése – a Számlázz.hu-hoz NEM megy kérés
// =====================================================================

export async function keziNyugtaRogzitesAction(bemenet: unknown): Promise<BizonylatEredmeny> {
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
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) {
    return { ok: false, uzenet: "Hibás azonosító." };
  }
  if (typeof osszegFt !== "number" || !Number.isInteger(osszegFt) || osszegFt < 1 || osszegFt > MAX_OSSZEG_FT) {
    return { ok: false, uzenet: "Az összeg 1 és 1 000 000 Ft közötti egész szám lehet." };
  }
  if (fizmod !== "keszpenz" && fizmod !== "atutalas") {
    return { ok: false, uzenet: "Válassz fizetési módot (készpénz vagy átutalás)." };
  }
  if (typeof sorszam !== "string" || sorszam.trim().length > 50) {
    return { ok: false, uzenet: "A nyugta sorszáma legfeljebb 50 karakter lehet." };
  }
  if (!vanAdatbazis) {
    return { ok: false, uzenet: "Nincs adatbázis beállítva (tesztüzem)." };
  }

  try {
    // 3. Létező, aktív, már lezajlott foglalás?
    const foglalas = await foglalasBizonylathoz(id);
    if (!foglalas) {
      return { ok: false, uzenet: "Ehhez a foglaláshoz most nem rögzíthető nyugta (lemondva, vagy még nem kezdődött el)." };
    }
    // 4. Rögzítés (ha már van bizonylat, nem sikerül → nincs két bizonylat egy foglaláshoz)
    const sikerult = await keziNyugtaRogzitese({ foglalasId: id, fizmod, osszegFt, sorszam });
    refresh();
    return sikerult
      ? { ok: true, uzenet: "Kézi nyugta rögzítve." }
      : { ok: false, uzenet: "Ehhez a foglaláshoz már van bizonylat, vagy épp most készül." };
  } catch (hiba) {
    console.error("Kézi nyugta rögzítése sikertelen:", hiba);
    return { ok: false, uzenet: "Váratlan hiba történt. Kérlek, próbáld újra." };
  }
}
