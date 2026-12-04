// Admin: új foglalás felvitele (telefonon, Messengeren, üzenetben érkezett) – /admin/uj-foglalas
// Csak bejelentkezve érhető el – a védelem a szerveren történik (adminKell).
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { szalon } from "@/lib/salon";
import { budapestiMost } from "@/lib/idopontok";
import { adminKell } from "@/lib/auth";
import { aktualisFoglalasok, vanAdatbazis } from "@/lib/foglalasok";
import AdminFoglalasUrlap from "@/components/admin/AdminFoglalasUrlap";

export const metadata: Metadata = {
  title: `Új foglalás – ${szalon.nev}`,
  robots: { index: false, follow: false },
};

export default function UjFoglalasOldal() {
  return (
    <Suspense fallback={<p className="py-24 text-center text-stone-500">Betöltés…</p>}>
      <UjFoglalasTartalom />
    </Suspense>
  );
}

async function UjFoglalasTartalom() {
  await connection();
  await adminKell(); // védelem: aki nincs bejelentkezve, a belépéshez kerül

  // A foglalt időpontok (és letiltások) – ebből számolja az űrlap a szabad időpontokat
  const foglalasok = await aktualisFoglalasok();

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

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8">
        <h1 className="text-2xl font-semibold text-stone-900">Új foglalás</h1>
        <p className="mt-1 text-sm text-stone-600">
          Telefonon, Messengeren vagy üzenetben kapott foglalás felvitele. Mentés után ezt az időpontot online már senki
          nem foglalhatja le.
        </p>
        {!vanAdatbazis && (
          <p className="mt-6 rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-800 ring-1 ring-sky-100">
            Nincs adatbázis beállítva (tesztüzem) – foglalást nem lehet menteni.
          </p>
        )}
        <AdminFoglalasUrlap foglalasok={foglalasok} most={budapestiMost()} />
      </main>
    </>
  );
}
