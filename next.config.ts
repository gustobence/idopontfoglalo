import type { NextConfig } from "next";

// Biztonsági fejlécek – minden oldalra. Röviden, mit csinálnak:
//  - frame-ancestors / X-Frame-Options: más oldal nem ágyazhatja be a miénket (pl. az admint egy
//    láthatatlan keretbe, hogy rákattintson valamire – "clickjacking")
//  - nosniff: a böngésző ne "találgassa" a fájlok típusát
//  - Referrer-Policy: más oldalra kattintva csak a domain megy át, a teljes cím nem
//  - Permissions-Policy: kamera, mikrofon, helymeghatározás tiltva (nincs rá szükség)
//  - HSTS: a böngésző ezentúl csak https-sel nyissa meg az oldalt
const biztonsagiFejlecek = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: biztonsagiFejlecek }];
  },
};

export default nextConfig;
