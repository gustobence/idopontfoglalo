// Automatikus tesztek a letiltott időszakok ellenőrzéséhez. Futtatás: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { letiltasEllenorzes, type LetiltasBemenet } from "./letiltas.ts";
import { szabadIdopontok } from "./idopontok.ts";
import type { NyitvatartasNap } from "./salon.ts";

const MA = "2026-12-01";
const alap: LetiltasBemenet = {
  tolDatum: "2026-12-24",
  igDatum: "2026-12-26",
  egeszNap: true,
  tolIdo: "",
  igIdo: "",
  ok: "Karácsony",
};

test("egész napos letiltás: a záró nap is teljesen le van tiltva", () => {
  const e = letiltasEllenorzes(alap, MA);
  assert.ok(e.ok);
  assert.deepEqual(e.idoszak, {
    kezdDatum: "2026-12-24",
    kezdIdo: "00:00",
    vegDatum: "2026-12-27",
    vegIdo: "00:00",
    ok: "Karácsony",
  });
});

test("órás letiltás egy napon belül", () => {
  const e = letiltasEllenorzes(
    { ...alap, tolDatum: "2026-12-10", igDatum: "2026-12-10", egeszNap: false, tolIdo: "14:00", igIdo: "16:00" },
    MA
  );
  assert.ok(e.ok);
  assert.equal(e.idoszak.kezdIdo, "14:00");
  assert.equal(e.idoszak.vegIdo, "16:00");
});

test("a vége nem lehet a kezdete előtt vagy azzal egyenlő", () => {
  const orak = { ...alap, tolDatum: "2026-12-10", igDatum: "2026-12-10", egeszNap: false };
  assert.equal(letiltasEllenorzes({ ...orak, tolIdo: "16:00", igIdo: "14:00" }, MA).ok, false);
  assert.equal(letiltasEllenorzes({ ...orak, tolIdo: "14:00", igIdo: "14:00" }, MA).ok, false);
  assert.equal(letiltasEllenorzes({ ...alap, tolDatum: "2026-12-26", igDatum: "2026-12-24" }, MA).ok, false);
});

test("hibás dátum, idő vagy túl hosszú megjegyzés hibás", () => {
  assert.equal(letiltasEllenorzes({ ...alap, tolDatum: "2026-02-30" }, MA).ok, false);
  assert.equal(letiltasEllenorzes({ ...alap, egeszNap: false, tolIdo: "25:00", igIdo: "26:00" }, MA).ok, false);
  assert.equal(letiltasEllenorzes({ ...alap, ok: "x".repeat(101) }, MA).ok, false);
});

test("múltbeli vagy túl hosszú időszak nem tiltható le", () => {
  assert.equal(letiltasEllenorzes({ ...alap, tolDatum: "2026-11-01", igDatum: "2026-11-05" }, MA).ok, false);
  assert.equal(letiltasEllenorzes({ ...alap, igDatum: "2028-01-01" }, MA).ok, false);
});

test("a letiltott sáv foglalásként viselkedik: nem kínálunk fel időpontot benne", () => {
  const nyitva: NyitvatartasNap[] = Array.from({ length: 7 }, (_, i) => ({
    nap: String(i),
    nyitas: "09:00",
    zaras: "18:00",
  }));
  const szabad = szabadIdopontok({
    napVege: "20:00",
    datum: "2026-12-10",
    idotartamPerc: 60,
    nyitvatartas: nyitva,
    // 14:00–16:00 letiltva (így adja át a szerver a letiltást: mint egy "foglalást")
    foglalasok: [{ datum: "2026-12-10", kezdes: "14:00", idotartamPerc: 120 }],
    most: { datum: MA, perc: 0 },
    minElooPerc: 0,
  });
  assert.ok(szabad.includes("13:00"));
  assert.ok(!szabad.includes("13:30")); // 13:30–14:30 belelógna
  assert.ok(!szabad.includes("15:00"));
  assert.ok(szabad.includes("16:00"));
});
