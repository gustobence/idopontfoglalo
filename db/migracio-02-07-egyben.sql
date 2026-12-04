-- =====================================================================
-- A 02–07. bővítés EGYBEN – régebbi (pl. a nyilvános demó) adatbázishoz
-- Futtatás: Neon konzol → SQL Editor, a TULAJDONOS felhasználóval (neondb_owner).
-- Többször is lefuttatható: ami már megvan, azt nem bántja.
-- Ha az adatbázisban nincs foglalo_app felhasználó, a jogosultság-adást kihagyja.
-- =====================================================================

-- 02: számlázás
ALTER TABLE foglalasok ADD COLUMN IF NOT EXISTS szamlat_ker boolean NOT NULL DEFAULT false;
ALTER TABLE foglalasok ADD COLUMN IF NOT EXISTS szamla_irsz text CHECK (szamla_irsz ~ '^[0-9]{4}$');
ALTER TABLE foglalasok ADD COLUMN IF NOT EXISTS szamla_telepules text CHECK (char_length(szamla_telepules) BETWEEN 2 AND 60);
ALTER TABLE foglalasok ADD COLUMN IF NOT EXISTS szamla_cim text CHECK (char_length(szamla_cim) BETWEEN 3 AND 150);

CREATE TABLE IF NOT EXISTS bizonylatok (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  foglalas_id   bigint NOT NULL UNIQUE REFERENCES foglalasok (id),
  tipus         text    NOT NULL CHECK (tipus IN ('szamla', 'nyugta')),
  fizmod        text    NOT NULL CHECK (fizmod IN ('keszpenz', 'atutalas')),
  osszeg_ft     integer NOT NULL CHECK (osszeg_ft > 0),
  statusz       text NOT NULL DEFAULT 'folyamatban' CHECK (statusz IN ('folyamatban', 'kesz', 'hiba')),
  bizonylatszam text,
  uzenet        text,
  letrehozva    timestamptz NOT NULL DEFAULT now(),
  frissitve     timestamptz NOT NULL DEFAULT now()
);

-- 03: letiltott időszakok
CREATE TABLE IF NOT EXISTS letiltasok (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  idoszak    tstzrange NOT NULL CHECK (NOT isempty(idoszak)),
  ok         text NOT NULL DEFAULT '' CHECK (char_length(ok) <= 100),
  letrehozva timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS letiltasok_idoszak_idx ON letiltasok USING gist (idoszak);

-- 04: vendég általi lemondás
ALTER TABLE foglalasok ADD COLUMN IF NOT EXISTS lemondo_kod_hash text UNIQUE;

-- 05: az e-mail nem kötelező (admin felvitelnél)
ALTER TABLE foglalasok DROP CONSTRAINT IF EXISTS foglalasok_email_check;
ALTER TABLE foglalasok ADD CONSTRAINT foglalasok_email_check
  CHECK (email = '' OR char_length(email) BETWEEN 3 AND 254);

-- 06: kézi (papír) nyugta
ALTER TABLE bizonylatok DROP CONSTRAINT IF EXISTS bizonylatok_tipus_check;
ALTER TABLE bizonylatok ADD CONSTRAINT bizonylatok_tipus_check
  CHECK (tipus IN ('szamla', 'nyugta', 'kezi_nyugta'));

-- 07: élesítés előtti javítások
CREATE TABLE IF NOT EXISTS foglalasi_probak (
  id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip      text NOT NULL CHECK (char_length(ip) <= 100),
  idopont timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS foglalasi_probak_ip_idopont_idx ON foglalasi_probak (ip, idopont);
ALTER TABLE foglalasok ADD COLUMN IF NOT EXISTS emlekezteto_kuldve boolean NOT NULL DEFAULT false;
ALTER TABLE bizonylatok DROP CONSTRAINT IF EXISTS bizonylatok_statusz_check;
ALTER TABLE bizonylatok ADD CONSTRAINT bizonylatok_statusz_check
  CHECK (statusz IN ('folyamatban', 'kesz', 'hiba', 'bizonytalan'));

-- Jogosultságok az alkalmazás felhasználójának (csak ha létezik)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'foglalo_app') THEN
    GRANT SELECT, INSERT, UPDATE ON bizonylatok TO foglalo_app;
    REVOKE DELETE, TRUNCATE ON bizonylatok FROM foglalo_app;
    GRANT SELECT, INSERT, DELETE ON letiltasok TO foglalo_app;
    REVOKE UPDATE, TRUNCATE ON letiltasok FROM foglalo_app;
    GRANT SELECT, INSERT, DELETE ON foglalasi_probak TO foglalo_app;
  END IF;
END $$;

-- Ellenőrzés – elvárt eredmény: minden oszlopban true
SELECT
  to_regclass('letiltasok') IS NOT NULL       AS letiltasok_tabla,
  to_regclass('bizonylatok') IS NOT NULL      AS bizonylatok_tabla,
  to_regclass('foglalasi_probak') IS NOT NULL AS foglalasi_probak_tabla,
  EXISTS (SELECT 1 FROM information_schema.columns
          WHERE table_name = 'foglalasok' AND column_name = 'emlekezteto_kuldve') AS emlekezteto_oszlop,
  EXISTS (SELECT 1 FROM information_schema.columns
          WHERE table_name = 'foglalasok' AND column_name = 'lemondo_kod_hash')   AS lemondo_oszlop;
