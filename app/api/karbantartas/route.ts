// Napi karbantartás: GET /api/karbantartas
// Naponta egyszer kell meghívni (pl. reggel 9-kor) egy időzítővel:
//  - Vercel Cron, Netlify Scheduled Function, vagy egy ingyenes külső szolgáltatás (pl. cron-job.org).
// Mit csinál?
//  1. A megőrzési időn túli foglalások személyes adatainak törlése (az adatkezelési tájékoztató ígérete)
//  2. Az 1 napnál régebbi IP-címek törlése (belépési / foglalási próbálkozások)
//  3. Emlékeztető e-mail a HOLNAPI vendégeknek (akiknek van e-mail-címe)
//
// Védelem: csak az hívhatja meg, aki ismeri a CRON_SECRET titkot (a .env.local-ban / a tárhelyen).
// A kérésben így kell elküldeni:  Authorization: Bearer <CRON_SECRET>
// (A Vercel Cron ezt magától így küldi; külső szolgáltatásnál egy fejlécet kell beállítani.)
import { timingSafeEqual, createHash } from "node:crypto";
import {
  vanAdatbazis,
  regiFoglalasokAnonimizalasa,
  regiProbakTorlese,
  holnapiEmlekeztetok,
  emlekeztetoKuldveJeloles,
} from "@/lib/adatbazis";
import { FOGLALAS_MEGORZES_NAP } from "@/lib/adatkezeles";
import { emlekeztetoKuldese, emailBeallitva } from "@/lib/email";
import { hibaNaplo } from "@/lib/naplo";

// Két szöveg összehasonlítása állandó idő alatt (így a válaszidőből nem lehet kitalálni a titkot)
function egyezik(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export async function GET(request: Request) {
  const titok = process.env.CRON_SECRET;
  if (!titok || titok.length < 32) {
    return Response.json({ ok: false, hiba: "A CRON_SECRET nincs beállítva (legalább 32 karakter)." }, { status: 503 });
  }
  const fejlec = request.headers.get("authorization") ?? "";
  if (!egyezik(fejlec, `Bearer ${titok}`)) {
    return Response.json({ ok: false, hiba: "Nincs jogosultság." }, { status: 401 });
  }
  if (!vanAdatbazis) {
    return Response.json({ ok: false, hiba: "Nincs adatbázis beállítva." }, { status: 503 });
  }

  const eredmeny = { anonimizalt: 0, toroltIp: 0, emlekezteto: 0, hibak: [] as string[] };

  try {
    eredmeny.anonimizalt = await regiFoglalasokAnonimizalasa(FOGLALAS_MEGORZES_NAP);
  } catch (hiba) {
    hibaNaplo("Karbantartás: anonimizálás sikertelen", hiba);
    eredmeny.hibak.push("anonimizálás");
  }

  try {
    eredmeny.toroltIp = await regiProbakTorlese();
  } catch (hiba) {
    hibaNaplo("Karbantartás: IP-címek törlése sikertelen", hiba);
    eredmeny.hibak.push("IP-törlés");
  }

  if (emailBeallitva()) {
    try {
      for (const f of await holnapiEmlekeztetok()) {
        if (await emlekeztetoKuldese(f)) {
          await emlekeztetoKuldveJeloles(f.id);
          eredmeny.emlekezteto++;
        }
      }
    } catch (hiba) {
      hibaNaplo("Karbantartás: emlékeztetők küldése sikertelen", hiba);
      eredmeny.hibak.push("emlékeztetők");
    }
  }

  return Response.json({ ok: eredmeny.hibak.length === 0, ...eredmeny });
}
