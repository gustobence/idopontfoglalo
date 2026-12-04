// Admin főoldal: /admin  (közelgő foglalások)  és  /admin?nezet=korabbi  (korábbiak)
// Csak bejelentkezve érhető el – a védelem a szerveren történik (adminKell).
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { szalon, formazAr, szalonTesztadatokkal } from "@/lib/salon";
import { emailBeallitva } from "@/lib/email";
import { formazTelefon } from "@/lib/validacio";
import { hibaNaplo } from "@/lib/naplo";
import { budapestiMost, formazDatum, napHozzaad } from "@/lib/idopontok";
import { adminKell } from "@/lib/auth";
import { vanAdatbazis, adminFoglalasok, regiFoglalasokAnonimizalasa, type AdminFoglalas } from "@/lib/adatbazis";
import { FOGLALAS_MEGORZES_NAP } from "@/lib/adatkezeles";
import { kilepes } from "./actions";
import LemondasGomb from "@/components/admin/LemondasGomb";
import BizonylatPanel from "@/components/admin/BizonylatPanel";
import { szamlazasUzem, type SzamlazasUzem } from "@/lib/szamlazas";

// A Számlázz.hu-hívások (kiállítás + e-mail-küldés) együtt akár 40 mp-ig is tarthatnak – ennyi ideje
// legyen a szervernek, mielőtt a tárhely megszakítaná (az oldal Server Actionjeire is vonatkozik).
export const maxDuration = 60;

export const metadata: Metadata = {
  title: `Admin – ${szalon.nev}`,
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<{ nezet?: string | string[] }> };

export default function AdminOldal({ searchParams }: Props) {
  return (
    <Suspense fallback={<p className="py-24 text-center text-stone-500">Betöltés…</p>}>
      <AdminTartalom searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminTartalom({ searchParams }: Props) {
  // 0. Ez az oldal mindig a kérés pillanatában készül (pontos idő, friss adatok)
  await connection();
  // 1. Védelem: aki nincs bejelentkezve, átirányítjuk a belépéshez
  await adminKell();

  const { nezet: nezetParam } = await searchParams;
  const nezet = nezetParam === "korabbi" ? "korabbi" : "kozelgo";
  const ma = budapestiMost().datum;
  const holnap = napHozzaad(ma, 1);
  // Melyik Számlázz.hu-fiókkal dolgozunk? (teszt / éles) – a fejlécben és a kiállításnál is látszik
  const uzem = szamlazasUzem();

  // 2. Adattakarékosság: a megőrzési időn túli foglalások személyes adatainak törlése.
  //    Minden admin-megnyitáskor lefut (gyors, és ha nincs mit törölni, nem csinál semmit).
  //    Ha hibára fut, az admin attól még működjön – csak naplózzuk.
  if (vanAdatbazis) {
    try {
      const db = await regiFoglalasokAnonimizalasa(FOGLALAS_MEGORZES_NAP);
      if (db > 0) console.info(`${db} régi foglalás személyes adatai törölve.`);
    } catch (hiba) {
      hibaNaplo("A régi foglalások adatainak törlése sikertelen", hiba);
    }
  }

  // 3. Adatok
  const foglalasok = vanAdatbazis ? await adminFoglalasok(nezet) : [];

  // 3/b. Hiányzó beállítások – hogy semmi ne "csendben" maradjon ki
  const figyelmeztetesek: string[] = [];
  if (!emailBeallitva()) {
    figyelmeztetesek.push("Az e-mail-küldés nincs beállítva (BREVO_API_KULCS / EMAIL_FELADO / EMAIL_SZALON_ERTESITES): új foglalásról nem kapsz levelet, a vendég sem.");
  }
  if (!process.env.OLDAL_URL) {
    figyelmeztetesek.push("Az OLDAL_URL nincs beállítva: a vendég levelében nem lesz lemondó link és adatkezelési link.");
  }
  if (!process.env.CRON_SECRET) {
    figyelmeztetesek.push("A CRON_SECRET nincs beállítva: a napi karbantartás (adattörlés, emlékeztetők) nem fut automatikusan.");
  }
  if (szalonTesztadatokkal) {
    figyelmeztetesek.push("A szalon címe vagy telefonszáma még a demó tesztadata (NEXT_PUBLIC_SZALON_CIM / _TELEFON).");
  }
  if (uzem === "ismeretlen") {
    figyelmeztetesek.push('Van Számlázz.hu-kulcs, de a SZAMLAZZ_UZEM nincs megadva ("teszt" vagy "eles") – addig nem lehet bizonylatot kiállítani.');
  }
  const aktivak = foglalasok.filter((f) => f.statusz === "aktiv");
  const maiAktiv = aktivak.filter((f) => f.datum === ma).length;

  // 4. Napok szerinti csoportosítás (a sorrend megmarad)
  const napok = new Map<string, AdminFoglalas[]>();
  for (const f of foglalasok) {
    napok.set(f.datum, [...(napok.get(f.datum) ?? []), f]);
  }

  return (
    <>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-rose-600">Admin</p>
            <h1 className="font-semibold text-stone-900">{szalon.nev}</h1>
          </div>
          <UzemCimke uzem={uzem} />
          <form action={kilepes}>
            <button className="rounded-full border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:border-stone-400">
              Kilépés
            </button>
          </form>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
        {figyelmeztetesek.length > 0 && (
          <div className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
            <p className="font-semibold">Beállítás hiányzik:</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {figyelmeztetesek.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        )}
        {!vanAdatbazis && (
          <p className="mb-6 rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-800 ring-1 ring-sky-100">
            Nincs adatbázis beállítva (tesztüzem) – itt nem jelennek meg foglalások.
          </p>
        )}

        {/* Összesítő */}
        {nezet === "kozelgo" && (
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <p className="text-sm text-stone-500">Mai foglalások</p>
              <p className="mt-1 text-3xl font-semibold text-stone-900">{maiAktiv}</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <p className="text-sm text-stone-500">Összes közelgő</p>
              <p className="mt-1 text-3xl font-semibold text-stone-900">{aktivak.length}</p>
            </div>
          </div>
        )}

        {/* Nézetváltó */}
        <nav className="mt-6 flex flex-wrap items-center gap-2 text-sm">
          <NezetLink aktiv={nezet === "kozelgo"} href="/admin" cim="Közelgő" />
          <NezetLink aktiv={nezet === "korabbi"} href="/admin?nezet=korabbi" cim="Korábbiak (60 nap)" />
          <NezetLink aktiv={false} href="/admin/letiltasok" cim="Letiltott időszakok" />
          {/* telefonon / Messengeren kapott foglalás felvitele */}
          <Link
            href="/admin/uj-foglalas"
            className="rounded-full bg-rose-600 px-4 py-2 font-medium text-white hover:bg-rose-700 sm:ml-auto"
          >
            + Új foglalás
          </Link>
        </nav>

        {/* Foglalások napok szerint */}
        {napok.size === 0 ? (
          <p className="mt-10 text-center text-stone-500">
            {nezet === "kozelgo" ? "Nincs közelgő foglalás." : "Az elmúlt 60 napban nem volt foglalás."}
          </p>
        ) : (
          <div className="mt-6 space-y-8">
            {[...napok].map(([datum, napiFoglalasok]) => (
              <section key={datum}>
                <h2 className="flex items-baseline gap-2 text-lg font-semibold text-stone-900">
                  {formazDatum(datum, { month: "long", day: "numeric", weekday: "long" })}
                  {datum === ma && <Cimke>ma</Cimke>}
                  {datum === holnap && <Cimke>holnap</Cimke>}
                </h2>
                <ul className="mt-3 space-y-3">
                  {napiFoglalasok.map((f) => (
                    <FoglalasKartya key={f.id} f={f} lemondhato={nezet === "kozelgo"} uzem={uzem} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}

        <p className="mt-12 text-center text-xs text-stone-500">
          <Link href="/" className="hover:text-rose-600">
            Nyilvános oldal megnyitása
          </Link>
        </p>
      </main>
    </>
  );
}

function FoglalasKartya({ f, lemondhato, uzem }: { f: AdminFoglalas; lemondhato: boolean; uzem: SzamlazasUzem }) {
  const lemondva = f.statusz === "lemondva";
  return (
    <li
      className={`rounded-2xl border bg-white p-4 sm:p-5 ${
        lemondva ? "border-stone-200 opacity-60" : "border-stone-200"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className={`text-lg font-semibold text-stone-900 ${lemondva ? "line-through" : ""}`}>
            {f.kezdes}–{f.vege} · {f.szolgaltatasNev}
          </p>
          <p className="text-sm text-stone-500">
            {formazAr(f.arFt)}
            {f.szamlatKer && <span className="ml-2 text-rose-600">· számlát kér</span>}
          </p>
        </div>
        {lemondva ? (
          <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-500">
            Lemondva
          </span>
        ) : (
          // Amiről már van (vagy épp készül) bizonylat, azt nem lehet lemondani; és ami már
          // elkezdődött (lezajlott), azt sem – különben véletlenül eltűnne a számlázás lehetősége
          lemondhato &&
          !f.elkezdodott &&
          (!f.bizonylat || f.bizonylat.statusz === "hiba") && (
            <LemondasGomb id={f.id} leiras={`${f.kezdes} – ${f.nev}`} vanEmail={f.email.trim() !== ""} />
          )
        )}
      </div>

      <div className="mt-3 grid gap-1 text-sm text-stone-700 sm:grid-cols-3">
        <p className="font-medium">{f.nev}</p>
        <a href={`tel:${f.telefon.replace(/[\s\-()/]/g, "")}`} className="text-rose-700 hover:underline">
          {formazTelefon(f.telefon)}
        </a>
        {/* az adminban felvitt foglalásnál az e-mail hiányozhat */}
        {f.email ? (
          <a href={`mailto:${f.email}`} className="truncate text-rose-700 hover:underline">
            {f.email}
          </a>
        ) : (
          <span className="text-stone-500">nincs e-mail</span>
        )}
      </div>
      {f.megjegyzes && (
        <p className="mt-3 rounded-xl bg-stone-50 px-3 py-2 text-sm text-stone-600">„{f.megjegyzes}”</p>
      )}
      {/* Számla / nyugta: csak aktív, már elkezdődött (lezajlott) foglalásnál */}
      {!lemondva && f.elkezdodott && (
        <BizonylatPanel
          id={f.id}
          alapOsszegFt={f.arFt}
          szamlatKer={f.szamlatKer}
          bizonylat={f.bizonylat}
          eles={uzem === "eles"}
          szamlazzBe={uzem === "teszt" || uzem === "eles"}
          vanEmail={f.email.trim() !== ""}
        />
      )}
    </li>
  );
}

function NezetLink({ aktiv, href, cim }: { aktiv: boolean; href: string; cim: string }) {
  return (
    <Link
      href={href}
      className={`rounded-full px-4 py-2 ${
        aktiv ? "bg-stone-900 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200 hover:ring-stone-300"
      }`}
    >
      {cim}
    </Link>
  );
}

// A fejléc jelzése: egy pillantásra látszik, hogy a számla gomb valódi számlát készít-e
function UzemCimke({ uzem }: { uzem: SzamlazasUzem }) {
  const megjelenes: Record<SzamlazasUzem, { szoveg: string; stilus: string; magyarazat: string }> = {
    nincs: {
      szoveg: "Számlázás kikapcsolva",
      stilus: "bg-stone-100 text-stone-600 ring-stone-200",
      magyarazat: "Nincs SZAMLAZZ_AGENT_KULCS – bizonylat nem készülhet.",
    },
    teszt: {
      szoveg: "TESZT számlázás",
      stilus: "bg-amber-100 text-amber-900 ring-amber-300",
      magyarazat: "Számlázz.hu tesztfiók: a bizonylatok nem valódiak, nem mennek a NAV-hoz.",
    },
    eles: {
      szoveg: "ÉLES számlázás",
      stilus: "bg-red-600 text-white ring-red-700",
      magyarazat: "Éles Számlázz.hu-fiók: minden kiállított bizonylat VALÓDI, a NAV-hoz kerül.",
    },
    ismeretlen: {
      szoveg: "Számlázás: mód nincs megadva",
      stilus: "bg-red-50 text-red-800 ring-red-300",
      magyarazat: 'Állítsd be a SZAMLAZZ_UZEM értékét ("teszt" vagy "eles"). Addig nem lehet kiállítani.',
    },
  };
  const m = megjelenes[uzem];
  // A magyarázat a "title"-ben (egérrel) és képernyőolvasónak is elérhető; telefonon a figyelmeztető
  // dobozban jelenik meg, ha teendő van.
  return (
    <span title={m.magyarazat} aria-label={`${m.szoveg}: ${m.magyarazat}`} className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${m.stilus}`}>
      {m.szoveg}
    </span>
  );
}

function Cimke({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-600">{children}</span>
  );
}
