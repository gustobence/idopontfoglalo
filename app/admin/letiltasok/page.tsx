// Admin: letiltott időszakok (szabadság, betegség, magánprogram) – /admin/letiltasok
// Csak bejelentkezve érhető el – a védelem a szerveren történik (adminKell).
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { szalon } from "@/lib/salon";
import { budapestiMost, formazDatum } from "@/lib/idopontok";
import { adminKell } from "@/lib/auth";
import { vanAdatbazis, letiltasokListaja, type AdminLetiltas } from "@/lib/adatbazis";
import LetiltasUrlap from "@/components/admin/LetiltasUrlap";
import LetiltasTorlesGomb from "@/components/admin/LetiltasTorlesGomb";

export const metadata: Metadata = {
  title: `Letiltott időszakok – ${szalon.nev}`,
  robots: { index: false, follow: false },
};

export default function LetiltasokOldal() {
  return (
    <Suspense fallback={<p className="py-24 text-center text-stone-500">Betöltés…</p>}>
      <LetiltasokTartalom />
    </Suspense>
  );
}

async function LetiltasokTartalom() {
  await connection();
  await adminKell(); // védelem: aki nincs bejelentkezve, a belépéshez kerül

  const letiltasok = vanAdatbazis ? await letiltasokListaja() : [];
  const ma = budapestiMost().datum;

  return (
    <>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-rose-600">Admin</p>
            <p className="font-semibold text-stone-900">{szalon.nev}</p>
          </div>
          <Link href="/admin" className="text-sm text-stone-600 hover:text-rose-600">
            ← Foglalások
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
        <h1 className="text-2xl font-semibold text-stone-900">Letiltott időszakok</h1>
        <p className="mt-1 text-sm text-stone-600">
          Szabadság, betegség vagy magánprogram: ezekre az időkre a vendégek nem foglalhatnak.
          A megjegyzést csak te látod.
        </p>

        {!vanAdatbazis && (
          <p className="mt-6 rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-800 ring-1 ring-sky-100">
            Nincs adatbázis beállítva (tesztüzem) – letiltást nem lehet menteni.
          </p>
        )}

        <LetiltasUrlap ma={ma} />

        <h2 className="mt-10 text-lg font-semibold text-stone-900">Érvényes letiltások</h2>
        {letiltasok.length === 0 ? (
          <p className="mt-3 text-sm text-stone-500">Nincs letiltott időszak.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {letiltasok.map((l) => (
              <li
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4"
              >
                <div>
                  <p className="font-medium text-stone-900">{idoszakSzoveg(l)}</p>
                  {l.ok && <p className="text-sm text-stone-500">{l.ok}</p>}
                </div>
                <LetiltasTorlesGomb id={l.id} leiras={idoszakSzoveg(l)} />
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}

// Olvasható forma: "dec. 24., csütörtök – dec. 26., szombat (egész nap)" vagy "dec. 10. 14:00–16:00"
function idoszakSzoveg(l: AdminLetiltas): string {
  const nap = (d: string) => formazDatum(d, { month: "short", day: "numeric", weekday: "long" });
  const egeszNapos = l.kezdIdo === "00:00" && l.vegIdo === "00:00";
  if (egeszNapos) {
    // A vég "a következő nap 00:00" → az utolsó letiltott nap az előtte lévő
    const utolsoNap = new Date(Date.parse(`${l.vegDatum}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    return utolsoNap === l.kezdDatum
      ? `${nap(l.kezdDatum)} (egész nap)`
      : `${nap(l.kezdDatum)} – ${nap(utolsoNap)} (egész nap)`;
  }
  return l.kezdDatum === l.vegDatum
    ? `${nap(l.kezdDatum)} ${l.kezdIdo}–${l.vegIdo}`
    : `${nap(l.kezdDatum)} ${l.kezdIdo} – ${nap(l.vegDatum)} ${l.vegIdo}`;
}
