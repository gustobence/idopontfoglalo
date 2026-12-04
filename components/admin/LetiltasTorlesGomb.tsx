"use client";
// Letiltás feloldása (törlése) megerősítéssel. A törlést a szerver végzi (letiltasFeloldasa),
// amely előbb ellenőrzi, hogy be vagy-e jelentkezve.

import { useState, useTransition } from "react";
import { letiltasFeloldasa } from "@/app/admin/actions";

export default function LetiltasTorlesGomb({ id, leiras }: { id: number; leiras: string }) {
  const [folyamatban, inditas] = useTransition();
  const [hiba, setHiba] = useState<string | null>(null);

  function kattintas() {
    if (!window.confirm(`Feloldod ezt a letiltást?\n\n${leiras}\n\nEz az idő újra foglalható lesz.`)) return;
    setHiba(null);
    inditas(async () => {
      const e = await letiltasFeloldasa(id);
      if (!e.ok) setHiba(e.uzenet);
    });
  }

  return (
    <div className="text-right">
      <button
        type="button"
        onClick={kattintas}
        disabled={folyamatban}
        className="rounded-full border border-stone-300 px-4 py-1.5 text-sm text-stone-700 hover:border-stone-400 disabled:opacity-50"
      >
        {folyamatban ? "Feloldás…" : "Feloldás"}
      </button>
      {hiba && <p className="mt-1 max-w-48 text-xs text-rose-600">{hiba}</p>}
    </div>
  );
}
