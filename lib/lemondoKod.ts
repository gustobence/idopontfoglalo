// A vendég lemondó linkjében lévő titkos kód.
// - A kód 32 véletlen bájt (256 bit) → kitalálhatatlan, próbálgatással sem lehet eltalálni.
// - Az adatbázisba csak a kód LENYOMATA (SHA-256) kerül, ugyanúgy, ahogy jelszót sem tárolunk nyíltan.
// - Ez a fájl nem ér el adatbázist, ezért automatikusan tesztelhető.
import { createHash, randomBytes } from "node:crypto";

// A határidő a lemondasSzabaly.ts-ben van (a böngésző is használja); innen is elérhető
export { LEMONDAS_HATARIDO_ORA } from "./lemondasSzabaly.ts";

// "base64url": csak betűk, számok, "-" és "_" → biztonságosan mehet linkbe
export function ujLemondoKod(): { kod: string; hash: string } {
  const kod = randomBytes(32).toString("base64url");
  return { kod, hash: kodLenyomat(kod) };
}

export function kodLenyomat(kod: string): string {
  return createHash("sha256").update(kod).digest("hex");
}

// A linkből érkező kód formailag helyes-e (32 bájt base64url-ben pontosan 43 karakter)
export function kodFormaHelyes(kod: unknown): kod is string {
  return typeof kod === "string" && /^[A-Za-z0-9_-]{43}$/.test(kod);
}

// A lemondó link. Az oldal címét a .env.local-ból vesszük (OLDAL_URL), NEM a kérés fejlécéből,
// mert azt a kérés küldője meghamisíthatná – és akkor a levélben egy idegen oldalra mutatna a link.
export function lemondasLink(oldalUrl: string | undefined, kod: string): string | null {
  if (!oldalUrl) return null;
  return `${oldalUrl.replace(/\/+$/, "")}/lemondas/${kod}`;
}
