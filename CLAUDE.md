@AGENTS.md

# Időpontfoglaló – körmösszalon

Online időpontfoglaló egy körmösszalon számára (a nyilvános demóban: **Demo Nail Studio**).
Egyben a fejlesztő portfólióprojektje is.

## Munkakörnyezet

- Windows, PowerShell.
- A fejlesztő a VS Code-ban látja a fájlokat és ott futtatja a parancsokat (`npm run dev` → http://localhost:3000).
- Git: a munka feature-ágakon folyik, a `main` ág a stabil állapot.

## Termék – első verzió (MVP)

Vendégoldal: szolgáltatások listája (név, időtartam, ár) → dátum → csak a ténylegesen szabad időpontok →
adatok (név, telefon, e-mail, megjegyzés, adatkezelési hozzájárulás) → visszaigazolás.
E-mail-értesítés a szalonnak az új foglalásról, visszaigazoló e-mail a vendégnek.

Admin (jelszóval védve): foglalások napi listája, lemondás, időszakok letiltása, nyitvatartás és szolgáltatások módosítása.

Szándékosan kimarad az első verzióból: online fizetés, SMS, több munkatárs.

A szolgáltatások, árak, időtartamok és a nyitvatartás (H–P 9–18, az utolsó kezdés 18:00, de 20:00-ig mindennek véget kell érnie: `napVege`) a `lib/salon.ts`-ben
**végleges** adatok. A név, cím, telefonszám a `.env.local`-ban van.

## Jelenlegi állapot

- Kész: kezdőoldal, havi naptáras foglalási folyamat, szerveroldali ellenőrzés és mentés (`app/foglalas/actions.ts`).
- Adatbázis: séma a `db/schema.sql`-ben (átfedés-tiltás `EXCLUDE USING gist`). Kapcsolat: `DATABASE_URL` a `.env.local`-ban.
  Ha nincs megadva, **tesztüzem**: tesztfoglalások, mentés nélkül.
- Időzóna: minden "most" budapesti idő szerint (`budapestiMost()`), az adatbázisban `timestamptz`.
- Admin: `/admin` (belépés: `/admin/belepes`). Egy közös jelszó; a .env.local-ban csak a lenyomata
  (`ADMIN_JELSZO_HASH`) és a sütialáíró kulcs (`MUNKAMENET_TITOK`) van – beállítás: `npm run admin:jelszo`.
  Minden admin Server Action elején újra ellenőrizni kell a bejelentkezést. A sütit mindig elsőként olvasd
  (különben a build statikusra "süti" az oldalt).
- Letiltott időszakok (`feature/idoszak-letiltas`): `letiltasok` tábla, admin: `/admin/letiltasok`. A szabad időpontok
  számításához a letiltások napokra bontva, "foglalásként" kerülnek be (`letiltottSavok`), az ok nélkül.
  Meglévő adatbázison: `db/migracio-03-letiltasok.sql`.
- E-mail-értesítés (`feature/email-ertesites`): Brevo API (`lib/email.ts`), szövegek: `lib/emailSablonok.ts`.
  Sikeres mentés után `after()`-ben megy ki (szalon értesítő + vendég visszaigazolás); hiba esetén a foglalás érvényes marad.
  Beállítás: `BREVO_API_KULCS`, `EMAIL_FELADO`, `EMAIL_SZALON_ERTESITES` – ha bármelyik hiányzik, nincs levél.
- Vendég általi lemondás (`feature/vendeg-lemondas`): a visszaigazoló levélben titkos link (`/lemondas/<kód>`),
  a DB-ben csak a kód SHA-256 lenyomata (`lemondo_kod_hash`, `db/migracio-04-lemondas.sql`). Lemondani a kezdés előtt
  legalább 24 órával lehet (`LEMONDAS_HATARIDO_ORA`, az SQL ellenőrzi), gombnyomásra (a link megnyitása nem mond le).
  A link alapja az `OLDAL_URL` (nem a kérés fejléce). A szalon e-mailt kap a lemondásról.
- Admin foglalásfelvitel (telefon/Messenger): `/admin/uj-foglalas`, külön action (`app/admin/uj-foglalas/actions.ts`),
  nincs "2 órával előre" szabály, az e-mail nem kötelező (`''`, `db/migracio-05-email-nem-kotelezo.sql`); ha van e-mail,
  a vendég visszaigazolást kap lemondó linkkel. Ilyen foglaláshoz nyugta állítható ki (e-mail nélkül nem küldi).
- Adatkezelési tájékoztató: `/adatkezeles`, adatok: `lib/adatkezeles.ts`, az adatkezelő `ADATKEZELO_*` a `.env.local`-ban.
- Impresszum (`/impresszum`) és ÁSZF (`/aszf`, TERVEZET – jogi átnézés kell): közös keret `components/JogiOldal.tsx`.
  Az ÁSZF az árlistát és a foglalási/lemondási szabályokat a programból veszi; a tárhely adatai a `TARHELY` szerint.
- Automatikus törlés (`feature/adat-torles`): admin-megnyitáskor a foglalt időpont után `FOGLALAS_MEGORZES_NAP` (365)
  nappal a név/telefon "(törölve)", az e-mail/megjegyzés üres lesz (`regiFoglalasokAnonimizalasa`). A sor megmarad.
  A számlázási cím is törlődik (a számla a Számlázz.hu-nál 8 évig megmarad).
- Számlázás (`feature/szamlazas`): Számlázz.hu Agent API (`lib/szamlazas.ts`, XML: `lib/szamlazasXml.ts`).
  KATA/AAM, készpénz vagy átutalás; "Számlát kérek" → számla, különben nyugta. Egy foglaláshoz egy bizonylat:
  `bizonylatok.foglalas_id UNIQUE` + a Számlázz.hu rendelésszám-/hívásazonosító-ismétlés tiltása.
  Meglévő adatbázison: `db/migracio-02-szamlazas.sql`. Kulcs: `SZAMLAZZ_AGENT_KULCS` a .env.local-ban.
  Nyugta e-mailben csak ha van e-mail-cím. Kézi (papír) nyugta rögzíthető (`tipus = 'kezi_nyugta'`,
  Számlázz.hu nélkül, `db/migracio-06-kezi-nyugta.sql`) – ez is "a bizonylat", második nem állítható ki.
  Kézzel (a Számlázz.hu-ban) kiállított számla is rögzíthető (`tipus = 'kezi_szamla'`, `db/migracio-08-kezi-szamla.sql`).
  Indulás: Számla Agent NÉLKÜL (havidíjas) – a szalon kézzel állítja ki, az adminban csak rögzíti.
- Élesítés előtti javítások (`feature/elesites-elott`, `db/migracio-07-elesites-elott.sql`):
  - nyilvános foglalás: IP-nkénti korlát (`foglalasi_probak`, 5/óra), "csapda" mező (`honlap`), vendégenként max. 3 nyitott foglalás;
  - az adatokat a szerver kitakarítva menti (`adatokTisztitasa`: egységes telefonszám, vezérlőkarakterek nélkül);
    a hosszt karakterben számoljuk, mint a Postgres; a naplóba csak hibakód kerül (`lib/naplo.ts`), személyes adat nem;
  - napi karbantartás: `GET /api/karbantartas` (`CRON_SECRET`): anonimizálás, IP-törlés, emlékeztető levél (`emlekezteto_kuldve`);
  - Számlázz.hu: bizonytalan eredmény → `bizonylatok.statusz = 'bizonytalan'`, az admin a Számlázz.hu-ban ellenőrzi és lezárja
    (addig se újrakiállítás, se kézi nyugta); azonosító előtag: `SZAMLAZZ_AZONOSITO_ELOTAG`;
  - IP-cím: `lib/ip.ts` (`IP_FEJLEC`, Vercelen automatikus); a szalon címe/telefonja: `NEXT_PUBLIC_SZALON_CIM/_TELEFON`;
  - admin: kivételes időpont (utólag / nyitvatartáson kívül), lemondáskor a vendég e-mailt kap, figyelmeztetés hiányzó beállításra.
- Hátra van: tárhely (Netlify; a Vercel Hobby nem kereskedelmi), saját domain (megvan a név, a `.env.local`-ban
  az `OLDAL_URL`), domaines feladó a Brevóban, időzítő beállítása, jogi átnézés (ÁSZF-tervezet, impresszum). Nyitvatartás és szolgáltatások szerkesztése az adminban még nincs.

## Parancsok

- `npm run dev` – fejlesztői szerver, `npm test` – automatikus tesztek (`lib/*.test.ts`, 78 db),
  `npm run lint`, `npm run build` – ellenőrzések.
- `npm run db:setup` (első adatbázis-beállítás), `npm run db:check` (kapcsolat + foglalások),
  `npm run db:utkozes-proba` (egyidejű dupla foglalás próbája), `npm run admin:jelszo` (admin jelszó).
- A PowerShell 5.1 fájlolvasásnál elronthatja az ékezeteket: fájlt ne `Get-Content | Set-Content` párossal módosíts.

## Technológia

Next.js (App Router) + TypeScript + Tailwind CSS. Később: Neon PostgreSQL (EU-régió), tranzakciós e-mail-szolgáltatás.
A dupla foglalást az adatbázisnak kell megakadályoznia (átfedő időszakok tiltása, nem csak `UNIQUE`).

## Biztonsági szabályok

- Titok (API-kulcs, adatbázis-jelszó) soha nem kerül kliensoldali kódba és GitHubra – csak `.env.local`-ba.
- Valódi vendégadat nem kerül a Gitbe; tesztadat legyen egyértelműen kitalált.
- Minden beérkező adatot a szerveren validálunk.
- Az adatbázis-felhasználók csak a szükséges jogosultságot kapják.
- Élesítés előtt: adatkezelési tájékoztató, tesztelés, és a tárhely feltételeinek ellenőrzése (pl. kereskedelmi használat).

## Nyilvános demó vs. valódi szalon

- A repóban csak semleges demóadat van ("Demo Nail Studio"). A valódi szalon neve, szlogenje és bemutatkozása
  a `.env.local`-ban van (`NEXT_PUBLIC_SZALON_NEV`, `NEXT_PUBLIC_SZALON_SZLOGEN`, `NEXT_PUBLIC_SZALON_BEMUTATKOZAS`).
- Személyes munkautasítások: `CLAUDE.local.md` (a `.gitignore` kizárja).
- Személyes adat (valódi név, a szalon valódi neve, e-mail-cím) soha nem kerülhet a Gitbe.
