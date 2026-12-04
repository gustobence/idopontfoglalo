"use client";
// Új letiltott időszak felvétele. Az ellenőrzést a böngésző is lefuttatja (azonnali visszajelzés),
// de a döntő ellenőrzés a szerveren történik (letiltasFelvetele).

import { useState, useTransition } from "react";
import { letiltasFelvetele } from "@/app/admin/actions";
import type { UtkozoFoglalas } from "@/lib/adatbazis";
import { letiltasEllenorzes } from "@/lib/letiltas";
import { formazDatum } from "@/lib/idopontok";
import { formazTelefon } from "@/lib/validacio";

const mezo = "mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base sm:text-sm"; // 16px mobilon: így az iPhone nem nagyít rá

export default function LetiltasUrlap({ ma }: { ma: string }) {
  const [tolDatum, setTolDatum] = useState(ma);
  const [igDatum, setIgDatum] = useState(ma);
  const [egeszNap, setEgeszNap] = useState(true);
  const [tolIdo, setTolIdo] = useState("12:00");
  const [igIdo, setIgIdo] = useState("14:00");
  const [ok, setOk] = useState("");
  const [uzenet, setUzenet] = useState<{ ok: boolean; szoveg: string } | null>(null);
  const [utkozok, setUtkozok] = useState<UtkozoFoglalas[]>([]);
  const [folyamatban, inditas] = useTransition();

  function mentes(e: React.FormEvent) {
    e.preventDefault();
    const bemenet = { tolDatum, igDatum, egeszNap, tolIdo, igIdo, ok };
    const ellenorzes = letiltasEllenorzes(bemenet, ma);
    if (!ellenorzes.ok) {
      setUzenet({ ok: false, szoveg: ellenorzes.hiba });
      return;
    }
    setUzenet(null);
    setUtkozok([]);
    inditas(async () => {
      const eredmeny = await letiltasFelvetele(bemenet);
      if (!eredmeny.ok) {
        setUzenet({ ok: false, szoveg: eredmeny.uzenet });
        return;
      }
      setUtkozok(eredmeny.utkozoFoglalasok);
      setUzenet({ ok: true, szoveg: "Letiltás elmentve. Erre az időre már nem lehet foglalni." });
      setOk("");
    });
  }

  return (
    <form onSubmit={mentes} className="mt-6 space-y-4 rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
      <h2 className="font-semibold text-stone-900">Új letiltás</h2>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="font-medium text-stone-700">Első nap</span>
          <input
            type="date"
            min={ma}
            value={tolDatum}
            onChange={(e) => {
              setTolDatum(e.target.value);
              // kényelem: ha a záró nap korábbi lenne, húzzuk utána
              if (e.target.value > igDatum) setIgDatum(e.target.value);
            }}
            className={mezo}
            required
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-stone-700">Utolsó nap</span>
          <input
            type="date"
            min={tolDatum}
            value={igDatum}
            onChange={(e) => setIgDatum(e.target.value)}
            className={mezo}
            required
          />
        </label>
      </div>

      <label className="flex items-center gap-2 text-sm text-stone-700">
        <input
          type="checkbox"
          checked={egeszNap}
          onChange={(e) => setEgeszNap(e.target.checked)}
          className="accent-rose-600"
        />
        Egész nap (minden napon zárva)
      </label>

      {!egeszNap && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="font-medium text-stone-700">Kezdete (az első napon)</span>
            <input type="time" step={1800} value={tolIdo} onChange={(e) => setTolIdo(e.target.value)} className={mezo} />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-stone-700">Vége (az utolsó napon)</span>
            <input type="time" step={1800} value={igIdo} onChange={(e) => setIgIdo(e.target.value)} className={mezo} />
          </label>
        </div>
      )}

      <label className="block text-sm">
        <span className="font-medium text-stone-700">Megjegyzés (nem kötelező, csak te látod)</span>
        <input
          type="text"
          maxLength={100}
          value={ok}
          onChange={(e) => setOk(e.target.value)}
          placeholder="pl. szabadság"
          className={mezo}
        />
      </label>

      <button
        type="submit"
        disabled={folyamatban}
        className="rounded-full bg-rose-600 px-5 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50"
      >
        {folyamatban ? "Mentés…" : "Letiltás mentése"}
      </button>

      {uzenet && (
        <p
          className={`rounded-xl px-3 py-2 text-sm ring-1 ${
            uzenet.ok ? "bg-emerald-50 text-emerald-800 ring-emerald-100" : "bg-rose-50 text-rose-800 ring-rose-100"
          }`}
        >
          {uzenet.szoveg}
        </p>
      )}

      {/* A letiltás a már meglévő foglalásokat NEM mondja le – ezeket külön jelezzük */}
      {utkozok.length > 0 && (
        <div className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
          <p className="font-medium">
            Figyelem: erre az időre már {utkozok.length} foglalás van. Ezek megmaradtak – hívd fel a vendéget,
            és ha kell, mondd le a foglalást a Foglalások oldalon.
          </p>
          <ul className="mt-1 list-disc pl-5">
            {utkozok.map((f) => (
              <li key={`${f.datum}-${f.kezdes}`}>
                {formazDatum(f.datum, { month: "long", day: "numeric", weekday: "short" })} {f.kezdes} – {f.nev} ({formazTelefon(f.telefon)})
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}
