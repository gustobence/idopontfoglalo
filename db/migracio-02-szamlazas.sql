-- =====================================================================
-- 2. bővítés: számlázás – MEGLÉVŐ adatbázishoz
-- Futtatás: Neon konzol → SQL Editor, a TULAJDONOS felhasználóval (neondb_owner).
-- Többször is lefuttatható: ami már megvan, azt nem bántja.
-- (Új adatbázisnál nem kell: az npm run db:setup ezt is létrehozza.)
-- =====================================================================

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

-- Az alkalmazás olvashat, írhat, módosíthat – de TÖRÖLNI NEM tud bizonylatot
GRANT SELECT, INSERT, UPDATE ON bizonylatok TO foglalo_app;
REVOKE DELETE, TRUNCATE ON bizonylatok FROM foglalo_app;

-- Ellenőrzés – elvárt eredmény: true, true, true, false
SELECT
  has_table_privilege('foglalo_app', 'bizonylatok', 'SELECT') AS can_select,
  has_table_privilege('foglalo_app', 'bizonylatok', 'INSERT') AS can_insert,
  has_table_privilege('foglalo_app', 'bizonylatok', 'UPDATE') AS can_update,
  has_table_privilege('foglalo_app', 'bizonylatok', 'DELETE') AS can_delete;
