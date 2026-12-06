// Az adatbázis-kapcsolat és a foglalásokkal kapcsolatos SQL-műveletek.
// A "server-only" sor gondoskodik róla, hogy ez a fájl SOHA ne kerülhessen a böngészőbe:
// ha egy Client Component véletlenül importálná, a build hibával leáll.
// Így az adatbázis jelszava (DATABASE_URL) biztosan a szerveren marad.
import "server-only";
import postgres, { PostgresError } from "postgres";
import type { Foglalas } from "./idopontok";

// A kapcsolódási adat a .env.local fájlból jön (ez nincs a Gitben!).
// Ha nincs beállítva, az alkalmazás tesztüzemben fut: tesztfoglalásokkal, mentés nélkül.
const kapcsolat = process.env.DATABASE_URL;

// Fejlesztés közben a Next.js minden mentéskor újratölti a fájlokat. Hogy ne nyisson
// minden alkalommal új kapcsolatot, a meglévőt a globalThis-en tároljuk.
const globalis = globalThis as unknown as { sql?: postgres.Sql };
const sql = kapcsolat ? (globalis.sql ??= postgres(kapcsolat, { max: 3, idle_timeout: 20 })) : null;

export const vanAdatbazis = sql !== null;

// A következő időszak aktív foglalásai – CSAK az időpontok, személyes adat nélkül,
// mert ez a lista a böngészőbe is eljut (a szabad időpontok kiszámításához).
export async function foglaltIdopontok(napokElore: number): Promise<Foglalas[]> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");

  const sorok = await sql<{ datum: string; kezdes: string; idotartam_perc: number }[]>`
    SELECT
      to_char(lower(idoszak) AT TIME ZONE 'Europe/Budapest', 'YYYY-MM-DD') AS datum,
      to_char(lower(idoszak) AT TIME ZONE 'Europe/Budapest', 'HH24:MI')    AS kezdes,
      (extract(epoch FROM upper(idoszak) - lower(idoszak)) / 60)::int        AS idotartam_perc
    FROM foglalasok
    WHERE statusz = 'aktiv'
      AND upper(idoszak) > now()
      AND lower(idoszak) < now() + make_interval(days => ${napokElore + 1}::int)
    ORDER BY lower(idoszak)
  `;

  return sorok.map((s) => ({ datum: s.datum, kezdes: s.kezdes, idotartamPerc: s.idotartam_perc }));
}

// --- Admin: a foglalások teljes adataival (csak bejelentkezett adminnak!) ---

export type AdminFoglalas = {
  id: number;
  datum: string; // "2026-11-16"
  kezdes: string; // "14:00"
  vege: string; // "14:45"
  szolgaltatasNev: string;
  arFt: number;
  nev: string;
  telefon: string;
  email: string;
  megjegyzes: string;
  statusz: "aktiv" | "lemondva";
  elkezdodott: boolean; // a kezdési időpont már elmúlt → bizonylat kiállítható
  szamlatKer: boolean;
  bizonylat: AdminBizonylat | null;
};

export type BizonylatTipus = "szamla" | "nyugta" | "kezi_nyugta" | "kezi_szamla";
export type KeziBizonylatTipus = "kezi_nyugta" | "kezi_szamla";
// 'bizonytalan': a Számlázz.hu-hívás nem ért rendesen véget (vagy a Számlázz.hu szerint már van ilyen
// bizonylat) – NEM tudjuk, elkészült-e. Amíg az admin meg nem nézi a Számlázz.hu-ban, se új kiállítás,
// se kézi nyugta nem indítható (különben két bizonylat lehetne egy foglaláshoz).
export type BizonylatStatusz = "folyamatban" | "kesz" | "hiba" | "bizonytalan";

export type AdminBizonylat = {
  tipus: BizonylatTipus;
  statusz: BizonylatStatusz;
  bizonylatszam: string | null;
  uzenet: string | null;
  beragadt: boolean; // 'folyamatban', de már 5 percnél régebben → valószínűleg megszakadt
};

// "kozelgo": a mai naptól előre (legkorábbi elöl)
// "korabbi": a mai nap előtti 60 nap (legutóbbi elöl)
export async function adminFoglalasok(nezet: "kozelgo" | "korabbi"): Promise<AdminFoglalas[]> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");

  // A mai nap kezdete budapesti idő szerint
  const maKezdete = sql`(date_trunc('day', now() AT TIME ZONE 'Europe/Budapest') AT TIME ZONE 'Europe/Budapest')`;
  const szures =
    nezet === "kozelgo"
      ? sql`lower(f.idoszak) >= ${maKezdete}`
      : sql`lower(f.idoszak) < ${maKezdete} AND lower(f.idoszak) >= ${maKezdete} - interval '60 days'`;
  const rendezes =
    nezet === "kozelgo" ? sql`ORDER BY lower(f.idoszak) ASC` : sql`ORDER BY lower(f.idoszak) DESC`;

  const sorok = await sql<
    {
      id: string;
      datum: string;
      kezdes: string;
      vege: string;
      szolgaltatas_nev: string;
      ar_ft: number;
      nev: string;
      telefon: string;
      email: string;
      megjegyzes: string;
      statusz: "aktiv" | "lemondva";
      elkezdodott: boolean;
      szamlat_ker: boolean;
      b_tipus: BizonylatTipus | null;
      b_statusz: BizonylatStatusz | null;
      b_szam: string | null;
      b_uzenet: string | null;
      b_beragadt: boolean | null;
    }[]
  >`
    SELECT f.id,
           to_char(lower(f.idoszak) AT TIME ZONE 'Europe/Budapest', 'YYYY-MM-DD') AS datum,
           to_char(lower(f.idoszak) AT TIME ZONE 'Europe/Budapest', 'HH24:MI')    AS kezdes,
           to_char(upper(f.idoszak) AT TIME ZONE 'Europe/Budapest', 'HH24:MI')    AS vege,
           f.szolgaltatas_nev, f.ar_ft, f.nev, f.telefon, f.email, f.megjegyzes, f.statusz,
           lower(f.idoszak) <= now() AS elkezdodott,
           f.szamlat_ker,
           b.tipus AS b_tipus, b.statusz AS b_statusz, b.bizonylatszam AS b_szam, b.uzenet AS b_uzenet,
           (b.statusz = 'folyamatban' AND b.frissitve < now() - interval '5 minutes') AS b_beragadt
    FROM foglalasok f
    -- LEFT JOIN: a bizonylat adatait is hozzáolvassuk. Ha még nincs bizonylat, ezek a mezők NULL-ok.
    LEFT JOIN bizonylatok b ON b.foglalas_id = f.id
    WHERE f.szolgaltatas_id <> 'proba' AND ${szures}
    ${rendezes}
    LIMIT 500
  `;

  return sorok.map((s) => ({
    id: Number(s.id),
    datum: s.datum,
    kezdes: s.kezdes,
    vege: s.vege,
    szolgaltatasNev: s.szolgaltatas_nev,
    arFt: s.ar_ft,
    nev: s.nev,
    telefon: s.telefon,
    email: s.email,
    megjegyzes: s.megjegyzes,
    statusz: s.statusz,
    elkezdodott: s.elkezdodott,
    szamlatKer: s.szamlat_ker,
    bizonylat:
      s.b_tipus && s.b_statusz
        ? {
            tipus: s.b_tipus,
            statusz: s.b_statusz,
            bizonylatszam: s.b_szam,
            uzenet: s.b_uzenet,
            beragadt: s.b_beragadt === true,
          }
        : null,
  }));
}

// --- Rate limiting: a belépési próbálkozások "közös füzete" ---
// Vercelen a szerver több példányban fut, és bármikor újraindulhat, ezért a próbálkozásokat
// nem a memóriában, hanem az adatbázisban számoljuk – ezt minden példány látja.
// Visszatérési érték: ennyi próbálkozás volt erről az IP-címről az elmúlt `percenBelul` percben
// (a mostanit is beleszámolva).
export async function belepesiProbaRogzitese(ip: string, percenBelul: number): Promise<number> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");

  // Az IP-cím személyes adat: csak addig tartjuk meg, amíg kell (1 nap), utána töröljük.
  await sql`DELETE FROM belepesi_probak WHERE idopont < now() - interval '1 day'`;

  // SORREND: előbb BEÍRJUK, csak utána SZÁMOLUNK. Ha fordítva lenne, az egyszerre érkező
  // kérések mind "0 próbálkozást" látnának, és mind átjutnának (versenyhelyzet).
  await sql`INSERT INTO belepesi_probak (ip) VALUES (${ip})`;

  const [{ darab }] = await sql<{ darab: number }[]>`
    SELECT count(*)::int AS darab
    FROM belepesi_probak
    WHERE ip = ${ip} AND idopont > now() - make_interval(mins => ${percenBelul}::int)
  `;
  return darab;
}

// --- Rate limiting a NYILVÁNOS foglaláshoz ---
// Ugyanaz a "közös füzet" elv, mint a belépésnél: egy IP-címről óránként csak néhány foglalás
// mehet be. Így egy program nem tudja pillanatok alatt "betelíteni" a naptárt, és a szalon
// nevében sem tud tömegesen leveleket küldetni.
export async function foglalasiProbaRogzitese(ip: string, percenBelul: number): Promise<number> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  await sql`INSERT INTO foglalasi_probak (ip) VALUES (${ip})`;
  const [{ darab }] = await sql<{ darab: number }[]>`
    SELECT count(*)::int AS darab
    FROM foglalasi_probak
    WHERE ip = ${ip} AND idopont > now() - make_interval(mins => ${percenBelul}::int)
  `;
  return darab;
}

// Hány AKTÍV, még előttünk álló foglalása van ennek a vendégnek (telefonszám VAGY e-mail alapján)?
// Egy vendégnek egyszerre legfeljebb néhány nyitott foglalása lehet online.
// A régebbi foglalásoknál a telefonszám még szóközökkel lehet mentve, ezért itt is "kitakarítjuk".
export async function vendegAktivFoglalasai(telefon: string, email: string): Promise<number> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  const [{ darab }] = await sql<{ darab: number }[]>`
    SELECT count(*)::int AS darab
    FROM foglalasok
    WHERE statusz = 'aktiv' AND upper(idoszak) > now()
      AND (regexp_replace(telefon, '[^0-9+]', '', 'g') = ${telefon}
           OR (${email} <> '' AND lower(email) = lower(${email})))
  `;
  return darab;
}

// Napi karbantartás: a személyes adatnak számító IP-címek törlése 1 nap után
// (a belépési és a foglalási próbálkozások "füzetéből" is). Visszaadja, hány sor törlődött.
export async function regiProbakTorlese(): Promise<number> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  const a = await sql`DELETE FROM belepesi_probak WHERE idopont < now() - interval '1 day' RETURNING id`;
  const b = await sql`DELETE FROM foglalasi_probak WHERE idopont < now() - interval '1 day' RETURNING id`;
  return a.length + b.length;
}

// Emlékeztető levélhez: a HOLNAPI aktív foglalások, amelyeknek van e-mail-címe és még nem kaptak
// emlékeztetőt. Az "emlekezteto_kuldve" jelölés miatt a napi futás akkor sem küld kétszer,
// ha valamiért naponta többször fut le.
export type EmlekeztetoFoglalas = {
  id: number;
  datum: string;
  kezdes: string;
  vege: string;
  szolgaltatasNev: string;
  nev: string;
  email: string;
};

export async function holnapiEmlekeztetok(): Promise<EmlekeztetoFoglalas[]> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  const holnap = sql`(date_trunc('day', now() AT TIME ZONE 'Europe/Budapest') + interval '1 day')`;
  const sorok = await sql<
    { id: string; datum: string; kezdes: string; vege: string; szolgaltatas_nev: string; nev: string; email: string }[]
  >`
    SELECT id,
           to_char(lower(idoszak) AT TIME ZONE 'Europe/Budapest', 'YYYY-MM-DD') AS datum,
           to_char(lower(idoszak) AT TIME ZONE 'Europe/Budapest', 'HH24:MI')    AS kezdes,
           to_char(upper(idoszak) AT TIME ZONE 'Europe/Budapest', 'HH24:MI')    AS vege,
           szolgaltatas_nev, nev, email
    FROM foglalasok
    WHERE statusz = 'aktiv' AND email <> '' AND NOT emlekezteto_kuldve AND szolgaltatas_id <> 'proba'
      AND lower(idoszak) >= ${holnap} AT TIME ZONE 'Europe/Budapest'
      AND lower(idoszak) <  (${holnap} + interval '1 day') AT TIME ZONE 'Europe/Budapest'
    ORDER BY lower(idoszak)
    LIMIT 100
  `;
  return sorok.map((s) => ({
    id: Number(s.id),
    datum: s.datum,
    kezdes: s.kezdes,
    vege: s.vege,
    szolgaltatasNev: s.szolgaltatas_nev,
    nev: s.nev,
    email: s.email,
  }));
}

export async function emlekeztetoKuldveJeloles(id: number): Promise<void> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  await sql`UPDATE foglalasok SET emlekezteto_kuldve = true WHERE id = ${id}`;
}

// Lemondás (az admin részéről): nem töröljük a sort, csak "lemondva" állapotba tesszük.
// Az átfedés-tiltás csak az aktív foglalásokra vonatkozik, így az időpont azonnal újra foglalható.
// Visszatérési érték: a lemondott foglalás adatai (a vendég értesítéséhez), vagy null, ha nem sikerült.
export type AdminLemondott = {
  datum: string;
  kezdes: string;
  vege: string;
  szolgaltatasNev: string;
  nev: string;
  telefon: string;
  email: string;
};

export async function foglalasLemondasa(id: number): Promise<AdminLemondott | null> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  const [s] = await sql<
    { datum: string; kezdes: string; vege: string; szolgaltatas_nev: string; nev: string; telefon: string; email: string }[]
  >`
    UPDATE foglalasok SET statusz = 'lemondva'
    WHERE id = ${id} AND statusz = 'aktiv'
      -- amiről már van (vagy épp készül) számla/nyugta, azt nem lehet lemondani
      AND NOT EXISTS (SELECT 1 FROM bizonylatok b WHERE b.foglalas_id = ${id} AND b.statusz <> 'hiba')
    RETURNING to_char(lower(idoszak) AT TIME ZONE 'Europe/Budapest', 'YYYY-MM-DD') AS datum,
              to_char(lower(idoszak) AT TIME ZONE 'Europe/Budapest', 'HH24:MI')    AS kezdes,
              to_char(upper(idoszak) AT TIME ZONE 'Europe/Budapest', 'HH24:MI')    AS vege,
              szolgaltatas_nev, nev, telefon, email
  `;
  return s
    ? {
        datum: s.datum,
        kezdes: s.kezdes,
        vege: s.vege,
        szolgaltatasNev: s.szolgaltatas_nev,
        nev: s.nev,
        telefon: s.telefon,
        email: s.email,
      }
    : null;
}

export type UjFoglalas = {
  szolgaltatasId: string;
  szolgaltatasNev: string;
  arFt: number;
  datum: string; // "2026-11-16"
  kezdes: string; // "15:00"
  idotartamPerc: number;
  nev: string;
  telefon: string;
  email: string;
  megjegyzes: string;
  lemondoKodHash: string | null; // a vendég lemondó kódjának lenyomata (lib/lemondoKod.ts)
  // "Számlát kérek": ha null, a vendég nem kért számlát (és a címét sem tároljuk)
  szamlaCim: SzamlaCim | null;
};

export type SzamlaCim = { irsz: string; telepules: string; cim: string };

// Új foglalás mentése. Visszatérési érték:
//  - { eredmeny: "ok", id }  → elmentve
//  - { eredmeny: "utkozes" } → közben valaki lefoglalta (az adatbázis átfedés-tiltása szólt)
export async function foglalasMentese(
  f: UjFoglalas
): Promise<{ eredmeny: "ok"; id: number } | { eredmeny: "utkozes" }> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");

  try {
    // Minden ${...} érték PARAMÉTERKÉNT megy az adatbázisnak, nem szövegként beillesztve,
    // így SQL-befecskendezés (SQL injection) nem lehetséges. Ugyanaz az elv, mint az n8n-ben.
    // A dátum + idő budapesti helyi időként értendő (AT TIME ZONE 'Europe/Budapest').
    const [sor] = await sql<{ id: number }[]>`
      INSERT INTO foglalasok
        (szolgaltatas_id, szolgaltatas_nev, ar_ft, idoszak, nev, telefon, email, megjegyzes, lemondo_kod_hash,
         szamlat_ker, szamla_irsz, szamla_telepules, szamla_cim)
      VALUES (
        ${f.szolgaltatasId}, ${f.szolgaltatasNev}, ${f.arFt}::int,
        tstzrange(
          (${f.datum}::date + ${f.kezdes}::time) AT TIME ZONE 'Europe/Budapest',
          (${f.datum}::date + ${f.kezdes}::time + make_interval(mins => ${f.idotartamPerc}::int))
            AT TIME ZONE 'Europe/Budapest',
          '[)'
        ),
        ${f.nev}, ${f.telefon}, ${f.email}, ${f.megjegyzes}, ${f.lemondoKodHash},
        ${f.szamlaCim !== null}, ${f.szamlaCim?.irsz ?? null}, ${f.szamlaCim?.telepules ?? null},
        ${f.szamlaCim?.cim ?? null}
      )
      RETURNING id
    `;
    return { eredmeny: "ok", id: Number(sor.id) };
  } catch (hiba) {
    // 23P01 = "exclusion_violation": az átfedés-tiltás megakadályozta a mentést
    if (hiba instanceof PostgresError && hiba.code === "23P01") {
      return { eredmeny: "utkozes" };
    }
    throw hiba; // minden más hiba valódi probléma – ne nyeljük le
  }
}

// --- Vendég általi lemondás (a levélben kapott titkos linkkel) ---
// A foglalást a kód LENYOMATA alapján keressük meg (lib/lemondoKod.ts).

export type VendegFoglalas = {
  datum: string; // "2026-12-10"
  kezdes: string; // "14:00"
  vege: string; // "15:30"
  szolgaltatasNev: string;
  nev: string;
  telefon: string;
  email: string; // a lemondás visszaigazolásához (üres, ha nincs)
  statusz: "aktiv" | "lemondva";
  lemondhato: boolean; // aktív ÉS a kezdésig még több mint `hataridoOra` óra van
};

const vendegFoglalasMezok = (hataridoOra: number) => sql!`
  to_char(lower(idoszak) AT TIME ZONE 'Europe/Budapest', 'YYYY-MM-DD') AS datum,
  to_char(lower(idoszak) AT TIME ZONE 'Europe/Budapest', 'HH24:MI')    AS kezdes,
  to_char(upper(idoszak) AT TIME ZONE 'Europe/Budapest', 'HH24:MI')    AS vege,
  szolgaltatas_nev, nev, telefon, email, statusz,
  (statusz = 'aktiv' AND lower(idoszak) > now() + make_interval(hours => ${hataridoOra}::int)) AS lemondhato
`;

type VendegFoglalasSor = {
  datum: string;
  kezdes: string;
  vege: string;
  szolgaltatas_nev: string;
  nev: string;
  telefon: string;
  email: string;
  statusz: "aktiv" | "lemondva";
  lemondhato: boolean;
};

function vendegFoglalasbol(s: VendegFoglalasSor): VendegFoglalas {
  return {
    datum: s.datum,
    kezdes: s.kezdes,
    vege: s.vege,
    szolgaltatasNev: s.szolgaltatas_nev,
    nev: s.nev,
    telefon: s.telefon,
    email: s.email,
    statusz: s.statusz,
    lemondhato: s.lemondhato,
  };
}

// A lemondó oldal ezt mutatja. null = nincs ilyen kódú foglalás.
export async function foglalasLemondoKoddal(kodHash: string, hataridoOra: number): Promise<VendegFoglalas | null> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  const [sor] = await sql<VendegFoglalasSor[]>`
    SELECT ${vendegFoglalasMezok(hataridoOra)}
    FROM foglalasok
    WHERE lemondo_kod_hash = ${kodHash}
  `;
  return sor ? vendegFoglalasbol(sor) : null;
}

// A lemondás maga. A határidőt is ITT, az adatbázisban ellenőrizzük, egyetlen lépésben:
// csak akkor módosul a sor, ha aktív ÉS még több mint `hataridoOra` óra van a kezdésig.
// null = nem sikerült (nincs ilyen kód, már le van mondva, vagy lejárt a határidő).
export async function foglalasLemondasaKoddal(kodHash: string, hataridoOra: number): Promise<VendegFoglalas | null> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  const [sor] = await sql<VendegFoglalasSor[]>`
    UPDATE foglalasok SET statusz = 'lemondva'
    WHERE lemondo_kod_hash = ${kodHash}
      AND statusz = 'aktiv'
      AND lower(idoszak) > now() + make_interval(hours => ${hataridoOra}::int)
    RETURNING ${vendegFoglalasMezok(hataridoOra)}
  `;
  return sor ? vendegFoglalasbol(sor) : null;
}

// --- Adattakarékosság: a régi foglalások személyes adatainak törlése ---
// Az adatkezelési tájékoztató szerint a foglalt időpont után `megorzesNap` nappal a vendég
// személyes adatait töröljük. A sort nem töröljük ki teljesen (a szolgáltatás, az időpont és az ár
// megmarad statisztikának), csak a személyes adatokat írjuk felül ("anonimizálás").
// A nev/telefon oszlopra hosszkorlát van (2–100, 9–20 karakter): a "(törölve)" mindkettőnek megfelel.
// Visszatérési érték: hány foglalást anonimizáltunk most.
export const TOROLT_JELOLES = "(törölve)";

export async function regiFoglalasokAnonimizalasa(megorzesNap: number): Promise<number> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  const sorok = await sql`
    UPDATE foglalasok
    SET nev = ${TOROLT_JELOLES}, telefon = ${TOROLT_JELOLES}, email = '', megjegyzes = '',
        lemondo_kod_hash = NULL,
        -- a számlázási cím is törlődik: a kiállított számla (benne a címmel) a Számlázz.hu-nál
        -- a törvényes 8 évig megmarad, nálunk nem kell
        szamla_irsz = NULL, szamla_telepules = NULL, szamla_cim = NULL
    WHERE upper(idoszak) < now() - make_interval(days => ${megorzesNap}::int)
      AND nev <> ${TOROLT_JELOLES}
    RETURNING id
  `;
  return sorok.length;
}

// --- Letiltott időszakok (szabadság, betegség stb.) ---

// A letiltások napokra bontva, "foglalás" alakban – így a szabad időpontok számítása
// (szabadIdopontok) változtatás nélkül kihagyja őket. Az "ok" mezőt szándékosan NEM adjuk
// vissza: ez a lista a böngészőbe is eljut, a vendég nem láthatja, miért zárt a szalon.
export async function letiltottSavok(napokElore: number): Promise<Foglalas[]> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");

  // k, v = a letiltás kezdete és vége budapesti helyi időben.
  // A generate_series minden érintett napra ad egy sort; a napon belüli részt
  // greatest/least vágja ki (pl. egy 3 napos szabadság = 3 egész napos "foglalás").
  const sorok = await sql<{ datum: string; kezdes: string; idotartam_perc: number }[]>`
    WITH l AS (
      SELECT lower(idoszak) AT TIME ZONE 'Europe/Budapest' AS k,
             upper(idoszak) AT TIME ZONE 'Europe/Budapest' AS v
      FROM letiltasok
      WHERE upper(idoszak) > now()
        AND lower(idoszak) < now() + make_interval(days => ${napokElore + 1}::int)
    )
    SELECT to_char(n.nap, 'YYYY-MM-DD') AS datum,
           to_char(greatest(l.k, n.nap), 'HH24:MI') AS kezdes,
           (extract(epoch FROM least(l.v, n.nap + interval '1 day') - greatest(l.k, n.nap)) / 60)::int
             AS idotartam_perc
    FROM l
    CROSS JOIN LATERAL generate_series(date_trunc('day', l.k), l.v - interval '1 second', interval '1 day') AS n(nap)
    ORDER BY 1, 2
  `;
  return sorok.map((s) => ({ datum: s.datum, kezdes: s.kezdes, idotartamPerc: s.idotartam_perc }));
}

export type AdminLetiltas = {
  id: number;
  kezdDatum: string;
  kezdIdo: string;
  vegDatum: string;
  vegIdo: string;
  ok: string;
};

// A még nem lejárt letiltások (az adminnak, az okkal együtt)
export async function letiltasokListaja(): Promise<AdminLetiltas[]> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  const sorok = await sql<
    { id: string; kezd_datum: string; kezd_ido: string; veg_datum: string; veg_ido: string; ok: string }[]
  >`
    SELECT id,
           to_char(lower(idoszak) AT TIME ZONE 'Europe/Budapest', 'YYYY-MM-DD') AS kezd_datum,
           to_char(lower(idoszak) AT TIME ZONE 'Europe/Budapest', 'HH24:MI')    AS kezd_ido,
           to_char(upper(idoszak) AT TIME ZONE 'Europe/Budapest', 'YYYY-MM-DD') AS veg_datum,
           to_char(upper(idoszak) AT TIME ZONE 'Europe/Budapest', 'HH24:MI')    AS veg_ido,
           ok
    FROM letiltasok
    WHERE upper(idoszak) > now()
    ORDER BY lower(idoszak)
    LIMIT 200
  `;
  return sorok.map((s) => ({
    id: Number(s.id),
    kezdDatum: s.kezd_datum,
    kezdIdo: s.kezd_ido,
    vegDatum: s.veg_datum,
    vegIdo: s.veg_ido,
    ok: s.ok,
  }));
}

export type UtkozoFoglalas = { datum: string; kezdes: string; nev: string; telefon: string };

// Új letiltás mentése. Visszaadja azokat az AKTÍV foglalásokat is, amelyek a letiltott időbe esnek:
// ezeket a letiltás nem mondja le magától – a szalonnak kell felhívnia a vendéget.
export async function letiltasMentese(l: {
  kezdDatum: string;
  kezdIdo: string;
  vegDatum: string;
  vegIdo: string;
  ok: string;
}): Promise<UtkozoFoglalas[]> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");

  const idoszak = sql`tstzrange(
    (${l.kezdDatum}::date + ${l.kezdIdo}::time) AT TIME ZONE 'Europe/Budapest',
    (${l.vegDatum}::date + ${l.vegIdo}::time) AT TIME ZONE 'Europe/Budapest',
    '[)'
  )`;
  await sql`INSERT INTO letiltasok (idoszak, ok) VALUES (${idoszak}, ${l.ok})`;

  return sql<UtkozoFoglalas[]>`
    SELECT to_char(lower(idoszak) AT TIME ZONE 'Europe/Budapest', 'YYYY-MM-DD') AS datum,
           to_char(lower(idoszak) AT TIME ZONE 'Europe/Budapest', 'HH24:MI')    AS kezdes,
           nev, telefon
    FROM foglalasok
    WHERE statusz = 'aktiv' AND szolgaltatas_id <> 'proba' AND idoszak && ${idoszak}
    ORDER BY lower(idoszak)
  `;
}

// Letiltás törlése (pl. mégsem megy szabadságra). true, ha tényleg volt ilyen.
export async function letiltasTorlese(id: number): Promise<boolean> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  const sorok = await sql`DELETE FROM letiltasok WHERE id = ${id} RETURNING id`;
  return sorok.length === 1;
}

// =====================================================================
// Számlázás: bizonylatok (számla / nyugta)
// =====================================================================

export type BizonylathozFoglalas = {
  id: number;
  datum: string; // a szolgáltatás napja (= a teljesítés dátuma)
  szolgaltatasNev: string;
  nev: string;
  email: string;
  szamlaCim: SzamlaCim | null;
};

// Egy foglalás adatai a bizonylathoz – csak ha AKTÍV és már ELKEZDŐDÖTT (lezajlott a szolgáltatás).
export async function foglalasBizonylathoz(id: number): Promise<BizonylathozFoglalas | null> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  const [s] = await sql<
    {
      id: string;
      datum: string;
      szolgaltatas_nev: string;
      nev: string;
      email: string;
      szamlat_ker: boolean;
      szamla_irsz: string | null;
      szamla_telepules: string | null;
      szamla_cim: string | null;
    }[]
  >`
    SELECT id,
           to_char(lower(idoszak) AT TIME ZONE 'Europe/Budapest', 'YYYY-MM-DD') AS datum,
           szolgaltatas_nev, nev, email, szamlat_ker, szamla_irsz, szamla_telepules, szamla_cim
    FROM foglalasok
    WHERE id = ${id} AND statusz = 'aktiv' AND szolgaltatas_id <> 'proba' AND lower(idoszak) <= now()
  `;
  if (!s) return null;
  return {
    id: Number(s.id),
    datum: s.datum,
    szolgaltatasNev: s.szolgaltatas_nev,
    nev: s.nev,
    email: s.email,
    szamlaCim:
      s.szamlat_ker && s.szamla_irsz && s.szamla_telepules && s.szamla_cim
        ? { irsz: s.szamla_irsz, telepules: s.szamla_telepules, cim: s.szamla_cim }
        : null,
  };
}

// ⭐ A DUPLA BIZONYLAT TILTÁSA ⭐
// A bizonylatot "lefoglaljuk" az adatbázisban, MIELŐTT a Számlázz.hu-t hívnánk. Ez egyetlen
// SQL-utasítás, ezért két egyszerre érkező kattintásból is csak az egyik nyerhet (foglalas_id UNIQUE):
//  - ha még nincs bizonylat: beszúrjuk 'folyamatban' állapotban → mehet a hívás;
//  - ha van, de az előző próba biztosan HIBÁVAL zárult ('hiba'): újra lefoglalhatjuk;
//  - minden más esetben (kész, folyamatban, beragadt vagy BIZONYTALAN) nem kapunk vissza sort → NEM hívunk.
//    A beragadt/bizonytalan esetet az adminnak kell lezárnia (bizonytalanLezarasa), miután megnézte
//    a Számlázz.hu-ban, hogy elkészült-e a bizonylat – így nem lehet véletlenül két valódi bizonylat.
// Visszatérési érték: true, ha mi kaptuk meg a jogot a kiállításra.
export async function bizonylatLefoglalasa(b: {
  foglalasId: number;
  tipus: "szamla" | "nyugta";
  fizmod: "keszpenz" | "atutalas";
  osszegFt: number;
}): Promise<boolean> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  const sorok = await sql`
    INSERT INTO bizonylatok (foglalas_id, tipus, fizmod, osszeg_ft)
    VALUES (${b.foglalasId}, ${b.tipus}, ${b.fizmod}, ${b.osszegFt}::int)
    ON CONFLICT (foglalas_id) DO UPDATE
      SET tipus = EXCLUDED.tipus, fizmod = EXCLUDED.fizmod, osszeg_ft = EXCLUDED.osszeg_ft,
          statusz = 'folyamatban', uzenet = NULL, frissitve = now()
      WHERE bizonylatok.statusz = 'hiba'
    RETURNING id
  `;
  return sorok.length === 1;
}

// A Számlázz.hu válasza után elmentjük az eredményt
export async function bizonylatEredmeny(
  foglalasId: number,
  e: { statusz: "kesz" | "hiba" | "bizonytalan"; bizonylatszam: string | null; uzenet: string | null }
): Promise<void> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  await sql`
    UPDATE bizonylatok
    SET statusz = ${e.statusz}, bizonylatszam = ${e.bizonylatszam}, uzenet = ${e.uzenet}, frissitve = now()
    WHERE foglalas_id = ${foglalasId}
  `;
}

// Kézi bizonylat rögzítése: a szalon maga adta ki a nyugtát (papíron) vagy a számlát / nyugtát
// (kézzel a Számlázz.hu-ban) – a program csak feljegyzi, a Számlázz.hu-hoz nem megy kérés.
// Ugyanaz a dupla-tiltás, mint fent: csak akkor sikerül, ha a foglaláshoz még nincs bizonylat
// (vagy az előző Számlázz.hu-próba hibával zárult). Rögtön 'kesz' állapotba kerül.
// sorszam: a bizonylat sorszáma (nem kötelező, üres = nincs megadva).
// Visszatérési érték: true, ha sikerült rögzíteni.
export async function keziBizonylatRogzitese(b: {
  foglalasId: number;
  tipus: KeziBizonylatTipus;
  fizmod: "keszpenz" | "atutalas";
  osszegFt: number;
  sorszam: string;
}): Promise<boolean> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  const sorszam = b.sorszam.trim() || null;
  const sorok = await sql`
    INSERT INTO bizonylatok (foglalas_id, tipus, fizmod, osszeg_ft, statusz, bizonylatszam)
    VALUES (${b.foglalasId}, ${b.tipus}, ${b.fizmod}, ${b.osszegFt}::int, 'kesz', ${sorszam})
    ON CONFLICT (foglalas_id) DO UPDATE
      SET tipus = EXCLUDED.tipus, fizmod = EXCLUDED.fizmod, osszeg_ft = EXCLUDED.osszeg_ft,
          statusz = 'kesz', bizonylatszam = EXCLUDED.bizonylatszam, uzenet = NULL, frissitve = now()
      WHERE bizonylatok.statusz = 'hiba'
    RETURNING id
  `;
  return sorok.length === 1;
}

// Bizonytalan vagy beragadt bizonylat lezárása, MIUTÁN az admin megnézte a Számlázz.hu-ban:
//  - elkészült: rögzítjük a bizonylatszámot → 'kesz' (második bizonylat nem állítható ki);
//  - nem készült el: 'hiba' → újra lehet próbálni (vagy kézi nyugtát rögzíteni).
// Csak bizonytalan, illetve 5 percnél régebben "folyamatban" álló bizonylatot lehet így lezárni.
export async function bizonytalanLezarasa(
  foglalasId: number,
  d: { elkeszult: true; bizonylatszam: string } | { elkeszult: false }
): Promise<boolean> {
  if (!sql) throw new Error("Nincs adatbázis beállítva");
  const sorok = await sql`
    UPDATE bizonylatok
    SET statusz = ${d.elkeszult ? "kesz" : "hiba"},
        bizonylatszam = ${d.elkeszult ? d.bizonylatszam : null},
        uzenet = ${d.elkeszult ? "Kézzel ellenőrizve a Számlázz.hu-ban." : "Ellenőrizve: nem készült el – újra kiállítható."},
        frissitve = now()
    WHERE foglalas_id = ${foglalasId}
      AND (statusz = 'bizonytalan' OR (statusz = 'folyamatban' AND frissitve < now() - interval '5 minutes'))
    RETURNING id
  `;
  return sorok.length === 1;
}
