// Letiltott időszak (szabadság, betegség, magánprogram) ellenőrzése.
// Tiszta függvény: nem olvas adatbázist vagy órát → könnyű tesztelni (letiltas.test.ts).
//
// Két fajtája van:
//  - egész nap(ok):  pl. dec. 24. – dec. 26. → 24-e 00:00-tól 27-e 00:00-ig
//  - órák:           pl. dec. 10. 14:00 – dec. 10. 16:00 (több napon át is folytatódhat)

// A ".ts" végződés kell, hogy az automatikus tesztek (node --test) is megtalálják a fájlt
import { napHozzaad } from "./idopontok.ts";

export type LetiltasBemenet = {
  tolDatum: string; // "2026-12-24"
  igDatum: string; // "2026-12-26"
  egeszNap: boolean;
  tolIdo: string; // "14:00" (egész napnál nem számít)
  igIdo: string; // "16:00"
  ok: string; // csak az adminnak látszik
};

// Az ellenőrzött időszak: budapesti helyi idő szerint, mettől meddig ("[)" – a vég már szabad)
export type LetiltasIdoszak = {
  kezdDatum: string;
  kezdIdo: string;
  vegDatum: string;
  vegIdo: string;
  ok: string;
};

export const LETILTAS_MAX_NAP = 366;

const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const IDO = /^([01]\d|2[0-3]):[0-5]\d$/;

// Valódi naptári nap-e? (A "2026-02-30"-at a regex átengedné.)
function letezoDatum(d: string): boolean {
  return DATUM.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
}

function napokKozott(tol: string, ig: string): number {
  return (Date.parse(`${ig}T00:00:00Z`) - Date.parse(`${tol}T00:00:00Z`)) / 86_400_000;
}

export function letiltasEllenorzes(
  b: LetiltasBemenet,
  ma: string
): { ok: true; idoszak: LetiltasIdoszak } | { ok: false; hiba: string } {
  if (!letezoDatum(b.tolDatum) || !letezoDatum(b.igDatum)) {
    return { ok: false, hiba: "Adj meg érvényes dátumokat." };
  }
  if (b.igDatum < b.tolDatum) {
    return { ok: false, hiba: "A záró nap nem lehet a kezdő nap előtt." };
  }
  if (b.igDatum < ma) {
    return { ok: false, hiba: "Múltbeli időszakot nem kell letiltani." };
  }
  if (napokKozott(b.tolDatum, b.igDatum) >= LETILTAS_MAX_NAP) {
    return { ok: false, hiba: `Egyszerre legfeljebb ${LETILTAS_MAX_NAP} napot lehet letiltani.` };
  }
  const ok = b.ok.trim();
  if (ok.length > 100) {
    return { ok: false, hiba: "A megjegyzés legfeljebb 100 karakter lehet." };
  }

  if (b.egeszNap) {
    // A záró nap is teljesen le van tiltva → a vég a következő nap 00:00
    return {
      ok: true,
      idoszak: { kezdDatum: b.tolDatum, kezdIdo: "00:00", vegDatum: napHozzaad(b.igDatum, 1), vegIdo: "00:00", ok },
    };
  }

  if (!IDO.test(b.tolIdo) || !IDO.test(b.igIdo)) {
    return { ok: false, hiba: "Adj meg érvényes időpontokat (óó:pp)." };
  }
  // Ugyanazon a napon a vég a kezdés után legyen (a dátum+idő szövegként is jól hasonlítható)
  if (`${b.igDatum} ${b.igIdo}` <= `${b.tolDatum} ${b.tolIdo}`) {
    return { ok: false, hiba: "A vége legyen később, mint a kezdete." };
  }
  return {
    ok: true,
    idoszak: { kezdDatum: b.tolDatum, kezdIdo: b.tolIdo, vegDatum: b.igDatum, vegIdo: b.igIdo, ok },
  };
}
