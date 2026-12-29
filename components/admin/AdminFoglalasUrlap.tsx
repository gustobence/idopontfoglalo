"use client";
// Új foglalás felvitele az adminban. Mobilon is kényelmes: lenyíló listák, nagy időpontgombok.
// Az ellenőrzést a böngésző is lefuttatja (azonnali visszajelzés), de a döntő ellenőrzés
// a szerveren történik (adminFoglalasFelvetele).

import { useState, useTransition } from "react";
import {
  kategoriak,
  szolgaltatasok,
  diszitesek,
  diszitheto,
  nyitvatartas,
  foglalasiSzabalyok,
  osszesites,
  formazArSav,
  formazIdotartam,
} from "@/lib/salon";
import { szabadIdopontok, napHozzaad, formazDatum, type Foglalas } from "@/lib/idopontok";
import { ellenorizAdminAdatok, type Hibak } from "@/lib/validacio";
import { adminFoglalasFelvetele } from "@/app/admin/uj-foglalas/actions";

const mezo = "mt-1 w-full rounded-lg border bg-white px-3 py-2.5 text-base sm:text-sm";
const mezoStilus = (hiba?: string) => `${mezo} ${hiba ? "border-rose-400" : "border-stone-300"}`;

type Props = { foglalasok: Foglalas[]; most: { datum: string; perc: number } };

const uresVendeg = { nev: "", telefon: "", email: "", megjegyzes: "" };

export default function AdminFoglalasUrlap({ foglalasok, most }: Props) {
  const [szolgaltatasId, setSzolgaltatasId] = useState(szolgaltatasok[0].id);
  const [diszitesId, setDiszitesId] = useState<string | null>(null);
  const [datum, setDatum] = useState(most.datum);
  const [ido, setIdo] = useState<string | null>(null);
  // Kivételes időpont: nyitvatartáson kívül, letiltott napra vagy utólag (pl. bejáratos vendég)
  const [kivetel, setKivetel] = useState(false);
  const [kivetelIdo, setKivetelIdo] = useState("");
  const [vendeg, setVendeg] = useState(uresVendeg);
  const [hibak, setHibak] = useState<Hibak>({});
  const [uzenet, setUzenet] = useState<{ ok: boolean; szoveg: string } | null>(null);
  const [folyamatban, inditas] = useTransition();

  const szolgaltatas = szolgaltatasok.find((s) => s.id === szolgaltatasId)!;
  // Eltávolításhoz nem kérhető díszítés: ilyenkor a korábban kiválasztott díszítés nem számít
  const ervenyesDiszites = diszitheto(szolgaltatas) ? diszitesId : null;
  const osszes = osszesites(szolgaltatas, ervenyesDiszites)!;
  const utolsoNap = napHozzaad(most.datum, foglalasiSzabalyok.foglalhatoNapok - 1);

  // A választott napon szabad időpontok (az adminban nincs "2 órával előre" szabály)
  const idopontok =
    datum >= most.datum && datum <= utolsoNap
      ? szabadIdopontok({
          datum,
          idotartamPerc: osszes.idotartamPerc,
          nyitvatartas,
          napVege: foglalasiSzabalyok.napVege,
          foglalasok,
          most,
          minElooPerc: 0,
        })
      : [];
  const ervenyesIdo = kivetel
    ? /^([01]\d|2[0-3]):[0-5]\d$/.test(kivetelIdo)
      ? kivetelIdo
      : null
    : ido && idopontok.includes(ido)
      ? ido
      : null;

  function mezoValtozas(nev: keyof typeof uresVendeg, ertek: string) {
    setVendeg((v) => ({ ...v, [nev]: ertek }));
    setHibak((h) => ({ ...h, [nev]: undefined }));
  }

  function mentes(e: React.FormEvent) {
    e.preventDefault();
    setUzenet(null);
    if (!ervenyesIdo) {
      setUzenet({ ok: false, szoveg: "Válassz időpontot." });
      return;
    }
    const h = ellenorizAdminAdatok(vendeg);
    setHibak(h);
    if (Object.keys(h).length > 0) return;

    inditas(async () => {
      const eredmeny = await adminFoglalasFelvetele({
        szolgaltatasId,
        diszitesId: ervenyesDiszites,
        datum,
        ido: ervenyesIdo,
        kivetel,
        ...vendeg,
      });
      if (!eredmeny.ok) {
        if (eredmeny.hibak) setHibak(eredmeny.hibak);
        setUzenet({ ok: false, szoveg: eredmeny.uzenet });
        return;
      }
      const nap = formazDatum(datum, { month: "long", day: "numeric", weekday: "long" });
      setUzenet({
        ok: true,
        szoveg:
          `Elmentve: ${vendeg.nev.trim()}, ${nap} ${ervenyesIdo}.` +
          (eredmeny.levelMegy
            ? " A vendég e-mailben visszaigazolást kap."
            : " Ha a vendég még nem ismeri, mondd el neki, hol olvashat az adatkezelésről (weboldal → Adatkezelés)."),
      });
      setVendeg(uresVendeg);
      setIdo(null);
      setKivetelIdo("");
    });
  }

  return (
    <form onSubmit={mentes} className="mt-6 space-y-5 rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
      {/* 1. Szolgáltatás */}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="font-medium text-stone-700">Szolgáltatás</span>
          <select value={szolgaltatasId} onChange={(e) => setSzolgaltatasId(e.target.value)} className={mezoStilus()}>
            {kategoriak.map((k) => (
              <optgroup key={k.id} label={k.nev}>
                {szolgaltatasok
                  .filter((s) => s.kategoriaId === k.id)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nev}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium text-stone-700">Díszítés</span>
          <select
            value={ervenyesDiszites ?? ""}
            disabled={!diszitheto(szolgaltatas)}
            onChange={(e) => setDiszitesId(e.target.value || null)}
            className={mezoStilus()}
          >
            <option value="">Nincs</option>
            {diszitesek.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nev}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="-mt-2 text-sm text-stone-500">
        {formazIdotartam(osszes.idotartamPerc)} · {formazArSav(osszes.arMin, osszes.arMax)}
      </p>

      {/* 2. Nap és időpont */}
      <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-100">
        <input
          type="checkbox"
          checked={kivetel}
          onChange={(e) => setKivetel(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-rose-600"
        />
        <span>
          <strong>Kivételes időpont</strong> – nyitvatartáson kívül, letiltott napra, vagy utólag (pl. már
          lezajlott kezelés, amihez nyugtát adnál). Csak azt ellenőrizzük, hogy ne fedjen át másik foglalással.
        </span>
      </label>
      <label className="block text-sm">
        <span className="font-medium text-stone-700">Nap</span>
        <input
          type="date"
          min={kivetel ? undefined : most.datum}
          max={kivetel ? undefined : utolsoNap}
          value={datum}
          onChange={(e) => setDatum(e.target.value)}
          className={mezoStilus()}
          required
        />
      </label>
      {kivetel ? (
        <label className="block text-sm">
          <span className="font-medium text-stone-700">Kezdés (óra:perc)</span>
          <input
            type="time"
            step={300}
            value={kivetelIdo}
            onChange={(e) => setKivetelIdo(e.target.value)}
            className={`${mezoStilus()} sm:w-40`}
          />
        </label>
      ) : (
      <div>
        <p className="text-sm font-medium text-stone-700">Időpont</p>
        {idopontok.length === 0 ? (
          <p className="mt-1 text-sm text-stone-500">Ezen a napon nincs szabad időpont erre a szolgáltatásra.</p>
        ) : (
          <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">
            {idopontok.map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIdo(i)}
                aria-pressed={i === ervenyesIdo}
                className={`rounded-lg py-2.5 text-sm font-medium ring-1 ${
                  i === ervenyesIdo
                    ? "bg-rose-600 text-white ring-rose-600"
                    : "bg-white text-stone-700 ring-stone-200 hover:ring-rose-300"
                }`}
              >
                {i}
              </button>
            ))}
          </div>
        )}
      </div>
      )}

      {/* 3. Vendég */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Mezo cimke="Név" hiba={hibak.nev}>
          {/* autoComplete="off": különben a telefon a SAJÁT adataidat ajánlaná fel */}
          <input
            autoComplete="off"
            value={vendeg.nev}
            onChange={(e) => mezoValtozas("nev", e.target.value)}
            className={mezoStilus(hibak.nev)}
          />
        </Mezo>
        <Mezo cimke="Telefonszám" hiba={hibak.telefon}>
          <input
            type="tel"
            autoComplete="off"
            value={vendeg.telefon}
            onChange={(e) => mezoValtozas("telefon", e.target.value)}
            className={mezoStilus(hibak.telefon)}
          />
        </Mezo>
      </div>
      <Mezo cimke="E-mail (nem kötelező – ha megadod, a vendég visszaigazolást kap)" hiba={hibak.email}>
        <input
          type="email"
          autoComplete="off"
          value={vendeg.email}
          onChange={(e) => mezoValtozas("email", e.target.value)}
          className={mezoStilus(hibak.email)}
        />
      </Mezo>
      <Mezo cimke="Megjegyzés (nem kötelező)" hiba={hibak.megjegyzes}>
        <textarea
          rows={2}
          maxLength={500}
          value={vendeg.megjegyzes}
          onChange={(e) => mezoValtozas("megjegyzes", e.target.value)}
          placeholder="pl. Messengeren foglalt"
          className={mezoStilus(hibak.megjegyzes)}
        />
      </Mezo>

      <button
        type="submit"
        disabled={folyamatban}
        className="w-full rounded-full bg-rose-600 px-5 py-3 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50 sm:w-auto"
      >
        {folyamatban ? "Mentés…" : "Foglalás mentése"}
      </button>

      {uzenet && (
        <p
          role={uzenet.ok ? "status" : "alert"}
          className={`rounded-xl px-3 py-2 text-sm ring-1 ${
            uzenet.ok ? "bg-emerald-50 text-emerald-800 ring-emerald-100" : "bg-rose-50 text-rose-800 ring-rose-100"
          }`}
        >
          {uzenet.szoveg}
        </p>
      )}
    </form>
  );
}

function Mezo({ cimke, hiba, children }: { cimke: string; hiba?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-stone-700">{cimke}</span>
      {children}
      {hiba && <span className="mt-1 block text-rose-600">{hiba}</span>}
    </label>
  );
}
