"use server";
// Foglalás felvitele az ADMINBAN (telefonon, Messengeren, üzenetben érkezett foglalások).
// FONTOS: elsőként a bejelentkezést ellenőrizzük – a Server Action nyilvános végpont.
// A mentés ugyanazzal a függvénnyel történik, mint az online foglalásnál, így az adatbázis
// átfedés-tiltása itt is véd: online erre az időre már senki nem foglalhat.
//
// "Kivételes időpont" (kivetel = true): a szalon bármikor felvihet foglalást – nyitvatartáson
// kívül, letiltott napra, a 60 napos ablakon túl, vagy UTÓLAG is (pl. bejáratos vendég, akinek
// nyugtát kell adni). Ilyenkor csak az adatbázis átfedés-tiltása véd a dupla foglalás ellen.

import { after } from "next/server";
import { refresh } from "next/cache";
import { bejelentkezve } from "@/lib/auth";
import { szolgaltatasok, nyitvatartas, foglalasiSzabalyok, osszesites, formazArSav } from "@/lib/salon";
import { szabadIdopontok, budapestiMost, napHozzaad, percbolIdo } from "@/lib/idopontok";
import { ellenorizAdminAdatok, adatokTisztitasa, letezoDatum, letezoIdo, type Hibak } from "@/lib/validacio";
import { aktualisFoglalasok, vanAdatbazis } from "@/lib/foglalasok";
import { foglalasMentese } from "@/lib/adatbazis";
import { vendegVisszaigazolasKuldese } from "@/lib/email";
import { ujLemondoKod, lemondasLink } from "@/lib/lemondoKod";
import { hibaNaplo } from "@/lib/naplo";

// Kivételes időpontnál ennyi napra visszamenőleg / előre lehet felvinni
const KIVETEL_VISSZA_NAP = 60;
const KIVETEL_ELORE_NAP = 365;

export type AdminFoglalasEredmeny =
  | { ok: true; levelMegy: boolean }
  | { ok: false; hibak?: Hibak; uzenet: string };

export async function adminFoglalasFelvetele(bemenet: unknown): Promise<AdminFoglalasEredmeny> {
  // 1. Bejelentkezés – MINDIG elsőként
  if (!(await bejelentkezve())) {
    return { ok: false, uzenet: "Lejárt a bejelentkezés. Kérlek, lépj be újra." };
  }

  // 2. Formai ellenőrzés
  const b = bemenet as Record<string, unknown> | null;
  if (
    typeof b?.szolgaltatasId !== "string" ||
    (b.diszitesId !== null && typeof b.diszitesId !== "string") ||
    !letezoDatum(b.datum) ||
    !letezoIdo(b.ido) ||
    typeof b.nev !== "string" ||
    typeof b.telefon !== "string" ||
    typeof b.email !== "string" ||
    typeof b.megjegyzes !== "string" ||
    (b.kivetel !== undefined && typeof b.kivetel !== "boolean")
  ) {
    return { ok: false, uzenet: "Hibás kérés. Töltsd újra az oldalt." };
  }
  const datum: string = b.datum;
  const ido: string = b.ido;
  const kivetel = b.kivetel === true;
  if (!vanAdatbazis) {
    return { ok: false, uzenet: "Nincs adatbázis beállítva (tesztüzem) – foglalást nem lehet menteni." };
  }

  // 3. Szolgáltatás + díszítés (az időtartamot és az árat a szerver számolja)
  const szolgaltatas = szolgaltatasok.find((s) => s.id === b.szolgaltatasId);
  const osszes = szolgaltatas ? osszesites(szolgaltatas, typeof b.diszitesId === "string" ? b.diszitesId : null) : null;
  if (!szolgaltatas || !osszes) {
    return { ok: false, uzenet: "Ismeretlen szolgáltatás vagy díszítés." };
  }

  // 4. A vendég adatai (az e-mail itt nem kötelező)
  const adatok = { nev: b.nev, telefon: b.telefon, email: b.email, megjegyzes: b.megjegyzes };
  const hibak = ellenorizAdminAdatok(adatok);
  if (Object.keys(hibak).length > 0) {
    return { ok: false, hibak, uzenet: "Kérlek, javítsd a pirossal jelölt mezőket." };
  }
  const f = adatokTisztitasa(adatok);

  // 5. Szabad-e az időpont?
  const most = budapestiMost();
  if (kivetel) {
    // Kivételes időpont: csak a dátum-tartományt nézzük, a többit az adatbázis dönti el
    if (datum < napHozzaad(most.datum, -KIVETEL_VISSZA_NAP) || datum > napHozzaad(most.datum, KIVETEL_ELORE_NAP)) {
      return {
        ok: false,
        uzenet: `Kivételes időpont legfeljebb ${KIVETEL_VISSZA_NAP} nappal visszamenőleg és ${KIVETEL_ELORE_NAP} nappal előre vihető fel.`,
      };
    }
  } else {
    // Normál eset: az adminban nincs "2 órával előre" szabály (minElooPerc: 0), de múltbeli
    // időpontot és nyitvatartáson kívüli időt itt sem lehet felvinni.
    const utolsoNap = napHozzaad(most.datum, foglalasiSzabalyok.foglalhatoNapok - 1);
    let foglalasok;
    try {
      foglalasok = await aktualisFoglalasok();
    } catch (hiba) {
      hibaNaplo("A foglalások lekérdezése sikertelen", hiba);
      return { ok: false, uzenet: "Váratlan hiba történt. Próbáld újra." };
    }
    const szabad =
      datum <= utolsoNap &&
      szabadIdopontok({
        napVege: foglalasiSzabalyok.napVege,
        datum,
        idotartamPerc: osszes.idotartamPerc,
        nyitvatartas,
        foglalasok,
        most,
        minElooPerc: 0,
      }).includes(ido);
    if (!szabad) {
      return { ok: false, uzenet: "Ez az időpont már nem szabad. Válassz egy másikat." };
    }
  }

  // 6. Mentés
  const lemondoKod = ujLemondoKod();
  // Múltbeli (utólag felvitt) foglalásnál nincs értelme visszaigazoló levélnek
  const jovobeli = datum > most.datum || (datum === most.datum && ido >= percbolIdo(most.perc));
  try {
    const mentes = await foglalasMentese({
      szolgaltatasId: szolgaltatas.id,
      szolgaltatasNev:
        osszes.arMin === osszes.arMax ? osszes.nev : `${osszes.nev} (ár: ${formazArSav(osszes.arMin, osszes.arMax)})`,
      arFt: osszes.arMin,
      datum,
      kezdes: ido,
      idotartamPerc: osszes.idotartamPerc,
      ...f,
      lemondoKodHash: lemondoKod.hash,
      szamlaCim: null, // az adminban felvitt foglaláshoz nyugta készül
    });
    if (mentes.eredmeny === "utkozes") {
      return { ok: false, uzenet: "Erre az időre már van foglalás (átfedés). Válassz egy másik időpontot." };
    }
  } catch (hiba) {
    hibaNaplo("Admin foglalás mentése sikertelen", hiba);
    return { ok: false, uzenet: "Váratlan hiba történt, a foglalás nem mentődött el. Próbáld újra." };
  }

  // 7. Ha megvan a vendég e-mail-címe, ő is megkapja a visszaigazolást (lemondó linkkel)
  const levelMegy = f.email !== "" && jovobeli;
  if (levelMegy) {
    const link = lemondasLink(process.env.OLDAL_URL, lemondoKod.kod);
    after(() =>
      vendegVisszaigazolasKuldese(
        {
          szolgaltatasNev: osszes.nev,
          arMin: osszes.arMin,
          arMax: osszes.arMax,
          datum,
          kezdes: ido,
          idotartamPerc: osszes.idotartamPerc,
          ...f,
        },
        link
      )
    );
  }
  refresh();
  return { ok: true, levelMegy };
}

