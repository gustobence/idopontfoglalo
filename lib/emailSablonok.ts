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
  szamlatKer?: boolean; // a szalon értesítőjében jelezzük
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

// Útvonaltervező link a szalon címéhez (Google Térkép)
export function terkepLink(cim: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cim)}`;
}

// Az adatkezelési tájékoztató említése a levél alján (a telefonon foglaló vendég így is megkapja)
function adatkezelesSor(link: string | null): { szoveg: string; html: string } | null {
  if (!link) return null;
  return {
    szoveg: `Az adataid kezeléséről itt olvashatsz: ${link}`,
    html: `<p style="margin-top:24px;color:#78716c;font-size:12px">Az adataid kezeléséről az <a href="${html(link)}" style="color:#78716c">adatkezelési tájékoztatóban</a> olvashatsz.</p>`,
  };
}

// 1. Visszaigazolás a VENDÉGNEK
// lemondasLink: a vendég titkos lemondó linkje (null = nincs link, pl. ha nincs beállítva az OLDAL_URL)
// hataridoOra: eddig lehet online lemondani a kezdés előtt
// adatkezelesLink: az adatkezelési tájékoztató címe (null = nincs beállítva az OLDAL_URL)
export function vendegVisszaigazolas(
  f: LevelFoglalas,
  szalon: LevelSzalon,
  lemondasLink: string | null = null,
  hataridoOra = 24,
  adatkezelesLink: string | null = null
): Level {
  const r = reszletek(f);
  const sorok: [string, string][] = [
    ["Szolgáltatás", f.szolgaltatasNev],
    ["Időpont", `${r.nap}, ${r.ido}`],
    ["Időtartam", r.idotartam],
    ["Ár", r.ar],
    ["Cím", szalon.cim],
    ["Telefon", szalon.telefon],
  ];
  const adatkezeles = adatkezelesSor(adatkezelesLink);
  const lemondas = lemondasLink
    ? `Ha mégsem tudsz jönni, a kezdés előtt legalább ${hataridoOra} órával online is lemondhatod a foglalást az alábbi linken. Később kérlek, telefonon jelezd (${szalon.telefon}).`
    : `Ha mégsem tudsz jönni, kérlek, minél előbb jelezd telefonon (${szalon.telefon}) vagy válaszlevélben.`;

  const szoveg = [
    `Kedves ${f.nev}!`,
    "",
    "Köszönjük a foglalást, szeretettel várunk!",
    "",
    ...sorok.map(([c, e]) => `${c}: ${e}`),
    `Útvonal: ${terkepLink(szalon.cim)}`,
    "",
    lemondas,
    ...(lemondasLink ? [`Lemondás: ${lemondasLink}`] : []),
    "",
    `Üdvözlettel:`,
    szalon.nev,
    ...(adatkezeles ? ["", adatkezeles.szoveg] : []),
  ].join("\n");

  const torzs =
    `<p>Kedves ${html(f.nev)}!</p>` +
    `<p>Köszönjük a foglalást, szeretettel várunk!</p>` +
    htmlTablazat(sorok) +
    `<p><a href="${html(terkepLink(szalon.cim))}" style="color:#be123c">Útvonaltervezés a szalonhoz</a></p>` +
    `<p style="margin-top:16px">${html(lemondas)}</p>` +
    (lemondasLink
      ? `<p><a href="${html(lemondasLink)}" style="display:inline-block;padding:8px 16px;border:1px solid #d6d3d1;border-radius:999px;color:#44403c;text-decoration:none">Foglalás lemondása</a></p>`
      : "") +
    `<p>Üdvözlettel:<br>${html(szalon.nev)}</p>` +
    (adatkezeles?.html ?? "");

  return {
    targy: `Foglalás visszaigazolása – ${r.nap.replace(/^\d{4}\. /, "")} ${f.kezdes}`,
    szoveg,
    html: htmlKeret("Rögzítettük a foglalásodat", torzs),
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
    ["E-mail", f.email || "nincs megadva"],
  ];
  if (f.szamlatKer) sorok.push(["Bizonylat", "SZÁMLÁT KÉR (a címe az adminban látszik)"]);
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

// 3. Értesítés a SZALONNAK: a vendég online lemondta a foglalását
export type LemondottFoglalas = {
  datum: string;
  kezdes: string;
  vege: string;
  szolgaltatasNev: string;
  nev: string;
  telefon: string;
};

export function szalonLemondasErtesites(f: LemondottFoglalas): Level {
  const nap = formazDatum(f.datum, { year: "numeric", month: "long", day: "numeric", weekday: "long" });
  const sorok: [string, string][] = [
    ["Időpont", `${nap}, ${f.kezdes}–${f.vege}`],
    ["Szolgáltatás", f.szolgaltatasNev],
    ["Vendég", f.nev],
    ["Telefon", f.telefon],
  ];
  const megjegyzes = "Az időpont újra foglalható. A lemondás az admin felületen is látszik.";
  return {
    targy: `Lemondták: ${nap.replace(/^\d{4}\. /, "")} ${f.kezdes} – ${f.nev.replace(/\s+/g, " ")}`,
    szoveg: ["A vendég online lemondta a foglalását.", "", ...sorok.map(([c, e]) => `${c}: ${e}`), "", megjegyzes].join("\n"),
    html: htmlKeret(
      "Lemondott foglalás",
      htmlTablazat(sorok) + `<p style="margin-top:16px;color:#78716c;font-size:13px">${html(megjegyzes)}</p>`
    ),
  };
}

// 4. A VENDÉGNEK: a szalon lemondta a foglalását (az adminban)
export function vendegSzalonLemondta(f: LemondottFoglalas, szalon: LevelSzalon): Level {
  const nap = formazDatum(f.datum, { year: "numeric", month: "long", day: "numeric", weekday: "long" });
  const szoveg = [
    `Kedves ${f.nev}!`,
    "",
    `Sajnos le kellett mondanunk a foglalásodat: ${f.szolgaltatasNev}, ${nap}, ${f.kezdes}–${f.vege}.`,
    "Elnézést kérünk a kellemetlenségért! Új időpontot online vagy telefonon foglalhatsz.",
    "",
    `Telefon: ${szalon.telefon}`,
    "",
    "Üdvözlettel:",
    szalon.nev,
  ].join("\n");
  const torzs =
    `<p>Kedves ${html(f.nev)}!</p>` +
    `<p>Sajnos le kellett mondanunk a foglalásodat:</p>` +
    htmlTablazat([
      ["Szolgáltatás", f.szolgaltatasNev],
      ["Időpont", `${nap}, ${f.kezdes}–${f.vege}`],
    ]) +
    `<p style="margin-top:16px">Elnézést kérünk a kellemetlenségért! Új időpontot online vagy telefonon (${html(szalon.telefon)}) foglalhatsz.</p>` +
    `<p>Üdvözlettel:<br>${html(szalon.nev)}</p>`;
  return {
    targy: `Lemondott időpont – ${nap.replace(/^\d{4}\. /, "")} ${f.kezdes}`,
    szoveg,
    html: htmlKeret("Le kellett mondanunk az időpontodat", torzs),
  };
}

// 5. A VENDÉGNEK: visszaigazolás, hogy a lemondó linkkel sikeresen lemondta a foglalást
export function vendegLemondasVisszaigazolas(f: LemondottFoglalas, szalon: LevelSzalon): Level {
  const nap = formazDatum(f.datum, { year: "numeric", month: "long", day: "numeric", weekday: "long" });
  const szoveg = [
    `Kedves ${f.nev}!`,
    "",
    `A foglalásodat lemondtuk: ${f.szolgaltatasNev}, ${nap}, ${f.kezdes}–${f.vege}.`,
    "Ha ez tévedés volt, foglalj új időpontot, vagy hívj minket.",
    "",
    `Telefon: ${szalon.telefon}`,
    "",
    "Üdvözlettel:",
    szalon.nev,
  ].join("\n");
  const torzs =
    `<p>Kedves ${html(f.nev)}!</p>` +
    `<p>A foglalásodat lemondtuk:</p>` +
    htmlTablazat([
      ["Szolgáltatás", f.szolgaltatasNev],
      ["Időpont", `${nap}, ${f.kezdes}–${f.vege}`],
    ]) +
    `<p style="margin-top:16px">Ha ez tévedés volt, foglalj új időpontot, vagy hívj minket: ${html(szalon.telefon)}.</p>` +
    `<p>Üdvözlettel:<br>${html(szalon.nev)}</p>`;
  return {
    targy: `Lemondás visszaigazolása – ${nap.replace(/^\d{4}\. /, "")} ${f.kezdes}`,
    szoveg,
    html: htmlKeret("Lemondtuk a foglalásodat", torzs),
  };
}

// 6. A VENDÉGNEK: emlékeztető a foglalás előtti napon
export function vendegEmlekezteto(
  f: { datum: string; kezdes: string; vege: string; szolgaltatasNev: string; nev: string },
  szalon: LevelSzalon
): Level {
  const nap = formazDatum(f.datum, { month: "long", day: "numeric", weekday: "long" });
  const sorok: [string, string][] = [
    ["Szolgáltatás", f.szolgaltatasNev],
    ["Időpont", `holnap (${nap}), ${f.kezdes}–${f.vege}`],
    ["Cím", szalon.cim],
    ["Telefon", szalon.telefon],
  ];
  const szoveg = [
    `Kedves ${f.nev}!`,
    "",
    "Emlékeztetünk a holnapi időpontodra:",
    "",
    ...sorok.map(([c, e]) => `${c}: ${e}`),
    `Útvonal: ${terkepLink(szalon.cim)}`,
    "",
    "Ha mégsem tudsz jönni, kérlek, minél előbb jelezd telefonon.",
    "",
    "Szeretettel várunk!",
    szalon.nev,
  ].join("\n");
  const torzs =
    `<p>Kedves ${html(f.nev)}!</p><p>Emlékeztetünk a holnapi időpontodra:</p>` +
    htmlTablazat(sorok) +
    `<p><a href="${html(terkepLink(szalon.cim))}" style="color:#be123c">Útvonaltervezés a szalonhoz</a></p>` +
    `<p style="margin-top:16px">Ha mégsem tudsz jönni, kérlek, minél előbb jelezd telefonon.</p>` +
    `<p>Szeretettel várunk!<br>${html(szalon.nev)}</p>`;
  return {
    targy: `Emlékeztető: holnap ${f.kezdes} – ${szalon.nev}`,
    szoveg,
    html: htmlKeret("Holnap várunk!", torzs),
  };
}
