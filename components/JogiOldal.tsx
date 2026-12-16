// Közös keret a jogi oldalakhoz (impresszum, ÁSZF): fejléc, cím, fejezetek, lábléc.
import Link from "next/link";
import { szalon } from "@/lib/salon";

export function JogiOldal({ cim, hatalyos, children }: { cim: string; hatalyos?: string; children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <Link href="/" className="font-semibold tracking-tight text-stone-900">
            {szalon.nev}
          </Link>
          <Link href="/" className="text-sm text-stone-600 hover:text-rose-600">
            ← Főoldal
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 text-stone-700">
        <h1 className="text-3xl font-semibold text-stone-900">{cim}</h1>
        {hatalyos && <p className="mt-2 text-sm text-stone-500">Hatályos: {hatalyos}</p>}
        {children}
      </main>

      <JogiLablec />
    </>
  );
}

// Lábléc a jogi oldalak linkjeivel (a főoldalon és a jogi oldalakon)
export function JogiLablec({ elotte }: { elotte?: React.ReactNode }) {
  return (
    <footer className="border-t border-stone-200 px-4 py-6 text-center text-sm text-stone-500">
      {elotte}
      <p className={elotte ? "mt-2" : undefined}>
        © {szalon.nev} ·{" "}
        <Link href="/aszf" className="hover:text-rose-600">
          ÁSZF
        </Link>{" "}
        ·{" "}
        <Link href="/adatkezeles" className="hover:text-rose-600">
          Adatkezelési tájékoztató
        </Link>{" "}
        ·{" "}
        <Link href="/impresszum" className="hover:text-rose-600">
          Impresszum
        </Link>
      </p>
    </footer>
  );
}

export function Fejezet({ cim, children }: { cim: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="mb-3 text-xl font-semibold text-stone-900">{cim}</h2>
      {children}
    </section>
  );
}

export function Sor({ cimke, children }: { cimke: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="inline text-stone-500">{cimke}: </dt>
      <dd className="inline text-stone-900">{children}</dd>
    </div>
  );
}
