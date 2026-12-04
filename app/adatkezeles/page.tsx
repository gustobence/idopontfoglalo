// Adatkezelési tájékoztató: /adatkezeles
// A szöveg közérthetően, a GDPR (EU 2016/679 rendelet) 13. cikke szerinti tartalommal.
// Az adatkezelő adatai és a szolgáltatók listája: lib/adatkezeles.ts
import type { Metadata } from "next";
import Link from "next/link";
import { szalon } from "@/lib/salon";
import { adatkezelo, adatfeldolgozok, FOGLALAS_MEGORZES, HATALYOS } from "@/lib/adatkezeles";
import { LEMONDAS_HATARIDO_ORA } from "@/lib/lemondoKod";

export const metadata: Metadata = {
  title: `Adatkezelési tájékoztató – ${szalon.nev}`,
};

export default function AdatkezelesOldal() {
  return (
    <>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <Link href="/" className="font-semibold tracking-tight text-stone-900">
            {szalon.nev}
          </Link>
          <Link href="/" className="text-sm text-stone-600 hover:text-rose-600">
            ← Főoldal
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 text-stone-700">
        <h1 className="text-3xl font-semibold text-stone-900">Adatkezelési tájékoztató</h1>
        <p className="mt-2 text-sm text-stone-500">Hatályos: {HATALYOS}</p>
        <p className="mt-4">
          Ez a tájékoztató elmondja, milyen személyes adatokat kezelünk az online időpontfoglalás során, miért,
          meddig, kik férnek hozzá, és milyen jogaid vannak.
        </p>

        <Fejezet cim="1. Ki kezeli az adataidat?">
          <dl className="space-y-1">
            <Sor cimke="Adatkezelő">{adatkezelo.nev}</Sor>
            <Sor cimke="Cím">{adatkezelo.cim}</Sor>
            {adatkezelo.nyilvantartasiSzam && <Sor cimke="Nyilvántartási szám">{adatkezelo.nyilvantartasiSzam}</Sor>}
            {adatkezelo.adoszam && <Sor cimke="Adószám">{adatkezelo.adoszam}</Sor>}
            <Sor cimke="E-mail">
              <a href={`mailto:${adatkezelo.email}`} className="text-rose-700 underline">
                {adatkezelo.email}
              </a>
            </Sor>
            <Sor cimke="Telefon">{adatkezelo.telefon}</Sor>
          </dl>
          <p className="mt-3">Adatvédelmi kérdéssel ezeken az elérhetőségeken fordulhatsz hozzánk.</p>
        </Fejezet>

        <Fejezet cim="2. Milyen adatokat, miért és milyen alapon kezelünk?">
          <h3 className="font-semibold text-stone-900">a) Időpontfoglalás</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              <b>Adatok:</b> név, telefonszám, e-mail-cím, a választott szolgáltatás és időpont, valamint a megjegyzés,
              ha írsz.
            </li>
            <li>
              <b>Cél:</b> a foglalás nyilvántartása, a visszaigazoló e-mail és a foglalás előtti napon egy emlékeztető
              e-mail elküldése, és hogy szükség esetén (pl. időpontváltozásnál) elérjünk.
            </li>
            <li>
              <b>Jogalap:</b> a szolgáltatás igénybevételéhez (szerződés megkötéséhez és teljesítéséhez) szükséges
              adatkezelés – GDPR 6. cikk (1) b) pont. Ha nem adod meg ezeket az adatokat, online nem tudsz időpontot
              foglalni (telefonon igen).
            </li>
            <li>
              <b>Kérés:</b> a megjegyzésbe ne írj egészségügyi adatot (pl. allergia, bőrbetegség). Ha ilyesmire figyelnünk
              kell, a helyszínen szóban jelezd.
            </li>
          </ul>

          <h3 className="mt-5 font-semibold text-stone-900">b) Online lemondás</h3>
          <p className="mt-2">
            A visszaigazoló e-mailben egy csak neked szóló lemondó link van. A lemondás tényét a foglalásnál rögzítjük, és
            a szalon e-mailben értesítést kap róla. Online a kezdés előtt legalább {LEMONDAS_HATARIDO_ORA} órával lehet
            lemondani. Jogalap: ugyanaz, mint a foglalásnál.
          </p>

          <h3 className="mt-5 font-semibold text-stone-900">c) Számla, nyugta</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              <b>Adatok:</b> számlakérés esetén a név és a számlázási cím (irányítószám, település, utca, házszám),
              valamint a fizetett összeg és a fizetés módja.
            </li>
            <li>
              <b>Jogalap:</b> jogi kötelezettség teljesítése – GDPR 6. cikk (1) c) pont (az általános forgalmi adóról
              szóló 2007. évi CXXVII. törvény és a számvitelről szóló 2000. évi C. törvény).
            </li>
            <li>
              <b>Megőrzés:</b> a számviteli bizonylatokat a törvény szerint 8 évig meg kell őrizni (Számviteli törvény
              169. §).
            </li>
          </ul>

          <h3 className="mt-5 font-semibold text-stone-900">d) A weboldal biztonsága</h3>
          <p className="mt-2">
            Az online foglalásnál és a szalon belső (admin) felületére történő belépési kísérleteknél az IP-címet
            rögzítjük, hogy a visszaéléseket (pl. a naptár gépi „beteltését”, a jelszó próbálgatását) megakadályozzuk.
            Jogalap: jogos érdek (a rendszer és a vendégadatok védelme) – GDPR 6. cikk (1) f) pont. Az IP-címet 1 nap
            után automatikusan töröljük.
          </p>
        </Fejezet>

        <Fejezet cim="3. Meddig őrizzük az adatokat?">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Foglalási adatok: a foglalt időpontot követő <b>{FOGLALAS_MEGORZES}</b>, utána töröljük őket (hogy egy
              esetleges reklamációnál vagy későbbi kérdésnél vissza tudjuk keresni).
            </li>
            <li>Számla, nyugta és a hozzá szükséges adatok: 8 év (jogszabályi kötelezettség).</li>
            <li>A foglalási és belépési kísérletek IP-címe: 1 nap.</li>
            <li>
              Az e-mail-szolgáltató (Brevo) a kiküldött levelek naplóját a saját szabályzata szerint ideig őrzi meg.
            </li>
          </ul>
        </Fejezet>

        <Fejezet cim="4. Kik férnek hozzá az adatokhoz?">
          <p>
            Az adataidat csak a szalon üzemeltetője látja. Nem adjuk el, és nem adjuk át harmadik félnek marketingcélra.
            A működéshez az alábbi szolgáltatókat (adatfeldolgozókat) vesszük igénybe; ők csak a megbízásunk szerint,
            a feladatukhoz szükséges mértékben kezelik az adatokat:
          </p>
          <ul className="mt-3 space-y-2">
            {adatfeldolgozok.map((a) => (
              <li key={a.nev} className="rounded-xl bg-white px-4 py-3 ring-1 ring-stone-200">
                <p className="font-medium text-stone-900">{a.nev}</p>
                <p className="text-sm">
                  Feladat: {a.feladat}. Hely: {a.hol}.{" "}
                  <a href={a.web} className="text-rose-700 underline" target="_blank" rel="noopener noreferrer">
                    Adatvédelmi tájékoztatója
                  </a>
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-3">
            Az amerikai székhelyű szolgáltatók esetén az adattovábbítás az Európai Bizottság által elfogadott
            garanciák (az EU–USA adatvédelmi keretrendszer, illetve általános szerződési feltételek) alapján történik.
          </p>
        </Fejezet>

        <Fejezet cim="5. Sütik (cookie-k)">
          <p>
            A vendégoldalon nem használunk sütit, látogatottságmérőt vagy hirdetési követést. Csak a szalon belső
            felülete használ egy, a bejelentkezéshez feltétlenül szükséges sütit.
          </p>
        </Fejezet>

        <Fejezet cim="6. Hogyan védjük az adatokat?">
          <p>
            Az oldal titkosított (HTTPS) kapcsolaton működik, a belső felület jelszóval védett, és az adatbázishoz az
            alkalmazás csak a szükséges, korlátozott jogosultsággal fér hozzá.
          </p>
        </Fejezet>

        <Fejezet cim="7. Milyen jogaid vannak?">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <b>Hozzáférés:</b> megkérdezheted, milyen adatot kezelünk rólad, és másolatot kérhetsz.
            </li>
            <li>
              <b>Helyesbítés:</b> kérheted a hibás adat javítását.
            </li>
            <li>
              <b>Törlés:</b> kérheted az adataid törlését, ha már nincs rájuk szükség (a számviteli bizonylatokat a
              törvény miatt nem törölhetjük).
            </li>
            <li>
              <b>Korlátozás:</b> kérheted, hogy bizonyos ideig csak tároljuk, de ne használjuk az adatot.
            </li>
            <li>
              <b>Adathordozhatóság:</b> kérheted az adataidat géppel olvasható formában.
            </li>
            <li>
              <b>Tiltakozás:</b> a jogos érdeken alapuló adatkezelés ellen tiltakozhatsz.
            </li>
          </ul>
          <p className="mt-3">
            Kérésedre legfeljebb 1 hónapon belül válaszolunk, a fenti elérhetőségeken (1. pont).
          </p>
        </Fejezet>

        <Fejezet cim="8. Panasz">
          <p>
            Ha úgy érzed, hogy megsértettük az adatvédelmi jogaidat, kérjük, először fordulj hozzánk. Panaszt tehetsz a
            Nemzeti Adatvédelmi és Információszabadság Hatóságnál is (NAIH, 1055 Budapest, Falk Miksa utca 9–11.,{" "}
            <a href="https://www.naih.hu" className="text-rose-700 underline" target="_blank" rel="noopener noreferrer">
              www.naih.hu
            </a>
            ), illetve bírósághoz fordulhatsz (a lakóhelyed szerinti törvényszék előtt is).
          </p>
        </Fejezet>
      </main>

      <footer className="border-t border-stone-200 px-4 py-6 text-center text-sm text-stone-500">© {szalon.nev}</footer>
    </>
  );
}

function Fejezet({ cim, children }: { cim: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="mb-3 text-xl font-semibold text-stone-900">{cim}</h2>
      {children}
    </section>
  );
}

function Sor({ cimke, children }: { cimke: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="inline text-stone-500">{cimke}: </dt>
      <dd className="inline text-stone-900">{children}</dd>
    </div>
  );
}
