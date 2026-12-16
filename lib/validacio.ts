// A vendég által megadott adatok ellenőrzése.
// Ugyanaz a gondolat, mint a Secure Lead Intake Code node-jában: minden mezőt külön ellenőrzünk,
// és a hibákat összegyűjtjük. A böngészőben is lefut (azonnali visszajelzés), és a szerveren is
// – mert a böngészős ellenőrzést meg lehet kerülni.
//
// FONTOS: a szabályok itt legalább olyan szigorúak, mint az adatbázisé (db/schema.sql), különben
// a vendég egy érthetetlen "váratlan hiba" üzenetet kapna. A hosszt ezért KARAKTERBEN számoljuk
// ([...szoveg].length), ahogy a Postgres is – nem a JavaScript .length-ével (egy emoji ott 2).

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

// Láthatatlan vezérlőkarakterek (pl. \u0000). Semmi keresnivalójuk egy névben, és a
// Számlázz.hu-nak küldött XML-t is elrontanák. A sortörés és a tabulátor a megjegyzésben maradhat.
const VEZERLO = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const VEZERLO_SORTORESSEL = /[\u0000-\u001F\u007F]/g;

function hossz(szoveg: string): number {
  return [...szoveg].length;
}

// Egysoros mező: vezérlőkarakterek (sortörés is) → szóköz, a többszörös szóköz egy szóköz lesz
function egysoros(szoveg: string): string {
  return szoveg.replace(VEZERLO_SORTORESSEL, " ").replace(/\s+/g, " ").trim();
}

// A telefonszám egységes alakja: csak + és számjegyek ("06-30/123 4567" → "06301234567").
// Így mentjük el – a hossza biztosan belefér az adatbázis korlátjába (9–20 karakter).
export function telefonNormalizalas(telefon: string): string {
  return telefon.replace(/[\s\-()/.]/g, "");
}

// Olvasható alak a megjelenítéshez: "+36301234567" / "06301234567" → "+36 30 123 4567"
export function formazTelefon(telefon: string): string {
  const t = telefonNormalizalas(telefon);
  const m = /^(?:\+36|06)(1)(\d{3})(\d{4})$/.exec(t) ?? /^(?:\+36|06)(\d{2})(\d{3})(\d{4})$/.exec(t);
  return m ? `+36 ${m[1]} ${m[2]} ${m[3]}` : telefon;
}

// A beírt adatok "kitakarítása": felesleges szóközök, láthatatlan karakterek, egységes telefonszám.
// A szerver mindig ezt a kitakarított változatot menti el.
export function adatokTisztitasa<T extends Pick<FoglalasiAdatok, "nev" | "telefon" | "email" | "megjegyzes">>(
  adatok: T
): T {
  return {
    ...adatok,
    nev: egysoros(adatok.nev),
    telefon: telefonNormalizalas(egysoros(adatok.telefon)),
    email: egysoros(adatok.email),
    megjegyzes: adatok.megjegyzes.replace(VEZERLO, "").trim(),
  };
}

// Név: betűk (ékezetesek is), szóköz, kötőjel, aposztróf; pont csak szó végén ("Dr. Kiss Éva").
// Így a névbe nem írható webcím ("pelda.hu", "http://…") – a név a vendégnek küldött levélben is
// megjelenik, és ezt valaki kéretlen levelek küldésére használhatná.
const NEV = /^[\p{L}\p{M}'’-]+\.?(?:\s[\p{L}\p{M}'’-]+\.?)*$/u;

export function ellenorizAdatok(bemenet: FoglalasiAdatok): Hibak {
  const hibak: Hibak = {};
  const adatok = adatokTisztitasa(bemenet);

  if (hossz(adatok.nev) < 2 || hossz(adatok.nev) > 100) {
    hibak.nev = "Kérlek, add meg a neved (2–100 karakter).";
  } else if (!NEV.test(adatok.nev)) {
    hibak.nev = "A névben csak betű, szóköz, kötőjel és pont lehet.";
  }

  // A telefonszámból kivesszük a szóközöket, kötőjeleket, zárójeleket, perjeleket,
  // így a "+36 30 123 4567" és a "06-30/123-4567" is elfogadható.
  if (!/^\+?\d{9,15}$/.test(adatok.telefon)) {
    hibak.telefon = "Kérlek, adj meg egy érvényes telefonszámot.";
  }

  if (hossz(adatok.email) > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adatok.email)) {
    hibak.email = "Kérlek, adj meg egy érvényes e-mail-címet.";
  }

  if (hossz(adatok.megjegyzes) > 500) {
    hibak.megjegyzes = "A megjegyzés legfeljebb 500 karakter lehet.";
  }

  if (bemenet.szamlatKer) {
    if (!/^\d{4}$/.test(bemenet.szamlaIrsz.trim())) {
      hibak.szamlaIrsz = "4 számjegyű irányítószám.";
    }
    const telepules = egysoros(bemenet.szamlaTelepules);
    if (hossz(telepules) < 2 || hossz(telepules) > 60) {
      hibak.szamlaTelepules = "Kérlek, add meg a települést.";
    }
    const cim = egysoros(bemenet.szamlaCim);
    if (hossz(cim) < 3 || hossz(cim) > 150) {
      hibak.szamlaCim = "Kérlek, add meg az utcát és a házszámot.";
    }
  }

  if (!bemenet.hozzajarulas) {
    hibak.hozzajarulas = "A foglaláshoz jelöld be, hogy elfogadod az ÁSZF-et és elolvastad az adatkezelési tájékoztatót.";
  }

  return hibak;
}

// A számlázási cím kitakarított alakja (mentéshez)
export function szamlaCimTisztitasa(a: Pick<FoglalasiAdatok, "szamlaIrsz" | "szamlaTelepules" | "szamlaCim">) {
  return { irsz: a.szamlaIrsz.trim(), telepules: egysoros(a.szamlaTelepules), cim: egysoros(a.szamlaCim) };
}

// Az ADMINBAN felvitt (telefonos, Messenger-es) foglalás ellenőrzése: ugyanazok a szabályok,
// de az e-mail-cím nem kötelező (ha meg van adva, érvényesnek kell lennie),
// és adatkezelési pipa sincs (a tájékoztatást a szalon szóban adja meg, illetve a visszaigazoló
// levélben link mutat rá). Számlát itt nem kérünk (az ilyen foglaláshoz nyugta állítható ki).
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

// Valódi naptári nap-e? A "2026-02-30"-at és a "2026-13-01"-et egy egyszerű minta átengedné.
export function letezoDatum(d: unknown): d is string {
  return (
    typeof d === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) &&
    new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d
  );
}

// Valódi időpont-e ("09:30")?
export function letezoIdo(i: unknown): i is string {
  return typeof i === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(i);
}
