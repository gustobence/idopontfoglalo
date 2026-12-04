"use server";
// A vendég általi lemondás szerveroldali része. Bejelentkezés nincs: a titkos kód a "kulcs".
// A kódot (és a határidőt) itt, a szerveren újra ellenőrizzük – a böngészőben nem bízunk.

import { after } from "next/server";
import { refresh } from "next/cache";
import { vanAdatbazis, foglalasLemondasaKoddal } from "@/lib/adatbazis";
import { kodFormaHelyes, kodLenyomat, LEMONDAS_HATARIDO_ORA } from "@/lib/lemondoKod";
import { lemondasErtesites } from "@/lib/email";
import { hibaNaplo } from "@/lib/naplo";

export type VendegLemondasEredmeny = { ok: true } | { ok: false; uzenet: string };

export async function vendegLemondas(kod: unknown): Promise<VendegLemondasEredmeny> {
  if (!kodFormaHelyes(kod) || !vanAdatbazis) {
    return { ok: false, uzenet: "Érvénytelen lemondó link." };
  }
  try {
    const lemondott = await foglalasLemondasaKoddal(kodLenyomat(kod), LEMONDAS_HATARIDO_ORA);
    if (!lemondott) {
      // Nincs ilyen foglalás, már le van mondva, vagy közben lejárt a határidő
      refresh(); // az oldal újratöltve megmutatja, mi a helyzet
      return { ok: false, uzenet: "A foglalás nem mondható le online. Kérlek, hívd a szalont." };
    }
    // A szalon e-mailt kap a lemondásról, a vendég pedig visszaigazolást (nem kell megvárnia)
    after(() => lemondasErtesites(lemondott));
    refresh();
    return { ok: true };
  } catch (hiba) {
    hibaNaplo("Vendég általi lemondás sikertelen", hiba);
    return { ok: false, uzenet: "Váratlan hiba történt. Kérlek, próbáld újra, vagy hívd a szalont." };
  }
}
