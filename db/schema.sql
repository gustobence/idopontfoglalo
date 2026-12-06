-- =====================================================================
-- Demo Nail Studio – időpontfoglaló adatbázis
-- Futtatás: Neon konzol → SQL Editor, a projekt TULAJDONOS felhasználójával
-- (pl. neondb_owner). Csak egyszer kell lefuttatni.
-- =====================================================================

-- A foglalások táblája
CREATE TABLE IF NOT EXISTS foglalasok (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  -- A szolgáltatás adatait a foglalás pillanatában eltároljuk,
  -- így egy későbbi árváltozás nem írja át a régi foglalásokat.
  szolgaltatas_id  text    NOT NULL,
  szolgaltatas_nev text    NOT NULL,
  ar_ft            integer NOT NULL CHECK (ar_ft >= 0),

  -- Az időpont egy IDŐSZAK (tstzrange): mettől meddig tart.
  -- A "[)" jelölés: a kezdés benne van, a vég nincs – így a 10:00–11:00 és a 11:00–12:00 nem ütközik.
  idoszak          tstzrange NOT NULL,

  nev              text NOT NULL CHECK (char_length(nev) BETWEEN 2 AND 100),
  telefon          text NOT NULL CHECK (char_length(telefon) BETWEEN 9 AND 20),
  -- '' = nincs megadva (az adminban felvitt telefonos foglalásnál lehet ilyen)
  email            text NOT NULL CHECK (email = '' OR char_length(email) BETWEEN 3 AND 254),
  megjegyzes       text NOT NULL DEFAULT '' CHECK (char_length(megjegyzes) <= 500),

  statusz          text NOT NULL DEFAULT 'aktiv' CHECK (statusz IN ('aktiv', 'lemondva')),
  letrehozva       timestamptz NOT NULL DEFAULT now(),

  -- A vendég lemondó linkjének lenyomata (SHA-256). A kód maga csak a vendég levelében van.
  lemondo_kod_hash text UNIQUE,

  -- ⭐ A DUPLA FOGLALÁS TILTÁSA ⭐
  -- Két AKTÍV foglalás időszaka nem fedheti át egymást (&& = "átfedi").
  -- Ez a UNIQUE "nagytestvére": nem az egyező értéket tiltja, hanem az átfedést.
  -- Akkor is véd, ha két vendég ugyanabban a másodpercben kattint – a második INSERT hibát kap.
  CONSTRAINT nincs_atfedes EXCLUDE USING gist (idoszak WITH &&) WHERE (statusz = 'aktiv')
);

-- Gyors keresés időpont szerint (pl. "a következő 60 nap foglalásai")
CREATE INDEX IF NOT EXISTS foglalasok_idoszak_idx ON foglalasok USING gist (idoszak);


-- =====================================================================
-- Rate limiting: az admin belépési próbálkozásai ("közös füzet")
-- Minden próbálkozás egy sor. Az alkalmazás megszámolja, hány volt egy IP-címről
-- az elmúlt 15 percben. Az IP-cím személyes adat: 1 nap után az alkalmazás törli.
-- =====================================================================
CREATE TABLE IF NOT EXISTS belepesi_probak (
  id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip      text NOT NULL CHECK (char_length(ip) <= 100),
  idopont timestamptz NOT NULL DEFAULT now()
);

-- Gyors számolás: "ez az IP az elmúlt 15 percben"
CREATE INDEX IF NOT EXISTS belepesi_probak_ip_idopont_idx ON belepesi_probak (ip, idopont);


-- =====================================================================
-- Letiltott időszakok (szabadság, betegség, magánprogram)
-- Ezekre az időkre a vendég nem foglalhat. Egy sor egy folyamatos időszak:
-- pl. "2026-12-24 00:00 – 2026-12-27 00:00" (egész napok) vagy "2026-12-10 14:00 – 16:00".
-- Az "ok" csak az adminnak látszik, a vendégnek soha.
-- =====================================================================
CREATE TABLE IF NOT EXISTS letiltasok (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  idoszak    tstzrange NOT NULL CHECK (NOT isempty(idoszak)),
  ok         text NOT NULL DEFAULT '' CHECK (char_length(ok) <= 100),
  letrehozva timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS letiltasok_idoszak_idx ON letiltasok USING gist (idoszak);


-- =====================================================================
-- Számlázás (2. bővítés). Meglévő adatbázisnál ugyanez: db/migracio-02-szamlazas.sql
-- =====================================================================

-- "Számlát kérek": a számlához a vendég címe is kell. Csak akkor kérjük, ha számlát kér
-- (adattakarékosság) – különben a három címmező üres (NULL) marad.
ALTER TABLE foglalasok ADD COLUMN IF NOT EXISTS szamlat_ker boolean NOT NULL DEFAULT false;
ALTER TABLE foglalasok ADD COLUMN IF NOT EXISTS szamla_irsz text CHECK (szamla_irsz ~ '^[0-9]{4}$');
ALTER TABLE foglalasok ADD COLUMN IF NOT EXISTS szamla_telepules text CHECK (char_length(szamla_telepules) BETWEEN 2 AND 60);
ALTER TABLE foglalasok ADD COLUMN IF NOT EXISTS szamla_cim text CHECK (char_length(szamla_cim) BETWEEN 3 AND 150);

-- A kiállított számlák és nyugták. Egy foglaláshoz LEGFELJEBB EGY bizonylat tartozhat:
-- ezt a foglalas_id UNIQUE megkötése garantálja – akkor is, ha valaki kétszer kattint,
-- vagy két böngészőfülről egyszerre próbálja.
CREATE TABLE IF NOT EXISTS bizonylatok (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  foglalas_id   bigint NOT NULL UNIQUE REFERENCES foglalasok (id),
  -- 'kezi_nyugta' / 'kezi_szamla' = a szalon maga adta ki (papíron vagy kézzel a Számlázz.hu-ban),
  -- a program csak rögzíti, a Számlázz.hu-hoz nem ment kérés
  tipus         text    NOT NULL
                CONSTRAINT bizonylatok_tipus_check CHECK (tipus IN ('szamla', 'nyugta', 'kezi_nyugta', 'kezi_szamla')),
  fizmod        text    NOT NULL CHECK (fizmod IN ('keszpenz', 'atutalas')),
  osszeg_ft     integer NOT NULL CHECK (osszeg_ft > 0),

  -- 'folyamatban': épp hívjuk a Számlázz.hu-t   'kesz': elkészült   'hiba': biztosan nem sikerült
  -- 'bizonytalan': nem tudjuk, elkészült-e (pl. időtúllépés) – az admin a Számlázz.hu-ban ellenőrzi
  statusz       text NOT NULL DEFAULT 'folyamatban'
                CONSTRAINT bizonylatok_statusz_check CHECK (statusz IN ('folyamatban', 'kesz', 'hiba', 'bizonytalan')),
  bizonylatszam text,          -- a Számlázz.hu adja, pl. "E-ABC-2026-12"
  uzenet        text,          -- hibaüzenet, vagy figyelmeztetés (pl. "a nyugta e-mailje nem ment ki")
  letrehozva    timestamptz NOT NULL DEFAULT now(),
  frissitve     timestamptz NOT NULL DEFAULT now()
);


-- =====================================================================
-- Élesítés előtti bővítés. Meglévő adatbázisnál ugyanez: db/migracio-07-elesites-elott.sql
-- =====================================================================

-- A nyilvános foglalás korlátozása IP-címenként (visszaélés ellen). Az IP-cím 1 nap után törlődik.
CREATE TABLE IF NOT EXISTS foglalasi_probak (
  id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip      text NOT NULL CHECK (char_length(ip) <= 100),
  idopont timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS foglalasi_probak_ip_idopont_idx ON foglalasi_probak (ip, idopont);

-- A foglalás előtti napi emlékeztető levél ne menjen ki kétszer
ALTER TABLE foglalasok ADD COLUMN IF NOT EXISTS emlekezteto_kuldve boolean NOT NULL DEFAULT false;


-- =====================================================================
-- Korlátozott felhasználó az alkalmazásnak (a legkisebb szükséges jogosultság elve)
-- Az alkalmazás NEM a tulajdonos felhasználóval csatlakozik, hanem ezzel.
-- A 'IDE_EGY_EROS_JELSZO' helyére írj egy hosszú, véletlenszerű jelszót,
-- és ne mentsd el ezt a fájlt a jelszóval!
-- =====================================================================

-- CREATE ROLE foglalo_app WITH LOGIN PASSWORD 'IDE_EGY_EROS_JELSZO';
-- GRANT USAGE ON SCHEMA public TO foglalo_app;
-- GRANT SELECT, INSERT, UPDATE ON foglalasok TO foglalo_app;
-- (DELETE nincs: lemondáskor a statuszt állítjuk 'lemondva'-ra, a sor megmarad.)
-- GRANT SELECT, INSERT, DELETE ON belepesi_probak TO foglalo_app;
-- (Itt van DELETE, mert az 1 napnál régebbi próbálkozásokat az alkalmazás törli; UPDATE nincs.)
-- GRANT SELECT, INSERT, DELETE ON letiltasok TO foglalo_app;
-- (Egy letiltást az admin törölhet – ez nem könyvelési adat, nem kell megőrizni.)
-- GRANT SELECT, INSERT, UPDATE ON bizonylatok TO foglalo_app;
-- (DELETE nincs: egy bizonylat nyoma soha nem tűnhet el.)
-- GRANT SELECT, INSERT, DELETE ON foglalasi_probak TO foglalo_app;


-- =====================================================================
-- Ellenőrzés: ezt futtasd a végén. Elvárt eredmény:
-- can_select = true, can_insert = true, can_update = true, can_delete = false
-- =====================================================================

-- SELECT
--   has_table_privilege('foglalo_app', 'foglalasok', 'SELECT') AS can_select,
--   has_table_privilege('foglalo_app', 'foglalasok', 'INSERT') AS can_insert,
--   has_table_privilege('foglalo_app', 'foglalasok', 'UPDATE') AS can_update,
--   has_table_privilege('foglalo_app', 'foglalasok', 'DELETE') AS can_delete;
