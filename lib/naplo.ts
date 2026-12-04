// Hibák naplózása SZEMÉLYES ADAT NÉLKÜL.
// Egy adatbázis-hiba (PostgresError) részletei között benne lehet a teljes sor – a vendég neve,
// telefonszáma, e-mail-címe ("Failing row contains ..."). Ez a szerver naplójába kerülne, ahol
// nem kontrolláljuk, ki látja és meddig marad meg. Ezért csak a hiba KÓDJÁT és nevét írjuk ki.
import "server-only";
import { PostgresError } from "postgres";

export function hibaLeirasa(hiba: unknown): string {
  if (hiba instanceof PostgresError) {
    // pl. "23514 foglalasok_telefon_check" – ebből a fejlesztő tudja, mi a baj, de személyes adat nincs benne
    return `Postgres ${hiba.code}${hiba.constraint_name ? ` ${hiba.constraint_name}` : ""}`;
  }
  if (hiba instanceof Error) return `${hiba.name}: ${hiba.message}`;
  return "ismeretlen hiba";
}

export function hibaNaplo(szoveg: string, hiba: unknown): void {
  console.error(`${szoveg}: ${hibaLeirasa(hiba)}`);
}
