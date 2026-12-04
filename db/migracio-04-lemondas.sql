-- =====================================================================
-- 4. migráció: vendég általi online lemondás
-- Futtatás: Neon konzol → SQL Editor (a projekt fő ágán, neondb adatbázis).
-- Többször is lefuttatható (IF NOT EXISTS), nem ront el semmit.
-- =====================================================================

-- Minden új foglaláshoz tartozik egy titkos lemondó kód (a vendég levelében lévő linkben).
-- Az adatbázisban NEM maga a kód van, hanem a "lenyomata" (SHA-256): ha valaki
-- az adatbázist látná, abból sem tudna foglalást lemondani.
-- A régi foglalásoknál üres (NULL) – azokat csak az admin tudja lemondani.
ALTER TABLE foglalasok ADD COLUMN IF NOT EXISTS lemondo_kod_hash text UNIQUE;

-- Jogosultság: a foglalo_app már most is olvashatja / módosíthatja a foglalasok táblát
-- (SELECT, INSERT, UPDATE), így új jog nem kell.

-- Ellenőrzés – elvárt eredmény: egy sor, lemondo_kod_hash | text
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'foglalasok' AND column_name = 'lemondo_kod_hash';
