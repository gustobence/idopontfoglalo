// Automatikus tesztek a vendégadatok ellenőrzéséhez. Futtatás: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { ellenorizAdatok, ellenorizAdminAdatok, type FoglalasiAdatok } from "./validacio.ts";

test("admin foglalás: az e-mail elhagyható, de ha megadják, érvényes kell legyen; pipa nem kell", () => {
  const alap = { nev: "Teszt Elek", telefon: "+36 30 000 0000", email: "", megjegyzes: "" };
  assert.deepEqual(ellenorizAdminAdatok(alap), {});
  assert.ok(ellenorizAdminAdatok({ ...alap, email: "nem-email" }).email);
  assert.ok(ellenorizAdminAdatok({ ...alap, telefon: "12" }).telefon);
  assert.ok(ellenorizAdminAdatok({ ...alap, nev: "" }).nev);
});

// Egy hibátlan kitöltés – a tesztek ebből rontanak el egy-egy mezőt
const jo: FoglalasiAdatok = {
  nev: "Teszt Vendég",
  telefon: "+36 30 123 4567",
  email: "teszt.vendeg@example.com",
  megjegyzes: "",
  hozzajarulas: true,
  szamlatKer: false,
  szamlaIrsz: "",
  szamlaTelepules: "",
  szamlaCim: "",
};

test("hibátlan adatoknál nincs hiba", () => {
  assert.deepEqual(ellenorizAdatok(jo), {});
});

test("túl rövid név hibás", () => {
  assert.ok(ellenorizAdatok({ ...jo, nev: " A " }).nev);
});

test("többféle telefonszám-írásmódot elfogad", () => {
  assert.equal(ellenorizAdatok({ ...jo, telefon: "06-30/123-4567" }).telefon, undefined);
  assert.equal(ellenorizAdatok({ ...jo, telefon: "+36 (30) 123 4567" }).telefon, undefined);
});

test("betűs vagy túl rövid telefonszám hibás", () => {
  assert.ok(ellenorizAdatok({ ...jo, telefon: "telefonom" }).telefon);
  assert.ok(ellenorizAdatok({ ...jo, telefon: "12345" }).telefon);
});

test("hibás e-mail-cím hibás", () => {
  assert.ok(ellenorizAdatok({ ...jo, email: "nincs-kukac.hu" }).email);
  assert.ok(ellenorizAdatok({ ...jo, email: "valaki@domain" }).email);
});

test("túl hosszú megjegyzés hibás", () => {
  assert.ok(ellenorizAdatok({ ...jo, megjegyzes: "a".repeat(501) }).megjegyzes);
});

test("hozzájárulás nélkül nem lehet foglalni", () => {
  assert.ok(ellenorizAdatok({ ...jo, hozzajarulas: false }).hozzajarulas);
});

test("számla nélkül a cím nem kell", () => {
  assert.deepEqual(ellenorizAdatok({ ...jo, szamlatKer: false }), {});
});

test("ha számlát kér, a cím kötelező", () => {
  const hibak = ellenorizAdatok({ ...jo, szamlatKer: true });
  assert.ok(hibak.szamlaIrsz);
  assert.ok(hibak.szamlaTelepules);
  assert.ok(hibak.szamlaCim);
});

test("számlát kér, helyes címmel nincs hiba", () => {
  const cimmel = { ...jo, szamlatKer: true, szamlaIrsz: "1111", szamlaTelepules: "Budapest", szamlaCim: "Teszt utca 1." };
  assert.deepEqual(ellenorizAdatok(cimmel), {});
  assert.ok(ellenorizAdatok({ ...cimmel, szamlaIrsz: "111" }).szamlaIrsz);
});

// --- Az élesítés előtti ellenőrzés után hozzáadott esetek ---

test("szóközökkel teletűzdelt, de érvényes telefonszám: elfogadja, és egységes alakban menti", async () => {
  const { adatokTisztitasa } = await import("./validacio.ts");
  const telefon = "+36 (30) 123 - 45 - 67"; // 22 karakter – korábban az adatbázis elutasította
  assert.equal(ellenorizAdatok({ ...jo, telefon }).telefon, undefined);
  assert.equal(adatokTisztitasa({ ...jo, telefon }).telefon, "+36301234567");
});

test("olvasható telefonszám-formázás", async () => {
  const { formazTelefon } = await import("./validacio.ts");
  assert.equal(formazTelefon("+36301234567"), "+36 30 123 4567");
  assert.equal(formazTelefon("06-1/234-5678"), "+36 1 234 5678");
  assert.equal(formazTelefon("+43 660 1234567"), "+43 660 1234567"); // külföldi: változatlan
});

test("név: ékezet, kötőjel, aposztróf, 'Dr.' rendben; webcím, emoji, szám nem", () => {
  for (const nev of ["Kovács-Nagy Anna", "Dr. Kiss Éva", "O'Brien Kate", "Árvíztűrő Tükörfúrógép"]) {
    assert.equal(ellenorizAdatok({ ...jo, nev }).nev, undefined, nev);
  }
  for (const nev of ["pelda.hu", "http://valami", "Anna 123", "💅", "Anna <b>"]) {
    assert.ok(ellenorizAdatok({ ...jo, nev }).nev, nev);
  }
});

test("láthatatlan vezérlőkarakterek kitakarítása", async () => {
  const { adatokTisztitasa } = await import("./validacio.ts");
  const t = adatokTisztitasa({ ...jo, nev: "Teszt\u0001 Vendég", megjegyzes: "első sor\nmásodik\u0000" });
  assert.equal(t.nev, "Teszt Vendég");
  assert.equal(t.megjegyzes, "első sor\nmásodik");
});

test("a megjegyzés hosszát karakterben számoljuk (emoji = 1)", () => {
  assert.equal(ellenorizAdatok({ ...jo, megjegyzes: "💅".repeat(500) }).megjegyzes, undefined);
  assert.ok(ellenorizAdatok({ ...jo, megjegyzes: "💅".repeat(501) }).megjegyzes);
});

test("létező dátum és időpont", async () => {
  const { letezoDatum, letezoIdo } = await import("./validacio.ts");
  assert.ok(letezoDatum("2026-12-31"));
  assert.ok(!letezoDatum("2026-13-01"));
  assert.ok(!letezoDatum("2026-02-30"));
  assert.ok(!letezoDatum(42));
  assert.ok(letezoIdo("09:30"));
  assert.ok(!letezoIdo("24:00"));
  assert.ok(!letezoIdo("9:30"));
});
