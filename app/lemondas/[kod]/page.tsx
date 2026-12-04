// A vendég lemondó oldala: /lemondas/<titkos kód>  (a link a visszaigazoló levélben van)
// A link MEGNYITÁSA még nem mond le semmit – ehhez a gombot kell megnyomni. Ez azért fontos,
// mert egyes levelezőprogramok és vírusirtók a linkeket automatikusan megnyitják ellenőrzésre.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { szalon } from "@/lib/salon";
import { formazDatum } from "@/lib/idopontok";
import { vanAdatbazis, foglalasLemondoKoddal } from "@/lib/adatbazis";
import { kodFormaHelyes, kodLenyomat, LEMONDAS_HATARIDO_ORA } from "@/lib/lemondoKod";
import LemondasGombVendeg from "@/components/LemondasGombVendeg";

export const metadata: Metadata = {
  title: `Foglalás lemondása – ${szalon.nev}`,
  robots: { index: false, follow: false },
  // A titkos kód a címben van: ne küldje tovább a böngésző más oldalaknak (Referer fejléc)
  referrer: "no-referrer",
};

type Props = { params: Promise<{ kod: string }> };

export default function LemondasOldal({ params }: Props) {
  return (
    <>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center px-4 py-3">
          <Link href="/" className="font-semibold tracking-tight text-stone-900">
            {szalon.nev}
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10">
        <Suspense fallback={<p className="py-16 text-center text-stone-500">Betöltés…</p>}>
          <LemondasTartalom params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function LemondasTartalom({ params }: Props) {
  await connection(); // mindig a kérés pillanatában készül (friss állapot, pontos idő)
  const { kod } = await params;

  const foglalas =
    vanAdatbazis && kodFormaHelyes(kod) ? await foglalasLemondoKoddal(kodLenyomat(kod), LEMONDAS_HATARIDO_ORA) : null;

  if (!foglalas) {
    return (
      <Doboz cim="Nem található foglalás">
        <p>
          Ez a lemondó link érvénytelen. Ha le szeretnéd mondani a foglalásodat, kérlek, hívd a szalont:{" "}
          <Telefon />.
        </p>
      </Doboz>
    );
  }

  const idopont = `${formazDatum(foglalas.datum, { month: "long", day: "numeric", weekday: "long" })}, ${foglalas.kezdes}–${foglalas.vege}`;
  const adatok = (
    <dl className="mt-4 space-y-1 rounded-xl bg-stone-50 px-4 py-3 text-sm">
      <div>
        <dt className="inline text-stone-500">Szolgáltatás: </dt>
        <dd className="inline font-medium text-stone-900">{foglalas.szolgaltatasNev}</dd>
      </div>
      <div>
        <dt className="inline text-stone-500">Időpont: </dt>
        <dd className="inline font-medium text-stone-900">{idopont}</dd>
      </div>
    </dl>
  );

  if (foglalas.statusz === "lemondva") {
    return (
      <Doboz cim="A foglalás le van mondva">
        <p>Ez az időpont már nem él, a szalon is látja a lemondást.</p>
        {adatok}
        <p className="mt-4">
          Ha új időpontot szeretnél,{" "}
          <Link href="/#szolgaltatasok" className="text-rose-700 underline">
            itt foglalhatsz
          </Link>
          .
        </p>
      </Doboz>
    );
  }

  if (!foglalas.lemondhato) {
    return (
      <Doboz cim="Online már nem mondható le">
        {adatok}
        <p className="mt-4">
          A kezdés előtt {LEMONDAS_HATARIDO_ORA} órán belül a foglalást csak telefonon lehet lemondani. Kérlek, hívd a
          szalont: <Telefon />.
        </p>
      </Doboz>
    );
  }

  return (
    <Doboz cim="Foglalás lemondása">
      <p>Kedves {foglalas.nev}! Biztosan le szeretnéd mondani ezt a foglalást?</p>
      {adatok}
      <LemondasGombVendeg kod={kod} />
    </Doboz>
  );
}

function Doboz({ cim, children }: { cim: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-6 text-stone-700">
      <h1 className="mb-3 text-xl font-semibold text-stone-900">{cim}</h1>
      {children}
    </section>
  );
}

function Telefon() {
  return (
    <a href={`tel:${szalon.telefon.replace(/[\s\-()/]/g, "")}`} className="font-medium text-rose-700 underline">
      {szalon.telefon}
    </a>
  );
}
