"use client";
// Számla / nyugta kiállítása egy lezajlott foglalásról.
// A tényleges kiállítást a szerver végzi (bizonylatKiallitasa), amely:
//  1. ellenőrzi a bejelentkezést, 2. az adatbázisban "lefoglalja" a bizonylatot (dupla tiltás),
//  3. csak ezután hívja a Számlázz.hu-t.
// A gomb itt csak kényelmi védelem (amíg fut, nem lehet újra megnyomni) – a valódi védelem a szerveren van.

import { useState, useTransition } from "react";
import { bizonylatKiallitasa, keziBizonylatRogzitesAction, bizonytalanLezarasAction } from "@/app/admin/actions";
import type { AdminBizonylat } from "@/lib/adatbazis";

type Props = {
  id: number;
  alapOsszegFt: number;
  szamlatKer: boolean;
  bizonylat: AdminBizonylat | null;
  // true = éles Számlázz.hu-fiók: a bizonylat valódi lesz (ezt a megerősítésben külön kiírjuk)
  eles: boolean;
  // be van-e állítva a Számlázz.hu (ha nincs, csak kézi nyugta rögzíthető)
  szamlazzBe: boolean;
  // van-e a vendégnek e-mail-címe (ha nincs, a Számlázz.hu nyugtát nem küldjük el e-mailben)
  vanEmail: boolean;
};

// "szamlazz" = a program a Számlázz.hu-val állítja ki,
// "kezi" = a szalon maga adta ki (papír nyugta, vagy kézzel a Számlázz.hu-ban), a program csak rögzíti
type Mod = "szamlazz" | "kezi";

const TIPUS_NEV = { szamla: "Számla", nyugta: "Nyugta", kezi_nyugta: "Kézi nyugta", kezi_szamla: "Kézi számla" } as const;

export default function BizonylatPanel({ id, alapOsszegFt, szamlatKer, bizonylat, eles, szamlazzBe, vanEmail }: Props) {
  const [nyitva, setNyitva] = useState(false);
  // Ha van Számlázz.hu, az az alapértelmezett; kézi rögzítés mindig választható
  const [mod, setMod] = useState<Mod>(szamlazzBe ? "szamlazz" : "kezi");
  const [sorszam, setSorszam] = useState("");
  const [osszeg, setOsszeg] = useState(String(alapOsszegFt));
  const [fizmod, setFizmod] = useState<"keszpenz" | "atutalas" | null>(null);
  const [uzenet, setUzenet] = useState<{ ok: boolean; szoveg: string } | null>(null);
  const [folyamatban, inditas] = useTransition();

  // Már kész: csak megmutatjuk, gomb nincs → második kiállítás a felületről sem indítható
  if (bizonylat?.statusz === "kesz") {
    return (
      <div className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-100">
        ✓ {TIPUS_NEV[bizonylat.tipus]} {bizonylat.tipus === "kezi_nyugta" || bizonylat.tipus === "kezi_szamla" ? "rögzítve" : "kiállítva"}
        {bizonylat.bizonylatszam && (
          <>
            : <strong>{bizonylat.bizonylatszam}</strong>
          </>
        )}
        {bizonylat.uzenet && <span className="mt-1 block text-amber-700">{bizonylat.uzenet}</span>}
      </div>
    );
  }
  // Bizonytalan (vagy 5 perce beragadt): NEM tudjuk, elkészült-e a Számlázz.hu-ban.
  // Az admin megnézi, és itt lezárja – addig se újrakiállítás, se kézi nyugta nem indítható.
  if (bizonylat?.statusz === "bizonytalan" || (bizonylat?.statusz === "folyamatban" && bizonylat.beragadt)) {
    return <BizonytalanPanel id={id} uzenet={bizonylat.uzenet} />;
  }
  if (bizonylat?.statusz === "folyamatban") {
    return (
      <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-100">
        A bizonylat kiállítása folyamatban… Frissítsd az oldalt egy perc múlva.
      </p>
    );
  }

  const tipus = szamlatKer ? "számla" : "nyugta";
  // Számlázz.hu nélkül csak kézi rögzítés lehetséges
  const nemLehet = mod === "szamlazz" && !szamlazzBe;
  const kezi = mod === "kezi";
  const osszegSzam = Number(osszeg);
  const osszegJo = Number.isInteger(osszegSzam) && osszegSzam >= 1 && osszegSzam <= 1_000_000;

  function kiallitas() {
    if (!fizmod || !osszegJo) return;
    const fizmodSzoveg = fizmod === "keszpenz" ? "készpénz" : "átutalás";

    // Kézi bizonylat: csak rögzítjük, hogy a szalon kiadta – a Számlázz.hu-hoz nem megy semmi
    if (kezi) {
      if (
        !window.confirm(
          `Kézi ${tipus}t rögzítesz: ${osszegSzam.toLocaleString("hu-HU")} Ft, ${fizmodSzoveg}` +
            (sorszam.trim() ? `, sorszám: ${sorszam.trim()}` : "") +
            `

Utána ehhez a foglaláshoz már nem lehet más bizonylatot kiállítani.`
        )
      ) {
        return;
      }
      setUzenet(null);
      inditas(async () => {
        const e = await keziBizonylatRogzitesAction({
          id,
          tipus: szamlatKer ? "kezi_szamla" : "kezi_nyugta",
          osszegFt: osszegSzam,
          fizmod,
          sorszam,
        });
        setUzenet({ ok: e.ok, szoveg: e.uzenet });
        if (e.ok) setNyitva(false);
      });
      return;
    }

    if (
      !window.confirm(
        (eles
          ? `⚠ ÉLES SZÁMLÁZÁS – VALÓDI bizonylat készül, a NAV-hoz kerül, és nem törölhető!\n\n`
          : `TESZT számlázás – a bizonylat nem valódi.\n\n`) +
          `Biztosan kiállítod?\n\n${tipus.toUpperCase()}: ${osszegSzam.toLocaleString("hu-HU")} Ft, ${fizmodSzoveg}\n\n` +
          (vanEmail ? `A Számlázz.hu e-mailben elküldi a vendégnek. ` : `A vendégnek nincs e-mail-címe, ezért nem megy ki levél. `) +
          `Egy foglaláshoz csak egy bizonylat lehet.`
      )
    ) {
      return;
    }
    setUzenet(null);
    inditas(async () => {
      const e = await bizonylatKiallitasa({ id, osszegFt: osszegSzam, fizmod });
      setUzenet({ ok: e.ok, szoveg: e.uzenet });
      if (e.ok) setNyitva(false);
    });
  }

  return (
    <div className="mt-3">
      {bizonylat?.statusz === "hiba" && !uzenet && (
        <p className="mb-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-100">
          Az előző próba nem sikerült: {bizonylat.uzenet}
        </p>
      )}
      {uzenet && (
        <p
          className={`mb-2 rounded-xl px-3 py-2 text-sm ring-1 ${
            uzenet.ok ? "bg-emerald-50 text-emerald-800 ring-emerald-100" : "bg-rose-50 text-rose-800 ring-rose-100"
          }`}
        >
          {uzenet.szoveg}
        </p>
      )}

      {!nyitva ? (
        <button
          type="button"
          onClick={() => setNyitva(true)}
          className="rounded-full bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700"
        >
          Fizetve – {tipus} {kezi ? "rögzítése" : "kiállítása"}
        </button>
      ) : (
        <div className="space-y-3 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
          <p className="text-sm text-stone-600">
            {szamlatKer ? (
              <>
                A vendég <strong>számlát kért</strong> – számla készül a megadott címre.
              </>
            ) : (
              <>
                <strong>Nyugta</strong> készül (a vendég nem kért számlát).
              </>
            )}
          </p>
          {/* Számlázz.hu nélkül: a szalon maga állítja ki, itt csak rögzíti */}
          {!szamlazzBe && (
            <p className="text-sm text-stone-600">
              {szamlatKer
                ? "Állítsd ki a számlát a Számlázz.hu-ban a vendég számlázási címére, majd itt rögzítsd, hogy kész."
                : "Add ki a nyugtát (papíron vagy a Számlázz.hu-ban), majd itt rögzítsd, hogy kész."}
            </p>
          )}

          {/* Számlázz.hu (a program állítja ki) vagy kézi (a szalon adta ki, itt csak rögzítjük) */}
          {szamlazzBe && (
            <fieldset className="text-sm">
              <legend className="font-medium text-stone-700">{szamlatKer ? "Számla" : "Nyugta"} módja</legend>
              <div className="mt-1 flex flex-wrap gap-4">
                <label className={`flex items-center gap-2 ${szamlazzBe ? "" : "opacity-50"}`}>
                  <input
                    type="radio"
                    name={`mod-${id}`}
                    checked={mod === "szamlazz"}
                    disabled={!szamlazzBe}
                    onChange={() => setMod("szamlazz")}
                    className="accent-rose-600"
                  />
                  Számlázz.hu {vanEmail ? "(e-mailben megy a vendégnek)" : "(nincs e-mail-cím, nem küldjük el)"}
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`mod-${id}`}
                    checked={mod === "kezi"}
                    onChange={() => setMod("kezi")}
                    className="accent-rose-600"
                  />
                  {szamlatKer ? "A számlát kézzel kiállítottam (a Számlázz.hu-ban)" : "Kézi nyugtát adtam (papíron vagy a Számlázz.hu-ban)"}
                </label>
              </div>
            </fieldset>
          )}
          {kezi && (
            <label className="block text-sm">
              <span className="font-medium text-stone-700">A {tipus} sorszáma (nem kötelező)</span>
              <input
                value={sorszam}
                maxLength={50}
                onChange={(e) => setSorszam(e.target.value)}
                className="mt-1 w-48 rounded-lg border border-stone-300 bg-white px-3 py-2 text-base sm:text-sm"
              />
            </label>
          )}

          <label className="block text-sm">
            <span className="font-medium text-stone-700">Végösszeg (Ft)</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={osszeg}
              onChange={(e) => setOsszeg(e.target.value)}
              className="mt-1 w-40 rounded-lg border border-stone-300 bg-white px-3 py-2 text-base sm:text-sm"
            />
            {!osszegJo && <span className="mt-1 block text-rose-600">1 és 1 000 000 közötti egész szám.</span>}
          </label>

          <fieldset className="text-sm">
            <legend className="font-medium text-stone-700">Fizetési mód</legend>
            <div className="mt-1 flex gap-4">
              {(
                [
                  ["keszpenz", "Készpénz"],
                  ["atutalas", "Átutalás"],
                ] as const
              ).map(([ertek, cimke]) => (
                <label key={ertek} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`fizmod-${id}`}
                    checked={fizmod === ertek}
                    onChange={() => setFizmod(ertek)}
                    className="accent-rose-600"
                  />
                  {cimke}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={kiallitas}
              disabled={folyamatban || !fizmod || !osszegJo || nemLehet}
              className="rounded-full bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {folyamatban
                ? "Mentés…"
                : kezi
                  ? `Kézi ${tipus} rögzítése`
                  : `${tipus[0].toUpperCase()}${tipus.slice(1)} kiállítása${vanEmail ? " és küldése" : ""}`}
            </button>
            <button
              type="button"
              onClick={() => setNyitva(false)}
              disabled={folyamatban}
              className="rounded-full px-4 py-2 text-sm text-stone-600 ring-1 ring-stone-300 disabled:opacity-50"
            >
              Mégse
            </button>
          </div>
          {!fizmod && <p className="text-xs text-stone-500">Válaszd ki a fizetési módot a kiállításhoz.</p>}
        </div>
      )}
    </div>
  );
}

// Bizonytalan bizonylat lezárása: az admin megnézte a Számlázz.hu-ban, elkészült-e
function BizonytalanPanel({ id, uzenet }: { id: number; uzenet: string | null }) {
  const [szam, setSzam] = useState("");
  const [visszajelzes, setVisszajelzes] = useState<{ ok: boolean; szoveg: string } | null>(null);
  const [folyamatban, inditas] = useTransition();

  function lezaras(elkeszult: boolean) {
    if (
      !elkeszult &&
      !window.confirm(
        "Biztosan NEM készült el a bizonylat? Csak akkor válaszd ezt, ha a Számlázz.hu-ban megnézted, és nincs ott. Utána újra ki lehet állítani."
      )
    ) {
      return;
    }
    setVisszajelzes(null);
    inditas(async () => {
      const e = await bizonytalanLezarasAction({ id, elkeszult, bizonylatszam: szam });
      setVisszajelzes({ ok: e.ok, szoveg: e.uzenet });
    });
  }

  return (
    <div className="mt-3 space-y-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
      <p>
        <strong>Ellenőrizd a Számlázz.hu-ban!</strong> Nem tudjuk biztosan, hogy a bizonylat elkészült-e.
        {uzenet && <span className="mt-1 block">{uzenet}</span>}
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="block">
          <span className="font-medium">Ha elkészült: a száma</span>
          <input
            value={szam}
            maxLength={50}
            onChange={(e) => setSzam(e.target.value)}
            placeholder="pl. NYGT-2026-12"
            className="mt-1 block w-48 rounded-lg border border-amber-300 bg-white px-3 py-2 text-base sm:text-sm"
          />
        </label>
        <button
          type="button"
          disabled={folyamatban || szam.trim().length < 3}
          onClick={() => lezaras(true)}
          className="rounded-full bg-stone-900 px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          Elkészült – rögzítem
        </button>
        <button
          type="button"
          disabled={folyamatban}
          onClick={() => lezaras(false)}
          className="rounded-full px-4 py-2 ring-1 ring-amber-300 disabled:opacity-50"
        >
          Nem készült el
        </button>
      </div>
      {visszajelzes && (
        <p role={visszajelzes.ok ? "status" : "alert"} className={visszajelzes.ok ? "text-emerald-800" : "text-rose-700"}>
          {visszajelzes.szoveg}
        </p>
      )}
    </div>
  );
}
