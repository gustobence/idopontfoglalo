// "Jó tudni" doboz: a lemondási szabály és a fizetés módja MÁR foglalás előtt látszik.
// Nincs benne "use client": a kezdőlapon (szerveren) és a foglalási folyamatban (böngészőben) is használható.
import { szalon } from "@/lib/salon";
import { LEMONDAS_HATARIDO_ORA } from "@/lib/lemondasSzabaly";

export default function JoTudni({ arSav }: { arSav: boolean }) {
  return (
    <aside className="rounded-2xl bg-stone-50 p-4 text-sm text-stone-700 ring-1 ring-stone-200">
      <p className="font-semibold text-stone-900">Jó tudni</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>
          A visszaigazoló e-mailben kapott linkkel a kezdés előtt legalább {LEMONDAS_HATARIDO_ORA} órával online
          lemondhatod a foglalást; később kérlek, telefonon jelezd.
        </li>
        <li>Fizetés a helyszínen: {szalon.fizetes}.</li>
        {arSav && <li>A díszítés végleges ára a minta bonyolultságától függ.</li>}
        <li>Ha késnél, kérlek, jelezd telefonon ({szalon.telefon}).</li>
      </ul>
    </aside>
  );
}
