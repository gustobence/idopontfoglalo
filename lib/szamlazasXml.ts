// A Számlázz.hu "Számla Agent" API-jának XML-üzenetei: összeállítás és a válasz feldolgozása.
// Ez a fájl csak "tiszta" függvényeket tartalmaz (nincs hálózat, nincs adatbázis),
// ezért automatikusan tesztelhető: lib/szamlazasXml.test.ts (npm test).
//
// Dokumentáció: https://docs.szamlazz.hu/agent/
// FONTOS: az XML-ben az elemek SORRENDJE kötött – ha felcseréled őket, a Számlázz.hu elutasítja.

export type Fizmod = "keszpenz" | "atutalas";

// Ahogy a Számlázz.hu a fizetési módot várja (szabad szöveg, de ezek a szabványos nevek)
export const FIZMOD_SZOVEG: Record<Fizmod, string> = {
  keszpenz: "készpénz",
  atutalas: "átutalás",
};

// KATA, alanyi adómentes (AAM) vállalkozó: nincs ÁFA, a nettó = bruttó.
// Ha a könyvelő mást mond, ITT kell átírni.
export const AFAKULCS = "AAM";

export type BizonylatAdatok = {
  agentKulcs: string;
  azonosito: string; // pl. "FOGLALAS-42" – ez megy a rendelésszámba / hívásazonosítóba
  megnevezes: string; // pl. "Épített műköröm – M méret"
  osszegFt: number; // bruttó, egész forint
  fizmod: Fizmod;
  keltDatum: string; // "2026-12-03" – a kiállítás napja
  teljesitesDatum: string; // "2026-12-02" – amikor a szolgáltatás lezajlott
  szalonNev: string;
};

export type SzamlaVevo = {
  nev: string;
  irsz: string;
  telepules: string;
  cim: string;
  email: string;
};

// Az XML "veszélyes" karaktereit kicseréljük. E nélkül egy "<" vagy "&" a vendég nevében
// elrontaná az üzenetet – vagy rosszabb esetben új elemeket "csempészhetne" bele
// (XML-befecskendezés, az SQL injection rokona).
export function xmlEscape(szoveg: string): string {
  return szoveg
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// A foglalásnál az ársávot a névben is tároljuk: "… (ár: 10 500 – 11 500 Ft)". A bizonylatra ez nem kell.
export function tetelNev(szolgaltatasNev: string): string {
  return szolgaltatasNev.replace(/\s*\(ár:.*\)\s*$/, "").trim();
}

// Egy tétel: 1 alkalom, AAM → nettó = bruttó, ÁFA = 0
function tetelXml(nevmezo: "szamla" | "nyugta", a: BizonylatAdatok): string {
  const osszeg = String(a.osszegFt);
  const ertekek =
    nevmezo === "szamla"
      ? `<nettoErtek>${osszeg}</nettoErtek><afaErtek>0</afaErtek><bruttoErtek>${osszeg}</bruttoErtek>`
      : `<netto>${osszeg}</netto><afa>0</afa><brutto>${osszeg}</brutto>`;
  return (
    `<tetelek><tetel>` +
    `<megnevezes>${xmlEscape(a.megnevezes)}</megnevezes>` +
    `<mennyiseg>1</mennyiseg>` +
    `<mennyisegiEgyseg>alkalom</mennyisegiEgyseg>` +
    `<nettoEgysegar>${osszeg}</nettoEgysegar>` +
    `<afakulcs>${AFAKULCS}</afakulcs>` +
    ertekek +
    `</tetel></tetelek>`
  );
}

// --- SZÁMLA (xmlszamla) ---
// A Számlázz.hu kiállítja, beküldi a NAV-nak, és (sendEmail = true) e-mailben elküldi a vendégnek.
export function szamlaXml(a: BizonylatAdatok, vevo: SzamlaVevo, fizetesiHatarido: string): string {
  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<xmlszamla xmlns="http://www.szamlazz.hu/xmlszamla" ` +
    `xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ` +
    `xsi:schemaLocation="http://www.szamlazz.hu/xmlszamla https://www.szamlazz.hu/szamla/docs/xsds/agent/xmlszamla.xsd">` +
    `<beallitasok>` +
    `<szamlaagentkulcs>${xmlEscape(a.agentKulcs)}</szamlaagentkulcs>` +
    `<eszamla>true</eszamla>` + // elektronikus számla (PDF), ezt lehet e-mailben küldeni
    `<szamlaLetoltes>false</szamlaLetoltes>` + // a PDF-et nem kérjük vissza, a vendég e-mailben kapja
    `</beallitasok>` +
    `<fejlec>` +
    `<keltDatum>${a.keltDatum}</keltDatum>` +
    `<teljesitesDatum>${a.teljesitesDatum}</teljesitesDatum>` +
    `<fizetesiHataridoDatum>${fizetesiHatarido}</fizetesiHataridoDatum>` +
    `<fizmod>${FIZMOD_SZOVEG[a.fizmod]}</fizmod>` +
    `<penznem>HUF</penznem>` +
    `<szamlaNyelve>hu</szamlaNyelve>` +
    // A rendelésszám a foglalás azonosítója. Ha a Számlázz.hu fiókban be van kapcsolva a
    // "Rendelésszám ismétlődés tiltása", ugyanarra a foglalásra NEM enged második számlát.
    `<rendelesSzam>${xmlEscape(a.azonosito)}</rendelesSzam>` +
    `<fizetve>${a.fizmod === "keszpenz"}</fizetve>` + // készpénznél azonnal fizetve
    `</fejlec>` +
    `<elado>` +
    `<emailTargy>${xmlEscape(`Számla – ${a.szalonNev}`)}</emailTargy>` +
    `<emailSzoveg>${xmlEscape(
      `Kedves ${vevo.nev}! Köszönjük, hogy nálunk jártál. Mellékelve küldjük a számládat. Üdvözlettel: ${a.szalonNev}`
    )}</emailSzoveg>` +
    `</elado>` +
    `<vevo>` +
    `<nev>${xmlEscape(vevo.nev)}</nev>` +
    `<irsz>${xmlEscape(vevo.irsz)}</irsz>` +
    `<telepules>${xmlEscape(vevo.telepules)}</telepules>` +
    `<cim>${xmlEscape(vevo.cim)}</cim>` +
    `<email>${xmlEscape(vevo.email)}</email>` +
    `<sendEmail>true</sendEmail>` +
    `</vevo>` +
    tetelXml("szamla", a) +
    `</xmlszamla>`
  );
}

// --- NYUGTA (xmlnyugtacreate) ---
// A hívásazonosító (hivasAzonosito) egyedi: ha ugyanazzal kétszer küldjük, a Számlázz.hu
// a másodikat elutasítja (338-as hiba) – így a nyugtánál a szolgáltató is véd a duplikáció ellen.
export function nyugtaXml(a: BizonylatAdatok, elotag: string): string {
  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<xmlnyugtacreate xmlns="http://www.szamlazz.hu/xmlnyugtacreate" ` +
    `xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ` +
    `xsi:schemaLocation="http://www.szamlazz.hu/xmlnyugtacreate https://www.szamlazz.hu/szamla/docs/xsds/nyugtacreate/xmlnyugtacreate.xsd">` +
    `<beallitasok>` +
    `<szamlaagentkulcs>${xmlEscape(a.agentKulcs)}</szamlaagentkulcs>` +
    `<pdfLetoltes>false</pdfLetoltes>` +
    `</beallitasok>` +
    `<fejlec>` +
    `<hivasAzonosito>${xmlEscape(a.azonosito)}</hivasAzonosito>` +
    `<elotag>${xmlEscape(elotag)}</elotag>` +
    `<fizmod>${FIZMOD_SZOVEG[a.fizmod]}</fizmod>` +
    `<penznem>Ft</penznem>` +
    `<rendelesSzam>${xmlEscape(a.azonosito)}</rendelesSzam>` +
    `</fejlec>` +
    tetelXml("nyugta", a) +
    `</xmlnyugtacreate>`
  );
}

// --- NYUGTA KÜLDÉSE E-MAILBEN (xmlnyugtasend) ---
// A nyugtát a Számlázz.hu nem küldi el magától: ez egy második, külön hívás.
export function nyugtaKuldesXml(agentKulcs: string, nyugtaszam: string, email: string, szalonNev: string): string {
  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<xmlnyugtasend xmlns="http://www.szamlazz.hu/xmlnyugtasend" ` +
    `xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ` +
    `xsi:schemaLocation="http://www.szamlazz.hu/xmlnyugtasend https://www.szamlazz.hu/szamla/docs/xsds/nyugtasend/xmlnyugtasend.xsd">` +
    `<beallitasok><szamlaagentkulcs>${xmlEscape(agentKulcs)}</szamlaagentkulcs></beallitasok>` +
    `<fejlec><nyugtaszam>${xmlEscape(nyugtaszam)}</nyugtaszam></fejlec>` +
    `<emailKuldes>` +
    `<email>${xmlEscape(email)}</email>` +
    `<emailTargy>${xmlEscape(`Nyugta – ${szalonNev}`)}</emailTargy>` +
    `<emailSzoveg>${xmlEscape(
      `Köszönjük, hogy nálunk jártál! Mellékelve küldjük a nyugtádat. Üdvözlettel: ${szalonNev}`
    )}</emailSzoveg>` +
    `</emailKuldes>` +
    `</xmlnyugtasend>`
  );
}

// --- VÁLASZOK FELDOLGOZÁSA ---

export type AgentValasz =
  | { ok: true; szam: string | null }
  | { ok: false; hibakod: string | null; uzenet: string };

// Egy elem szövege az XML-ből, pl. elem(xml, "nyugtaszam"). Egyszerű regex – ehhez a néhány
// mezőhöz nem kell külön XML-könyvtár. A CDATA-burkot (<![CDATA[ … ]]>) is lehántja.
export function elem(xml: string, nev: string): string | null {
  const talalat = xml.match(new RegExp(`<${nev}>([\\s\\S]*?)</${nev}>`));
  if (!talalat) return null;
  return talalat[1].replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1").trim();
}

// Nyugta (létrehozás és küldés) válasza: XML, benne <sikeres>true/false</sikeres>
export function nyugtaValasz(xml: string): AgentValasz {
  const sikeres = elem(xml, "sikeres");
  if (sikeres === "true") return { ok: true, szam: elem(xml, "nyugtaszam") };
  if (sikeres === "false") {
    return { ok: false, hibakod: elem(xml, "hibakod"), uzenet: elem(xml, "hibauzenet") ?? "Ismeretlen hiba" };
  }
  return { ok: false, hibakod: null, uzenet: "Értelmezhetetlen válasz a Számlázz.hu-tól" };
}

// Számla válasza: az eredményt HTTP-fejlécekben is visszaadja (szlahu_szamlaszam / szlahu_error).
// A fejlécek a válasz-verziótól függetlenül ugyanazok, ezért ezekre támaszkodunk.
export function szamlaValasz(fejlec: (nev: string) => string | null, torzs: string): AgentValasz {
  const hibakod = fejlec("szlahu_error_code");
  const hiba = fejlec("szlahu_error");
  if (hibakod || hiba) {
    return { ok: false, hibakod, uzenet: hiba ? dekodol(hiba) : "Ismeretlen hiba" };
  }
  const szamlaszam = fejlec("szlahu_szamlaszam");
  if (szamlaszam) return { ok: true, szam: dekodol(szamlaszam) };

  // Tartalék: a régi, szöveges válaszformátum ("xmlagentresponse=DONE;…" vagy "[ERR] …")
  const kesz = torzs.match(/xmlagentresponse=DONE;([^\s]+)/);
  if (kesz) return { ok: true, szam: kesz[1] };
  const err = torzs.match(/\[ERR\]([\s\S]*?)(-{4,}|$)/);
  if (err) return { ok: false, hibakod: null, uzenet: err[1].trim() };
  return { ok: false, hibakod: null, uzenet: "Értelmezhetetlen válasz a Számlázz.hu-tól" };
}

function dekodol(szoveg: string): string {
  try {
    return decodeURIComponent(szoveg.replace(/\+/g, " "));
  } catch {
    return szoveg;
  }
}

// Ezek a hibakódok azt jelentik: ehhez a foglaláshoz MÁR VAN bizonylat a Számlázz.hu-ban
// (71/152: ismétlődő rendelésszám, 338: ismétlődő hívásazonosító). Ilyenkor nem szabad újrapróbálni.
export function marLetezikHiba(hibakod: string | null): boolean {
  return hibakod === "71" || hibakod === "152" || hibakod === "338";
}
