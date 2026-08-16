// scripts/generate-sitemap.js
// Génère frontend/sitemap.xml à partir des pages publiques du site (accueil,
// répertoire, tarifs, contact, et une entrée par fiche équipe).
// N'inclut PAS les pages privées (login/signup/profil/panier) ni les pages
// "améliorer" (protégées par login, marquées noindex) — cohérent avec robots.txt.
// À relancer si tu ajoutes/retires une équipe (node scripts/generate-sitemap.js).

const fs = require("fs");
const path = require("path");
const { TEAMS } = require("../agents");

const SITE_URL = (process.env.SITE_URL || "https://votre-domaine.com").replace(/\/$/, "");
const OUT_FILE = path.join(__dirname, "..", "..", "frontend", "sitemap.xml");

const today = new Date().toISOString().slice(0, 10);

const staticPages = [
  { loc: "/accueil.html", priority: "1.0" },
  { loc: "/repertoire.html", priority: "0.9" },
  { loc: "/paiement.html", priority: "0.8" },
  { loc: "/contact.html", priority: "0.5" },
];

const teamPages = TEAMS.map((t) => ({
  loc: `/equipes/${t.code.toLowerCase()}.html`,
  priority: "0.7",
}));

const urls = [...staticPages, ...teamPages];

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${SITE_URL}${u.loc}</loc>
    <lastmod>${today}</lastmod>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join("\n")}
</urlset>
`;

fs.writeFileSync(OUT_FILE, xml, "utf8");
console.log(`✅ sitemap.xml généré avec ${urls.length} URLs dans frontend/sitemap.xml`);
