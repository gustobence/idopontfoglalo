// robots.txt: a keresőknek megmondjuk, mit NE indexeljenek (admin, lemondó linkek, belső végpontok).
// (Ezek az oldalak "noindex" jelölést is kapnak, ez egy plusz réteg.)
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/lemondas", "/api"] },
  };
}
