"use client";
// A vendég lemondó oldalán az "Igen, lemondom" gomb. A lemondást a szerver végzi (vendegLemondas).

import { useState, useTransition } from "react";
import Link from "next/link";
import { vendegLemondas } from "@/app/lemondas/actions";

export default function LemondasGombVendeg({ kod }: { kod: string }) {
  const [folyamatban, inditas] = useTransition();
  const [hiba, setHiba] = useState<string | null>(null);

  function kattintas() {
    setHiba(null);
    inditas(async () => {
      const e = await vendegLemondas(kod);
      // Siker esetén a szerver frissíti az oldalt ("Ez a foglalás már le van mondva")
      if (!e.ok) setHiba(e.uzenet);
    });
  }

  return (
    <div className="mt-6 flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={kattintas}
        disabled={folyamatban}
        className="rounded-full bg-rose-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50"
      >
        {folyamatban ? "Lemondás…" : "Igen, lemondom"}
      </button>
      <Link href="/" className="rounded-full px-5 py-2.5 text-sm font-medium text-stone-700 ring-1 ring-stone-300 hover:ring-stone-400">
        Nem, megtartom
      </Link>
      {hiba && (
        <p role="alert" className="w-full text-sm text-rose-700">
          {hiba}
        </p>
      )}
    </div>
  );
}
