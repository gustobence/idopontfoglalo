-- =====================================================================
-- 8. bővítés: kézzel kiállított számla rögzítése – MEGLÉVŐ adatbázishoz
-- Futtatás: Neon konzol → SQL Editor, a TULAJDONOS felhasználóval (neondb_owner).
-- Többször is lefuttatható. (Új adatbázisnál nem kell: az npm run db:setup ezt is létrehozza.)
-- =====================================================================

-- Új bizonylattípus: 'kezi_szamla' = a szalon a számlát maga állította ki (kézzel a Számlázz.hu-ban),
-- a program csak rögzíti, hogy elkészült
ALTER TABLE bizonylatok DROP CONSTRAINT IF EXISTS bizonylatok_tipus_check;
ALTER TABLE bizonylatok ADD CONSTRAINT bizonylatok_tipus_check
  CHECK (tipus IN ('szamla', 'nyugta', 'kezi_nyugta', 'kezi_szamla'));

-- Ellenőrzés – elvárt eredmény: a szabályban szerepel a 'kezi_szamla'
SELECT pg_get_constraintdef(oid) AS szabaly
FROM pg_constraint
WHERE conrelid = 'bizonylatok'::regclass AND conname = 'bizonylatok_tipus_check';
