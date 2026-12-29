"use client";
// A foglalás három lépése egy komponensben: 1. időpont (díszítés + nap + óra) → 2. adatok → 3. visszaigazolás.
// Az aktuális lépést és a választásokat állapotként (useState) tartjuk nyilván.
//
// Színek: a blokkok a szalon alapszíneinek (rózsaszín, bézs, szürke) halvány árnyalatait kapják,
// hogy jól elkülönüljenek egymástól, de az oldal letisztult maradjon.

import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  szalon,
  nyitvatartas,
  foglalasiSzabalyok,
  formazAr,
  formazArSav,
  formazIdotartam,
  diszitesek,
  diszitheto,
  osszesites,
  type Szolgaltatas,
} from "@/lib/salon";
import {
  szabadIdopontok,
  napHozzaad,
  budapestiMost,
  formazDatum,
  type Foglalas,
} from "@/lib/idopontok";
import { ellenorizAdatok, type FoglalasiAdatok, type Hibak } from "@/lib/validacio";
import { foglalasLetrehozasa } from "@/app/foglalas/actions";
import { LEMONDAS_HATARIDO_ORA } from "@/lib/lemondasSzabaly";
import Naptar from "@/components/Naptar";
import JoTudni from "@/components/JoTudni";

type Lepes = "idopont" | "adatok" | "kesz";

// A mezők sorrendje az űrlapon – hibánál az ELSŐ hibás mezőre ugrunk
const MEZO_SORREND: (keyof FoglalasiAdatok)[] = [
  "nev",
  "telefon",
  "email",
  "megjegyzes",
  "szamlaIrsz",
  "szamlaTelepules",
  "szamlaCim",
  "hozzajarulas",
];

// Akadálymentesség: a mező és a hibaüzenete összekötése (a képernyőolvasó felolvassa a hibát)
function mezoAria(mezo: keyof FoglalasiAdatok, hibak: Hibak) {
  return {
    id: `mezo-${mezo}`,
    "aria-invalid": hibak[mezo] ? true : undefined,
    "aria-describedby": hibak[mezo] ? `mezo-${mezo}-hiba` : undefined,
  };
}

type Props = {
  szolgaltatas: Szolgaltatas;
  foglalasok: Foglalas[]; // a szervertől: csak a foglalt időpontok, személyes adat nélkül
  tesztuzem: boolean; // true = nincs még adatbázis beállítva
};

const uresAdatok: FoglalasiAdatok = {
  nev: "",
  telefon: "",
  email: "",
  megjegyzes: "",
  hozzajarulas: false,
  szamlatKer: false,
  szamlaIrsz: "",
  szamlaTelepules: "",
  szamlaCim: "",
};

export default function FoglalasFolyamat({ szolgaltatas, foglalasok, tesztuzem }: Props) {
  const router = useRouter();
  const [lepesAllapot, setLepes] = useState<Lepes>("idopont");
  const [diszitesId, setDiszitesId] = useState<string | null>(null); // null = nincs díszítés
  const [valasztottNap, setValasztottNap] = useState<string | null>(null);
  const [valasztottIdo, setValasztottIdo] = useState<string | null>(null);
  const [adatok, setAdatok] = useState<FoglalasiAdatok>(uresAdatok);
  const [hibak, setHibak] = useState<Hibak>({});
  const [uzenet, setUzenet] = useState<string | null>(null); // általános hiba- vagy figyelmeztető üzenet
  const [mentveTesztben, setMentveTesztben] = useState(false);
  // "Csapda" mező a robotoknak (a vendég nem látja, így üres marad)
  const [honlap, setHonlap] = useState("");
  // A useTransition jelzi, amíg a szerver dolgozik (pending = "folyamatban")
  const [kuldesFolyamatban, inditas] = useTransition();

  // Lépésváltáskor az oldal tetejére görgetünk, és a fókuszt a folyamat elejére tesszük –
  // különben mobilon a vendég az új lépés közepén / alján találná magát.
  const tetejeRef = useRef<HTMLDivElement>(null);
  const elsoRender = useRef(true);
  useEffect(() => {
    if (elsoRender.current) {
      elsoRender.current = false;
      return;
    }
    tetejeRef.current?.scrollIntoView({ block: "start" });
    tetejeRef.current?.focus({ preventScroll: true });
  }, [lepesAllapot]);

  // Általános (pl. szerver-) hibaüzenetnél az üzenethez görgetünk, hogy biztosan látszódjon
  const uzenetRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (uzenet) uzenetRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [uzenet]);

  // Ha a vendég elnavigál az oldalról, a Next.js nem dobja el, csak elrejti (és visszatéréskor
  // ugyanabban az állapotban mutatja). Kész foglalás után ez rossz lenne: a vendég újra a
  // visszaigazolást látná, és nem tudna új foglalást kezdeni. Ezért elrejtéskor alaphelyzetbe
  // állítjuk a folyamatot. (Félbehagyott foglalásnál nem: ott jó, ha megmarad, amit már kiválasztott.)
  const keszRef = useRef(false);
  useLayoutEffect(() => {
    keszRef.current = lepesAllapot === "kesz";
  }, [lepesAllapot]);
  const frissitesKell = useRef(false);
  useLayoutEffect(() => {
    return () => {
      // Visszatéréskor ne görgessen magától (a lépésváltó görgetés ne fusson le)
      elsoRender.current = true;
      if (keszRef.current) {
        setLepes("idopont");
        setDiszitesId(null);
        setValasztottNap(null);
        setValasztottIdo(null);
        setAdatok(uresAdatok);
        setHibak({});
        setUzenet(null);
        setMentveTesztben(false);
        setHonlap("");
        frissitesKell.current = true; // a most lefoglalt időpont már ne látszódjon szabadnak
      }
    };
  }, []);
  useEffect(() => {
    if (frissitesKell.current) {
      frissitesKell.current = false;
      router.refresh();
    }
  });

  // A mostani időt csak a böngészőben kérdezzük le (a Nyitvatartásnál leírt ok miatt)
  const [most, setMost] = useState<{ datum: string; perc: number } | null>(null);
  useEffect(() => {
    const idozito = setTimeout(() => setMost(budapestiMost()), 0);
    return () => clearTimeout(idozito);
  }, []);

  // A böngésző vissza/előre gombja: az előzményekbe írt lépésre váltunk.
  // A kész foglalásból nem lehet visszalépni, így nem küldhető el véletlenül újra.
  useEffect(() => {
    function elozmenyValtozas(e: PopStateEvent) {
      const cel: Lepes = e.state?.foglalasLepes === "adatok" ? "adatok" : "idopont";
      setLepes((jelenlegi) => (jelenlegi === "kesz" ? jelenlegi : cel));
      setUzenet(null);
    }
    window.addEventListener("popstate", elozmenyValtozas);
    return () => window.removeEventListener("popstate", elozmenyValtozas);
  }, []);

  if (!most) {
    return <p className="py-16 text-center text-stone-500">Naptár betöltése…</p>;
  }

  // --- Számítások ---
  const ma = most.datum;
  const utolsoNap = napHozzaad(ma, foglalasiSzabalyok.foglalhatoNapok - 1);

  // A szolgáltatás + díszítés együttes neve, ideje és ára (ugyanaz a függvény, mint a szerveren)
  const osszes = osszesites(szolgaltatas, diszitesId) ?? osszesites(szolgaltatas, null)!;

  // Egy adott napon mely időpontok férnek bele a megadott időtartamba
  function szabadAznap(datum: string, idotartamPerc: number): string[] {
    return szabadIdopontok({
      datum,
      idotartamPerc,
      nyitvatartas,
      napVege: foglalasiSzabalyok.napVege,
      foglalasok,
      most: most!,
      minElooPerc: foglalasiSzabalyok.minElorePerc,
    });
  }

  // Minden foglalható napra kiszámoljuk a szabad időpontokat – a TELJES időtartammal (díszítéssel együtt)
  const idopontokNaponta: Record<string, string[]> = {};
  for (let i = 0; i < foglalasiSzabalyok.foglalhatoNapok; i++) {
    const datum = napHozzaad(ma, i);
    idopontokNaponta[datum] = szabadAznap(datum, osszes.idotartamPerc);
  }
  const szabadDb = Object.fromEntries(
    Object.entries(idopontokNaponta).map(([datum, lista]) => [datum, lista.length])
  );

  // Ha még nem választott napot, az első olyan nap legyen kijelölve, ahol van szabad hely
  const elsoSzabadNap = Object.keys(idopontokNaponta).find((d) => idopontokNaponta[d].length > 0);
  const aktivNap = valasztottNap ?? elsoSzabadNap ?? null;
  const aktivIdopontok = aktivNap ? (idopontokNaponta[aktivNap] ?? []) : [];
  // Ha a kiválasztott időpont közben elkelt (pl. frissítés után), ne maradjon kijelölve
  const ervenyesIdo = valasztottIdo && aktivIdopontok.includes(valasztottIdo) ? valasztottIdo : null;

  // Az adatok lépés csak érvényes időponttal jelenhet meg (pl. a böngésző "előre" gombja után is)
  const lepes: Lepes = lepesAllapot === "adatok" && !ervenyesIdo ? "idopont" : lepesAllapot;

  const delelott = aktivIdopontok.filter((ido) => ido < "12:00");
  const delutan = aktivIdopontok.filter((ido) => ido >= "12:00");

  const idopontSzoveg =
    aktivNap && ervenyesIdo
      ? `${formazDatum(aktivNap, { month: "long", day: "numeric", weekday: "long" })}, ${ervenyesIdo}`
      : null;

  // --- Eseménykezelők ---

  // Díszítés változásakor: belefér-e még a már kiválasztott időpont?
  function diszitesValasztas(ujId: string | null) {
    setDiszitesId(ujId);
    setUzenet(null);
    if (aktivNap && valasztottIdo) {
      const uj = osszesites(szolgaltatas, ujId);
      if (uj && !szabadAznap(aktivNap, uj.idotartamPerc).includes(valasztottIdo)) {
        setValasztottIdo(null);
        setUzenet(
          `A díszítéssel hosszabb lett az időpont (${formazIdotartam(uj.idotartamPerc)}), ezért a korábban ` +
            `választott ${valasztottIdo} már nem fér bele. Kérlek, válassz új időpontot.`
        );
      }
    }
  }

  function napValasztas(datum: string) {
    setValasztottNap(datum);
    setValasztottIdo(null); // másik napon a korábban választott óra már nem érvényes
    setUzenet(null);
  }

  // Időpont kijelölése. Ha az "adatok" előzményen állunk, de nincs érvényes időpont (pl. a böngésző
  // "előre" gombja után), előbb rendbe tesszük a lépést, hogy a kattintás ne ugorjon tovább magától.
  function idopontValasztas(ido: string) {
    if (lepesAllapot === "adatok") {
      window.history.replaceState({ foglalasLepes: "idopont" }, "");
      setLepes("idopont");
    }
    setValasztottIdo(ido);
  }

  // Vissza az időpontokhoz (Vissza gomb, Módosítás, "1. Időpont" fül). A beírt adatok megmaradnak.
  function visszaIdoponthoz() {
    setUzenet(null);
    if (window.history.state?.foglalasLepes === "adatok") {
      window.history.back(); // így a böngésző előzményei is rendben maradnak
    } else {
      setLepes("idopont");
    }
  }

  function mezoValtozas<K extends keyof FoglalasiAdatok>(mezo: K, ertek: FoglalasiAdatok[K]) {
    setAdatok({ ...adatok, [mezo]: ertek });
    if (hibak[mezo]) setHibak({ ...hibak, [mezo]: undefined });
  }

  // Az első hibás mezőre görgetünk és oda tesszük a fókuszt (különben a hiba a képernyőn kívül
  // eshet, és úgy tűnne, a "Foglalás elküldése" gomb nem csinál semmit)
  function elsoHibaraUgras(h: Hibak) {
    const elso = MEZO_SORREND.find((m) => h[m]);
    if (!elso) return;
    const elem = document.getElementById(`mezo-${elso}`);
    elem?.scrollIntoView({ block: "center", behavior: "smooth" });
    elem?.focus({ preventScroll: true });
  }

  function bekuldes(e: React.FormEvent) {
    e.preventDefault(); // ne töltse újra az oldalt (ez a böngésző alapviselkedése)
    setUzenet(null);

    // 1. Gyors ellenőrzés a böngészőben – azonnali visszajelzés, felesleges szerverhívás nélkül
    const ujHibak = ellenorizAdatok(adatok);
    setHibak(ujHibak);
    if (Object.keys(ujHibak).length > 0) {
      elsoHibaraUgras(ujHibak);
      return;
    }
    if (!aktivNap || !ervenyesIdo) return;

    // 2. Küldés a szervernek, amely mindent újra ellenőriz, majd elment
    inditas(async () => {
      const eredmeny = await foglalasLetrehozasa({
        szolgaltatasId: szolgaltatas.id,
        diszitesId: osszes.diszites?.id ?? null, // csak a választást küldjük – az árat és az időt a szerver számolja
        datum: aktivNap,
        ido: ervenyesIdo,
        adatok,
        honlap,
      });

      if (eredmeny.ok) {
        setMentveTesztben(eredmeny.tesztuzem);
        setLepes("kesz");
      } else if (eredmeny.kod === "hibas_adat") {
        setHibak(eredmeny.hibak);
        elsoHibaraUgras(eredmeny.hibak);
      } else if (eredmeny.kod === "foglalt") {
        // Az időpont közben elkelt: vissza a naptárhoz, friss adatokkal
        setValasztottIdo(null);
        window.history.replaceState({ foglalasLepes: "idopont" }, "");
        setLepes("idopont");
        setUzenet(eredmeny.uzenet);
        router.refresh(); // a szerver újra lekéri a foglalásokat
      } else {
        setUzenet(eredmeny.uzenet);
      }
    });
  }

  return (
    // tabIndex={-1}: lépésváltáskor ide kerül a fókusz (a képernyőolvasó innen olvas tovább)
    <div ref={tetejeRef} tabIndex={-1} className="scroll-mt-4 outline-none">
      {tesztuzem && (
        <p className="mb-4 rounded-xl bg-sky-50 px-4 py-2 text-sm text-sky-800 ring-1 ring-sky-100">
          Tesztüzem: nincs adatbázis beállítva, a foglalások nem mentődnek el.
        </p>
      )}

      {/* Összegző kártya – rózsaszín–bézs átmenettel, hogy kiemelkedjen */}
      <div className="flex items-center justify-between gap-4 rounded-3xl bg-gradient-to-r from-rose-100 via-rose-50 to-sky-50 p-5 ring-1 ring-rose-200">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-rose-700">A foglalásod</p>
          <p className="mt-0.5 text-lg font-semibold text-stone-900">{osszes.nev}</p>
          <p className="text-sm text-stone-600">
            {formazIdotartam(osszes.idotartamPerc)} · {formazArSav(osszes.arMin, osszes.arMax)}
          </p>
          {osszes.diszites && (
            // Részletezés, hogy egyértelmű legyen, miből jön ki a végösszeg
            <p className="mt-0.5 text-xs text-stone-500">
              alap: {formazAr(szolgaltatas.arFt)} + {osszes.diszites.nev.toLowerCase()}:{" "}
              {formazArSav(osszes.diszites.arMin, osszes.diszites.arMax)}
              {osszes.arMin !== osszes.arMax && " – a végleges ár a minta bonyolultságától függ"}
            </p>
          )}
          {idopontSzoveg && (
            <p className="mt-2 inline-block rounded-full bg-white/80 px-3 py-1 text-sm font-medium text-rose-700">
<span aria-hidden="true">📅</span> {idopontSzoveg}
            </p>
          )}
        </div>
        {/* Az adatoknál az időpontokhoz visz vissza, az időpontoknál a szolgáltatásokhoz */}
        {lepes === "adatok" && (
          <button
            type="button"
            onClick={visszaIdoponthoz}
            disabled={kuldesFolyamatban}
            className="shrink-0 rounded-full bg-white/70 px-4 py-2 text-sm text-stone-700 ring-1 ring-rose-200 hover:bg-white disabled:opacity-50"
          >
            Módosítás
          </button>
        )}
        {lepes === "idopont" && (
          <Link
            href="/#szolgaltatasok"
            className="shrink-0 rounded-full bg-white/70 px-4 py-2 text-sm text-stone-700 ring-1 ring-rose-200 hover:bg-white"
          >
            Módosítás
          </Link>
        )}
      </div>

      {/* Lépésjelző */}
      <ol className="mt-6 flex gap-2 text-sm">
        {[
          { kulcs: "idopont", cim: "1. Időpont" },
          { kulcs: "adatok", cim: "2. Adatok" },
          { kulcs: "kesz", cim: "3. Kész" },
        ].map((l) => (
          <li key={l.kulcs} className="flex-1" aria-current={l.kulcs === lepes ? "step" : undefined}>
            {l.kulcs === "idopont" && lepes === "adatok" ? (
              // Az adatok lépésről az "1. Időpont" fülre kattintva vissza lehet menni
              <button
                type="button"
                onClick={visszaIdoponthoz}
                disabled={kuldesFolyamatban}
                className="w-full rounded-full bg-rose-100 px-3 py-1.5 text-center font-medium text-rose-700 transition hover:bg-rose-200 disabled:opacity-50"
              >
                {l.cim}
              </button>
            ) : (
              <span
                className={`block rounded-full px-3 py-1.5 text-center ${
                  l.kulcs === lepes ? "bg-rose-600 font-medium text-white" : "bg-stone-200/70 text-stone-500"
                }`}
              >
                {l.cim}
              </span>
            )}
          </li>
        ))}
      </ol>

      {uzenet && (
        <p ref={uzenetRef} role="alert" className="mt-6 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {uzenet}
        </p>
      )}

      {/* ===== 1. LÉPÉS: díszítés, nap, időpont ===== */}
      {lepes === "idopont" && (
        <div className="mt-6 space-y-5">
          {/* Blokk: díszítés – halvány rózsaszín (eltávolításnál nincs) */}
          {diszitheto(szolgaltatas) && (
            <Blokk szin="rozsa" cim="Kérsz díszítést?">
              <div className="grid gap-3 sm:grid-cols-3">
                <DiszitesOpcio
                  cim="Nem kérek"
                  leiras="Egyszínű, díszítés nélkül."
                  plusz={null}
                  kivalasztva={diszitesId === null}
                  onValaszt={() => diszitesValasztas(null)}
                />
                {diszitesek.map((d) => (
                  <DiszitesOpcio
                    key={d.id}
                    cim={d.nev}
                    leiras={d.leiras}
                    plusz={`+${formazArSav(d.arMin, d.arMax)}`}
                    kivalasztva={diszitesId === d.id}
                    onValaszt={() => diszitesValasztas(d.id)}
                  />
                ))}
              </div>
              <p className="mt-3 text-xs text-stone-500">
                Tipp: a következő lépésben a megjegyzésbe leírhatod, milyen mintát szeretnél.
              </p>
            </Blokk>
          )}

          {/* Blokk: nap és időpont – halvány bézs */}
          <Blokk szin="kek" cim="Válassz napot és időpontot">
            <div className="grid gap-6 md:grid-cols-2">
              <Naptar
                ma={ma}
                utolsoNap={utolsoNap}
                szabadDb={szabadDb}
                kivalasztott={aktivNap}
                onValaszt={napValasztas}
              />

              <div className="rounded-2xl bg-white p-4 ring-1 ring-stone-200 sm:p-5">
                <h3 className="mb-3 font-semibold text-stone-900">
                  {aktivNap
                    ? formazDatum(aktivNap, { month: "long", day: "numeric", weekday: "long" })
                    : "Szabad időpontok"}
                </h3>
                {aktivNap ? (
                  <div className="space-y-4">
                    <IdopontCsoport
                      cim="Délelőtt"
                      idopontok={delelott}
                      valasztott={ervenyesIdo}
                      onValaszt={idopontValasztas}
                    />
                    <IdopontCsoport
                      cim="Délután"
                      idopontok={delutan}
                      valasztott={ervenyesIdo}
                      onValaszt={idopontValasztas}
                    />
                  </div>
                ) : (
                  <p className="text-stone-600">
                    A következő {foglalasiSzabalyok.foglalhatoNapok} napban nincs szabad időpont erre a
                    szolgáltatásra.
                  </p>
                )}
              </div>
            </div>
          </Blokk>

          <button
            type="button"
            disabled={!ervenyesIdo}
            onClick={() => {
              setUzenet(null);
              window.history.pushState({ foglalasLepes: "adatok" }, ""); // így működik a böngésző vissza gombja
              setLepes("adatok");
            }}
            className="w-full rounded-full bg-rose-600 py-3.5 font-medium text-white shadow-lg shadow-rose-200 transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-400 disabled:shadow-none"
          >
            {ervenyesIdo ? `Tovább – ${idopontSzoveg}` : "Válassz időpontot"}
          </button>
        </div>
      )}

      {/* ===== 2. LÉPÉS: adatok ===== */}
      {lepes === "adatok" && (
        // noValidate: a böngésző saját ellenőrzése helyett a miénket használjuk (egységes, magyar üzenetek)
        <form onSubmit={bekuldes} noValidate className="mt-6 space-y-5">
          <Blokk szin="szurke" cim="Add meg az adataidat">
            <div className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <Mezo cimke="Név" hiba={hibak.nev} hibaId="mezo-nev-hiba">
                  <input
                    {...mezoAria("nev", hibak)}
                    type="text"
                    autoComplete="name"
                    value={adatok.nev}
                    onChange={(e) => mezoValtozas("nev", e.target.value)}
                    className={mezoStilus(hibak.nev)}
                  />
                </Mezo>

                <Mezo cimke="Telefonszám" hiba={hibak.telefon} hibaId="mezo-telefon-hiba">
                  <input
                    {...mezoAria("telefon", hibak)}
                    type="tel"
                    autoComplete="tel"
                    placeholder="+36 30 123 4567"
                    value={adatok.telefon}
                    onChange={(e) => mezoValtozas("telefon", e.target.value)}
                    className={mezoStilus(hibak.telefon)}
                  />
                </Mezo>
              </div>

              <Mezo cimke="E-mail-cím (ide küldjük a visszaigazolást)" hiba={hibak.email} hibaId="mezo-email-hiba">
                <input
                  {...mezoAria("email", hibak)}
                  type="email"
                  autoComplete="email"
                  value={adatok.email}
                  onChange={(e) => mezoValtozas("email", e.target.value)}
                  className={mezoStilus(hibak.email)}
                />
              </Mezo>

              <Mezo cimke="Megjegyzés (nem kötelező)" hiba={hibak.megjegyzes} hibaId="mezo-megjegyzes-hiba">
                <textarea
                  {...mezoAria("megjegyzes", hibak)}
                  rows={3}
                  maxLength={500}
                  placeholder={osszes.diszites ? "Pl. milyen mintát, színt szeretnél?" : ""}
                  value={adatok.megjegyzes}
                  onChange={(e) => mezoValtozas("megjegyzes", e.target.value)}
                  className={mezoStilus(hibak.megjegyzes)}
                />
                {/* Egészségügyi adat különleges adat – az adatkezelési tájékoztató is erre kér */}
                <span className="mt-1 block text-xs text-stone-500">
                  Kérlek, egészségügyi adatot (pl. allergiát) ne írj ide – a helyszínen szóban jelezd.
                </span>
              </Mezo>

              {/* Számlát kérek – a címmezők csak bejelölés után jelennek meg (adattakarékosság) */}
              <div className="rounded-xl bg-white p-4 ring-1 ring-stone-200">
                <label className="flex items-start gap-3 text-sm text-stone-700">
                  <input
                    type="checkbox"
                    checked={adatok.szamlatKer}
                    onChange={(e) => mezoValtozas("szamlatKer", e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-rose-600"
                  />
                  <span>
                    Számlát kérek{" "}
                    <span className="text-stone-500">(ha nem jelölöd be, nyugtát kapsz)</span>
                  </span>
                </label>
                {adatok.szamlatKer && (
                  <div className="mt-4 grid gap-4 sm:grid-cols-[8rem_1fr]">
                    <Mezo cimke="Irányítószám" hiba={hibak.szamlaIrsz} hibaId="mezo-szamlaIrsz-hiba">
                      <input
                        {...mezoAria("szamlaIrsz", hibak)}
                        type="text"
                        inputMode="numeric"
                        autoComplete="postal-code"
                        maxLength={4}
                        value={adatok.szamlaIrsz}
                        onChange={(e) => mezoValtozas("szamlaIrsz", e.target.value)}
                        className={mezoStilus(hibak.szamlaIrsz)}
                      />
                    </Mezo>
                    <Mezo cimke="Település" hiba={hibak.szamlaTelepules} hibaId="mezo-szamlaTelepules-hiba">
                      <input
                        {...mezoAria("szamlaTelepules", hibak)}
                        type="text"
                        autoComplete="address-level2"
                        value={adatok.szamlaTelepules}
                        onChange={(e) => mezoValtozas("szamlaTelepules", e.target.value)}
                        className={mezoStilus(hibak.szamlaTelepules)}
                      />
                    </Mezo>
                    <div className="sm:col-span-2">
                      <Mezo cimke="Utca, házszám" hiba={hibak.szamlaCim} hibaId="mezo-szamlaCim-hiba">
                        <input
                          {...mezoAria("szamlaCim", hibak)}
                          type="text"
                          autoComplete="street-address"
                          value={adatok.szamlaCim}
                          onChange={(e) => mezoValtozas("szamlaCim", e.target.value)}
                          className={mezoStilus(hibak.szamlaCim)}
                        />
                      </Mezo>
                    </div>
                    <p className="text-xs text-stone-500 sm:col-span-2">
                      A számla a fenti névre és címre szól, és e-mailben küldjük el.
                    </p>
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-white p-4 ring-1 ring-stone-200">
                <label className="flex items-start gap-3 text-sm text-stone-700">
                  <input
                    {...mezoAria("hozzajarulas", hibak)}
                    type="checkbox"
                    checked={adatok.hozzajarulas}
                    onChange={(e) => mezoValtozas("hozzajarulas", e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-rose-600"
                  />
                  <span>
                    Elfogadom az{" "}
                    {/* új fülön nyílnak, hogy a kitöltött űrlap ne vesszen el */}
                    <a href="/aszf" target="_blank" className="text-rose-700 underline">
                      ÁSZF-et
                    </a>
                    , és elolvastam az{" "}
                    <a href="/adatkezeles" target="_blank" className="text-rose-700 underline">
                      adatkezelési tájékoztatót
                    </a>
                    .
                  </span>
                </label>
                {hibak.hozzajarulas && (
                  <p id="mezo-hozzajarulas-hiba" className="mt-1 text-sm text-rose-600">
                    {hibak.hozzajarulas}
                  </p>
                )}
              </div>

              {/* "Csapda" mező a robotoknak: a vendég nem látja és nem is éri el (tabIndex -1).
                  Ha valami mégis kitölti, a szerver nem menti el a foglalást. */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
                <label>
                  Honlap (hagyd üresen)
                  <input
                    type="text"
                    name="honlap"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honlap}
                    onChange={(e) => setHonlap(e.target.value)}
                  />
                </label>
              </div>
            </div>
          </Blokk>

          <JoTudni arSav={osszes.arMin !== osszes.arMax} />

          <div className="flex gap-3">
            <button
              type="button"
              onClick={visszaIdoponthoz}
              disabled={kuldesFolyamatban}
              className="rounded-full bg-white px-6 py-3.5 font-medium text-stone-700 ring-1 ring-stone-300 hover:ring-stone-400 disabled:opacity-50"
            >
              Vissza
            </button>
            <button
              type="submit"
              disabled={kuldesFolyamatban}
              className="flex-1 rounded-full bg-rose-600 py-3.5 font-medium text-white shadow-lg shadow-rose-200 transition hover:bg-rose-700 disabled:opacity-60"
            >
              {kuldesFolyamatban ? "Küldés…" : "Foglalás elküldése"}
            </button>
          </div>
        </form>
      )}

      {/* ===== 3. LÉPÉS: visszaigazolás ===== */}
      {lepes === "kesz" && (
        <section className="mt-6 rounded-3xl bg-gradient-to-b from-sky-50 to-white p-8 text-center ring-1 ring-sky-200">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-sky-400 text-2xl text-white shadow-lg shadow-sky-200">
            ✓
          </div>
          <h2 className="mt-4 text-xl font-semibold text-stone-900">
            Köszönjük, {adatok.nev.trim()}!
            {mentveTesztben ? " (tesztfoglalás)" : " A foglalásodat rögzítettük."}
          </h2>
          <p className="mt-2 text-stone-700">{osszes.nev}</p>
          <p className="mt-1 font-medium text-rose-700">{idopontSzoveg}</p>
          <p className="mt-1 text-sm text-stone-600">{szalon.cim}</p>
          {!mentveTesztben && (
            <div className="mx-auto mt-5 max-w-md space-y-2 text-sm text-stone-600">
              <p>
                Visszaigazolást küldtünk a(z) <strong className="text-stone-800">{adatok.email.trim()}</strong> címre
                (ha nem találod, nézd meg a Spam mappát is).
              </p>
              <p>
                Ha mégsem tudsz jönni, a levélben lévő linkkel a kezdés előtt {LEMONDAS_HATARIDO_ORA} órával még online
                is lemondhatod, később kérlek, hívd a szalont:{" "}
                <a href={`tel:${szalon.telefon.replace(/[^+\d]/g, "")}`} className="font-medium text-rose-700 underline">
                  {szalon.telefon}
                </a>
                .
              </p>
            </div>
          )}
          {mentveTesztben && (
            <p className="mt-6 rounded-xl bg-white/70 p-3 text-sm text-stone-500">
              Tesztüzem: a foglalás <strong>nem mentődött el</strong>, mert nincs adatbázis beállítva.
            </p>
          )}
          <Link href="/" className="mt-6 inline-block text-sm font-medium text-rose-600 hover:underline">
            Vissza a főoldalra
          </Link>
        </section>
      )}
    </div>
  );
}

// --- Kis segéd-komponensek ---

// Egy számozott blokk a foglalási folyamatban. A háttér fehér (letisztult),
// a blokkokat a színes sorszám és egy vékony, színes felső csík különbözteti meg.
const BLOKK_SZINEK = {
  rozsa: { hatter: "bg-white ring-stone-200 border-t-4 border-t-rose-300", szam: "bg-rose-500" },
  kek: { hatter: "bg-white ring-stone-200 border-t-4 border-t-sky-300", szam: "bg-sky-400" },
  szurke: { hatter: "bg-white ring-stone-200 border-t-4 border-t-stone-300", szam: "bg-stone-600" },
} as const;

function Blokk({
  szin,
  cim,
  children,
}: {
  szin: keyof typeof BLOKK_SZINEK;
  cim: string;
  children: React.ReactNode;
}) {
  const s = BLOKK_SZINEK[szin];
  return (
    <section className={`rounded-3xl p-4 ring-1 sm:p-6 ${s.hatter}`}>
      <h2 className="mb-4 flex items-center gap-3 text-lg font-semibold text-stone-900">
        {/* színes pötty a sorszám helyett (a sorszám a lépésjelzővel összekeveredett) */}
        <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${s.szam}`} />
        {cim}
      </h2>
      {children}
    </section>
  );
}

// Egy választható díszítési lehetőség kártyája (rádiógomb-szerű: egyszerre csak egy lehet kiválasztva)
function DiszitesOpcio({
  cim,
  leiras,
  plusz,
  kivalasztva,
  onValaszt,
}: {
  cim: string;
  leiras: string;
  plusz: string | null;
  kivalasztva: boolean;
  onValaszt: () => void;
}) {
  return (
    <label
      className={`flex cursor-pointer flex-col rounded-2xl p-4 transition ${
        kivalasztva ? "bg-rose-50/60 ring-2 ring-rose-400" : "bg-white ring-1 ring-stone-200 hover:ring-rose-300"
      }`}
    >
      <span className="flex items-start gap-3">
        <input
          type="radio"
          name="diszites"
          checked={kivalasztva}
          onChange={onValaszt}
          className="mt-1 h-4 w-4 accent-rose-600"
        />
        <span>
          <span className="block font-medium text-stone-900">{cim}</span>
          <span className="mt-0.5 block text-sm text-stone-500">{leiras}</span>
          <span
            className={`mt-2 inline-block text-sm font-medium ${plusz ? "text-rose-600" : "text-stone-500"}`}
          >
            {plusz ?? "Nincs felár"}
          </span>
        </span>
      </span>
    </label>
  );
}

function IdopontCsoport({
  cim,
  idopontok,
  valasztott,
  onValaszt,
}: {
  cim: string;
  idopontok: string[];
  valasztott: string | null;
  onValaszt: (ido: string) => void;
}) {
  if (idopontok.length === 0) return null;
  return (
    <div>
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-stone-500">{cim}</p>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-3">
        {idopontok.map((ido) => (
          <button
            key={ido}
            type="button"
            onClick={() => onValaszt(ido)}
            aria-pressed={ido === valasztott}
            className={`rounded-xl py-2.5 font-medium transition ${
              ido === valasztott
                ? "bg-rose-500 text-white shadow-md shadow-rose-200"
                : "bg-white text-stone-800 ring-1 ring-stone-200 hover:ring-rose-300"
            }`}
          >
            {ido}
          </button>
        ))}
      </div>
    </div>
  );
}

function Mezo({
  cimke,
  hiba,
  hibaId,
  children,
}: {
  cimke: string;
  hiba?: string;
  hibaId?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-stone-700">{cimke}</span>
      <div className="mt-1">{children}</div>
      {hiba && (
        <span id={hibaId} className="mt-1 block text-sm text-rose-600">
          {hiba}
        </span>
      )}
    </label>
  );
}

function mezoStilus(hiba?: string): string {
  return `w-full rounded-xl border bg-white px-4 py-2.5 text-stone-900 outline-none transition focus:ring-2 ${
    hiba ? "border-rose-400 focus:ring-rose-200" : "border-stone-300 focus:border-rose-400 focus:ring-rose-100"
  }`;
}
