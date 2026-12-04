"use client"; // a hibaoldal a böngészőben fut (a Next.js így írja elő)
// Magyar hibaoldal: ha egy oldal betöltése közben váratlan hiba történik (pl. az adatbázis
// épp nem érhető el), ezt látja a vendég az angol alapoldal helyett.
import Link from "next/link";
import { szalon } from "@/lib/salon";

export default function HibaOldal({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold text-stone-900">Hoppá, valami hiba történt</h1>
      <p className="mt-3 text-stone-600">
        Kérlek, próbáld újra egy kicsit később. Ha sürgős, hívj minket:{" "}
        <a href={`tel:${szalon.telefon.replace(/[^+0-9]/g, "")}`} className="text-rose-700 underline">
          {szalon.telefon}
        </a>
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-full bg-rose-600 px-6 py-3 font-medium text-white hover:bg-rose-700"
        >
          Újrapróbálom
        </button>
        <Link href="/" className="rounded-full px-6 py-3 font-medium text-stone-700 ring-1 ring-stone-300">
          Főoldal
        </Link>
      </div>
    </main>
  );
}
