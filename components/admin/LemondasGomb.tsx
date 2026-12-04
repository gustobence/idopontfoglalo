"use client";
// Lemondás gomb megerősítéssel. A tényleges lemondást a szerver végzi (lemondas művelet),
// amely előbb ellenőrzi, hogy be vagy-e jelentkezve.

import { useState, useTransition } from "react";
import { lemondas } from "@/app/admin/actions";

type Props = { id: number; leiras: string; vanEmail: boolean };

export default function LemondasGomb({ id, leiras, vanEmail }: Props) {
  const [folyamatban, inditas] = useTransition();
  const [uzenet, setUzenet] = useState<{ ok: boolean; szoveg: string } | null>(null);

  function kattintas() {
    // A böngésző beépített megerősítő ablaka – véletlen kattintás ellen
    const ertesites = vanEmail
      ? "A vendég e-mailben értesítést kap a lemondásról."
      : "A vendégnek nincs e-mail-címe, NEM kap értesítést – utána hívd fel!";
    if (
      !window.confirm(`Biztosan lemondod ezt a foglalást?\n\n${leiras}\n\nAz időpont újra foglalható lesz. ${ertesites}`)
    ) {
      return;
    }
    setUzenet(null);
    inditas(async () => {
      const eredmeny = await lemondas(id);
      setUzenet(eredmeny.uzenet ? { ok: eredmeny.ok, szoveg: eredmeny.uzenet } : null);
    });
  }

  return (
    <div className="text-right">
      <button
        type="button"
        onClick={kattintas}
        disabled={folyamatban}
        className="rounded-full border border-rose-200 px-4 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
      >
        {folyamatban ? "Lemondás…" : "Lemondás"}
      </button>
      {uzenet && (
        <p role={uzenet.ok ? "status" : "alert"} className={`mt-1 max-w-56 text-xs ${uzenet.ok ? "text-emerald-700" : "text-rose-600"}`}>
          {uzenet.szoveg}
        </p>
      )}
    </div>
  );
}
