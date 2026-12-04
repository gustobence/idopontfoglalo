-- =====================================================================
-- Migráció: letiltott időszakok (szabadság, betegség stb.)
-- Futtatás: Neon konzol → SQL Editor, a TULAJDONOS felhasználóval (pl. neondb_owner).
-- Többször is lefuttatható (IF NOT EXISTS) – nem okoz bajt.
-- Minden adatbázisban kell, amelyen ez a kód fut (helyi fejlesztés ÉS a demó is).
-- =====================================================================

CREATE TABLE IF NOT EXISTS letiltasok (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  idoszak    tstzrange NOT NULL CHECK (NOT isempty(idoszak)),
  ok         text NOT NULL DEFAULT '' CHECK (char_length(ok) <= 100),
  letrehozva timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS letiltasok_idoszak_idx ON letiltasok USING gist (idoszak);

-- Az alkalmazás felhasználója: olvashat, felvehet és törölhet letiltást – módosítani nem kell.
GRANT SELECT, INSERT, DELETE ON letiltasok TO foglalo_app;
REVOKE UPDATE, TRUNCATE ON letiltasok FROM foglalo_app;

-- Ellenőrzés – elvárt eredmény: true, true, true, false
SELECT
  has_table_privilege('foglalo_app', 'letiltasok', 'SELECT') AS can_select,
  has_table_privilege('foglalo_app', 'letiltasok', 'INSERT') AS can_insert,
  has_table_privilege('foglalo_app', 'letiltasok', 'DELETE') AS can_delete,
  has_table_privilege('foglalo_app', 'letiltasok', 'UPDATE') AS can_update;
