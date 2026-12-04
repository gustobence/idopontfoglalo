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
