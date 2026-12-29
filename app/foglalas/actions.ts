"use server";
// "use server" = az itt lévő függvények CSAK a szerveren futnak.
// A böngésző meghívhatja őket, de a kódjukat nem látja, és nem tudja megváltoztatni.
//
// FONTOS: a böngészőből érkező adatban SEMMIBEN nem bízunk meg – bárki küldhet ide bármit
// (akár a böngésző megkerülésével is). Ezért itt mindent újra ellenőrzünk.

import {
  szolgaltatasok,
  nyitvatartas,
  foglalasiSzabalyok,
  osszesites,
  formazArSav,
} from "@/lib/salon";
import { szabadIdopontok, budapestiMost, napHozzaad } from "@/lib/idopontok";
import {
  ellenorizAdatok,
  adatokTisztitasa,
  szamlaCimTisztitasa,
  letezoDatum,
  letezoIdo,
  type FoglalasiAdatok,
  type Hibak,
} from "@/lib/validacio";
import { aktualisFoglalasok, vanAdatbazis } from "@/lib/foglalasok";
import { foglalasMentese, foglalasiProbaRogzitese, vendegAktivFoglalasai } from "@/lib/adatbazis";
import { latogatoIp } from "@/lib/ip";
import { hibaNaplo } from "@/lib/naplo";
import { foglalasiLevelek } from "@/lib/email";
import { after } from "next/server";
import { ujLemondoKod, lemondasLink } from "@/lib/lemondoKod";

// Visszaélés elleni korlátok (a naptár "betelítése", kéretlen levelek küldetése ellen):
const MAX_FOGLALAS_IP_ORANKENT = 5; // egy IP-címről óránként legfeljebb ennyi foglalás
const MAX_AKTIV_FOGLALAS_VENDEGENKENT = foglalasiSzabalyok.maxNyitottFoglalas; // (az ÁSZF is ezt írja ki)

const ALTALANOS_HIBA =
  "Váratlan hiba történt, a foglalás nem mentődött el. Kérlek, próbáld újra, vagy hívd a szalont.";

export type FoglalasEredmeny =
  | { ok: true; tesztuzem: boolean }
  | { ok: false; kod: "hibas_adat"; hibak: Hibak }
  | { ok: false; kod: "foglalt"; uzenet: string }
  | { ok: false; kod: "hiba"; uzenet: string };

export async function foglalasLetrehozasa(bemenet: unknown): Promise<FoglalasEredmeny> {
  // 1. Formai ellenőrzés: tényleg a várt alakú adat érkezett-e?
  const b = bemenet as Record<string, unknown> | null;
  const a = (b?.adatok ?? null) as Record<string, unknown> | null;
  if (
    typeof b?.szolgaltatasId !== "string" ||
    (b.diszitesId !== null && typeof b.diszitesId !== "string") ||
    !letezoDatum(b.datum) || // valódi naptári nap (a "2026-13-01" nem az)
    !letezoIdo(b.ido) ||
    !a ||
    typeof a.nev !== "string" ||
    typeof a.telefon !== "string" ||
    typeof a.email !== "string" ||
    typeof a.megjegyzes !== "string" ||
    typeof a.hozzajarulas !== "boolean" ||
    typeof a.szamlatKer !== "boolean" ||
    typeof a.szamlaIrsz !== "string" ||
    typeof a.szamlaTelepules !== "string" ||
    typeof a.szamlaCim !== "string"
  ) {
    return { ok: false, kod: "hiba", uzenet: "Hibás kérés. Kérlek, töltsd újra az oldalt." };
  }
  const datum: string = b.datum;
  const ido: string = b.ido;

  // "Csapda" mező a robotoknak: a vendég nem látja (el van rejtve), így nem is tölti ki – egy
  // automata program viszont jellemzően minden mezőt kitölt. Ilyenkor "sikert" mutatunk, de nem
  // mentünk el semmit és nem küldünk levelet (a robot így nem tudja meg, hogy lebukott).
  if (typeof b.honlap === "string" && b.honlap.trim() !== "") {
    return { ok: true, tesztuzem: false };
  }

  const adatok: FoglalasiAdatok = {
    nev: a.nev,
    telefon: a.telefon,
    email: a.email,
    megjegyzes: a.megjegyzes,
    hozzajarulas: a.hozzajarulas,
    szamlatKer: a.szamlatKer,
    szamlaIrsz: a.szamlaIrsz,
    szamlaTelepules: a.szamlaTelepules,
    szamlaCim: a.szamlaCim,
  };

  // 2. Létező szolgáltatás? (Az árat és az időtartamot a SZERVER adja, nem a böngésző!)
  const szolgaltatas = szolgaltatasok.find((s) => s.id === b.szolgaltatasId);
  if (!szolgaltatas) {
    return { ok: false, kod: "hiba", uzenet: "Ismeretlen szolgáltatás." };
  }
  // A díszítéssel együtt: a teljes időtartamot és árat itt, a szerveren számoljuk ki
  const diszitesId = typeof b.diszitesId === "string" ? b.diszitesId : null;
  const osszes = osszesites(szolgaltatas, diszitesId);
  if (!osszes) {
    return { ok: false, kod: "hiba", uzenet: "Érvénytelen díszítés." };
  }

  // 3. A vendég adatai – ugyanaz a függvény, mint a böngészőben
  const hibak = ellenorizAdatok(adatok);
  if (Object.keys(hibak).length > 0) {
    return { ok: false, kod: "hibas_adat", hibak };
  }

  // A kitakarított adatok (felesleges szóközök nélkül, egységes telefonszámmal) – ezt mentjük el
  const tiszta = adatokTisztitasa(adatok);

  // 4. Foglalható időpont? (Nem múltbeli, nincs túl messze, nyitvatartáson belül, szabad.)
  const most = budapestiMost();
  const utolsoNap = napHozzaad(most.datum, foglalasiSzabalyok.foglalhatoNapok - 1);
  let foglalasok;
  try {
    foglalasok = await aktualisFoglalasok();
  } catch (hiba) {
    hibaNaplo("A foglalások lekérdezése sikertelen", hiba);
    return { ok: false, kod: "hiba", uzenet: ALTALANOS_HIBA };
  }
  const szabad =
    datum <= utolsoNap &&
    szabadIdopontok({
      datum,
      idotartamPerc: osszes.idotartamPerc,
      nyitvatartas,
      napVege: foglalasiSzabalyok.napVege,
      foglalasok,
      most,
      minElooPerc: foglalasiSzabalyok.minElorePerc,
    }).includes(ido);

  if (!szabad) {
    return {
      ok: false,
      kod: "foglalt",
      uzenet: "Ez az időpont már nem foglalható. Kérlek, válassz egy másikat.",
    };
  }

  // 5. Tesztüzem: nincs adatbázis → nem mentünk, de jelezzük
  if (!vanAdatbazis) {
    return { ok: true, tesztuzem: true };
  }

  // 6. Visszaélés elleni korlátok (csak valódi, adatbázisos üzemben)
  try {
    const probak = await foglalasiProbaRogzitese(await latogatoIp(), 60);
    if (probak > MAX_FOGLALAS_IP_ORANKENT) {
      return {
        ok: false,
        kod: "hiba",
        uzenet: "Túl sok foglalási kísérlet érkezett erről a hálózatról. Kérlek, próbáld újra később, vagy hívd a szalont.",
      };
    }
    if ((await vendegAktivFoglalasai(tiszta.telefon, tiszta.email)) >= MAX_AKTIV_FOGLALAS_VENDEGENKENT) {
      return {
        ok: false,
        kod: "hiba",
        uzenet: `Ezzel a telefonszámmal / e-mail-címmel már ${MAX_AKTIV_FOGLALAS_VENDEGENKENT} nyitott foglalásod van. Újabbat telefonon tudsz kérni.`,
      };
    }
  } catch (hiba) {
    hibaNaplo("A foglalási korlát ellenőrzése sikertelen", hiba);
    return { ok: false, kod: "hiba", uzenet: ALTALANOS_HIBA };
  }

  // 7. Mentés. Ha két vendég egyszerre foglalná ugyanazt, a 4. lépésen mindkettő átjuthat –
  //    ezt végül az adatbázis átfedés-tiltása dönti el: csak az egyik mentés sikerül.
  // A vendég titkos lemondó kódja: a lenyomat az adatbázisba, maga a kód csak a vendég levelébe kerül
  const lemondoKod = ujLemondoKod();

  try {
    const mentes = await foglalasMentese({
      szolgaltatasId: szolgaltatas.id,
      // Ársávnál (komolyabb díszítés) a sávot a névben is rögzítjük, az ar_ft a minimum.
      // Így az admin pontosan látja: "Épített műköröm – M méret + Komolyabb díszítés (ár: 10 500 – 11 500 Ft)"
      szolgaltatasNev:
        osszes.arMin === osszes.arMax
          ? osszes.nev
          : `${osszes.nev} (ár: ${formazArSav(osszes.arMin, osszes.arMax)})`,
      arFt: osszes.arMin,
      datum,
      kezdes: ido,
      idotartamPerc: osszes.idotartamPerc,
      nev: tiszta.nev,
      telefon: tiszta.telefon,
      email: tiszta.email,
      megjegyzes: tiszta.megjegyzes,
      lemondoKodHash: lemondoKod.hash,
      // A címet csak akkor mentjük el, ha a vendég számlát kért (adattakarékosság)
      szamlaCim: adatok.szamlatKer ? szamlaCimTisztitasa(adatok) : null,
    });

    if (mentes.eredmeny === "utkozes") {
      return {
        ok: false,
        kod: "foglalt",
        uzenet: "Ezt az időpontot közben valaki más lefoglalta. Kérlek, válassz egy másikat.",
      };
    }

    // 7. E-mailek (értesítő a szalonnak, visszaigazolás a vendégnek) – CSAK sikeres mentés után.
    //    Az after() miatt a vendégnek nem kell megvárnia a levélküldést: a visszaigazoló oldal
    //    azonnal megjelenik, a levelek közvetlenül utána mennek ki. Ha a küldés nem sikerül,
    //    a foglalás attól még érvényes (a hibát a szerver naplójába írjuk).
    const levelAdatok = {
      szolgaltatasNev: osszes.nev,
      arMin: osszes.arMin,
      arMax: osszes.arMax,
      datum,
      kezdes: ido,
      idotartamPerc: osszes.idotartamPerc,
      nev: tiszta.nev,
      telefon: tiszta.telefon,
      email: tiszta.email,
      megjegyzes: tiszta.megjegyzes,
      szamlatKer: adatok.szamlatKer,
    };
    // A lemondó link (ha az OLDAL_URL nincs beállítva, a levélben nem lesz link)
    const link = lemondasLink(process.env.OLDAL_URL, lemondoKod.kod);
    after(() => foglalasiLevelek(levelAdatok, link));

    return { ok: true, tesztuzem: false };
  } catch (hiba) {
    // A részleteket a szerver naplójába írjuk, a vendégnek csak általános üzenetet mutatunk
    // (a technikai részletek – pl. adatbázisnév – nem tartoznak a vendégre).
    // (csak a hibakód kerül a naplóba – a vendég adatai nem, lásd lib/naplo.ts)
    hibaNaplo("Foglalás mentése sikertelen", hiba);
    return { ok: false, kod: "hiba", uzenet: ALTALANOS_HIBA };
  }
}
