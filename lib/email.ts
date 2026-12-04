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
import { szalonErtesites, vendegVisszaigazolas, type Level, type LevelFoglalas } from "./emailSablonok";

const kulcs = process.env.BREVO_API_KULCS;
const felado = process.env.EMAIL_FELADO;
const szalonCim = process.env.EMAIL_SZALON_ERTESITES;

export function emailBeallitva(): boolean {
  return Boolean(kulcs && felado && szalonCim);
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
export async function foglalasiLevelek(f: LevelFoglalas): Promise<void> {
  if (!emailBeallitva()) {
    console.info("E-mail nincs beállítva (BREVO_API_KULCS / EMAIL_FELADO / EMAIL_SZALON_ERTESITES) – levél nem ment ki.");
    return;
  }
  const eredmenyek = await Promise.allSettled([
    // a szalon a válasz gombbal közvetlenül a vendégnek írhat
    kuldes(szalonCim!, szalonErtesites(f), f.email),
    // a vendég a válasz gombbal a szalonnak írhat
    kuldes(f.email, vendegVisszaigazolas(f, szalon), szalonCim!),
  ]);
  const nevek = ["szalon értesítő", "vendég visszaigazolás"];
  eredmenyek.forEach((e, i) => {
    if (e.status === "rejected") console.error(`E-mail (${nevek[i]}) küldése sikertelen:`, e.reason);
  });
}
