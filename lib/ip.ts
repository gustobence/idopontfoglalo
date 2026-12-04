// A látogató IP-címe – a belépési és a foglalási próbálkozások korlátozásához.
// FONTOS: hogy melyik fejlécben van a VALÓDI cím, az a tárhelytől függ. Csak olyan fejlécben
// bízhatunk, amelyet a tárhely maga ír felül (különben a támadó minden kérésben más címet
// "hazudhatna", és így megkerülné a korlátot).
//  - Vercel:   x-vercel-forwarded-for (automatikusan felismerjük)
//  - Netlify:  x-nf-client-connection-ip → állítsd be: IP_FEJLEC=x-nf-client-connection-ip
//  - más tárhely: nézd meg a dokumentációjában, és add meg az IP_FEJLEC-ben
// Ha egyik sincs, az x-forwarded-for ELSŐ eleme (a saját gépen, npm run dev alatt ez is jó).
import "server-only";
import { headers } from "next/headers";

export async function latogatoIp(): Promise<string> {
  const fejlecek = await headers();
  const megbizhato = process.env.IP_FEJLEC?.trim() || (process.env.VERCEL ? "x-vercel-forwarded-for" : "");
  const ertek = (megbizhato && fejlecek.get(megbizhato)) || fejlecek.get("x-forwarded-for") || "";
  return ertek.split(",")[0].trim().slice(0, 100) || "ismeretlen";
}
