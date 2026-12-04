// Honnan jönnek a foglalt időpontok? Ha van adatbázis, onnan; ha nincs, a tesztadatokból.
// Így az alkalmazás adatbázis nélkül is kipróbálható (tesztüzem).
import "server-only";
import { foglalasiSzabalyok } from "./salon";
import { budapestiMost, type Foglalas } from "./idopontok";
import { tesztFoglalasok } from "./tesztFoglalasok";
import { vanAdatbazis, foglaltIdopontok, letiltottSavok } from "./adatbazis";

// A vendég szemszögéből minden "foglalt", ami nem választható: a valódi foglalások ÉS a
// letiltott időszakok (szabadság stb.). A böngésző nem tudja megkülönböztetni a kettőt –
// így azt sem látja, hogy a szalon miért zárt.
export async function aktualisFoglalasok(): Promise<Foglalas[]> {
  if (vanAdatbazis) {
    const [foglalasok, letiltasok] = await Promise.all([
      foglaltIdopontok(foglalasiSzabalyok.foglalhatoNapok),
      letiltottSavok(foglalasiSzabalyok.foglalhatoNapok),
    ]);
    return [...foglalasok, ...letiltasok];
  }
  return tesztFoglalasok(budapestiMost().datum);
}

export { vanAdatbazis };
