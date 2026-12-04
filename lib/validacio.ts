// A vendég által megadott adatok ellenőrzése.
// Ugyanaz a gondolat, mint a Secure Lead Intake Code node-jában: minden mezőt külön ellenőrzünk,
// és a hibákat összegyűjtjük. Most a böngészőben használjuk (azonnali visszajelzés),
// később a szerveren is lefuttatjuk – mert a böngészős ellenőrzést meg lehet kerülni.

export type FoglalasiAdatok = {
  nev: string;
  telefon: string;
  email: string;
  megjegyzes: string;
  hozzajarulas: boolean;
  // "Számlát kérek" – a cím csak ekkor kell (és csak ekkor mentjük el)
  szamlatKer: boolean;
  szamlaIrsz: string;
  szamlaTelepules: string;
  szamlaCim: string;
};

// Mezőnként egy hibaüzenet. A "Partial" azt jelenti: nem minden mezőhöz kell, hogy legyen.
export type Hibak = Partial<Record<keyof FoglalasiAdatok, string>>;

export function ellenorizAdatok(adatok: FoglalasiAdatok): Hibak {
  const hibak: Hibak = {};

  const nev = adatok.nev.trim();
  if (nev.length < 2 || nev.length > 100) {
    hibak.nev = "Kérlek, add meg a neved (2–100 karakter).";
  }

  // A telefonszámból kivesszük a szóközöket, kötőjeleket, zárójeleket, perjeleket,
  // így a "+36 30 123 4567" és a "06-30/123-4567" is elfogadható.
  const telefon = adatok.telefon.replace(/[\s\-()/]/g, "");
  if (!/^\+?\d{9,15}$/.test(telefon)) {
    hibak.telefon = "Kérlek, adj meg egy érvényes telefonszámot.";
  }

  const email = adatok.email.trim();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    hibak.email = "Kérlek, adj meg egy érvényes e-mail-címet.";
  }

  if (adatok.megjegyzes.trim().length > 500) {
    hibak.megjegyzes = "A megjegyzés legfeljebb 500 karakter lehet.";
  }

  if (adatok.szamlatKer) {
    if (!/^\d{4}$/.test(adatok.szamlaIrsz.trim())) {
      hibak.szamlaIrsz = "4 számjegyű irányítószám.";
    }
    const telepules = adatok.szamlaTelepules.trim();
    if (telepules.length < 2 || telepules.length > 60) {
      hibak.szamlaTelepules = "Kérlek, add meg a települést.";
    }
    const cim = adatok.szamlaCim.trim();
    if (cim.length < 3 || cim.length > 150) {
      hibak.szamlaCim = "Kérlek, add meg az utcát és a házszámot.";
    }
  }

  if (!adatok.hozzajarulas) {
    hibak.hozzajarulas = "A foglaláshoz el kell fogadnod az adatkezelési tájékoztatót.";
  }

  return hibak;
}

// Az ADMINBAN felvitt (telefonos, Messenger-es) foglalás ellenőrzése: ugyanazok a szabályok,
// de az e-mail-cím nem kötelező (ha meg van adva, érvényesnek kell lennie),
// és adatkezelési pipa sincs (azt a szalon szóban / a visszaigazoló levélben intézi).
// Számlát itt nem kérünk (az ilyen foglaláshoz nyugta állítható ki).
export function ellenorizAdminAdatok(
  adatok: Pick<FoglalasiAdatok, "nev" | "telefon" | "email" | "megjegyzes">
): Hibak {
  const hibak = ellenorizAdatok({
    ...adatok,
    hozzajarulas: true,
    szamlatKer: false,
    szamlaIrsz: "",
    szamlaTelepules: "",
    szamlaCim: "",
  });
  if (adatok.email.trim() === "") delete hibak.email;
  return hibak;
}
