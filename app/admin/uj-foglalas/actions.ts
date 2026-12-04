"use server";
// Foglalás felvitele az ADMINBAN (telefonon, Messengeren, üzenetben érkezett foglalások).
// FONTOS: elsőként a bejelentkezést ellenőrizzük – a Server Action nyilvános végpont.
// A mentés ugyanazzal a függvénnyel történik, mint az online foglalásnál, így az adatbázis
// átfedés-tiltása itt is véd: online erre az időre már senki nem foglalhat.

import { after } from "next/server";
import { refresh } from "next/cache";
import { bejelentkezve } from "@/lib/auth";
import { szolgaltatasok, nyitvatartas, foglalasiSzabalyok, osszesites, formazArSav } from "@/lib/salon";
import { szabadIdopontok, budapestiMost, napHozzaad } from "@/lib/idopontok";
import { ellenorizAdminAdatok, type Hibak } from "@/lib/validacio";
import { aktualisFoglalasok, vanAdatbazis } from "@/lib/foglalasok";
import { foglalasMentese } from "@/lib/adatbazis";
import { vendegVisszaigazolasKuldese } from "@/lib/email";
import { ujLemondoKod, lemondasLink } from "@/lib/lemondoKod";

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
    typeof b.datum !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(b.datum) ||
    typeof b.ido !== "string" ||
    !/^\d{2}:\d{2}$/.test(b.ido) ||
    typeof b.nev !== "string" ||
    typeof b.telefon !== "string" ||
    typeof b.email !== "string" ||
    typeof b.megjegyzes !== "string"
  ) {
    return { ok: false, uzenet: "Hibás kérés. Töltsd újra az oldalt." };
  }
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

  // 5. Szabad-e az időpont? Az adminban nincs "2 órával előre" szabály (minElooPerc: 0),
  //    de múltbeli időpontot és nyitvatartáson kívüli időt itt sem lehet felvinni.
  const most = budapestiMost();
  const utolsoNap = napHozzaad(most.datum, foglalasiSzabalyok.foglalhatoNapok - 1);
  const szabad =
    b.datum <= utolsoNap &&
    szabadIdopontok({
      datum: b.datum,
      idotartamPerc: osszes.idotartamPerc,
      nyitvatartas,
      foglalasok: await aktualisFoglalasok(),
      most,
      minElooPerc: 0,
    }).includes(b.ido);
  if (!szabad) {
    return { ok: false, uzenet: "Ez az időpont már nem szabad. Válassz egy másikat." };
  }

  // 6. Mentés
  const lemondoKod = ujLemondoKod();
  const f = {
    nev: adatok.nev.trim(),
    telefon: adatok.telefon.trim(),
    email: adatok.email.trim(),
    megjegyzes: adatok.megjegyzes.trim(),
  };
  try {
    const mentes = await foglalasMentese({
      szolgaltatasId: szolgaltatas.id,
      szolgaltatasNev:
        osszes.arMin === osszes.arMax ? osszes.nev : `${osszes.nev} (ár: ${formazArSav(osszes.arMin, osszes.arMax)})`,
      arFt: osszes.arMin,
      datum: b.datum,
      kezdes: b.ido,
      idotartamPerc: osszes.idotartamPerc,
      ...f,
      lemondoKodHash: lemondoKod.hash,
      szamlaCim: null, // az adminban felvitt foglaláshoz nyugta készül
    });
    if (mentes.eredmeny === "utkozes") {
      return { ok: false, uzenet: "Erre az időre közben valaki foglalt. Válassz egy másikat." };
    }
  } catch (hiba) {
    console.error("Admin foglalás mentése sikertelen:", hiba);
    return { ok: false, uzenet: "Váratlan hiba történt, a foglalás nem mentődött el. Próbáld újra." };
  }

  // 7. Ha megvan a vendég e-mail-címe, ő is megkapja a visszaigazolást (lemondó linkkel)
  if (f.email) {
    const link = lemondasLink(process.env.OLDAL_URL, lemondoKod.kod);
    after(() =>
      vendegVisszaigazolasKuldese(
        {
          szolgaltatasNev: osszes.nev,
          arMin: osszes.arMin,
          arMax: osszes.arMax,
          datum: b.datum as string,
          kezdes: b.ido as string,
          idotartamPerc: osszes.idotartamPerc,
          ...f,
        },
        link
      )
    );
  }
  refresh();
  return { ok: true, levelMegy: f.email !== "" };
}
