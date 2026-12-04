// A foglalás után kiküldött két levél SZÖVEGE (tárgy, sima szöveg, HTML).
// Ez a fájl csak szöveget állít össze, nem küld semmit – ezért automatikusan tesztelhető.
// A küldést a lib/email.ts végzi.
//
// FONTOS: a vendég által beírt adatot (név, megjegyzés...) a HTML-be csak "hatástalanítva"
// (html()) tesszük be. Különben valaki a megjegyzésbe HTML-kódot írhatna, ami a levélben
// linkként vagy képként jelenne meg.

import { formazDatum, idoPercben, percbolIdo } from "./idopontok.ts";
import { formazArSav, formazIdotartam } from "./salon.ts";

export type LevelFoglalas = {
  szolgaltatasNev: string;
  arMin: number;
  arMax: number;
  datum: string; // "2026-12-10"
  kezdes: string; // "14:00"
  idotartamPerc: number;
  nev: string;
  telefon: string;
  email: string;
  megjegyzes: string;
};

export type LevelSzalon = {
  nev: string;
  cim: string;
  telefon: string;
};

export type Level = { targy: string; szoveg: string; html: string };

// A HTML-ben különleges jelentésű karakterek cseréje ártalmatlan megfelelőjükre
export function html(szoveg: string): string {
  return szoveg
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Közös adatok: "december 10., csütörtök", "14:00–15:30", "9 000 Ft"
function reszletek(f: LevelFoglalas) {
  return {
    nap: formazDatum(f.datum, { year: "numeric", month: "long", day: "numeric", weekday: "long" }),
    ido: `${f.kezdes}–${percbolIdo(idoPercben(f.kezdes) + f.idotartamPerc)}`,
    idotartam: formazIdotartam(f.idotartamPerc),
    ar: formazArSav(f.arMin, f.arMax),
  };
}

// Egyszerű, levelezőprogramokban is jól megjelenő táblázat (címke – érték sorok)
function htmlTablazat(sorok: [string, string][]): string {
  const tr = sorok
    .map(
      ([cimke, ertek]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#78716c;vertical-align:top">${html(cimke)}</td>` +
        `<td style="padding:4px 0;color:#1c1917">${html(ertek).replaceAll("\n", "<br>")}</td></tr>`
    )
    .join("");
  return `<table style="border-collapse:collapse;font-size:15px">${tr}</table>`;
}

function htmlKeret(cim: string, torzs: string): string {
  return (
    `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1c1917;line-height:1.5">` +
    `<h1 style="font-size:20px;color:#be123c;margin:0 0 16px">${html(cim)}</h1>${torzs}</div>`
  );
}

// 1. Visszaigazolás a VENDÉGNEK
export function vendegVisszaigazolas(f: LevelFoglalas, szalon: LevelSzalon): Level {
  const r = reszletek(f);
  const sorok: [string, string][] = [
    ["Szolgáltatás", f.szolgaltatasNev],
    ["Időpont", `${r.nap}, ${r.ido}`],
    ["Időtartam", r.idotartam],
    ["Ár", r.ar],
    ["Cím", szalon.cim],
  ];
  const lemondas = `Ha mégsem tudsz jönni, kérlek, minél előbb jelezd telefonon (${szalon.telefon}) vagy válaszlevélben.`;

  const szoveg = [
    `Kedves ${f.nev}!`,
    "",
    `Köszönjük a foglalást! Várunk a(z) ${szalon.nev} szalonban.`,
    "",
    ...sorok.map(([c, e]) => `${c}: ${e}`),
    "",
    lemondas,
    "",
    `Üdvözlettel:`,
    szalon.nev,
  ].join("\n");

  const torzs =
    `<p>Kedves ${html(f.nev)}!</p>` +
    `<p>Köszönjük a foglalást! Várunk a(z) ${html(szalon.nev)} szalonban.</p>` +
    htmlTablazat(sorok) +
    `<p style="margin-top:16px">${html(lemondas)}</p>` +
    `<p>Üdvözlettel:<br>${html(szalon.nev)}</p>`;

  return {
    targy: `Foglalás visszaigazolása – ${r.nap.replace(/^\d{4}\. /, "")} ${f.kezdes}`,
    szoveg,
    html: htmlKeret("Foglalásod rögzítettük", torzs),
  };
}

// 2. Értesítés a SZALONNAK az új foglalásról
export function szalonErtesites(f: LevelFoglalas): Level {
  const r = reszletek(f);
  const sorok: [string, string][] = [
    ["Időpont", `${r.nap}, ${r.ido}`],
    ["Szolgáltatás", f.szolgaltatasNev],
    ["Ár", r.ar],
    ["Vendég", f.nev],
    ["Telefon", f.telefon],
    ["E-mail", f.email],
  ];
  if (f.megjegyzes) sorok.push(["Megjegyzés", f.megjegyzes]);

  const szoveg = [
    "Új foglalás érkezett.",
    "",
    ...sorok.map(([c, e]) => `${c}: ${e}`),
    "",
    "A vendégnek erre a levélre válaszolva tudsz írni.",
  ].join("\n");

  const torzs =
    htmlTablazat(sorok) +
    `<p style="margin-top:16px;color:#78716c;font-size:13px">A vendégnek erre a levélre válaszolva tudsz írni.</p>`;

  return {
    // a tárgy egysoros: a névből az esetleges sortöréseket szóközre cseréljük
    targy: `Új foglalás: ${r.nap.replace(/^\d{4}\. /, "")} ${f.kezdes} – ${f.nev.replace(/\s+/g, " ")}`,
    szoveg,
    html: htmlKeret("Új foglalás érkezett", torzs),
  };
}
