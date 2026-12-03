"use client";
// Számla / nyugta kiállítása egy lezajlott foglalásról.
// A tényleges kiállítást a szerver végzi (bizonylatKiallitasa), amely:
//  1. ellenőrzi a bejelentkezést, 2. az adatbázisban "lefoglalja" a bizonylatot (dupla tiltás),
//  3. csak ezután hívja a Számlázz.hu-t.
// A gomb itt csak kényelmi védelem (amíg fut, nem lehet újra megnyomni) – a valódi védelem a szerveren van.

import { useState, useTransition } from "react";
import { bizonylatKiallitasa } from "@/app/admin/actions";
import type { AdminBizonylat } from "@/lib/adatbazis";

type Props = {
  id: number;
  alapOsszegFt: number;
  szamlatKer: boolean;
  bizonylat: AdminBizonylat | null;
  // true = éles Számlázz.hu-fiók: a bizonylat valódi lesz (ezt a megerősítésben külön kiírjuk)
  eles: boolean;
};

const TIPUS_NEV = { szamla: "Számla", nyugta: "Nyugta" } as const;

export default function BizonylatPanel({ id, alapOsszegFt, szamlatKer, bizonylat, eles }: Props) {
  const [nyitva, setNyitva] = useState(false);
  const [osszeg, setOsszeg] = useState(String(alapOsszegFt));
  const [fizmod, setFizmod] = useState<"keszpenz" | "atutalas" | null>(null);
  const [uzenet, setUzenet] = useState<{ ok: boolean; szoveg: string } | null>(null);
  const [folyamatban, inditas] = useTransition();

  // Már kész: csak megmutatjuk, gomb nincs → második kiállítás a felületről sem indítható
  if (bizonylat?.statusz === "kesz") {
    return (
      <div className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-100">
        ✓ {TIPUS_NEV[bizonylat.tipus]} kiállítva: <strong>{bizonylat.bizonylatszam}</strong>
        {bizonylat.uzenet && <span className="mt-1 block text-amber-700">{bizonylat.uzenet}</span>}
      </div>
    );
  }
  if (bizonylat?.statusz === "folyamatban") {
    return (
      <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-100">
        A bizonylat kiállítása folyamatban… (Ha percek óta így áll, nézd meg a Számlázz.hu-ban.)
      </p>
    );
  }

  const tipus = szamlatKer ? "számla" : "nyugta";
  const osszegSzam = Number(osszeg);
  const osszegJo = Number.isInteger(osszegSzam) && osszegSzam >= 1 && osszegSzam <= 1_000_000;

  function kiallitas() {
    if (!fizmod || !osszegJo) return;
    const fizmodSzoveg = fizmod === "keszpenz" ? "készpénz" : "átutalás";
    if (
      !window.confirm(
        (eles
          ? `⚠ ÉLES SZÁMLÁZÁS – VALÓDI bizonylat készül, a NAV-hoz kerül, és nem törölhető!\n\n`
          : `TESZT számlázás – a bizonylat nem valódi.\n\n`) +
          `Biztosan kiállítod?\n\n${tipus.toUpperCase()}: ${osszegSzam.toLocaleString("hu-HU")} Ft, ${fizmodSzoveg}\n\n` +
          `A Számlázz.hu e-mailben elküldi a vendégnek. Egy foglaláshoz csak egy bizonylat lehet.`
      )
    ) {
      return;
    }
    setUzenet(null);
    inditas(async () => {
      const e = await bizonylatKiallitasa({ id, osszegFt: osszegSzam, fizmod });
      setUzenet({ ok: e.ok, szoveg: e.uzenet });
      if (e.ok) setNyitva(false);
    });
  }

  return (
    <div className="mt-3">
      {bizonylat?.statusz === "hiba" && !uzenet && (
        <p className="mb-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-100">
          Az előző próba nem sikerült: {bizonylat.uzenet}
        </p>
      )}
      {uzenet && (
        <p
          className={`mb-2 rounded-xl px-3 py-2 text-sm ring-1 ${
            uzenet.ok ? "bg-emerald-50 text-emerald-800 ring-emerald-100" : "bg-rose-50 text-rose-800 ring-rose-100"
          }`}
        >
          {uzenet.szoveg}
        </p>
      )}

      {!nyitva ? (
        <button
          type="button"
          onClick={() => setNyitva(true)}
          className="rounded-full bg-stone-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-stone-700"
        >
          Fizetve – {tipus} kiállítása
        </button>
      ) : (
        <div className="space-y-3 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
          <p className="text-sm text-stone-600">
            {szamlatKer ? (
              <>
                A vendég <strong>számlát kért</strong> – számla készül a megadott címre.
              </>
            ) : (
              <>
                <strong>Nyugta</strong> készül (a vendég nem kért számlát).
              </>
            )}
          </p>

          <label className="block text-sm">
            <span className="font-medium text-stone-700">Végösszeg (Ft)</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={osszeg}
              onChange={(e) => setOsszeg(e.target.value)}
              className="mt-1 w-40 rounded-lg border border-stone-300 bg-white px-3 py-1.5"
            />
            {!osszegJo && <span className="mt-1 block text-rose-600">1 és 1 000 000 közötti egész szám.</span>}
          </label>

          <fieldset className="text-sm">
            <legend className="font-medium text-stone-700">Fizetési mód</legend>
            <div className="mt-1 flex gap-4">
              {(
                [
                  ["keszpenz", "Készpénz"],
                  ["atutalas", "Átutalás"],
                ] as const
              ).map(([ertek, cimke]) => (
                <label key={ertek} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`fizmod-${id}`}
                    checked={fizmod === ertek}
                    onChange={() => setFizmod(ertek)}
                    className="accent-rose-600"
                  />
                  {cimke}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={kiallitas}
              disabled={folyamatban || !fizmod || !osszegJo}
              className="rounded-full bg-rose-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {folyamatban ? "Kiállítás…" : `${tipus[0].toUpperCase()}${tipus.slice(1)} kiállítása és küldése`}
            </button>
            <button
              type="button"
              onClick={() => setNyitva(false)}
              disabled={folyamatban}
              className="rounded-full px-4 py-1.5 text-sm text-stone-600 ring-1 ring-stone-300 disabled:opacity-50"
            >
              Mégse
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
