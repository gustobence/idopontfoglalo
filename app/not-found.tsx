// Magyar "Nincs ilyen oldal" (404) – például elgépelt cím vagy régi link esetén.
import Link from "next/link";
import { szalon } from "@/lib/salon";

export default function NincsIlyenOldal() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <p className="text-sm font-medium uppercase tracking-[0.3em] text-rose-600">404</p>
      <h1 className="mt-3 text-2xl font-semibold text-stone-900">Ez az oldal nem található</h1>
      <p className="mt-3 text-stone-600">
        Lehet, hogy elgépelődött a cím, vagy a link már nem él. Időpontot a főoldalon foglalhatsz, kérdés esetén
        hívj minket: <a href={`tel:${szalon.telefon.replace(/[^+0-9]/g, "")}`} className="text-rose-700 underline">{szalon.telefon}</a>
      </p>
      <Link href="/" className="mt-8 rounded-full bg-rose-600 px-6 py-3 font-medium text-white hover:bg-rose-700">
        Vissza a főoldalra
      </Link>
    </main>
  );
}
