// Automatikus tesztek a Számlázz.hu XML-üzenetekhez. Futtatás: npm test
// (Valódi hívás nincs bennük – csak azt nézzük, hogy jól állítjuk-e össze és olvassuk-e az üzeneteket.)

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  xmlEscape,
  tetelNev,
  szamlaXml,
  nyugtaXml,
  nyugtaValasz,
  szamlaValasz,
  marLetezikHiba,
  type BizonylatAdatok,
} from "./szamlazasXml.ts";

const adatok: BizonylatAdatok = {
  agentKulcs: "tesztkulcs",
  azonosito: "FOGLALAS-42",
  megnevezes: "Gél lakk",
  osszegFt: 8000,
  fizmod: "keszpenz",
  keltDatum: "2026-12-03",
  teljesitesDatum: "2026-12-02",
  szalonNev: "Demo Nail Studio",
};

test("az XML-ben veszélyes karaktereket kicseréli", () => {
  assert.equal(xmlEscape(`<b>Kiss & "Társa"</b>`), "&lt;b&gt;Kiss &amp; &quot;Társa&quot;&lt;/b&gt;");
});

test("a vendég neve nem tud új XML-elemet becsempészni", () => {
  const xml = szamlaXml(
    adatok,
    { nev: "Teszt</nev><afakulcs>27", irsz: "1111", telepules: "Budapest", cim: "Teszt utca 1.", email: "t@example.com" },
    "2026-12-03"
  );
  assert.ok(!xml.includes("</nev><afakulcs>"));
  assert.ok(xml.includes("Teszt&lt;/nev&gt;&lt;afakulcs&gt;27"));
});

test("az ársávot levágja a tétel nevéből", () => {
  assert.equal(tetelNev("Műköröm + díszítés (ár: 10 500 – 11 500 Ft)"), "Műköröm + díszítés");
  assert.equal(tetelNev("Gél lakk"), "Gél lakk");
});

test("a számlában benne van a rendelésszám, az AAM és a helyes összegek", () => {
  const xml = szamlaXml(
    adatok,
    { nev: "Teszt Vendég", irsz: "1111", telepules: "Budapest", cim: "Teszt utca 1.", email: "t@example.com" },
    "2026-12-03"
  );
  assert.ok(xml.includes("<rendelesSzam>FOGLALAS-42</rendelesSzam>"));
  assert.ok(xml.includes("<afakulcs>AAM</afakulcs>"));
  assert.ok(xml.includes("<nettoErtek>8000</nettoErtek><afaErtek>0</afaErtek><bruttoErtek>8000</bruttoErtek>"));
  assert.ok(xml.includes("<fizmod>készpénz</fizmod>"));
  assert.ok(xml.includes("<fizetve>true</fizetve>"));
  assert.ok(xml.includes("<sendEmail>true</sendEmail>"));
});

test("átutalásnál a számla még nincs kifizetve", () => {
  const xml = szamlaXml(
    { ...adatok, fizmod: "atutalas" },
    { nev: "Teszt Vendég", irsz: "1111", telepules: "Budapest", cim: "Teszt utca 1.", email: "t@example.com" },
    "2026-12-11"
  );
  assert.ok(xml.includes("<fizmod>átutalás</fizmod>"));
  assert.ok(xml.includes("<fizetve>false</fizetve>"));
});

test("a nyugtában a hívásazonosító a foglalás azonosítója", () => {
  const xml = nyugtaXml(adatok, "NYGT");
  assert.ok(xml.includes("<hivasAzonosito>FOGLALAS-42</hivasAzonosito>"));
  assert.ok(xml.includes("<elotag>NYGT</elotag>"));
  assert.ok(xml.includes("<netto>8000</netto><afa>0</afa><brutto>8000</brutto>"));
});

test("sikeres nyugta-válaszból kiolvassa a nyugtaszámot", () => {
  const valasz = `<xmlnyugtavalasz><sikeres>true</sikeres><nyugta><alap><id>1</id><nyugtaszam>NYGT-2026-7</nyugtaszam></alap></nyugta></xmlnyugtavalasz>`;
  assert.deepEqual(nyugtaValasz(valasz), { ok: true, szam: "NYGT-2026-7" });
});

test("hibás nyugta-válaszból kiolvassa a hibakódot és az üzenetet", () => {
  const valasz = `<xmlnyugtavalasz><sikeres>false</sikeres><hibakod>338</hibakod><hibauzenet><![CDATA[Már létezik]]></hibauzenet></xmlnyugtavalasz>`;
  assert.deepEqual(nyugtaValasz(valasz), { ok: false, hibakod: "338", uzenet: "Már létezik" });
});

test("a számla eredményét a fejlécekből olvassa", () => {
  const fejlecek: Record<string, string> = { szlahu_szamlaszam: "E-DEMO-2026-12" };
  assert.deepEqual(szamlaValasz((n) => fejlecek[n] ?? null, ""), { ok: true, szam: "E-DEMO-2026-12" });

  const hiba: Record<string, string> = { szlahu_error_code: "71", szlahu_error: "M%C3%A1r+l%C3%A9tez%C5%91" };
  assert.deepEqual(szamlaValasz((n) => hiba[n] ?? null, ""), { ok: false, hibakod: "71", uzenet: "Már létező" });
});

test("a régi szöveges számla-választ is érti", () => {
  assert.deepEqual(szamlaValasz(() => null, "xmlagentresponse=DONE;E-DEMO-2026-13"), {
    ok: true,
    szam: "E-DEMO-2026-13",
  });
});

test("a 'már létezik' hibakódokat felismeri", () => {
  assert.ok(marLetezikHiba("71"));
  assert.ok(marLetezikHiba("338"));
  assert.ok(!marLetezikHiba("3"));
});
