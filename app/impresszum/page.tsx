// Impresszum: /impresszum
// Az elektronikus kereskedelemről szóló 2001. évi CVIII. törvény (Ektv.) 4. §-a szerinti adatok:
// a szolgáltató neve, címe, elérhetősége, nyilvántartási száma, adószáma és a tárhelyszolgáltató adatai.
// A szolgáltató adatai a .env.local-ból jönnek (ADATKEZELO_...), mert nem kerülhetnek a Gitbe.
import type { Metadata } from "next";
import Link from "next/link";
import { szalon } from "@/lib/salon";
import { adatkezelo, tarhelySzolgaltato } from "@/lib/adatkezeles";
import { JogiOldal, Fejezet, Sor } from "@/components/JogiOldal";

export const metadata: Metadata = {
  title: `Impresszum – ${szalon.nev}`,
};

export default function ImpresszumOldal() {
  const tarhely = tarhelySzolgaltato();
  return (
    <JogiOldal cim="Impresszum">
      <Fejezet cim="A szolgáltató">
        <dl className="space-y-1">
          <Sor cimke="Név">{adatkezelo.nev}</Sor>
          <Sor cimke="Székhely">{adatkezelo.cim}</Sor>
          {adatkezelo.nyilvantartasiSzam && <Sor cimke="Nyilvántartási szám">{adatkezelo.nyilvantartasiSzam}</Sor>}
          {adatkezelo.adoszam && <Sor cimke="Adószám">{adatkezelo.adoszam}</Sor>}
          <Sor cimke="E-mail">
            <a href={`mailto:${adatkezelo.email}`} className="text-rose-700 underline">
              {adatkezelo.email}
            </a>
          </Sor>
          <Sor cimke="Telefon">{adatkezelo.telefon}</Sor>
          <Sor cimke="A szalon címe">{szalon.cim}</Sor>
        </dl>
      </Fejezet>

      <Fejezet cim="Tárhelyszolgáltató">
        <dl className="space-y-1">
          <Sor cimke="Név">{tarhely.nev}</Sor>
          <Sor cimke="Cím">{tarhely.cim}</Sor>
          <Sor cimke="E-mail">{tarhely.email}</Sor>
          <Sor cimke="Weboldal">
            <a href={tarhely.web} className="text-rose-700 underline" target="_blank" rel="noopener noreferrer">
              {tarhely.web.replace("https://", "")}
            </a>
          </Sor>
        </dl>
      </Fejezet>

      <Fejezet cim="Egyéb tudnivalók">
        <p>
          A foglalás feltételeit az{" "}
          <Link href="/aszf" className="text-rose-700 underline">
            Általános Szerződési Feltételek
          </Link>
          , a személyes adatok kezelését az{" "}
          <Link href="/adatkezeles" className="text-rose-700 underline">
            adatkezelési tájékoztató
          </Link>{" "}
          írja le.
        </p>
      </Fejezet>
    </JogiOldal>
  );
}
