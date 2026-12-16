// Az adatkezelési tájékoztató (/adatkezeles) adatai.
//
// Az ADATKEZELŐ (a szalon üzemeltetője) adatai személyes adatok, ezért NEM kerülnek a Gitbe:
// a .env.local-ból jönnek (ADATKEZELO_...). Ha nincsenek megadva, kitalált demóadat látszik.
// Ezek NEM NEXT_PUBLIC_ változók: csak a szerveren olvassuk őket, a kész oldalba kerülnek bele.
//
// Ha változik valamelyik szolgáltató vagy a megőrzési idő, itt kell átírni, és a HATALYOS dátumot frissíteni.

export const HATALYOS = "2026. december 4.";

export const adatkezelo = {
  nev: process.env.ADATKEZELO_NEV || "Minta Vállalkozó (kitalált demóadat)",
  cim: process.env.ADATKEZELO_CIM || "1234 Tesztváros, Minta utca 1.",
  email: process.env.ADATKEZELO_EMAIL || "adatvedelem@example.com",
  telefon: process.env.ADATKEZELO_TELEFON || "+36 30 000 0000",
  // egyéni vállalkozónál: nyilvántartási szám és adószám (ha üres, nem jelenik meg)
  nyilvantartasiSzam: process.env.ADATKEZELO_NYILVANTARTASI_SZAM || "",
  adoszam: process.env.ADATKEZELO_ADOSZAM || "",
};

// Meddig őrizzük meg a foglalások személyes adatait (a foglalt időpont után).
// A program ennyi nap után automatikusan törli őket (lib/adatbazis.ts: regiFoglalasokAnonimizalasa).
// A kettőt együtt módosítsd!
export const FOGLALAS_MEGORZES_NAP = 365;
export const FOGLALAS_MEGORZES = "1 év";

// A tárhely a TARHELY változóból ("vercel" vagy "netlify"; ha üres: vercel) – így tárhelyváltáskor
// nem kell a kódhoz nyúlni, csak a beállítást átírni (és újra buildelni).
function tarhely() {
  return process.env.TARHELY?.trim().toLowerCase() === "netlify"
    ? {
        nev: "Netlify, Inc. (tárhely)",
        feladat: "a weboldal futtatása",
        hol: "amerikai cég",
        web: "https://www.netlify.com/privacy/",
      }
    : {
        nev: "Vercel Inc. (tárhely)",
        feladat: "a weboldal futtatása",
        hol: "amerikai cég",
        web: "https://vercel.com/legal/privacy-policy",
      };
}

// A tárhelyszolgáltató elérhetősége – az impresszumba kötelező (Ektv. 4. §).
// Forrás: a szolgáltatók adatvédelmi nyilatkozata (netlify.com/privacy, vercel.com/legal/privacy-policy).
export function tarhelySzolgaltato() {
  return process.env.TARHELY?.trim().toLowerCase() === "netlify"
    ? {
        nev: "Netlify, Inc.",
        cim: "101 2nd Street, San Francisco, CA 94105, USA",
        email: "privacy@netlify.com",
        web: "https://www.netlify.com",
      }
    : {
        nev: "Vercel Inc.",
        cim: "440 N Barranca Avenue #4133, Covina, CA 91723, USA",
        email: "privacy@vercel.com",
        web: "https://vercel.com",
      };
}

// Adatfeldolgozók: akik a szalon megbízásából technikailag kezelik az adatokat.
// ⚠ Élesítés előtt ellenőrizni: a tárhely (ha nem a Vercel lesz) és a szolgáltatók aktuális adatai.
export const adatfeldolgozok: { nev: string; feladat: string; hol: string; web: string }[] = [
  {
    nev: "Neon (adatbázis-szolgáltató)",
    feladat: "a foglalások tárolása",
    hol: "a szerverek az EU-ban (Frankfurt) vannak; a cég amerikai",
    web: "https://neon.com/privacy-policy",
  },
  tarhely(),
  {
    nev: "Brevo (Sendinblue SAS, Franciaország)",
    feladat: "a visszaigazoló és értesítő e-mailek kiküldése",
    hol: "EU",
    web: "https://www.brevo.com/legal/privacypolicy/",
  },
  {
    nev: "KBOSS.hu Kft. – Számlázz.hu",
    feladat: "számla / nyugta kiállítása és megküldése (csak ha kérsz vagy ha kötelező)",
    hol: "Magyarország",
    web: "https://www.szamlazz.hu/adatvedelem/",
  },
];
