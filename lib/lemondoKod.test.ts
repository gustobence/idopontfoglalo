// Tesztek a vendég lemondó kódjához és linkjéhez (futtatás: npm test)
import { test } from "node:test";
import assert from "node:assert/strict";
import { ujLemondoKod, kodLenyomat, kodFormaHelyes, lemondasLink } from "./lemondoKod.ts";
import { vendegVisszaigazolas, szalonLemondasErtesites } from "./emailSablonok.ts";

test("új kód: formailag helyes, a lenyomat egyezik, és minden kód más", () => {
  const a = ujLemondoKod();
  const b = ujLemondoKod();
  assert.ok(kodFormaHelyes(a.kod));
  assert.equal(a.hash, kodLenyomat(a.kod));
  assert.notEqual(a.kod, b.kod);
  assert.notEqual(a.hash, a.kod); // az adatbázisba nem maga a kód kerül
});

test("kodFormaHelyes: rossz hosszúságú, tiltott karakteres vagy nem szöveg kódot elutasít", () => {
  assert.equal(kodFormaHelyes("rovid"), false);
  assert.equal(kodFormaHelyes("a".repeat(42) + "/"), false);
  assert.equal(kodFormaHelyes("a".repeat(44)), false);
  assert.equal(kodFormaHelyes(123), false);
  assert.equal(kodFormaHelyes("a".repeat(43)), true);
});

test("lemondasLink: OLDAL_URL nélkül nincs link, a záró perjel nem duplázódik", () => {
  assert.equal(lemondasLink(undefined, "x"), null);
  assert.equal(lemondasLink("", "x"), null);
  assert.equal(lemondasLink("http://localhost:3000/", "abc"), "http://localhost:3000/lemondas/abc");
});

const foglalas = {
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

test("vendég levél: linkkel a lemondó link és a határidő szerepel, link nélkül nem", () => {
  const link = "http://localhost:3000/lemondas/" + "a".repeat(43);
  const vele = vendegVisszaigazolas(foglalas, szalon, link, 24);
  assert.match(vele.szoveg, /legalább 24 órával/);
  assert.ok(vele.szoveg.includes(`Lemondás: ${link}`));
  assert.ok(vele.html.includes(`href="${link}"`));
  const nelkule = vendegVisszaigazolas(foglalas, szalon, null);
  assert.doesNotMatch(nelkule.szoveg, /lemondas\//);
  assert.doesNotMatch(nelkule.html, /lemondas\//); // (útvonaltervező link van, lemondó nincs)
});

test("szalon lemondás-értesítő: időpont és vendég, egysoros tárgy", () => {
  const l = szalonLemondasErtesites({
    datum: "2026-12-10",
    kezdes: "14:00",
    vege: "15:30",
    szolgaltatasNev: "Géllakk",
    nev: "Teszt\nElek",
    telefon: "+36 30 000 0000",
  });
  assert.match(l.szoveg, /december 10\., csütörtök, 14:00–15:30/);
  assert.match(l.targy, /^Lemondták: december 10\., csütörtök 14:00 – Teszt Elek$/);
});
