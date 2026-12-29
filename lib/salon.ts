// A szalon adatai: a szolgáltatások, árak, időtartamok és a nyitvatartás a szalonnal egyeztetett, végleges értékek.
// A név, a cím és a telefonszám a .env.local-ban van (NEXT_PUBLIC_SZALON_...), mert nem kerülhet a Gitbe.

// --- Típusok ---
// A "type" leírja, milyen mezői vannak egy adatnak.
// A TypeScript ez alapján szól, ha például elírsz egy mezőnevet vagy kihagysz egy adatot.

export type Kategoria = {
  id: string;
  nev: string;
  leiras: string;
  valtozatMagyarazat?: string; // pl. mit jelent az S / M / L (a "?" = nem kötelező)
  diszitesNelkul?: boolean; // true = ehhez nem kérhető díszítés (pl. eltávolítás)
};

// Egy konkrét, foglalható szolgáltatás (pl. "Épített műköröm – M méret")
export type Szolgaltatas = {
  id: string; // egyedi azonosító, ez megy a címsorba és az adatbázisba
  kategoriaId: string;
  nev: string; // teljes név
  valtozat: string; // rövid név a kategórián belül, pl. "M méret"
  idotartamPerc: number; // ebből számoljuk a szabad időpontokat
  arFt: number;
};

export type Diszites = {
  id: string;
  nev: string;
  leiras: string;
  pluszPerc: number; // a díszítéshez szükséges MAXIMÁLIS idő
  arMin: number; // ársáv: ha fix ár, akkor arMin = arMax
  arMax: number;
};

export type NyitvatartasNap = {
  nap: string;
  nyitas: string | null; // null = zárva
  zaras: string | null;
};

// --- Szalon ---

// A név, a szlogen és a bemutatkozás felülírható a .env.local-ban (NEXT_PUBLIC_SZALON_...).
// Így a valódi szalon adatai nem kerülnek a Gitbe; ha nincs beállítva, a semleges demószöveg látszik.
// A "process.env.NEXT_PUBLIC_..." alakot pontosan így kell írni: a Next.js build közben ezt cseréli
// le a beállított értékre (a böngészőbe kerülő kódban is). Titkot ezért SOHA ne tegyél NEXT_PUBLIC_ változóba.
export const szalon = {
  nev: process.env.NEXT_PUBLIC_SZALON_NEV || "Demo Nail Studio",
  szlogen: process.env.NEXT_PUBLIC_SZALON_SZLOGEN || "Időpontfoglalás pár kattintással.",
  bemutatkozas:
    process.env.NEXT_PUBLIC_SZALON_BEMUTATKOZAS ||
    "Szia! Itt a szalon körmöse mutatkozik be. Nálam nincs rohanás, minden vendégre van időm, és mindig a te stílusodhoz igazodom, legyen szó visszafogott, elegáns színekről vagy merészebb díszítésről.",
  // A cím és a telefonszám is a .env.local-ból jön (a telefonszám lehet a tulajdonos saját mobilja,
  // ezért nem kerülhet a Gitbe). Ha nincs beállítva, a demó tesztadata látszik.
  cim: process.env.NEXT_PUBLIC_SZALON_CIM || "1234 Tesztváros, Minta utca 1.",
  telefon: process.env.NEXT_PUBLIC_SZALON_TELEFON || "+36 30 000 0000",
  // Fizetési módok – a foglalás előtt is látszanak ("Jó tudni" doboz)
  fizetes: process.env.NEXT_PUBLIC_SZALON_FIZETES || "készpénzzel vagy átutalással",
};

// Igaz, ha még a demó tesztcíme / tesztszáma van beállítva (az admin figyelmeztet rá)
export const szalonTesztadatokkal =
  !process.env.NEXT_PUBLIC_SZALON_CIM || !process.env.NEXT_PUBLIC_SZALON_TELEFON;

// Demó = nincs megadva valódi szalonnév. Ilyenkor minden oldal tetején figyelmeztető sáv látszik.
export const demoUzem = !process.env.NEXT_PUBLIC_SZALON_NEV;

// Foglalási szabályok – a böngésző és a szerver is ezeket használja
export const foglalasiSzabalyok = {
  napVege: "20:00", // eddigre minden szolgáltatásnak (díszítéssel együtt) véget kell érnie
  foglalhatoNapok: 60, // ennyi napra előre lehet foglalni
  minElorePerc: 120, // legalább ennyi perccel előre
  maxNyitottFoglalas: 3, // egy vendégnek (telefon / e-mail) egyszerre ennyi nyitott foglalása lehet
};

// --- Árlista ---

const MERET_MAGYARAZAT = "A méret a köröm hosszát jelöli: S – rövid, M – közepes, L – hosszú.";

export const kategoriak: Kategoria[] = [
  {
    id: "gellakk",
    nev: "Géllakk",
    leiras: "Tartós, fényes szín a saját körmödre.",
    valtozatMagyarazat: "A méret a köröm hosszát jelöli: S – rövid, M – közepes.",
  },
  {
    id: "epites",
    nev: "Épített műköröm",
    leiras: "Zselés építés, formára és hosszra szabva.",
    valtozatMagyarazat: MERET_MAGYARAZAT,
  },
  {
    id: "toltes",
    nev: "Töltés",
    leiras: "A meglévő műköröm felújítása, a kinövés pótlása.",
    valtozatMagyarazat: MERET_MAGYARAZAT,
  },
  {
    id: "eltavolitas",
    nev: "Eltávolítás",
    leiras: "A régi géllakk vagy műköröm leszedése.",
    diszitesNelkul: true,
  },
];

// Az időtartam a naptárban lefoglalt idő (díszítés nélkül).
export const szolgaltatasok: Szolgaltatas[] = [
  // Géllakk
  { id: "gellakk-alap", kategoriaId: "gellakk", nev: "Alap géllakk", valtozat: "Alap géllakk", idotartamPerc: 90, arFt: 6500 },
  { id: "gellakk-erositett-s", kategoriaId: "gellakk", nev: "Erősített géllakk – S méret", valtozat: "Erősített – S méret", idotartamPerc: 90, arFt: 7000 },
  { id: "gellakk-erositett-m", kategoriaId: "gellakk", nev: "Erősített géllakk – M méret", valtozat: "Erősített – M méret", idotartamPerc: 90, arFt: 7500 },
  // Épített műköröm
  { id: "epites-s", kategoriaId: "epites", nev: "Épített műköröm – S méret", valtozat: "S méret", idotartamPerc: 180, arFt: 8500 },
  { id: "epites-m", kategoriaId: "epites", nev: "Épített műköröm – M méret", valtozat: "M méret", idotartamPerc: 180, arFt: 9500 },
  { id: "epites-l", kategoriaId: "epites", nev: "Épített műköröm – L méret", valtozat: "L méret", idotartamPerc: 210, arFt: 10500 },
  // Töltés
  { id: "toltes-s", kategoriaId: "toltes", nev: "Töltés – S méret", valtozat: "S méret", idotartamPerc: 180, arFt: 8000 },
  { id: "toltes-m", kategoriaId: "toltes", nev: "Töltés – M méret", valtozat: "M méret", idotartamPerc: 180, arFt: 9000 },
  { id: "toltes-l", kategoriaId: "toltes", nev: "Töltés – L méret", valtozat: "L méret", idotartamPerc: 210, arFt: 10000 },
  // Eltávolítás
  { id: "eltavolitas-gellakk", kategoriaId: "eltavolitas", nev: "Géllakk eltávolítás", valtozat: "Géllakk eltávolítás", idotartamPerc: 45, arFt: 2800 },
  { id: "eltavolitas-mukorom", kategoriaId: "eltavolitas", nev: "Műköröm eltávolítás", valtozat: "Műköröm eltávolítás", idotartamPerc: 45, arFt: 3800 },
];

// Díszítések – egyszerre egy választható közülük (vagy egyik sem)
export const diszitesek: Diszites[] = [
  {
    id: "egyszeru",
    nev: "Egyszerű díszítés",
    leiras: "Pl. csillám vagy egyszerű minta néhány körmön. Kb. 10 perccel hosszabb.",
    pluszPerc: 10,
    arMin: 500,
    arMax: 500,
  },
  {
    id: "komoly",
    nev: "Komolyabb díszítés",
    leiras: "Pl. francia, babyboomer, kézzel festett minták, 3D díszek. Kb. 30–60 perccel hosszabb; a pontos ár a minta bonyolultságától függ.",
    pluszPerc: 60, // 30–60 perc: a hosszabbik időt foglaljuk le
    arMin: 1000,
    arMax: 2500,
  },
];

// Kövek – csak az árlistán szerepelnek, foglaláskor nem kell megjelölni (a helyszínen számolódnak)
export const kovek = {
  arPerDb: 50,
};

export const nyitvatartas: NyitvatartasNap[] = [
  // Hétfőtől péntekig 9–18, hétvégén zárva
  { nap: "Hétfő", nyitas: "09:00", zaras: "18:00" },
  { nap: "Kedd", nyitas: "09:00", zaras: "18:00" },
  { nap: "Szerda", nyitas: "09:00", zaras: "18:00" },
  { nap: "Csütörtök", nyitas: "09:00", zaras: "18:00" },
  { nap: "Péntek", nyitas: "09:00", zaras: "18:00" },
  { nap: "Szombat", nyitas: null, zaras: null },
  { nap: "Vasárnap", nyitas: null, zaras: null },
];

// --- Összesítés: szolgáltatás + díszítés ---
// A böngésző és a szerver IS ezt használja, így biztosan ugyanazt számolják.
// Nem létező díszítésnél null-t ad vissza, és akkor is, ha a szolgáltatáshoz nem kérhető díszítés.

// Kérhető-e díszítés ehhez a szolgáltatáshoz? (Eltávolításhoz nem.)
export function diszitheto(szolgaltatas: Szolgaltatas): boolean {
  return !kategoriak.find((k) => k.id === szolgaltatas.kategoriaId)?.diszitesNelkul;
}

export type Osszesites = {
  nev: string; // pl. "Épített műköröm – M méret + Komolyabb díszítés"
  idotartamPerc: number;
  arMin: number;
  arMax: number;
  diszites: Diszites | null;
};

export function osszesites(szolgaltatas: Szolgaltatas, diszitesId: string | null): Osszesites | null {
  let nev = szolgaltatas.nev;
  let idotartamPerc = szolgaltatas.idotartamPerc;
  let arMin = szolgaltatas.arFt;
  let arMax = szolgaltatas.arFt;

  let diszites: Diszites | null = null;
  if (diszitesId !== null) {
    diszites = diszitesek.find((d) => d.id === diszitesId) ?? null;
    if (!diszites || !diszitheto(szolgaltatas)) return null;
    nev += ` + ${diszites.nev}`;
    idotartamPerc += diszites.pluszPerc;
    arMin += diszites.arMin;
    arMax += diszites.arMax;
  }

  return { nev, idotartamPerc, arMin, arMax, diszites };
}

// --- Segédfüggvények a megjelenítéshez ---

// 14000 → "14 000 Ft"
export function formazAr(arFt: number): string {
  return new Intl.NumberFormat("hu-HU").format(arFt) + " Ft";
}

// (9500, 10500) → "9 500 – 10 500 Ft",  (9000, 9000) → "9 000 Ft"
export function formazArSav(arMin: number, arMax: number): string {
  if (arMin === arMax) return formazAr(arMin);
  return `${new Intl.NumberFormat("hu-HU").format(arMin)} – ${formazAr(arMax)}`;
}

// 90 → "1 óra 30 perc", 45 → "45 perc"
export function formazIdotartam(perc: number): string {
  const ora = Math.floor(perc / 60);
  const maradek = perc % 60;
  if (ora === 0) return `${maradek} perc`;
  if (maradek === 0) return `${ora} óra`;
  return `${ora} óra ${maradek} perc`;
}
