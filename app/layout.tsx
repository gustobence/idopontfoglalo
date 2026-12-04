import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { szalon } from "@/lib/salon";
import DemoSav from "@/components/DemoSav";

// "latin-ext" kell a magyar ő és ű betűkhöz
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

// Ez jelenik meg a böngészőfülön, a Google-találatokban, és a Messengeren / Facebookon
// megosztott link előnézetében (openGraph).
const leiras = `${szalon.szlogen} Foglalj időpontot online: géllakk, műköröm, díszítés.`;

export const metadata: Metadata = {
  // A teljes oldalcím (pl. https://...) – a megosztási előnézethez kell. Az OLDAL_URL a .env.local-ban van.
  metadataBase: process.env.OLDAL_URL ? new URL(process.env.OLDAL_URL) : undefined,
  title: `${szalon.nev} – Online időpontfoglalás`,
  description: leiras,
  openGraph: {
    title: `${szalon.nev} – Online időpontfoglalás`,
    description: leiras,
    type: "website",
    locale: "hu_HU",
    siteName: szalon.nev,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="hu"
      // Jelzi a Next.js-nek, hogy a finom görgetés szándékos (oldalváltáskor kikapcsolja)
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <DemoSav />
        {children}
      </body>
    </html>
  );
}
