// Tesztek a foglalási levelek szövegéhez (futtatás: npm test). Kitalált tesztadatok.
import { test } from "node:test";
import assert from "node:assert/strict";
import { html, szalonErtesites, vendegVisszaigazolas, type LevelFoglalas } from "./emailSablonok.ts";

const foglalas: LevelFoglalas = {
  szolgaltatasNev: "Géllakk",
  arMin: 9000,
  arMax: 9000,
  datum: "2026-12-10",
  kezdes: "14:00",
  idotartamPerc: 90,
  nev: "Teszt Elek",
  telefon: "+36 30 000 0000",
  email: "teszt.elek@example.com",
  megjegyzes: "",
};
const szalon = { nev: "Demo Nail Studio", cim: "1234 Tesztváros, Minta utca 1.", telefon: "+36 30 111 1111" };

test("html(): a HTML-jeleket hatástalanítja", () => {
  assert.equal(html(`<a href="x">&'`), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
});

test("vendég levél: dátum, idősáv (kezdés + időtartam), ár, cím", () => {
  const l = vendegVisszaigazolas(foglalas, szalon);
  assert.match(l.szoveg, /Kedves Teszt Elek!/);
  assert.match(l.szoveg, /december 10\., csütörtök, 14:00–15:30/);
  assert.match(l.szoveg, /Időtartam: 1 óra 30 perc/);
  assert.match(l.szoveg, /Ár: 9\s?000 Ft/);
  assert.match(l.szoveg, /Minta utca 1\./);
  assert.match(l.targy, /^Foglalás visszaigazolása – december 10\., csütörtök 14:00$/);
});

test("vendég levél: ársávnál a sáv jelenik meg", () => {
  const l = vendegVisszaigazolas({ ...foglalas, arMin: 10500, arMax: 11500 }, szalon);
  assert.match(l.szoveg, /Ár: 10\s500 – 11\s500 Ft/);
});

test("szalon értesítő: a vendég elérhetősége benne van, a megjegyzés csak ha van", () => {
  const ures = szalonErtesites(foglalas);
  assert.match(ures.szoveg, /Telefon: \+36 30 000 0000/);
  assert.match(ures.szoveg, /E-mail: teszt\.elek@example\.com/);
  assert.doesNotMatch(ures.szoveg, /Megjegyzés/);
  const megj = szalonErtesites({ ...foglalas, megjegyzes: "Francia minta" });
  assert.match(megj.szoveg, /Megjegyzés: Francia minta/);
});

test("a vendég által beírt HTML-kód nem kerül be hatásosan a levélbe", () => {
  const rossz = { ...foglalas, nev: '<img src="x">', megjegyzes: "<script>alert(1)</script>" };
  for (const l of [szalonErtesites(rossz), vendegVisszaigazolas(rossz, szalon)]) {
    assert.doesNotMatch(l.html, /<img|<script/);
  }
});

test("a tárgy mindig egysoros", () => {
  const l = szalonErtesites({ ...foglalas, nev: "Teszt\nElek" });
  assert.doesNotMatch(l.targy, /\n/);
});

test("vendég levél: helyes címsor, telefon, útvonal, adatkezelési link", async () => {
  const { vendegVisszaigazolas: v } = await import("./emailSablonok.ts");
  const l = v(foglalas, szalon, null, 24, "https://pelda.hu/adatkezeles");
  assert.match(l.html, /Rögzítettük a foglalásodat/);
  assert.match(l.szoveg, /Telefon: /);
  assert.match(l.szoveg, /google\.com\/maps/);
  assert.match(l.szoveg, /https:\/\/pelda\.hu\/adatkezeles/);
  assert.doesNotMatch(v(foglalas, szalon).szoveg, /adatkezeles/);
});

test("lemondás a szalon részéről, vendég-visszaigazolás, emlékeztető", async () => {
  const { vendegSzalonLemondta, vendegLemondasVisszaigazolas, vendegEmlekezteto } = await import("./emailSablonok.ts");
  const f = { datum: "2026-12-10", kezdes: "14:00", vege: "15:30", szolgaltatasNev: "Géllakk", nev: "Teszt <Elek>", telefon: "+36301111111" };
  for (const l of [vendegSzalonLemondta(f, szalon), vendegLemondasVisszaigazolas(f, szalon), vendegEmlekezteto(f, szalon)]) {
    assert.match(l.szoveg, /14:00–15:30/);
    assert.doesNotMatch(l.html, /<Elek>/); // a név hatástalanítva
    assert.doesNotMatch(l.targy, /\n/);
  }
});
