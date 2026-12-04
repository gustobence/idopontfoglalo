// E-mail küldése a Brevo nevű szolgáltatáson keresztül (https://www.brevo.com).
// A "server-only" miatt ez a fájl soha nem kerülhet a böngészőbe – így az API-kulcs is a szerveren marad.
//
// Beállítás a .env.local-ban:
//   BREVO_API_KULCS          – a Brevo API-kulcsa (SMTP & API → API Keys), titok!
//   EMAIL_FELADO             – a Brevóban megerősített feladó-cím
//   EMAIL_SZALON_ERTESITES   – ide megy az "új foglalás" értesítő; a vendég erre a címre válaszolhat
// Ha bármelyik hiányzik, NEM küldünk levelet (a foglalás ettől még működik).
import "server-only";
import { szalon } from "./salon";
import {
  szalonErtesites,
  szalonLemondasErtesites,
  vendegVisszaigazolas,
  vendegSzalonLemondta,
  vendegLemondasVisszaigazolas,
  vendegEmlekezteto,
  type Level,
  type LevelFoglalas,
  type LemondottFoglalas,
} from "./emailSablonok";
import { LEMONDAS_HATARIDO_ORA } from "./lemondoKod";

const kulcs = process.env.BREVO_API_KULCS;
const felado = process.env.EMAIL_FELADO;
const szalonCim = process.env.EMAIL_SZALON_ERTESITES;

export function emailBeallitva(): boolean {
  return Boolean(kulcs && felado && szalonCim);
}

// Az adatkezelési tájékoztató teljes címe a levelekbe (ha az OLDAL_URL be van állítva)
function adatkezelesLink(): string | null {
  const oldal = process.env.OLDAL_URL?.trim().replace(/\/+$/, "");
  return oldal ? `${oldal}/adatkezeles` : null;
}

async function kuldes(cimzett: string, level: Level, valaszcim: string): Promise<void> {
  const valasz = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": kulcs!, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: szalon.nev, email: felado },
      to: [{ email: cimzett }],
      replyTo: { email: valaszcim },
      subject: level.targy,
      textContent: level.szoveg,
      htmlContent: level.html,
    }),
    signal: AbortSignal.timeout(10_000), // ha a Brevo 10 mp alatt nem válaszol, feladjuk
  });
  if (!valasz.ok) {
    // Csak a Brevo hibakódját naplózzuk – a vendég adatait (név, e-mail) nem.
    const hiba = (await valasz.json().catch(() => ({}))) as { code?: string; message?: string };
    throw new Error(`Brevo ${valasz.status}: ${hiba.code ?? ""} ${hiba.message ?? ""}`.trim());
  }
}

// A foglalás után hívjuk. Soha nem dob hibát: ha a levél nem megy ki, azt csak naplózzuk,
// mert a foglalás ettől még érvényes (a szalon az adminban úgyis látja).
// lemondasLink: a vendég titkos lemondó linkje (null = a levélben nem lesz link)
export async function foglalasiLevelek(f: LevelFoglalas, lemondasLink: string | null): Promise<void> {
  if (!emailBeallitva()) {
    console.info("E-mail nincs beállítva (BREVO_API_KULCS / EMAIL_FELADO / EMAIL_SZALON_ERTESITES) – levél nem ment ki.");
    return;
  }
  const eredmenyek = await Promise.allSettled([
    // a szalon a válasz gombbal közvetlenül a vendégnek írhat
    kuldes(szalonCim!, szalonErtesites(f), f.email),
    // a vendég a válasz gombbal a szalonnak írhat
    kuldes(f.email, vendegVisszaigazolas(f, szalon, lemondasLink, LEMONDAS_HATARIDO_ORA, adatkezelesLink()), szalonCim!),
  ]);
  const nevek = ["szalon értesítő", "vendég visszaigazolás"];
  eredmenyek.forEach((e, i) => {
    if (e.status === "rejected") console.error(`E-mail (${nevek[i]}) küldése sikertelen:`, e.reason);
  });
}

// A vendég online lemondta a foglalását → értesítjük a szalont, és visszaigazoljuk a vendégnek.
// Ez sem dob hibát.
export async function lemondasErtesites(f: LemondottFoglalas & { email: string }): Promise<void> {
  if (!emailBeallitva()) return;
  const eredmenyek = await Promise.allSettled([
    kuldes(szalonCim!, szalonLemondasErtesites(f), f.email || szalonCim!),
    ...(f.email ? [kuldes(f.email, vendegLemondasVisszaigazolas(f, szalon), szalonCim!)] : []),
  ]);
  eredmenyek.forEach((e) => {
    if (e.status === "rejected") console.error("E-mail (lemondás) küldése sikertelen:", e.reason);
  });
}

// Az ADMIN mondta le a foglalást → a vendég (ha van e-mail-címe) értesítést kap. Nem dob hibát.
export async function vendegLemondasSzalonAltal(f: LemondottFoglalas & { email: string }): Promise<void> {
  if (!emailBeallitva() || !f.email) return;
  try {
    await kuldes(f.email, vendegSzalonLemondta(f, szalon), szalonCim!);
  } catch (hiba) {
    console.error("E-mail (lemondás a szalon részéről) küldése sikertelen:", hiba);
  }
}

// Emlékeztető a foglalás előtti napon (a napi karbantartás küldi). true = kiment.
export async function emlekeztetoKuldese(f: {
  datum: string;
  kezdes: string;
  vege: string;
  szolgaltatasNev: string;
  nev: string;
  email: string;
}): Promise<boolean> {
  if (!emailBeallitva() || !f.email) return false;
  try {
    await kuldes(f.email, vendegEmlekezteto(f, szalon), szalonCim!);
    return true;
  } catch (hiba) {
    console.error("E-mail (emlékeztető) küldése sikertelen:", hiba);
    return false;
  }
}

// Csak a vendégnek szóló visszaigazolás (az adminban felvitt foglalásnál: a szalon maga vitte fel,
// neki nem kell értesítő). Ez sem dob hibát.
export async function vendegVisszaigazolasKuldese(f: LevelFoglalas, lemondasLink: string | null): Promise<void> {
  if (!emailBeallitva() || !f.email) return;
  try {
    await kuldes(f.email, vendegVisszaigazolas(f, szalon, lemondasLink, LEMONDAS_HATARIDO_ORA, adatkezelesLink()), szalonCim!);
  } catch (hiba) {
    console.error("E-mail (vendég visszaigazolás, admin foglalás) küldése sikertelen:", hiba);
  }
}
