-- =====================================================================
-- 5. migráció: az e-mail-cím ne legyen kötelező
-- Ok: a szalon az adminban telefonos / Messenger-es foglalást is felvihet, és ilyenkor
-- nem mindig van meg a vendég e-mail-címe. Üres e-mail = '' (üres szöveg).
-- (Az online foglalásnál az e-mail továbbra is kötelező – ezt az alkalmazás ellenőrzi.)
-- Futtatás: Neon konzol → SQL Editor (a projekt fő ágán, neondb adatbázis).
-- Többször is lefuttatható.
-- =====================================================================

ALTER TABLE foglalasok DROP CONSTRAINT IF EXISTS foglalasok_email_check;
ALTER TABLE foglalasok ADD CONSTRAINT foglalasok_email_check
  CHECK (email = '' OR char_length(email) BETWEEN 3 AND 254);

-- Ellenőrzés – elvárt eredmény egy sor:
-- CHECK (((email = ''::text) OR ((char_length(email) >= 3) AND (char_length(email) <= 254))))
SELECT pg_get_constraintdef(oid) AS szabaly
FROM pg_constraint
WHERE conrelid = 'foglalasok'::regclass AND conname = 'foglalasok_email_check';
