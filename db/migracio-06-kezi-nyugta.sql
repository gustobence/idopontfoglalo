-- =====================================================================
-- 6. migráció: kézi (papír) nyugta rögzítése
-- Ha a szalon a nyugtatömbből ad papír nyugtát, az adminban ezt rögzíteni lehet.
-- Ilyenkor NEM megy kérés a Számlázz.hu-hoz, de a foglaláshoz bizonylat tartozik → második
-- bizonylatot (pl. Számlázz.hu nyugtát) már nem lehet kiállítani rá.
-- Futtatás: Neon konzol → SQL Editor (a projekt fő ágán, neondb). Többször is lefuttatható.
-- FONTOS: a számlázás (02-es) migráció után kell futtatni.
-- =====================================================================

ALTER TABLE bizonylatok DROP CONSTRAINT IF EXISTS bizonylatok_tipus_check;
ALTER TABLE bizonylatok ADD CONSTRAINT bizonylatok_tipus_check
  CHECK (tipus IN ('szamla', 'nyugta', 'kezi_nyugta'));

-- Ellenőrzés – elvárt eredmény egy sor, benne: 'kezi_nyugta'
SELECT pg_get_constraintdef(oid) AS szabaly
FROM pg_constraint
WHERE conrelid = 'bizonylatok'::regclass AND conname = 'bizonylatok_tipus_check';
