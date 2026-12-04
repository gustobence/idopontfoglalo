-- =====================================================================
-- 7. migráció: élesítés előtti javítások
--  1. foglalasi_probak: a nyilvános foglalás korlátozása IP-címenként (visszaélés ellen)
--  2. emlekezteto_kuldve: a foglalás előtti napi emlékeztető levél ne menjen ki kétszer
--  3. bizonylatok 'bizonytalan' állapota: ha nem tudjuk, elkészült-e a bizonylat a Számlázz.hu-ban,
--     amíg az admin meg nem nézi, nem lehet újra kiállítani (nehogy két valódi bizonylat legyen)
-- Futtatás: Neon konzol → SQL Editor (a projekt fő ágán, neondb), MINDKÉT adatbázison
-- (a sajátodon és a demóén is). Többször is lefuttatható.
-- FONTOS: a 02–06-os migrációk után kell futtatni.
-- =====================================================================

-- 1. A foglalási próbálkozások "közös füzete" (az IP-cím 1 nap után törlődik)
CREATE TABLE IF NOT EXISTS foglalasi_probak (
  id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip      text NOT NULL CHECK (char_length(ip) <= 100),
  idopont timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS foglalasi_probak_ip_idopont_idx ON foglalasi_probak (ip, idopont);
GRANT SELECT, INSERT, DELETE ON foglalasi_probak TO foglalo_app;

-- 2. Emlékeztető levél jelölése
ALTER TABLE foglalasok ADD COLUMN IF NOT EXISTS emlekezteto_kuldve boolean NOT NULL DEFAULT false;

-- 3. A bizonylat 'bizonytalan' állapota
ALTER TABLE bizonylatok DROP CONSTRAINT IF EXISTS bizonylatok_statusz_check;
ALTER TABLE bizonylatok ADD CONSTRAINT bizonylatok_statusz_check
  CHECK (statusz IN ('folyamatban', 'kesz', 'hiba', 'bizonytalan'));

-- Ellenőrzés – elvárt eredmény: true | true | a szabályban benne van a 'bizonytalan'
SELECT
  has_table_privilege('foglalo_app', 'foglalasi_probak', 'INSERT') AS foglalasi_probak_jog,
  EXISTS (SELECT 1 FROM information_schema.columns
          WHERE table_name = 'foglalasok' AND column_name = 'emlekezteto_kuldve') AS emlekezteto_oszlop,
  (SELECT pg_get_constraintdef(oid) FROM pg_constraint
   WHERE conrelid = 'bizonylatok'::regclass AND conname = 'bizonylatok_statusz_check') AS statusz_szabaly;
