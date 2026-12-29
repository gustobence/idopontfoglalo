// Általános Szerződési Feltételek: /aszf
//
// ⚠ TERVEZET – élesítés előtt jogi szakemberrel átnézetni! Különösen:
//   - 8. pont (elállási jog) – a 45/2014. (II. 26.) Korm. rendelet alkalmazása időponthoz kötött szolgáltatásra;
//   - 6–7. pont (lemondás, késés, meg nem jelenés) – a szalon valódi gyakorlatával egyeztetni.
//
// Az árlista, a foglalási szabályok és a lemondási határidő a programból jön (lib/salon.ts,
// lib/lemondasSzabaly.ts), így az ÁSZF mindig azt írja, ahogy a rendszer ténylegesen működik.
// Ha a szöveg érdemben változik, a HATALYOS dátumot is frissítsd!
import type { Metadata } from "next";
import Link from "next/link";
import {
  szalon,
  kategoriak,
  szolgaltatasok,
  diszitesek,
  foglalasiSzabalyok,
  formazAr,
  formazArSav,
  formazIdotartam,
} from "@/lib/salon";
import { adatkezelo } from "@/lib/adatkezeles";
import { LEMONDAS_HATARIDO_ORA } from "@/lib/lemondasSzabaly";
import { JogiOldal, Fejezet } from "@/components/JogiOldal";

export const metadata: Metadata = {
  title: `Általános Szerződési Feltételek – ${szalon.nev}`,
};

const HATALYOS = "2026. december 16.";

export default function AszfOldal() {
  const telefonLink = `tel:${szalon.telefon.replace(/[^+\d]/g, "")}`;
  const minEloreOra = Math.round(foglalasiSzabalyok.minElorePerc / 60);

  return (
    <JogiOldal cim="Általános Szerződési Feltételek" hatalyos={HATALYOS}>
      <p className="mt-4">
        Ez a dokumentum az online időpontfoglalás és a szalonban igénybe vett szolgáltatások feltételeit írja le. Kérjük,
        foglalás előtt olvasd el: a foglalással elfogadod ezeket a feltételeket.
      </p>

      <Fejezet cim="1. A szolgáltató">
        <p>
          {adatkezelo.nev} ({adatkezelo.cim}). Elérhetőség: {adatkezelo.email}, {adatkezelo.telefon}. A szalon címe:{" "}
          {szalon.cim}. A további adatok (nyilvántartási szám, adószám, tárhelyszolgáltató) az{" "}
          <Link href="/impresszum" className="text-rose-700 underline">
            impresszumban
          </Link>{" "}
          találhatók.
        </p>
      </Fejezet>

      <Fejezet cim="2. Szolgáltatások és árak">
        <p>Az árak forintban értendő végösszegek. A szolgáltatás időtartama tájékoztató jellegű.</p>
        {kategoriak.map((k) => (
          <div key={k.id} className="mt-4">
            <h3 className="font-semibold text-stone-900">{k.nev}</h3>
            <ul className="mt-1 space-y-0.5">
              {szolgaltatasok
                .filter((s) => s.kategoriaId === k.id)
                .map((s) => (
                  <li key={s.id} className="flex justify-between gap-4 border-b border-stone-100 py-1">
                    <span>
                      {s.valtozat} <span className="text-stone-500">· {formazIdotartam(s.idotartamPerc)}</span>
                    </span>
                    <span className="whitespace-nowrap font-medium text-stone-900">{formazAr(s.arFt)}</span>
                  </li>
                ))}
            </ul>
          </div>
        ))}
        {diszitesek.length > 0 && (
          <div className="mt-4">
            <h3 className="font-semibold text-stone-900">Díszítés (felár)</h3>
            <ul className="mt-1 space-y-0.5">
              {diszitesek.map((d) => (
                <li key={d.id} className="flex justify-between gap-4 border-b border-stone-100 py-1">
                  <span>{d.nev}</span>
                  <span className="whitespace-nowrap font-medium text-stone-900">+{formazArSav(d.arMin, d.arMax)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm">
              Ha a felár sávos, a pontos összeg a választott minta bonyolultságától függ; a szalon a szolgáltatás
              megkezdése előtt megmondja a végleges árat.
            </p>
          </div>
        )}
      </Fejezet>

      <Fejezet cim="3. A foglalás menete">
        <ol className="list-decimal space-y-1 pl-5">
          <li>A weboldalon kiválasztod a szolgáltatást (és ha kérsz, a díszítést).</li>
          <li>A naptárban kiválasztasz egy szabad napot és időpontot.</li>
          <li>Megadod a nevedet, telefonszámodat, e-mail-címedet és – ha szeretnél – egy megjegyzést.</li>
          <li>
            Ellenőrzöd az adatokat, majd a <b>„Foglalás elküldése”</b> gombbal elküldöd a foglalást. Az elküldés előtt
            bármelyik adatot javíthatod, illetve visszaléphetsz az előző lépésre.
          </li>
          <li>
            A sikeres foglalásról a képernyőn és e-mailben is visszaigazolást kapsz. <b>A foglalás a visszaigazolással
            jön létre.</b> Ha a visszaigazoló e-mail nem érkezik meg (nézd meg a levélszemét mappát is), kérjük, hívd
            a szalont.
          </li>
        </ol>
        <ul className="mt-3 list-disc space-y-1 pl-5">
          <li>Legalább {minEloreOra} órával előre, és legfeljebb {foglalasiSzabalyok.foglalhatoNapok} napra előre lehet online foglalni.</li>
          <li>
            Egy vendégnek egyszerre legfeljebb {foglalasiSzabalyok.maxNyitottFoglalas} nyitott online foglalása lehet;
            további időpontot telefonon lehet kérni.
          </li>
          <li>
            Csak olyan kezdési időpont foglalható online, amellyel a szolgáltatás (díszítéssel együtt){" "}
            {foglalasiSzabalyok.napVege}-ig befejeződik.
          </li>
          <li>Időpontot telefonon is lehet foglalni; erre is ezek a feltételek vonatkoznak.</li>
        </ul>
      </Fejezet>

      <Fejezet cim="4. Fizetés és bizonylat">
        <p>
          A foglalás ingyenes, előleget nem kérünk. A szolgáltatás díját a szalonban, a szolgáltatás után kell
          kifizetni, {szalon.fizetes}. Online fizetésre nincs lehetőség. A fizetésről nyugtát adunk; ha foglaláskor
          számlát kértél, számlát állítunk ki a megadott névre és címre.
        </p>
      </Fejezet>

      <Fejezet cim="5. A szerződés nyelve és formája">
        <p>
          A szerződés nyelve magyar. A foglalás nem minősül írásbeli szerződésnek, a szolgáltató nem iktatja; a
          foglalás adatait a visszaigazoló e-mail tartalmazza. A szolgáltató magatartási kódexnek nem vetette alá
          magát.
        </p>
      </Fejezet>

      <Fejezet cim="6. Lemondás és módosítás">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            A foglalást <b>legkésőbb {LEMONDAS_HATARIDO_ORA} órával az időpont előtt</b> lemondhatod a visszaigazoló
            e-mailben kapott lemondó linkkel, vagy telefonon (
            <a href={telefonLink} className="text-rose-700 underline">
              {szalon.telefon}
            </a>
            ).
          </li>
          <li>{LEMONDAS_HATARIDO_ORA} órán belül már csak telefonon tudod lemondani az időpontot.</li>
          <li>A lemondás díjmentes.</li>
          <li>
            Időpont módosításához mondd le a foglalást, és foglalj új időpontot, vagy hívd a szalont.
          </li>
          <li>
            Ha a szalon kénytelen lemondani az időpontot (például betegség miatt), erről e-mailben vagy telefonon
            értesítünk, és új időpontot ajánlunk. Ilyenkor téged semmilyen költség nem terhel.
          </li>
        </ul>
      </Fejezet>

      <Fejezet cim="7. Késés és meg nem jelenés">
        <p>
          Ha késel, kérjük, jelezd telefonon. Mivel az időpontok egymás után következnek, jelentős késés esetén
          előfordulhat, hogy a szolgáltatás csak rövidebben, vagy csak egy másik időpontban végezhető el.
        </p>
      </Fejezet>

      <Fejezet cim="8. Elállási jog">
        <p>
          A fogyasztó és vállalkozás közötti szerződések részletes szabályairól szóló 45/2014. (II. 26.) Korm. rendelet
          szerint a távollévők között kötött szerződéstől a fogyasztó indokolás nélkül elállhat. Mivel a foglaláshoz
          nem kapcsolódik előre fizetés, az elállás a 6. pont szerinti díjmentes lemondással gyakorolható. A
          szolgáltatás teljes teljesítése után az elállási jog megszűnik.
        </p>
      </Fejezet>

      <Fejezet cim="9. Panaszkezelés">
        <p>
          Ha a szolgáltatással kapcsolatban panaszod van, kérjük, jelezd személyesen a szalonban, telefonon (
          {adatkezelo.telefon}) vagy e-mailben ({adatkezelo.email}). A szóbeli panaszt lehetőség szerint azonnal
          megvizsgáljuk; az írásbeli panaszra 30 napon belül írásban válaszolunk.
        </p>
      </Fejezet>

      <Fejezet cim="10. Jogorvoslat">
        <p>Ha a panaszod rendezése nem sikerül, a következő lehetőségeid vannak:</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <b>Békéltető testület:</b> fogyasztóként a lakóhelyed vagy a szolgáltató székhelye szerint illetékes
            békéltető testülethez fordulhatsz. Az elérhetőségek:{" "}
            <a href="https://www.bekeltetes.hu" className="text-rose-700 underline" target="_blank" rel="noopener noreferrer">
              bekeltetes.hu
            </a>
            .
          </li>
          <li>
            <b>Fogyasztóvédelmi hatóság:</b> a lakóhelyed szerint illetékes vármegyei (fővárosi) kormányhivatal.
          </li>
          <li>
            <b>Bíróság:</b> a polgári perrendtartás szabályai szerint.
          </li>
        </ul>
      </Fejezet>

      <Fejezet cim="11. Adatkezelés">
        <p>
          A foglaláskor megadott személyes adatok kezeléséről az{" "}
          <Link href="/adatkezeles" className="text-rose-700 underline">
            adatkezelési tájékoztató
          </Link>{" "}
          rendelkezik.
        </p>
      </Fejezet>

      <Fejezet cim="12. Egyéb rendelkezések">
        <p>
          A szerződésre a magyar jog az irányadó. A szolgáltató jogosult ezeket a feltételeket módosítani; a módosítás
          a már visszaigazolt foglalásokat nem érinti.
        </p>
      </Fejezet>
    </JogiOldal>
  );
}
