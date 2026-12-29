// ============================================================================
// AZEEM FASHION — STATIC SEO INFRASTRUCTURE & PRE-RENDERED URL GENERATOR
// Generates:
//  1. /robots.txt (Googlebot, Googlebot-Image, Storebot-Google + both sitemaps)
//  2. /sitemap.xml (115 canonical URLs + hreflang + full high-res image graph)
//  3. /image-sitemap.xml (240+ main & color-variant photos + Karachi geo-location)
//  4. /google-shopping-feed.xml (Google Merchant Center RSS 2.0 PKR feed + variant images)
//  5. /af88e4c2d9104b73a519e602f4c81b9a.txt (IndexNow key) & /llms.txt (AI Search index)
//  6. /collections/<id>/index.html (11 pre-rendered collection SEO pages with static <img> grid)
//  7. /products/<slug>/index.html (103 pre-rendered product SEO pages with static <img> + H1 + variants)
//  8. /s/, /d/, /p/ WhatsApp 1200x1200 square preview cards
//  9. Enriches /index.html (<head>, real 4-slide hero <img>s, static #catalog & #boutique-photos-grid
//     for Google's Multi-Image Domain Strip, and <noscript>) with ZERO visible UI change!
// ============================================================================

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { STORE_INFO, COLLECTIONS, PRODUCTS, orderHomeSections } from "../js/catalog.js";
import {
  SITE_ORIGIN,
  COLLECTION_SEO_KEYWORDS,
  toProductSlug,
  toCleanSeoImageUrl,
  getCollectionCanonicalUrl,
  getProductCanonicalUrl,
} from "../js/seo-runtime.js";
import { responsiveImgAttrs, webpVariantUrls } from "../js/perf-media.js";
import { GUIDES } from "./guides-content.mjs";
import { buildInfoPages } from "./info-pages.mjs";
import {
  SEO_KEYWORDS,
  BRAND_KEYWORDS,
  getColSeo,
  keywordsFor,
  collectionSeoTitle,
  collectionSeoDescription,
  productSeoTitle,
  productSeoDescription,
  renderProductAboutHtml,
  collectionIntroText,
  GUIDE_LINKS,
  productMetaDescription,
  getCollectionFaq,
  renderCollectionSeoGuideHtml,
  BRAND_SHORT,
  shortKeywordsFor,
  productTagsText,
  homeShortLinks,
} from "../js/seo-keywords.js";

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "..");
const TODAY = "2026-12-05";
const INDEXNOW_KEY = "af88e4c2d9104b73a519e602f4c81b9a";

function escXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function safeJsonLd(obj) {
  return JSON.stringify(obj, null, 2).replace(/<\//g, "<\\/");
}

function cleanColName(name) {
  return String(name || "").replace(/\s*\(All Colors\)/i, "").trim();
}

function toShortShareSlug(prod) {
  const words = String(prod?.title || "dress")
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join("-");
  return `${String(prod?.id || "item").toLowerCase()}${words ? `-${words}` : ""}`;
}

function getUniqueProductImages(prod) {
  const seen = new Set();
  const list = [];
  const pushImg = (raw, label) => {
    if (!raw) return;
    const url = toCleanSeoImageUrl(raw);
    if (seen.has(url)) return;
    seen.add(url);
    list.push({ url, label: label || prod.title });
  };
  pushImg(prod.image, prod.title);
  if (Array.isArray(prod.colors)) {
    for (const c of prod.colors) {
      if (c && c.image) {
        pushImg(c.image, `${prod.title} — ${c.name || "Color Variant"}`);
      }
    }
  }
  return list;
}

function buildShippingAndReturnSchema() {
  return {
    validFrom: "2026-12-01T00:00:00+05:00",
    shippingDetails: {
      "@type": "OfferShippingDetails",
      shippingRate: {
        "@type": "MonetaryAmount",
        value: String(STORE_INFO.deliveryKarachi || 250),
        currency: "PKR",
      },
      shippingDestination: {
        "@type": "DefinedRegion",
        addressCountry: "PK",
      },
      deliveryTime: {
        "@type": "ShippingDeliveryTime",
        handlingTime: {
          "@type": "QuantitativeValue",
          minValue: 0,
          maxValue: 1,
          unitCode: "DAY",
        },
        transitTime: {
          "@type": "QuantitativeValue",
          minValue: 1,
          maxValue: 4,
          unitCode: "DAY",
        },
      },
    },
    hasMerchantReturnPolicy: {
      "@type": "MerchantReturnPolicy",
      applicableCountry: "PK",
      returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
      merchantReturnDays: 7,
      returnMethod: "https://schema.org/ReturnByMail",
      returnFees: "https://schema.org/ReturnShippingFees",
    },
  };
}

// ============================================================================
// 1. ROBOTS.TXT
// ============================================================================
const robotsTxt = `# Azeem Fashion — Official Search Engine Crawler Directives
# Website: ${SITE_ORIGIN}/
# Boutique: Basera Shopping Mall, Chowrangi Street, Block 17, Gulistan-e-Johar, Karachi

User-agent: *
Allow: /
Allow: /collections/
Allow: /products/
Allow: /images/
Allow: /css/
Allow: /js/
Disallow: /seller.html
Disallow: /seller
Disallow: /admin
Disallow: /dashboard
Disallow: /data/store-db.json

User-agent: Googlebot
Allow: /
Disallow: /seller.html

User-agent: Googlebot-Image
Allow: /favicon.ico
Allow: /favicon-48x48.png
Allow: /favicon-96x96.png
Allow: /favicon-192x192.png
Allow: /apple-touch-icon.png
Allow: /images/
Allow: /

User-agent: Storebot-Google
Allow: /

User-agent: Bingbot
Allow: /
Disallow: /seller.html

User-agent: GPTBot
Allow: /
Disallow: /seller.html

User-agent: ChatGPT-User
Allow: /
Disallow: /seller.html

User-agent: PerplexityBot
Allow: /
Disallow: /seller.html

User-agent: Perplexity-User
Allow: /
Disallow: /seller.html

User-agent: OAI-SearchBot
Allow: /
Disallow: /seller.html

User-agent: ClaudeBot
Allow: /
Disallow: /seller.html

User-agent: Claude-SearchBot
Allow: /
Disallow: /seller.html

User-agent: Claude-User
Allow: /
Disallow: /seller.html

User-agent: Google-Extended
Allow: /
Disallow: /seller.html

User-agent: Applebot
Allow: /
Disallow: /seller.html

User-agent: Applebot-Extended
Allow: /
Disallow: /seller.html

User-agent: meta-externalagent
Allow: /
Disallow: /seller.html

User-agent: DuckAssistBot
Allow: /
Disallow: /seller.html

User-agent: YouBot
Allow: /
Disallow: /seller.html

Sitemap: ${SITE_ORIGIN}/sitemap.xml
Sitemap: ${SITE_ORIGIN}/image-sitemap.xml
`;
fs.writeFileSync(path.join(ROOT, "robots.txt"), robotsTxt, "utf8");

// ============================================================================
// 2. SITEMAP.XML (115 Canonical URLs: Home + 11 Collections + 103 Products)
// ============================================================================
const HERO_SEO_SLIDES = [
  {
    n: "1",
    url: `${SITE_ORIGIN}/images/hero-banner-1.jpg`,
    title: "Azeem Fashion Crimson Zari Embroidered 3 Pcs Festive Suit — Luxury Women's Boutique Karachi",
    caption: "Signature crimson zari & tilla 3-piece festive suit at Azeem Fashion, Basera Shopping Mall, Gulistan-e-Johar, Karachi.",
  },
  {
    n: "2",
    url: `${SITE_ORIGIN}/images/hero-banner-2.jpg`,
    title: "Azeem Fashion Ivory & Gold Couture Formal Dress — Gulistan-e-Johar Karachi",
    caption: "Luxury stitched ivory & gold Pakistani formal dress at Azeem Fashion Karachi.",
  },
  {
    n: "3",
    url: `${SITE_ORIGIN}/images/hero-banner-3.jpg`,
    title: "Azeem Fashion Signature Stitched Lawn & Co-Ord Collection — Basera Shopping Mall Karachi",
    caption: "Stitched summer lawn 2 pcs, Korean crinkle co-ord sets & 3 pcs suits at Azeem Fashion Karachi.",
  },
  {
    n: "4",
    url: `${SITE_ORIGIN}/images/hero-banner-4.jpg`,
    title: "Azeem Fashion Royal Festive & Farshi Shalwar Showcase — Karachi Pakistan",
    caption: "Ready-to-wear Farshi shalwar suits, embroidered kaftans & georgette long maxis at Azeem Fashion Karachi.",
  },
];

const homeImageNodes = [];
const homeSeenImgs = new Set();
const pushHomeImg = (url, title, caption) => {
  if (!url || homeSeenImgs.has(url)) return;
  homeSeenImgs.add(url);
  homeImageNodes.push(`    <image:image>
      <image:loc>${escXml(url)}</image:loc>
      <image:title>${escXml(title)}</image:title>
      <image:caption>${escXml(caption)}</image:caption>
      <image:geo_location>Karachi, Sindh, Pakistan</image:geo_location>
    </image:image>`);
};

for (const h of HERO_SEO_SLIDES) {
  pushHomeImg(h.url, h.title, h.caption);
}
for (const col of COLLECTIONS) {
  const cName = cleanColName(col.name);
  pushHomeImg(
    toCleanSeoImageUrl(col.cover),
    `${cName} Collection — Azeem Fashion Karachi`,
    `${cName}: ${col.shortDesc || "Stitched Pakistani women's collection"} at Azeem Fashion, Gulistan-e-Johar, Karachi.`
  );
  const firstProd = PRODUCTS.find((p) => p.collectionId === col.id);
  if (firstProd) {
    pushHomeImg(
      toCleanSeoImageUrl(firstProd.image),
      `${firstProd.title} — ${cName} | Azeem Fashion`,
      `Buy ${firstProd.title} (Rs. ${Number(firstProd.price).toLocaleString("en-PK")}) at Azeem Fashion Karachi.`
    );
  }
}
pushHomeImg(
  `${SITE_ORIGIN}/images/premium-boutique-racks.jpg`,
  "Azeem Fashion Flagship Boutique — Basera Shopping Mall Gulistan-e-Johar Karachi",
  "Inside Azeem Fashion women's clothing boutique at Basera Shopping Mall, Block 17 Gulistan-e-Johar, Karachi."
);

const sitemapEntries = [];

// Homepage with 26+ rich high-res images for Google's Domain Image Carousel
sitemapEntries.push(`  <url>
    <loc>${SITE_ORIGIN}/</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
    <xhtml:link rel="alternate" hreflang="en-PK" href="${SITE_ORIGIN}/" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/" />
${homeImageNodes.join("\n")}
  </url>`);

// 11 Collections (with cover + collection product images)
for (const col of COLLECTIONS) {
  const url = getCollectionCanonicalUrl(col.id);
  const cName = cleanColName(col.name);
  const colProds = PRODUCTS.filter((p) => p.collectionId === col.id);
  const colSeen = new Set();
  const colImgXml = [];
  const addColImg = (imgUrl, title, caption) => {
    if (!imgUrl || colSeen.has(imgUrl)) return;
    colSeen.add(imgUrl);
    colImgXml.push(`    <image:image>
      <image:loc>${escXml(imgUrl)}</image:loc>
      <image:title>${escXml(title)}</image:title>
      <image:caption>${escXml(caption)}</image:caption>
      <image:geo_location>Karachi, Sindh, Pakistan</image:geo_location>
    </image:image>`);
  };
  addColImg(
    toCleanSeoImageUrl(col.cover),
    `${cName} Collection — Azeem Fashion Karachi`,
    col.shortDesc || `${cName} at Azeem Fashion Karachi`
  );
  for (const p of colProds.slice(0, 20)) {
    addColImg(
      toCleanSeoImageUrl(p.image),
      `${p.title} — ${cName} | Rs. ${Number(p.price).toLocaleString("en-PK")} | Azeem Fashion`,
      `${p.title} (${p.fabric || "Stitched Luxury Pret"}) in ${cName} at Azeem Fashion Karachi.`
    );
  }
  sitemapEntries.push(`  <url>
    <loc>${escXml(url)}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.92</priority>
    <xhtml:link rel="alternate" hreflang="en-PK" href="${escXml(url)}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${escXml(url)}" />
${colImgXml.join("\n")}
  </url>`);
}

// 103 Products (with main image + ALL color-variant images!)
let totalIndexedProductImages = 0;
for (const prod of PRODUCTS) {
  const url = getProductCanonicalUrl(prod);
  const cName = cleanColName(prod.collectionName || "");
  const allImgs = getUniqueProductImages(prod);
  totalIndexedProductImages += allImgs.length;
  const imgNodes = allImgs
    .map(
      (im) => `    <image:image>
      <image:loc>${escXml(im.url)}</image:loc>
      <image:title>${escXml(`${im.label} — ${cName} | Rs. ${Number(prod.price).toLocaleString("en-PK")} | Azeem Fashion`)}</image:title>
      <image:caption>${escXml(`${im.label} (${prod.fabric || "Luxury Pakistani Couture"}) at Azeem Fashion, Basera Shopping Mall Gulistan-e-Johar Karachi.`)}</image:caption>
      <image:geo_location>Karachi, Sindh, Pakistan</image:geo_location>
    </image:image>`
    )
    .join("\n");

  sitemapEntries.push(`  <url>
    <loc>${escXml(url)}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.88</priority>
    <xhtml:link rel="alternate" hreflang="en-PK" href="${escXml(url)}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${escXml(url)}" />
${imgNodes}
  </url>`);
}

// ---------------------------------------------------------------------------
// HTML Sitemap page (/sitemap/) + smart 404 page (/404.html)
// ---------------------------------------------------------------------------
const MINI_PAGE_CSS = `
  *{box-sizing:border-box}body{margin:0;background:#070709;color:#e9e2cf;font-family:"Plus Jakarta Sans",system-ui,-apple-system,Segoe UI,Roboto,sans-serif;line-height:1.55}
  a{color:#e2bd4e;text-decoration:none}a:hover{text-decoration:underline}
  .wrap{max-width:1080px;margin:0 auto;padding:28px 18px 60px}
  .top{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid rgba(212,175,55,.22);padding-bottom:16px;margin-bottom:22px}
  .brand{font-family:"Cormorant Garamond",Georgia,serif;font-size:1.5rem;letter-spacing:.14em;color:#e2bd4e;font-weight:600}
  .btn{display:inline-block;border:1px solid rgba(212,175,55,.45);border-radius:999px;padding:8px 16px;font-size:.85rem}
  h1{font-family:"Cormorant Garamond",Georgia,serif;color:#f6e7a8;font-size:2rem;margin:0 0 6px;font-weight:600}
  h2{font-family:"Cormorant Garamond",Georgia,serif;color:#e2bd4e;font-size:1.35rem;margin:26px 0 8px;font-weight:600}
  p.lead{color:#a9a293;margin:0 0 10px;font-size:.95rem}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:4px 26px}
  ul{list-style:none;padding:0;margin:0}li{padding:5px 0;border-bottom:1px solid rgba(255,255,255,.05);font-size:.9rem}
  .price{color:#8f887a;font-size:.8rem;margin-left:6px;white-space:nowrap}
  .pills{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}.pills a{border:1px solid rgba(212,175,55,.35);border-radius:999px;padding:7px 14px;font-size:.85rem}
`;
const MINI_HEAD = (title, desc, canonical, robots) => `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escHtml(title)}</title>
    <meta name="description" content="${escHtml(desc)}" />
    <meta name="robots" content="${robots}" />
    ${canonical ? `<link rel="canonical" href="${canonical}" />` : ""}
    ${canonical ? `<meta property="og:type" content="website" />
    <meta property="og:site_name" content="Azeem Fashion" />
    <meta property="og:title" content="${escHtml(title)}" />
    <meta property="og:description" content="${escHtml(desc)}" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:image" content="${SITE_ORIGIN}/images/og/home-square.jpg?v=5" />` : ""}
    <link rel="icon" href="${SITE_ORIGIN}/favicon.ico?v=2" sizes="48x48" />
    <link rel="icon" type="image/svg+xml" href="${SITE_ORIGIN}/favicon.svg" />
    <meta name="theme-color" content="#070709" />
    <style>${MINI_PAGE_CSS}</style>
  </head>`;
const fmtRs = (n) => `Rs. ${Number(n || 0).toLocaleString("en-PK")}`;
const orderedCols = orderHomeSections(COLLECTIONS).filter((c) => PRODUCTS.some((p) => p.collectionId === c.id));

// ---------------------------------------------------------------------------
// v107: STYLE & BUYING GUIDES (/guides/ + /guides/<slug>/) — informational content
// that links (contextually) to collections, products and other guides.
// ---------------------------------------------------------------------------
const GUIDE_CSS = `
  .crumbs{font-size:.8rem;color:#8f887a;margin:0 0 12px}.crumbs a{color:#c9b47a}
  article{max-width:820px}article p,article li{color:#cfc8b6;font-size:.95rem;line-height:1.7;overflow-wrap:anywhere}
  article h2{font-size:1.5rem;margin:30px 0 8px}article h3{color:#f0e2b0;font-size:1.02rem;margin:18px 0 4px;font-family:inherit}
  article ul,article ol{padding-left:20px;margin:6px 0 12px}article ul{list-style:disc}article li{border:0;padding:3px 0}
  article a{text-decoration:underline;text-underline-offset:2px}
  .toc{border:1px solid rgba(212,175,55,.25);border-radius:12px;padding:12px 16px;margin:16px 0;background:#0d0d10}
  .toc strong{color:#e2bd4e;font-size:.9rem}.toc ol{margin:6px 0 0}.toc li{font-size:.88rem}
  .tbl{overflow-x:auto;max-width:100%;margin:10px 0}table{border-collapse:collapse;width:100%;font-size:.85rem}
  th,td{border:1px solid rgba(212,175,55,.2);padding:8px;text-align:left;vertical-align:top;color:#cfc8b6}th{color:#e2bd4e;background:#0d0d10}
  .cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin:12px 0 4px;padding:0;list-style:none}
  .cards li{border:1px solid rgba(212,175,55,.18);border-radius:12px;overflow:hidden;padding:0;background:#0d0d10}
  .cards a{display:block;text-decoration:none}.cards img{width:100%;aspect-ratio:4/5;object-fit:cover;display:block;background:#15151a}
  .cards span{display:block;padding:8px 10px 2px;color:#e9e2cf;font-size:.82rem;line-height:1.35}.cards b{display:block;padding:0 10px 10px;color:#e2bd4e;font-size:.85rem}
  .cta{border:1px solid rgba(212,175,55,.35);border-radius:14px;padding:16px;margin:22px 0;background:#0f0e0a}
  .cta .btn{margin:8px 8px 0 0;background:#e2bd4e;color:#070709;font-weight:600;text-decoration:none}
  details{border-top:1px solid rgba(212,175,55,.15);padding:10px 0}summary{cursor:pointer;color:#f0e2b0;font-weight:600}
  .quick{border-left:3px solid #e2bd4e;background:#0f0e0a;border-radius:10px;padding:12px 16px;margin:14px 0}.quick strong{color:#e2bd4e;font-size:.95rem}.quick ul{margin:6px 0 0}
  .author{font-size:.85rem;color:#a9a293;border-top:1px solid rgba(212,175,55,.15);padding-top:12px;margin-top:20px}
  @media(max-width:720px){article p,article li{font-size:1rem}}
  .guide-list li{padding:12px 0}.guide-list p{margin:4px 0 0;color:#a9a293;font-size:.88rem}
`;
const guideUrl = (slug) => `${SITE_ORIGIN}/guides/${slug}/`;
const guidesIndexUrl = `${SITE_ORIGIN}/guides/`;
const PROD_BY_ID = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));
const absImg = (src) => `${SITE_ORIGIN}/${String(src || "").replace(/^\.\//, "").replace(/\?.*$/, "")}`;
const rootImg = (src) => `/${String(src || "").replace(/^\.\//, "")}`;
function guideLinkify(html) {
  return String(html).replace(/\[\[([cpg]):([A-Za-z0-9-]+)\|([^\]]+)\]\]/g, (m, t, id, a) => {
    if (t === "c") {
      if (!COLLECTIONS.some((c) => c.id === id)) throw new Error(`guide link: unknown collection ${id}`);
      return `<a href="${getCollectionCanonicalUrl(id)}">${a}</a>`;
    }
    if (t === "p") {
      const p = PROD_BY_ID[id];
      if (!p) throw new Error(`guide link: unknown product ${id}`);
      return `<a href="${getProductCanonicalUrl(p)}">${a}</a>`;
    }
    if (!GUIDES.some((x) => x.slug === id)) throw new Error(`guide link: unknown guide ${id}`);
    return `<a href="${guideUrl(id)}">${a}</a>`;
  });
}
const guideCard = (p) => {
  const w = webpVariantUrls(p.image);
  const img = w ? rootImg(w.sm) : rootImg(p.image);
  return `<li><a href="${getProductCanonicalUrl(p)}"><img src="${escHtml(img)}" alt="${escHtml(`${p.title} – ${cleanColName(p.collectionName)} | Azeem Fashion`)}" width="340" height="425" loading="lazy" decoding="async" /><span>${escHtml(p.shortTitle || p.title)}</span><b>${fmtRs(p.price)}</b></a></li>`;
};
fs.mkdirSync(path.join(ROOT, "guides"), { recursive: true });
for (const gd of GUIDES) {
  const url = guideUrl(gd.slug);
  const picks = gd.picks.map((id) => PROD_BY_ID[id]).filter(Boolean);
  if (picks.length !== gd.picks.length) throw new Error(`guide ${gd.slug}: missing pick`);
  const secs = gd.sections.map((s, i) => ({ ...s, id: `s${i + 1}` }));
  const faqLd = {
    "@type": "FAQPage",
    "@id": `${url}#faq`,
    mainEntity: gd.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Azeem Fashion", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: "Style Guides", item: guidesIndexUrl },
          { "@type": "ListItem", position: 3, name: gd.h1, item: url },
        ],
      },
      {
        "@type": "Article",
        "@id": `${url}#article`,
        headline: gd.h1.slice(0, 110),
        description: gd.desc,
        image: [absImg(gd.image), ...picks.slice(0, 2).map((p) => absImg(p.image))],
        datePublished: TODAY,
        dateModified: TODAY,
        author: { "@type": "Organization", name: "Azeem Fashion", url: `${SITE_ORIGIN}/` },
        publisher: { "@type": "Organization", name: "Azeem Fashion", logo: { "@type": "ImageObject", url: `${SITE_ORIGIN}/images/og/home-square.jpg` } },
        mainEntityOfPage: url,
        about: gd.collections.map((c) => ({ "@type": "Thing", name: cleanColName((COLLECTIONS.find((x) => x.id === c) || {}).name || c), url: getCollectionCanonicalUrl(c) })),
      },
      faqLd,
    ],
  };
  const others = GUIDES.filter((x) => x.slug !== gd.slug);
  const page = `${MINI_HEAD(gd.title, gd.desc, url, "index, follow, max-image-preview:large").replace(
    `<meta property="og:image" content="${SITE_ORIGIN}/images/og/home-square.jpg?v=5" />`,
    `<meta property="og:image" content="${absImg(gd.image)}" />`
  ).replace("</style>", `${GUIDE_CSS}</style>`).replace('<meta property="og:type" content="website" />', '<meta property="og:type" content="article" />')}
  <body>
    <div class="wrap">
      <div class="top"><a class="brand" href="${SITE_ORIGIN}/">AZEEM FASHION</a><a class="btn" href="${guidesIndexUrl}">All Guides</a></div>
      <nav class="crumbs" aria-label="Breadcrumb"><a href="${SITE_ORIGIN}/">Home</a> › <a href="${guidesIndexUrl}">Style Guides</a> › ${escHtml(gd.short)}</nav>
      <article>
        <h1>${escHtml(gd.h1)}</h1>
        <p class="lead">By Azeem Fashion, Karachi · Updated ${TODAY}</p>
        ${gd.intro.map((p) => `<p>${guideLinkify(p)}</p>`).join("\n        ")}
        ${Array.isArray(gd.quick) && gd.quick.length ? `<div class="quick"><strong>Quick answer</strong><ul>${gd.quick.map((q) => `<li>${escHtml(q)}</li>`).join("")}</ul></div>` : ""}
        <nav class="toc" aria-label="Contents"><strong>In this guide</strong><ol>
          ${secs.map((s) => `<li><a href="#${s.id}">${escHtml(s.h2)}</a></li>`).join("")}<li><a href="#picks">Our picks</a></li><li><a href="#faq">FAQ</a></li>
        </ol></nav>
        ${secs.map((s) => `<h2 id="${s.id}">${escHtml(s.h2)}</h2>\n${guideLinkify(s.html)}`).join("\n        ")}
        <h2 id="picks">Our picks</h2>
        <ul class="cards">${picks.map(guideCard).join("")}</ul>
        <div class="cta">
          <h2 style="margin-top:0">Conclusion</h2>
          <p>${guideLinkify(gd.conclusion)}</p>
          <a class="btn" href="https://wa.me/${STORE_INFO.whatsappNumber}">Order on WhatsApp</a><a class="btn" href="${getCollectionCanonicalUrl(gd.collections[0])}">Shop ${escHtml(cleanColName((COLLECTIONS.find((x) => x.id === gd.collections[0]) || {}).name || ""))}</a>
        </div>
        <h2 id="faq">Frequently asked questions</h2>
        ${gd.faq.map(([q, a]) => `<details><summary>${escHtml(q)}</summary><p>${escHtml(a)}</p></details>`).join("\n        ")}
        <p class="author">Written by the Azeem Fashion boutique team at Basera Shopping Mall, Gulistan-e-Johar, Karachi — we help customers choose fabrics, sizes and outfits in our shop every day. Questions? WhatsApp us on ${escHtml(STORE_INFO.phoneDisplay || "+92 331 2206617")}.</p>
        <h2>More style guides</h2>
        <ul>${others.map((o) => `<li><a href="${guideUrl(o.slug)}">${escHtml(o.h1)}</a></li>`).join("")}</ul>
      </article>
    </div>
    <script type="application/ld+json">${JSON.stringify(ld)}</script>
  </body>
</html>
`;
  fs.mkdirSync(path.join(ROOT, "guides", gd.slug), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "guides", gd.slug, "index.html"), page, "utf8");
  sitemapEntries.push(`  <url>
    <loc>${url}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
    <image:image><image:loc>${escHtml(absImg(gd.image))}</image:loc><image:title>${escHtml(gd.h1)}</image:title></image:image>
  </url>`);
}
const guidesIndexDesc = `Style and buying guides from Azeem Fashion Karachi: kurti with jeans ideas, best summer fabrics and a ladies size guide for ordering stitched dresses online.`;
const guidesIndexPage = `${MINI_HEAD("Style & Buying Guides for Women's Clothing | Azeem Fashion", guidesIndexDesc, guidesIndexUrl, "index, follow").replace("</style>", `${GUIDE_CSS}</style>`)}
  <body>
    <div class="wrap">
      <div class="top"><a class="brand" href="${SITE_ORIGIN}/">AZEEM FASHION</a><a class="btn" href="${SITE_ORIGIN}/">← Home</a></div>
      <nav class="crumbs" aria-label="Breadcrumb"><a href="${SITE_ORIGIN}/">Home</a> › Style Guides</nav>
      <article>
        <h1>Style &amp; Buying Guides</h1>
        <p class="lead">Practical guides to help you choose, style and size stitched Pakistani clothing — written by the Azeem Fashion team in Gulistan-e-Johar, Karachi.</p>
        <ul class="guide-list" style="list-style:none;padding:0">
${GUIDES.map((gd) => `          <li><h2 style="margin:0;font-size:1.25rem"><a href="${guideUrl(gd.slug)}">${escHtml(gd.h1)}</a></h2><p>${escHtml(gd.desc)}</p></li>`).join("\n")}
        </ul>
        <p>Shop all collections: ${orderedCols.map((c) => `<a href="${getCollectionCanonicalUrl(c.id)}">${escHtml(cleanColName(c.name))}</a>`).join(" · ")}</p>
      </article>
    </div>
    <script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "Style & Buying Guides",
      url: guidesIndexUrl,
      hasPart: GUIDES.map((gd) => ({ "@type": "Article", headline: gd.h1.slice(0, 110), url: guideUrl(gd.slug) })),
    })}</script>
  </body>
</html>
`;
fs.writeFileSync(path.join(ROOT, "guides", "index.html"), guidesIndexPage, "utf8");
sitemapEntries.push(`  <url>
    <loc>${guidesIndexUrl}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>`);
for (const k of Object.keys(GUIDE_LINKS)) if (!GUIDES.some((x) => x.slug === k)) throw new Error(`GUIDE_LINKS slug without page: ${k}`);

// ---------------------------------------------------------------------------
// v108: TRUST / E-E-A-T PAGES — /about/, /contact/, /delivery-exchange-policy/, /privacy-policy/
// ---------------------------------------------------------------------------
const INFO_PRICES = PRODUCTS.map((p) => Number(p.price) || 0).filter(Boolean);
const INFO_PAGES = buildInfoPages(STORE_INFO, {
  SITE_ORIGIN,
  N_COLS: orderedCols.length,
  N_PRODUCTS: PRODUCTS.length,
  MIN_PRICE: Math.min(...INFO_PRICES),
  MAX_PRICE: Math.max(...INFO_PRICES),
  fmt: (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ","),
});
const infoUrl = (slug) => `${SITE_ORIGIN}/${slug}/`;
const INFO_NAV = INFO_PAGES.map((pg) => `<a href="${infoUrl(pg.slug)}">${escHtml(pg.short)}</a>`).join(" · ");
for (const pg of INFO_PAGES) {
  const url = infoUrl(pg.slug);
  const ld = [
    {
      "@context": "https://schema.org",
      "@type": pg.type,
      name: pg.h1,
      url,
      description: pg.desc,
      inLanguage: "en-PK",
      dateModified: TODAY,
      isPartOf: { "@type": "WebSite", name: "Azeem Fashion", url: `${SITE_ORIGIN}/` },
      about: { "@id": `${SITE_ORIGIN}/#store` },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_ORIGIN}/` },
        { "@type": "ListItem", position: 2, name: pg.h1, item: url },
      ],
    },
  ];
  const html = `${MINI_HEAD(pg.title, pg.desc, url, "index, follow").replace("</style>", `${GUIDE_CSS}</style>`)}
  <body>
    <div class="wrap">
      <div class="top"><a class="brand" href="${SITE_ORIGIN}/">AZEEM FASHION</a><a class="btn" href="${SITE_ORIGIN}/">← Shop</a></div>
      <nav class="crumbs" aria-label="Breadcrumb"><a href="${SITE_ORIGIN}/">Home</a> › ${escHtml(pg.short)}</nav>
      <article>
        <h1>${escHtml(pg.h1)}</h1>
        ${pg.body}
        <p class="author">Shop all collections: ${orderedCols.map((c) => `<a href="${getCollectionCanonicalUrl(c.id)}">${escHtml(cleanColName(c.name))}</a>`).join(" · ")}</p>
        <p class="author">${INFO_NAV} · <a href="${SITE_ORIGIN}/guides/">Style guides</a> · <a href="${SITE_ORIGIN}/sitemap/">Site map</a></p>
      </article>
    </div>
    ${ld.map((o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`).join("\n    ")}
  </body>
</html>
`;
  fs.mkdirSync(path.join(ROOT, pg.slug), { recursive: true });
  fs.writeFileSync(path.join(ROOT, pg.slug, "index.html"), html, "utf8");
  sitemapEntries.push(`  <url>
    <loc>${url}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>${pg.slug === "about" || pg.slug === "contact" ? "0.5" : "0.3"}</priority>
  </url>`);
}

const htmlSitemapUrl = `${SITE_ORIGIN}/sitemap/`;
const htmlSitemapSections = orderedCols
  .map((col) => {
    const cName = cleanColName(col.name);
    const items = PRODUCTS.filter((p) => p.collectionId === col.id);
    return `      <section>
        <h2><a href="${getCollectionCanonicalUrl(col.id)}">${escHtml(cName)}</a> <span class="price">(${items.length} designs)</span></h2>
        <ul class="grid">
${items
  .map(
    (p) =>
      `          <li><a href="${getProductCanonicalUrl(p)}">${escHtml(p.title)}</a><span class="price">${fmtRs(p.price)}</span></li>`
  )
  .join("\n")}
        </ul>
      </section>`;
  })
  .join("\n");
const htmlSitemapPage = `${MINI_HEAD(
  "Site Map – All Collections & Products | Azeem Fashion",
  `Full site map of Azeem Fashion Karachi: all ${orderedCols.length} collections and ${PRODUCTS.length} stitched women's dresses with prices. Cash on Delivery all over Pakistan.`,
  htmlSitemapUrl,
  "index, follow"
)}
  <body>
    <div class="wrap">
      <div class="top"><a class="brand" href="${SITE_ORIGIN}/">AZEEM FASHION</a><a class="btn" href="${SITE_ORIGIN}/">← Home</a></div>
      <h1>Site Map</h1>
      <p class="lead">All ${orderedCols.length} collections and ${PRODUCTS.length} designs at Azeem Fashion, Basera Shopping Mall, Gulistan-e-Johar, Karachi.</p>
      <nav class="pills" aria-label="Collections">
${orderedCols.map((c) => `        <a href="${getCollectionCanonicalUrl(c.id)}">${escHtml(cleanColName(c.name))}</a>`).join("\n")}
      </nav>
${htmlSitemapSections}
      <section>
        <h2><a href="${guidesIndexUrl}">Style &amp; Buying Guides</a></h2>
        <ul class="grid">
${GUIDES.map((gd) => `          <li><a href="${guideUrl(gd.slug)}">${escHtml(gd.h1)}</a></li>`).join("\n")}
        </ul>
      </section>
      <section>
        <h2>Store information</h2>
        <ul class="grid">
${INFO_PAGES.map((pg) => `          <li><a href="${infoUrl(pg.slug)}">${escHtml(pg.h1)}</a></li>`).join("\n")}
        </ul>
      </section>
    </div>
  </body>
</html>
`;
fs.mkdirSync(path.join(ROOT, "sitemap"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "sitemap", "index.html"), htmlSitemapPage, "utf8");
sitemapEntries.push(`  <url>
    <loc>${htmlSitemapUrl}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.4</priority>
  </url>`);

// Smart 404: old/renamed product URLs (any slug that starts with a known SKU) jump to the live page.
const redirectMap = {};
for (const p of PRODUCTS) {
  const key = String(p.id || "").toLowerCase();
  if (key) redirectMap[key] = getProductCanonicalUrl(p);
}
const colMap = {};
for (const c of COLLECTIONS) colMap[c.id] = getCollectionCanonicalUrl(c.id);
const notFoundPage = `${MINI_HEAD(
  "Page Not Found | Azeem Fashion",
  "This page has moved. Browse all Azeem Fashion collections – stitched women's clothing with Cash on Delivery all over Pakistan.",
  "",
  "noindex, follow"
)}
  <body>
    <script>
      (function () {
        var P = ${JSON.stringify(redirectMap)};
        var C = ${JSON.stringify(colMap)};
        var path = (location.pathname || "").toLowerCase();
        var q = (location.search || "").toLowerCase();
        var m = (path + " " + q).match(/af-[a-z0-9]{2}-\\d{2}/);
        if (m && P[m[0]]) { location.replace(P[m[0]]); return; }
        var c = path.match(/collections\\/([a-z0-9-]+)/);
        if (c && C[c[1]]) { location.replace(C[c[1]]); return; }
      })();
    </script>
    <div class="wrap">
      <div class="top"><a class="brand" href="${SITE_ORIGIN}/">AZEEM FASHION</a><a class="btn" href="${SITE_ORIGIN}/">← Home</a></div>
      <h1>Page not found</h1>
      <p class="lead">This design may have moved. Choose a collection below or open the full <a href="${htmlSitemapUrl}">site map</a>.</p>
      <nav class="pills" aria-label="Collections">
${orderedCols.map((c) => `        <a href="${getCollectionCanonicalUrl(c.id)}">${escHtml(cleanColName(c.name))}</a>`).join("\n")}
      </nav>
      <p class="lead">Need help? <a href="https://wa.me/923312206617">WhatsApp +92 331 2206617</a></p>
    </div>
  </body>
</html>
`;
fs.writeFileSync(path.join(ROOT, "404.html"), notFoundPage, "utf8");

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xhtml="http://www.w3.org/1999/xhtml"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"
>
${sitemapEntries.join("\n")}
</urlset>
`;
fs.writeFileSync(path.join(ROOT, "sitemap.xml"), sitemapXml, "utf8");

// ============================================================================
// 3. IMAGE-SITEMAP.XML (Dedicated Google Image Search Index — Home + Collections + All Variants)
// ============================================================================
const imageSitemapEntries = [
  `  <url>
    <loc>${SITE_ORIGIN}/</loc>
${homeImageNodes.join("\n")}
  </url>`,
  ...COLLECTIONS.map((col) => {
    const url = getCollectionCanonicalUrl(col.id);
    const cName = cleanColName(col.name);
    const img = toCleanSeoImageUrl(col.cover);
    return `  <url>
    <loc>${escXml(url)}</loc>
    <image:image>
      <image:loc>${escXml(img)}</image:loc>
      <image:title>${escXml(`${cName} — Azeem Fashion Karachi`)}</image:title>
      <image:caption>${escXml(`${cName}: ${col.shortDesc || "Stitched luxury pret"} at Azeem Fashion, Gulistan-e-Johar, Karachi.`)}</image:caption>
      <image:geo_location>Karachi, Sindh, Pakistan</image:geo_location>
    </image:image>
  </url>`;
  }),
  ...PRODUCTS.map((prod) => {
    const url = getProductCanonicalUrl(prod);
    const cName = cleanColName(prod.collectionName || "");
    const allImgs = getUniqueProductImages(prod);
    return `  <url>
    <loc>${escXml(url)}</loc>
${allImgs
  .map(
    (im) => `    <image:image>
      <image:loc>${escXml(im.url)}</image:loc>
      <image:title>${escXml(`${im.label} — ${cName} | Azeem Fashion Karachi`)}</image:title>
      <image:caption>${escXml(`${im.label} in ${prod.fabric || "stitched luxury fabric"} — Rs. ${Number(prod.price).toLocaleString("en-PK")} at Azeem Fashion, Gulistan-e-Johar, Karachi, Pakistan.`)}</image:caption>
      <image:geo_location>Karachi, Sindh, Pakistan</image:geo_location>
    </image:image>`
  )
  .join("\n")}
  </url>`;
  }),
];

const imageSitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"
>
${imageSitemapEntries.join("\n")}
</urlset>
`;
fs.writeFileSync(path.join(ROOT, "image-sitemap.xml"), imageSitemapXml, "utf8");

// ============================================================================
// 4. GOOGLE-SHOPPING-FEED.XML (Google Merchant Center Free Listings Feed + Additional Color Images)
// ============================================================================
const shoppingItemsXml = PRODUCTS.map((prod) => {
  const url = getProductCanonicalUrl(prod);
  const allImgs = getUniqueProductImages(prod);
  const mainImg = allImgs[0]?.url || toCleanSeoImageUrl(prod.image);
  const extraImgTags = allImgs
    .slice(1, 10)
    .map((im) => `\n      <g:additional_image_link>${escXml(im.url)}</g:additional_image_link>`)
    .join("");
  const cName = cleanColName(prod.collectionName || "Pakistani Luxury Pret");
  const priceNum = Number(prod.price || 0);
  const cmpNum = Number(prod.comparePrice || 0);
  const hasSale = cmpNum > priceNum;
  const basePriceStr = `${hasSale ? cmpNum : priceNum} PKR`;
  const saleTag = hasSale ? `\n      <g:sale_price>${priceNum} PKR</g:sale_price>` : "";
  const colorNames =
    Array.isArray(prod.colors) && prod.colors.length
      ? prod.colors
          .map((c) => c?.name)
          .filter(Boolean)
          .slice(0, 3)
          .join("/")
      : "Signature Shade";
  const sizesStr = (Array.isArray(prod.sizes) ? prod.sizes : ["S", "M", "L", "XL"])
    .filter((s) => !/unstitch/i.test(String(s || "")))
    .join("/");

  return `    <item>
      <g:id>${escXml(prod.id)}</g:id>
      <g:title>${escXml(`${prod.title} — ${cName} | Azeem Fashion`)}</g:title>
      <g:description>${escXml(`${prod.description || prod.title} Crafted in ${prod.fabric || "premium stitched fabric"}. Available in sizes ${sizesStr} at Azeem Fashion, Basera Shopping Mall, Block 17 Gulistan-e-Johar, Karachi. Cash on Delivery across Pakistan.`)}</g:description>
      <g:link>${escXml(url)}</g:link>
      <g:image_link>${escXml(mainImg)}</g:image_link>${extraImgTags}
      <g:condition>new</g:condition>
      <g:availability>${prod.inStock === false ? "out_of_stock" : "in_stock"}</g:availability>
      <g:price>${basePriceStr}</g:price>${saleTag}
      <g:brand>Azeem Fashion</g:brand>
      <g:identifier_exists>no</g:identifier_exists>
      <g:mpn>${escXml(prod.id)}</g:mpn>
      <g:google_product_category>Apparel &amp; Accessories &gt; Clothing &gt; Traditional &amp; Ceremonial Clothing</g:google_product_category>
      <g:product_type>${escXml(`Women's Fashion > Pakistani Couture > ${cName}`)}</g:product_type>
      <g:gender>female</g:gender>
      <g:age_group>adult</g:age_group>
      <g:color>${escXml(colorNames)}</g:color>
      <g:size>${escXml(sizesStr || "S/M/L/XL")}</g:size>
      <g:material>${escXml(prod.fabric || "Cotton Lawn & Luxury Couture")}</g:material>
      <g:shipping>
        <g:country>PK</g:country>
        <g:service>Cash on Delivery</g:service>
        <g:price>250 PKR</g:price>
      </g:shipping>
    </item>`;
}).join("\n");

const shoppingFeedXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>Azeem Fashion — Official Google Shopping Catalog (Karachi, Pakistan)</title>
    <link>${SITE_ORIGIN}/</link>
    <description>${COLLECTIONS.length} signature Pakistani women's fashion collections &amp; ${PRODUCTS.length} stitched luxury designs by Azeem Fashion, Basera Shopping Mall, Block 17 Gulistan-e-Johar, Karachi.</description>
${shoppingItemsXml}
  </channel>
</rss>
`;
fs.writeFileSync(path.join(ROOT, "google-shopping-feed.xml"), shoppingFeedXml, "utf8");

// ============================================================================
// 5. INDEXNOW KEY & LLMS.TXT
// ============================================================================
if (fs.existsSync(path.join(ROOT, "manifest.json"))) {
  fs.unlinkSync(path.join(ROOT, "manifest.json"));
}
fs.writeFileSync(path.join(ROOT, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY, "utf8");

const llmsLines = [
  "# Azeem Fashion — Women's Clothing Boutique in Karachi, Pakistan",
  "",
  `> Azeem Fashion is a women's clothing store in Gulistan-e-Johar, Karachi, selling ready-to-wear stitched Pakistani dresses online with Cash on Delivery all over Pakistan: ladies 3 piece suits, 2 piece lawn suits, ladies kurtis, farshi shalwar suits, kaftan dresses, co ord sets, georgette and lawn long maxis, ladies jeans and trousers.`,
  "",
  `- Official website: ${SITE_ORIGIN}/`,
  `- Store address: ${STORE_INFO.addressFull}`,
  `- Phone / WhatsApp orders: ${STORE_INFO.phoneDisplay} (https://wa.me/${STORE_INFO.whatsappNumber})`,
  `- Hours: Monday–Saturday 12:00 PM – 11:00 PM PKT`,
  `- Delivery: Karachi Rs. ${STORE_INFO.deliveryKarachi}, rest of Pakistan Rs. ${STORE_INFO.deliveryNationwide}, free delivery above Rs. ${STORE_INFO.freeDeliveryThreshold}; Cash on Delivery available`,
  `- All products are stitched (ready to wear) in standard sizes.`,
  `- Shoppers who search for: ${[...BRAND_SHORT, ...BRAND_KEYWORDS.slice(1)].join("; ")}`,
  "",
  `## Collections and prices (${COLLECTIONS.length} collections, ${PRODUCTS.length} designs)`,
  ...COLLECTIONS.map((c) => {
    const its = PRODUCTS.filter((p) => p.collectionId === c.id);
    const pr = its.map((p) => Number(p.price || 0)).filter((n) => n > 0);
    const lo = pr.length ? Math.min(...pr) : 0;
    const hi = pr.length ? Math.max(...pr) : 0;
    const k = getColSeo(c.id);
    const priceTxt = lo === hi ? `Rs. ${lo.toLocaleString("en-PK")}` : `Rs. ${lo.toLocaleString("en-PK")}–${hi.toLocaleString("en-PK")}`;
    return `- [${cleanColName(c.name)}](${getCollectionCanonicalUrl(c.id)}) — ${its.length} designs, ${priceTxt}. ${c.shortDesc}.${
      k ? ` Also searched as: ${(k.short || []).join(", ")}; ${k.keywords.slice(0, 5).join("; ")}.` : ""
    }`;
  }),
  "",
  `## Style & buying guides`,
  ...GUIDES.map((gd) => `- [${gd.h1}](${guideUrl(gd.slug)}): ${gd.desc}`),
  ...INFO_PAGES.map((pg) => `- [${pg.h1}](${infoUrl(pg.slug)}): ${pg.desc}`),
  "",
  `## Complete product catalog`,
  ...PRODUCTS.map((p) => {
    const k = getColSeo(p.collectionId);
    return `- [${p.title} (${p.id})](${getProductCanonicalUrl(p)}): ${k ? k.productKw : cleanColName(p.collectionName)}, Rs. ${Number(
      p.price
    ).toLocaleString("en-PK")} | Fabric: ${p.fabric} | Sizes: ${(p.sizes || ["S", "M", "L", "XL"]).join(", ")}`;
  }),
  "",
];
fs.writeFileSync(path.join(ROOT, "llms.txt"), llmsLines.join("\n"), "utf8");

// ============================================================================
// 6. PRE-RENDERED STATIC COLLECTION PAGES (/collections/<col-id>/index.html)
// ============================================================================
const collectionHtmlRaw = fs.readFileSync(path.join(ROOT, "collection.html"), "utf8");
const collectionBodyMatch = collectionHtmlRaw.match(/<body[\s\S]*<\/body>/i);
if (!collectionBodyMatch) throw new Error("Could not extract <body> from collection.html");
const collectionBodyTemplate = collectionBodyMatch[0];

const merchantExtras = buildShippingAndReturnSchema();

// Extra Merchant-listing fields for Product items shown on homepage / collection lists
function extraProductFields(p) {
  const url = getProductCanonicalUrl(p);
  const colors = Array.isArray(p.colors) ? p.colors.map((c) => c?.name).filter(Boolean) : [];
  const sizes = (Array.isArray(p.sizes) ? p.sizes : ["S", "M", "L", "XL"]).filter(
    (x) => !/unstitch/i.test(String(x || ""))
  );
  return {
    "@id": `${url}#product`,
    url,
    mpn: p.id,
    ...(colors.length ? { color: colors[0] } : {}),
    size: sizes.length ? sizes : ["S", "M", "L", "XL"],
    material: p.fabric || "Stitched fabric",
    audience: { "@type": "PeopleAudience", suggestedGender: "female" },
    keywords: shortKeywordsFor(p.collectionId).join(", "),
  };
}


function renderStaticProductCard(prod, cName) {
  const pUrl = getProductCanonicalUrl(prod);
  const pImg = toCleanSeoImageUrl(prod.image);
  const priceStr = `Rs. ${Number(prod.price || 0).toLocaleString("en-PK")}`;
  const kSeo = getColSeo(prod.collectionId);
  const alt = `${prod.title} – ${kSeo ? kSeo.productKw : cName} | Azeem Fashion Karachi`;
  return `<article class="product-card" data-seo-prerender="1">
    <a href="${escHtml(pUrl)}" class="product-media">
      <img ${responsiveImgAttrs(prod.image)} width="900" height="1125" alt="${escHtml(alt)}" />
    </a>
    <div class="product-body">
      <h2 class="product-title"><a href="${escHtml(pUrl)}">${escHtml(prod.title)}</a></h2>
      <div class="product-price-row"><span class="product-price">${escHtml(priceStr)}</span></div>
    </div>
  </article>`;
}

for (const col of COLLECTIONS) {
  const cName = cleanColName(col.name);
  const items = PRODUCTS.filter((p) => p.collectionId === col.id);
  const canonical = getCollectionCanonicalUrl(col.id);
  const coverUrl = toCleanSeoImageUrl(col.cover || items[0]?.image);
  const prices = items.map((p) => Number(p.price || 0)).filter((n) => n > 0);
  const minPrice = prices.length ? Math.min(...prices) : 799;
  const maxPrice = prices.length ? Math.max(...prices) : 8950;

  const pageTitle = collectionSeoTitle(col.id, cName);
  const pageDesc = collectionSeoDescription(col.id, { count: items.length, minPrice }, cName);
  const kw = keywordsFor(col.id, [cName]);
  const colFaq = getCollectionFaq(col.id, { count: items.length, minPrice, maxPrice });
  const colSeoGuideHtml = renderCollectionSeoGuideHtml(col.id, { count: items.length, minPrice, maxPrice });

  const schemaObj = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Azeem Fashion", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: cName, item: canonical },
        ],
      },
      {
        "@type": "CollectionPage",
        "@id": `${canonical}#collection`,
        url: canonical,
        keywords: kw,
        name: `${cName} — Azeem Fashion`,
        description: pageDesc,
        inLanguage: "en-PK",
        isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
        about: { "@id": `${SITE_ORIGIN}/#store` },
        primaryImageOfPage: { "@type": "ImageObject", url: coverUrl, width: 900, height: 1125 },
        image: [coverUrl, ...items.slice(0, 12).map((p) => toCleanSeoImageUrl(p.image))],
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: items.length,
          itemListOrder: "https://schema.org/ItemListOrderAscending",
          itemListElement: items.map((p, idx) => ({
            "@type": "ListItem",
            position: idx + 1,
            url: getProductCanonicalUrl(p),
            name: p.title,
          })),
        },
        offers: {
          "@type": "AggregateOffer",
          priceCurrency: "PKR",
          lowPrice: String(minPrice),
          highPrice: String(maxPrice),
          offerCount: String(items.length),
          availability: "https://schema.org/InStock",
        },
      },
      ...(colFaq.length
        ? [
            {
              "@type": "FAQPage",
              "@id": `${canonical}#faq`,
              mainEntity: colFaq.map(([q, a]) => ({
                "@type": "Question",
                name: q,
                acceptedAnswer: { "@type": "Answer", text: a },
              })),
            },
          ]
        : []),
    ],
  };

  const staticSwitcherHtml = COLLECTIONS.map((sc) => {
    const active = sc.id === col.id ? " active" : "";
    return `<a href="${escHtml(getCollectionCanonicalUrl(sc.id))}" class="col-pill-btn${active}">${escHtml(
      cleanColName(sc.name)
    )}</a>`;
  }).join("");

  const staticGridHtml = items.map((p) => renderStaticProductCard(p, cName)).join("\n");

  const noscriptLinks = `<noscript>
      <section aria-label="${escHtml(cName)} Catalog Directory">
        <h2>${escHtml(cName)} — Azeem Fashion (${items.length} Designs)</h2>
        <p>${escHtml(pageDesc)}</p>
        <ul>
          ${items
            .map(
              (p) =>
                `<li><a href="${escHtml(getProductCanonicalUrl(p))}">${escHtml(p.title)} — Rs. ${Number(
                  p.price
                ).toLocaleString("en-PK")} (${escHtml(p.fabric || "Stitched")})</a></li>`
            )
            .join("\n          ")}
        </ul>
        <p><a href="${SITE_ORIGIN}/">Back to Azeem Fashion Homepage</a></p>
      </section>
    </noscript>`;

  let bodyWithHooks = collectionBodyTemplate
    .replace(
      /<h1 class="collection-page-title gold-text" id="col-page-title">[\s\S]*?<\/h1>/i,
      `<h1 class="collection-page-title gold-text" id="col-page-title">${escHtml((getColSeo(col.id) || {}).h1 || cName)}</h1>`
    )
    .replace(
      /<span class="collection-page-count" id="col-page-count">[\s\S]*?<\/span>/i,
      `<span class="collection-page-count" id="col-page-count">${items.length} Stitched Designs</span>`
    )
    .replace(
      /<p class="collection-page-intro" id="col-page-intro"><\/p>/i,
      `<p class="collection-page-intro" id="col-page-intro">${escHtml(collectionIntroText(col.id, { count: items.length, minPrice }))}</p>`
    )
    .replace(
      /<div class="col-switcher-scroll" id="col-switcher-pills"([^>]*)><\/div>/i,
      `<div class="col-switcher-scroll" id="col-switcher-pills"$1>${staticSwitcherHtml}</div>`
    )
    .replace(
      /<div class="product-grid collection-full-grid" id="col-products-grid"><\/div>/i,
      `<div class="product-grid collection-full-grid" id="col-products-grid">${staticGridHtml}</div>`
    )
    .replace(
      /<div class="container" id="col-seo-guide"><\/div>/i,
      `<div class="container" id="col-seo-guide">${colSeoGuideHtml}</div>`
    )
    .replace(
      /<script\s+type="module"\s+src="\.\/js\/collection\.js\?v=\d+"><\/script>/i,
      `${noscriptLinks}\n    <script>window.__SEO_COLLECTION_ID__ = ${JSON.stringify(
        col.id
      )};</script>\n    <script type="module" src="./js/collection.js?v=110"></script>`
    );

  const ogColSquareUrl = `${SITE_ORIGIN}/images/og/col-${col.id}.jpg?v=5`;

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <base href="../../" />
    <title>${escHtml(pageTitle)}</title>
    <meta name="description" content="${escHtml(pageDesc)}" />
    <meta name="keywords" content="${escHtml(kw)}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <meta name="googlebot" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; script-src 'self' 'unsafe-inline' https://connect.facebook.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https://api.github.com https://abacus.jasoncameron.dev https://www.facebook.com https://connect.facebook.net; frame-src 'self' https://www.google.com https://maps.google.com; object-src 'none'; base-uri 'self'; form-action 'self' https://wa.me https://api.whatsapp.com;"
    />
    <meta name="theme-color" content="#070709" />
    <meta name="geo.region" content="PK-SD" />
    <meta name="geo.placename" content="Gulistan-e-Johar, Karachi, Sindh, Pakistan" />
    <meta name="geo.position" content="24.9120994;67.1250912" />
    <meta name="ICBM" content="24.9120994, 67.1250912" />
    <link rel="canonical" href="${escHtml(canonical)}" />
    <link rel="alternate" hreflang="en-PK" href="${escHtml(canonical)}" />
    <link rel="alternate" hreflang="x-default" href="${escHtml(canonical)}" />
    <link rel="sitemap" type="application/xml" href="${SITE_ORIGIN}/sitemap.xml" />
    <script>window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();});</script>
    <meta property="og:site_name" content="Azeem Fashion" />
    <meta property="og:locale" content="en_PK" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${escHtml(pageTitle)}" />
    <meta property="og:description" content="${escHtml(pageDesc)}" />
    <meta property="og:url" content="${escHtml(canonical)}" />
    <meta property="og:image" content="${escHtml(ogColSquareUrl)}" />
    <meta property="og:image:secure_url" content="${escHtml(ogColSquareUrl)}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="1200" />
    <meta property="og:image:alt" content="${escHtml(`${cName} — Azeem Fashion Karachi`)}" />
    <meta property="og:image" content="${escHtml(coverUrl)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escHtml(pageTitle)}" />
    <meta name="twitter:description" content="${escHtml(pageDesc)}" />
    <meta name="twitter:image" content="${escHtml(ogColSquareUrl)}" />
    <meta name="application-name" content="Azeem Fashion" />
    <meta name="apple-mobile-web-app-title" content="Azeem Fashion" />
    <link rel="icon" href="https://azeemfashion.github.io/favicon.ico?v=2" sizes="48x48" />
    <link rel="icon" type="image/png" sizes="48x48" href="https://azeemfashion.github.io/favicon-48x48.png?v=2" />
    <link rel="icon" type="image/png" sizes="96x96" href="https://azeemfashion.github.io/favicon-96x96.png?v=2" />
    <link rel="icon" type="image/png" sizes="192x192" href="https://azeemfashion.github.io/favicon-192x192.png?v=2" />
    <link rel="shortcut icon" href="https://azeemfashion.github.io/favicon.ico?v=2" />
    <link rel="apple-touch-icon" sizes="180x180" href="https://azeemfashion.github.io/apple-touch-icon.png?v=2" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      rel="preload"
      as="style"
      href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
      onload="this.onload=null;this.rel='stylesheet'"
    />
    <noscript>
      <link
        href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        rel="stylesheet"
      />
    </noscript>
    <link rel="stylesheet" href="./css/styles.css?v=44" />
    <script type="application/ld+json" id="af-dynamic-schema">
${safeJsonLd(schemaObj)}
    </script>
  </head>
  ${bodyWithHooks}
</html>
`;

  const outDir = path.join(ROOT, "collections", col.id);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "index.html"), html, "utf8");
}

// ============================================================================
// 7. PRE-RENDERED STATIC PRODUCT PAGES (/products/<slug>/index.html)
// ============================================================================
const productHtmlRaw = fs.readFileSync(path.join(ROOT, "product.html"), "utf8");
const productBodyMatch = productHtmlRaw.match(/<body[\s\S]*<\/body>/i);
if (!productBodyMatch) throw new Error("Could not extract <body> from product.html");
const productBodyTemplate = productBodyMatch[0];

for (const prod of PRODUCTS) {
  const col = COLLECTIONS.find((c) => c.id === prod.collectionId) || COLLECTIONS[0];
  const cName = cleanColName(col?.name || prod.collectionName || "Luxury Collection");
  const slug = toProductSlug(prod);
  const canonical = getProductCanonicalUrl(prod);
  const colCanonical = getCollectionCanonicalUrl(col.id);
  const allImgs = getUniqueProductImages(prod);
  const imgUrl = allImgs[0]?.url || toCleanSeoImageUrl(prod.image);
  const priceNum = Number(prod.price || 0);
  const sizesList = (Array.isArray(prod.sizes) ? prod.sizes : ["S", "M", "L", "XL"])
    .filter((s) => !/unstitch/i.test(String(s || "")))
    .join(", ");
  const colorNamesArr = Array.isArray(prod.colors)
    ? prod.colors.map((c) => c?.name).filter(Boolean)
    : [];
  const colorName = colorNamesArr[0] || "Signature Shade";

  const pageTitle = productSeoTitle(prod);
  const schemaDesc = `${productSeoDescription(prod)} ${prod.description || ""}`.trim();
  const pageDesc = productMetaDescription(prod);
  const prodSeoK = getColSeo(prod.collectionId);
  const prodTypeLabel = prodSeoK ? prodSeoK.productKw : cName;
  const kw = keywordsFor(prod.collectionId, [prod.title, prod.id, cName, prod.fabric || "", ...colorNamesArr]);

  const schemaObj = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Azeem Fashion", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: cName, item: colCanonical },
          { "@type": "ListItem", position: 3, name: prod.title, item: canonical },
        ],
      },
      {
        "@type": "Product",
        "@id": `${canonical}#product`,
        keywords: shortKeywordsFor(prod.collectionId).join(", "),
        sku: prod.id,
        mpn: prod.id,
        name: prod.title,
        description: schemaDesc,
        image: allImgs.map((im) => im.url),
        url: canonical,
        category: cName,
        material: prod.fabric || "Premium Pakistani Couture Fabric",
        color: colorNamesArr.length > 1 ? colorNamesArr : colorName,
        size: sizesList ? sizesList.split(", ") : ["S", "M", "L", "XL"],
        audience: { "@type": "PeopleAudience", suggestedGender: "female" },
        brand: { "@type": "Brand", name: "Azeem Fashion", slogan: "The Smart Choice" },
        aggregateRating: {
          "@type": "AggregateRating",
          ratingValue: String(STORE_INFO.rating || 4.6),
          reviewCount: String(STORE_INFO.reviewCount || 10),
          bestRating: "5",
          worstRating: "1",
        },
        offers: {
          "@type": "Offer",
          url: canonical,
          priceCurrency: "PKR",
          price: String(priceNum),
          priceValidUntil: "2027-12-31",
          itemCondition: "https://schema.org/NewCondition",
          availability:
            prod.inStock === false
              ? "https://schema.org/OutOfStock"
              : "https://schema.org/InStock",
          seller: {
            "@type": "ClothingStore",
            "@id": `${SITE_ORIGIN}/#store`,
            name: "Azeem Fashion",
          },
          ...merchantExtras,
        },
      },
    ],
  };

  const siblings = PRODUCTS.filter((x) => x.collectionId === prod.collectionId && x.id !== prod.id).slice(0, 6);
  const noscriptBlock = `<noscript>
      <article aria-label="${escHtml(prod.title)}">
        <h2>${escHtml(prod.title)} — Rs. ${priceNum.toLocaleString("en-PK")}</h2>
        <p>${escHtml(schemaDesc)}</p>
        <p>SKU: ${escHtml(prod.id)} | Collection: <a href="${escHtml(colCanonical)}">${escHtml(cName)}</a> | Boutique: Azeem Fashion, Basera Shopping Mall, Block 17 Gulistan-e-Johar, Karachi (${escHtml(
    STORE_INFO.phoneDisplay
  )})</p>
        ${
          siblings.length
            ? `<h3>More Designs in ${escHtml(cName)}</h3><ul>${siblings
                .map(
                  (s) =>
                    `<li><a href="${escHtml(getProductCanonicalUrl(s))}">${escHtml(
                      s.title
                    )} — Rs. ${Number(s.price).toLocaleString("en-PK")}</a></li>`
                )
                .join("")}</ul>`
            : ""
        }
      </article>
    </noscript>`;

  const variantStripStatic =
    allImgs.length > 1
      ? allImgs
          .map(
            (im) =>
              `<img ${responsiveImgAttrs(im.raw || im.url)} width="900" height="1125" alt="${escHtml(
                `${im.label} | Azeem Fashion Karachi`
              )}" />`
          )
          .join("")
      : "";

  const bodyWithHooks = productBodyTemplate
    .replace(
      /<a href="\.\/#catalog" id="pdp-bc-collection">Collection<\/a>/i,
      `<a href="${escHtml(colCanonical)}" id="pdp-bc-collection">${escHtml(cName)}</a>`
    )
    .replace(
      /<span class="current" id="pdp-bc-title">Loading\.\.\.<\/span>/i,
      `<span class="current" id="pdp-bc-title">${escHtml(prod.title)}</span>`
    )
    .replace(
      /<img id="pdp-main-img" src="" alt="Azeem Fashion Outfit" draggable="false" \/>/i,
      `<img id="pdp-main-img" ${(() => {
        // Must match product.js applyResponsiveAttrsToElement() exactly so the LCP image is fetched only once
        const w = webpVariantUrls(prod.image);
        return w
          ? `src="${escHtml(w.md)}" srcset="${escHtml(w.sm)} 340w, ${escHtml(w.md)} 660w" sizes="(max-width: 720px) 94vw, 560px"`
          : `src="${escHtml(imgUrl)}"`;
      })()} width="900" height="1125" fetchpriority="high" alt="${escHtml(
        `${prod.title} – ${prodTypeLabel} | Azeem Fashion Karachi`
      )}" draggable="false" />`
    )
    .replace(
      /<a href="\.\/#catalog" class="pdp-col-tag" id="pdp-col-tag">COLLECTION<\/a>/i,
      `<a href="${escHtml(colCanonical)}" class="pdp-col-tag" id="pdp-col-tag">${escHtml(cName)}</a>`
    )
    .replace(
      /<span class="pdp-sku-code" id="pdp-sku-code">SKU: AF-01<\/span>/i,
      `<span class="pdp-sku-code" id="pdp-sku-code">SKU: ${escHtml(prod.id)}</span>`
    )
    .replace(
      /<h1 class="pdp-title" id="pdp-title">Loading Luxury Design\.\.\.<\/h1>/i,
      `<h1 class="pdp-title" id="pdp-title">${escHtml(prod.title)}</h1>`
    )
    .replace(
      /<span class="pdp-price-current" id="pdp-price-current">Rs\. 0<\/span>/i,
      `<span class="pdp-price-current" id="pdp-price-current">Rs. ${priceNum.toLocaleString("en-PK")}</span>`
    )
    .replace(
      /<p class="pdp-short-desc" id="pdp-description"><\/p>/i,
      `<p class="pdp-short-desc" id="pdp-description">${escHtml(
        prod.description || `${prod.title} in ${prod.fabric || "stitched luxury fabric"}.`
      )}</p>`
    )
    .replace(
      /<span class="pdp-spec-val" id="pdp-spec-category">—<\/span>/i,
      `<span class="pdp-spec-val" id="pdp-spec-category">${escHtml(prodTypeLabel)}</span>`
    )
    .replace(
      /<span class="pdp-spec-val" id="pdp-spec-price">—<\/span>/i,
      `<span class="pdp-spec-val" id="pdp-spec-price">Rs. ${priceNum.toLocaleString("en-PK")}</span>`
    )
    .replace(
      /<p class="pdp-seo-line" id="pdp-seo-line"><\/p>/i,
      `<p class="pdp-seo-line" id="pdp-seo-line">${escHtml(productSeoDescription(prod))}</p>`
    )
    .replace(
      /<p class="pdp-seo-tags" id="pdp-seo-tags"><\/p>/i,
      `<p class="pdp-seo-tags" id="pdp-seo-tags">${escHtml(productTagsText(prod))}</p>`
    )
    .replace(
      /<div class="pdp-about" id="pdp-about"><\/div>/i,
      `<div class="pdp-about" id="pdp-about">${renderProductAboutHtml(prod, cName, STORE_INFO)}</div>`
    )
    .replace(
      /<div class="pdp-designs-strip" id="pdp-designs-strip"><\/div>/i,
      `<div class="pdp-designs-strip" id="pdp-designs-strip">${variantStripStatic}</div>`
    )
    .replace(
      /<script\s+type="module"\s+src="\.\/js\/product\.js\?v=\d+"><\/script>/i,
      `${noscriptBlock}\n    <script>window.__SEO_PRODUCT_ID__ = ${JSON.stringify(
        prod.id
      )};</script>\n    <script type="module" src="./js/product.js?v=110"></script>`
    );

  const shortShareSlug = toShortShareSlug(prod);
  const ogThumbUrl = `${SITE_ORIGIN}/images/og/${shortShareSlug}.jpg?v=5`;
  const shortShareUrlS = `${SITE_ORIGIN}/s/${shortShareSlug}/`;
  const shortShareUrlD = `${SITE_ORIGIN}/d/${shortShareSlug}/`;
  const shortShareUrlP = `${SITE_ORIGIN}/p/${shortShareSlug}/`;
  const shortOgTitle = `${prod.title} — Rs. ${priceNum.toLocaleString("en-PK")}`;
  const shortOgDesc = `${cName} • Azeem Fashion • Tap to open dress`.slice(0, 78);

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>${escHtml(pageTitle)}</title>
    <meta property="og:title" content="${escHtml(shortOgTitle)}" />
    <meta property="og:description" content="${escHtml(shortOgDesc)}" />
    <meta property="og:url" content="${escHtml(canonical)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Azeem Fashion" />
    <meta property="og:image" content="${escHtml(ogThumbUrl)}" />
    <meta property="og:image:secure_url" content="${escHtml(ogThumbUrl)}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="1200" />
    <meta property="og:image:alt" content="${escHtml(`${prod.title} — Azeem Fashion`)}" />
    <meta property="og:image" content="${escHtml(imgUrl)}" />
    <base href="../../" />
    <meta name="description" content="${escHtml(pageDesc)}" />
    <meta name="keywords" content="${escHtml(kw)}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <meta name="googlebot" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; script-src 'self' 'unsafe-inline' https://connect.facebook.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https://api.github.com https://abacus.jasoncameron.dev https://www.facebook.com https://connect.facebook.net; frame-src 'self' https://www.google.com https://maps.google.com; object-src 'none'; base-uri 'self'; form-action 'self' https://wa.me https://api.whatsapp.com;"
    />
    <meta name="theme-color" content="#070709" />
    <meta name="geo.region" content="PK-SD" />
    <meta name="geo.placename" content="Gulistan-e-Johar, Karachi, Sindh, Pakistan" />
    <meta name="geo.position" content="24.9120994;67.1250912" />
    <meta name="ICBM" content="24.9120994, 67.1250912" />
    <link rel="canonical" href="${escHtml(canonical)}" />
    <link rel="alternate" hreflang="en-PK" href="${escHtml(canonical)}" />
    <link rel="alternate" hreflang="x-default" href="${escHtml(canonical)}" />
    <link rel="sitemap" type="application/xml" href="${SITE_ORIGIN}/sitemap.xml" />
    <script>window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();});</script>
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escHtml(shortOgTitle)}" />
    <meta name="twitter:description" content="${escHtml(shortOgDesc)}" />
    <meta name="twitter:image" content="${escHtml(ogThumbUrl)}" />
    <meta name="application-name" content="Azeem Fashion" />
    <meta name="apple-mobile-web-app-title" content="Azeem Fashion" />
    <link rel="icon" href="https://azeemfashion.github.io/favicon.ico?v=2" sizes="48x48" />
    <link rel="icon" type="image/png" sizes="48x48" href="https://azeemfashion.github.io/favicon-48x48.png?v=2" />
    <link rel="icon" type="image/png" sizes="96x96" href="https://azeemfashion.github.io/favicon-96x96.png?v=2" />
    <link rel="icon" type="image/png" sizes="192x192" href="https://azeemfashion.github.io/favicon-192x192.png?v=2" />
    <link rel="shortcut icon" href="https://azeemfashion.github.io/favicon.ico?v=2" />
    <link rel="apple-touch-icon" sizes="180x180" href="https://azeemfashion.github.io/apple-touch-icon.png?v=2" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      rel="preload"
      as="style"
      href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
      onload="this.onload=null;this.rel='stylesheet'"
    />
    <noscript>
      <link
        href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        rel="stylesheet"
      />
    </noscript>
    <link rel="stylesheet" href="./css/styles.css?v=44" />
    <script type="application/ld+json" id="af-dynamic-schema">
${safeJsonLd(schemaObj)}
    </script>
  </head>
  ${bodyWithHooks}
</html>
`;

  const outDir = path.join(ROOT, "products", slug);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "index.html"), html, "utf8");

  const makeWaCardHtml = (cardUrl) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escHtml(shortOgTitle)}</title>
<meta property="og:title" content="${escHtml(shortOgTitle)}" />
<meta property="og:description" content="${escHtml(shortOgDesc)}" />
<meta property="og:url" content="${escHtml(cardUrl)}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Azeem Fashion" />
<meta property="og:image" content="${escHtml(ogThumbUrl)}" />
<meta property="og:image:secure_url" content="${escHtml(ogThumbUrl)}" />
<meta property="og:image:type" content="image/jpeg" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="1200" />
<meta property="og:image:alt" content="${escHtml(`${prod.title} — Azeem Fashion`)}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${escHtml(shortOgTitle)}" />
<meta name="twitter:description" content="${escHtml(shortOgDesc)}" />
<meta name="twitter:image" content="${escHtml(ogThumbUrl)}" />
<meta name="robots" content="noindex" />
<script>(function(){var b=location.pathname.endsWith("/")?location.pathname:location.pathname+"/";location.replace(new URL(${JSON.stringify(`../../products/${slug}/`)},location.origin+b).href+(location.search||""));})();</script>
</head>
<body style="background:#070709;color:#d4af37;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0"><a href="${escHtml(canonical)}" style="color:#d4af37;text-decoration:none">Opening ${escHtml(prod.title)}…</a></body>
</html>
`;

  for (const prefix of ["s", "d", "p"]) {
    const u = prefix === "s" ? shortShareUrlS : prefix === "d" ? shortShareUrlD : shortShareUrlP;
    const dir = path.join(ROOT, prefix, shortShareSlug);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.html"), makeWaCardHtml(u), "utf8");
  }
}

// ============================================================================
// 8. ENRICH INDEX.HTML (<HEAD>, HERO SLIDES, #CATALOG & #BOUTIQUE-PHOTOS-GRID)
// ============================================================================
let indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

// Pick 3 flagship items per collection (33 featured offers) for homepage @graph
const featuredProducts = [];
for (const col of COLLECTIONS) {
  const colItems = PRODUCTS.filter((p) => p.collectionId === col.id);
  featuredProducts.push(...colItems.slice(0, 3));
}

// Homepage search-result title/description (Google shows these under the site name)
const HOME_SEO_TITLE = "Azeem Fashion | Women's Clothing Boutique in Karachi";
const HOME_SEO_DESC = "Azeem Fashion – women's clothing store in Gulistan-e-Johar, Karachi. Shop stitched 3 Pcs suits, lawn 2 Pcs, kurtis, co-ord sets, kaftans, jeans & trousers. Cash on Delivery all over Pakistan.";
const N_COLS = COLLECTIONS.length;
const N_PRODS = PRODUCTS.length;

const websiteSiteNameSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_ORIGIN}/#website`,
  name: "Azeem Fashion",
  alternateName: ["Azeem Fashion Karachi", "Azeem Fashions", "Azeem Fashion Boutique", "azeemfashion.github.io"],
  description: HOME_SEO_DESC,
  inLanguage: "en-PK",
  publisher: { "@id": `${SITE_ORIGIN}/#store` },
  url: `${SITE_ORIGIN}/`,
};

const storeHeroAndCollectionImages = [
  ...HERO_SEO_SLIDES.map((h) => h.url),
  ...COLLECTIONS.map((c) => {
    const fp = PRODUCTS.find((p) => p.collectionId === c.id);
    return toCleanSeoImageUrl(fp ? fp.image : c.cover);
  }),
  `${SITE_ORIGIN}/images/premium-boutique-racks.jpg`,
  `${SITE_ORIGIN}/images/premium-boutique-display.jpg`,
];

const homeGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": ["ClothingStore", "OnlineStore", "Organization"],
      "@id": `${SITE_ORIGIN}/#store`,
      name: "Azeem Fashion",
      slogan: "The Smart Choice",
      keywords: [...BRAND_SHORT, ...Object.values(SEO_KEYWORDS).flatMap((k) => (k.short || []).slice(0, 4))].join(", "),
      description:
        `Women's clothing boutique in Karachi at Basera Shopping Mall, Chowrangi Street, Block 17, Gulistan-e-Johar. Shop ${N_COLS} collections & ${N_PRODS} stitched designs including 3 Pcs Suits, Lawn 2 Pcs, Korean Crinkle Co-Ord Sets, Ladies Kurtis, Farshi Shalwar Suits, Printed Kaftans, Jorgat Long Maxis, Lawn Long Maxi 3 Pcs, High-Waist Jeans & Trousers.`,
      url: `${SITE_ORIGIN}/`,
      telephone: "+92-331-2206617",
      priceRange: "PKR 799 - PKR 8,950",
      currenciesAccepted: "PKR",
      paymentAccepted: "Cash, Cash on Delivery (COD), Bank Transfer, Easypaisa, JazzCash",
      image: storeHeroAndCollectionImages,
      logo: {
        "@type": "ImageObject",
        url: `${SITE_ORIGIN}/images/brand-logo-512.png`,
        width: 512,
        height: 512,
      },
      hasMap: STORE_INFO.googleMapsShortUrl,
      sameAs: [
        STORE_INFO.googleMapsShortUrl,
        STORE_INFO.googleMapsDirectUrl,
        `https://wa.me/${STORE_INFO.whatsappNumber}`,
      ],
      address: {
        "@type": "PostalAddress",
        streetAddress: "Basera Shopping Mall, Chowrangi Street, Block 17, Gulistan-e-Johar",
        addressLocality: "Karachi",
        addressRegion: "Sindh",
        postalCode: "75290",
        addressCountry: "PK",
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: 24.9120994,
        longitude: 67.1250912,
      },
      areaServed: [
        { "@type": "City", name: "Karachi" },
        { "@type": "City", name: "Lahore" },
        { "@type": "City", name: "Islamabad" },
        { "@type": "City", name: "Rawalpindi" },
        { "@type": "City", name: "Faisalabad" },
        { "@type": "City", name: "Multan" },
        { "@type": "City", name: "Hyderabad" },
        { "@type": "Country", name: "Pakistan" },
      ],
      openingHoursSpecification: [
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
          opens: "12:00",
          closes: "23:00",
        },
      ],
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: String(STORE_INFO.rating || 4.6),
        reviewCount: String(STORE_INFO.reviewCount || 10),
        bestRating: "5",
        worstRating: "1",
      },
      review: (STORE_INFO.reviews || []).slice(0, 6).map((r) => ({
        "@type": "Review",
        author: { "@type": "Person", name: r.author },
        reviewRating: { "@type": "Rating", ratingValue: String(r.rating || 5), bestRating: "5" },
        reviewBody: r.text,
      })),
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: `Azeem Fashion — ${COLLECTIONS.length} Signature Women's Couture Collections`,
        itemListElement: COLLECTIONS.map((c) => ({
          "@type": "OfferCatalog",
          name: cleanColName(c.name),
          description: c.shortDesc,
          url: getCollectionCanonicalUrl(c.id),
        })),
      },
    },
    {
      "@type": "ItemList",
      "@id": `${SITE_ORIGIN}/#collections`,
      name: `Azeem Fashion ${COLLECTIONS.length} Signature Collections`,
      numberOfItems: COLLECTIONS.length,
      itemListElement: COLLECTIONS.map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: cleanColName(c.name),
        url: getCollectionCanonicalUrl(c.id),
      })),
    },
    {
      "@type": "ItemList",
      "@id": `${SITE_ORIGIN}/#featured-suits`,
      name: "Featured Stitched Suits & Luxury Pret — Azeem Fashion Karachi",
      numberOfItems: featuredProducts.length,
      itemListElement: featuredProducts.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: getProductCanonicalUrl(p),
        name: p.title,
      })),
    },
    {
      "@type": "FAQPage",
      "@id": `${SITE_ORIGIN}/#faq`,
      mainEntity: [
        {
          "@type": "Question",
          name: "Where is Azeem Fashion boutique located in Karachi?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Azeem Fashion is located at Basera Shopping Mall, Chowrangi Street, Block 17, Gulistan-e-Johar, Karachi (Open Monday to Saturday, 12:00 PM to 11:00 PM).",
          },
        },
        {
          "@type": "Question",
          name: "What women's clothing collections are available at Azeem Fashion?",
          acceptedAnswer: {
            "@type": "Answer",
            text: `Azeem Fashion offers ${N_COLS} stitched women's collections (${N_PRODS} designs): 3 Pcs Suits, Lawn 2 Pcs, Korean Crinkle Co-Ord Sets, Ladies Kurtis, Farshi Shalwar Suits, Printed Kaftans, Jorgat Georgette Long Maxis, Lawn Long Maxi 3 Pcs, High-Waist Ladies Jeans and Tailored Trousers.`,
          },
        },
        {
          "@type": "Question",
          name: "Does Azeem Fashion offer Cash on Delivery in Karachi and all over Pakistan?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes! Azeem Fashion offers fast Cash on Delivery across Karachi (Rs. 250) and nationwide across Pakistan (Rs. 350), with FREE delivery on orders above Rs. 8,000, plus instant WhatsApp ordering at +92 331 2206617.",
          },
        },
        {
          "@type": "Question",
          name: "What sizes are available in Azeem Fashion stitched suits, maxis, co-ord sets, kurtis, and jeans?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "All Azeem Fashion ready-to-wear 3 Pcs suits, Farshi shalwar dresses, kaftans, long maxis, co-ord sets, ladies kurtis, jeans, and trousers are available in stitched sizes Small (S), Medium (M), Large (L), and Extra Large (XL).",
          },
        },
        {
          "@type": "Question",
          name: "What is the price of stitched Lawn 2 Pcs, Co-Ord Sets, 3 Pcs Suits, and Farshi Shalwar Suits at Azeem Fashion?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "At Azeem Fashion Karachi, stitched Trousers start from Rs. 799, High-Waist Jeans at Rs. 1,499, Ladies Kurtis from Rs. 1,950, Lawn 2 Pcs & Korean Crinkle Co-Ord Sets from Rs. 2,350, Lawn & Jorgat Long Maxis & Kaftans from Rs. 2,850, and luxury embroidered 3 Pcs & Farshi Shalwar Suits up to Rs. 8,950.",
          },
        },
        {
          "@type": "Question",
          name: "How can I order Azeem Fashion dresses online on WhatsApp?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Open any dress on https://azeemfashion.github.io/, select your size (S, M, L, XL) and color, and tap Order on WhatsApp (+92 331 2206617) or Cash on Delivery Checkout for instant confirmation.",
          },
        },
        {
          "@type": "Question",
          name: "Which boutique in Basera Shopping Mall Gulistan-e-Johar has stitched Farshi Shalwar suits, Co-Ord Sets, and Kaftans?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Azeem Fashion at Basera Shopping Mall, Block 17 Gulistan-e-Johar, Karachi stocks ready-to-wear Farshi Shalwar Dresses, Embroidered & Printed Kaftans, Jorgat & Lawn Long Maxis, Korean Crinkle Co-Ord Sets, Ladies Kurtis, Lawn 2 Pcs & 3 Pcs Suits.",
          },
        },
        {
          "@type": "Question",
          name: "Can I exchange a dress size at Azeem Fashion?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes, Azeem Fashion offers a 7-day easy size exchange policy on unused stitched outfits with original tags across Karachi and Pakistan.",
          },
        },
      ],
    },
  ],
};

const masterKeywords = [
  ...BRAND_SHORT,
  ...Object.values(SEO_KEYWORDS).flatMap((k) => (k.short || []).slice(0, 5)),
  ...BRAND_KEYWORDS,
  "Azeem Fashion Karachi",
  "Azeem Fashion Gulistan-e-Johar",
  "Basera Shopping Mall boutique Karachi",
  ...Object.values(SEO_KEYWORDS).flatMap((k) => k.keywords.slice(0, 3)),
  "تھری پیس سوٹ",
  "فرشی شلوار ڈریس",
  "لان 2 پیس",
  "کو آرڈ سیٹ",
  "جارجٹ لانگ میکسی",
  "لان لانگ میکسی",
  "کافتان",
  "لیڈیز کُرتی",
].join(", ");

const newIndexHead = `<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="google-site-verification" content="JmM536lAP9zKHXVksYm3RTjhD-hTZB3letaVHSWC1pM" />
    <title>${escHtml(HOME_SEO_TITLE)}</title>
    <script type="application/ld+json" id="af-website-sitename">
${safeJsonLd(websiteSiteNameSchema)}
    </script>
    <meta
      name="description"
      content="${escHtml(HOME_SEO_DESC)}"
    />

    <meta name="keywords" content="${escHtml(masterKeywords)}" />
    <meta name="author" content="Azeem Fashion" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <meta name="googlebot" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; script-src 'self' 'unsafe-inline' https://connect.facebook.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https://api.github.com https://abacus.jasoncameron.dev https://www.facebook.com https://connect.facebook.net; frame-src 'self' https://www.google.com https://maps.google.com; object-src 'none'; base-uri 'self'; form-action 'self' https://wa.me https://api.whatsapp.com;"
    />
    <meta name="theme-color" content="#070709" />
    <meta name="geo.region" content="PK-SD" />
    <meta name="geo.placename" content="Gulistan-e-Johar, Karachi, Sindh, Pakistan" />
    <meta name="geo.position" content="24.9120994;67.1250912" />
    <meta name="ICBM" content="24.9120994, 67.1250912" />
    <link rel="canonical" href="https://azeemfashion.github.io/" />
    <link rel="alternate" hreflang="en-PK" href="https://azeemfashion.github.io/" />
    <link rel="alternate" hreflang="en" href="https://azeemfashion.github.io/" />
    <link rel="alternate" hreflang="x-default" href="https://azeemfashion.github.io/" />
    <link rel="sitemap" type="application/xml" href="https://azeemfashion.github.io/sitemap.xml" />
    <link rel="alternate" type="application/rss+xml" title="Azeem Fashion Product Catalog Feed" href="https://azeemfashion.github.io/google-shopping-feed.xml" />
    <script>window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();});</script>
    <meta property="og:site_name" content="Azeem Fashion" />
    <meta property="og:locale" content="en_PK" />
    <meta property="og:title" content="${escHtml(HOME_SEO_TITLE)}" />
    <meta
      property="og:description"
      content="Explore ${N_COLS} signature collections & ${N_PRODS} stitched designs of Pakistani luxury pret, embroidered 3pc suits, Farshi shalwar suits, kaftans, long maxis, ladies kurtis, Korean co-ord sets, lawn 2pcs, jeans & trousers at Basera Shopping Mall, Gulistan-e-Johar, Karachi."
    />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="https://azeemfashion.github.io/" />
    <meta property="og:image" content="https://azeemfashion.github.io/images/og/home-square.jpg?v=5" />
    <meta property="og:image:secure_url" content="https://azeemfashion.github.io/images/og/home-square.jpg?v=5" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="1200" />
    <meta property="og:image:alt" content="Azeem Fashion — Luxury Women's Boutique Karachi" />
    <meta property="og:image" content="https://azeemfashion.github.io/images/hero-banner-1.jpg" />
    <meta property="og:image" content="https://azeemfashion.github.io/images/hero-banner-2.jpg" />
    <meta property="og:image" content="https://azeemfashion.github.io/images/hero-banner-3.jpg" />
    <meta property="og:image" content="https://azeemfashion.github.io/images/hero-banner-4.jpg" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escHtml(HOME_SEO_TITLE)}" />
    <meta
      name="twitter:description"
      content="Karachi's luxury women's fashion boutique at Basera Shopping Mall, Block 17 Gulistan-e-Johar. Shop ${N_COLS} stitched collections with Cash on Delivery across Pakistan."
    />
    <meta name="twitter:image" content="https://azeemfashion.github.io/images/og/home-square.jpg?v=5" />

    <!-- Bespoke 24K Gold Royal Crown Crest Favicon (No Letters) -->
    <meta name="application-name" content="Azeem Fashion" />
    <meta name="apple-mobile-web-app-title" content="Azeem Fashion" />
    <link rel="icon" href="https://azeemfashion.github.io/favicon.ico?v=2" sizes="48x48" />
    <link rel="icon" type="image/png" sizes="48x48" href="https://azeemfashion.github.io/favicon-48x48.png?v=2" />
    <link rel="icon" type="image/png" sizes="96x96" href="https://azeemfashion.github.io/favicon-96x96.png?v=2" />
    <link rel="icon" type="image/png" sizes="192x192" href="https://azeemfashion.github.io/favicon-192x192.png?v=2" />
    <link rel="shortcut icon" href="https://azeemfashion.github.io/favicon.ico?v=2" />
    <link rel="apple-touch-icon" sizes="180x180" href="https://azeemfashion.github.io/apple-touch-icon.png?v=2" />
    <link rel="manifest" href="https://azeemfashion.github.io/site.webmanifest?v=2" />

    <link
      rel="preload"
      as="image"
      href="./images/webp-hero/hero-banner-1-mobp.webp?v=110"
      imagesrcset="./images/webp-hero/hero-banner-1-mobp.webp?v=110 728w, ./images/webp-hero/hero-banner-1-desk.webp?v=110 1440w"
      imagesizes="(max-width: 720px) 96vw, 1280px"
      fetchpriority="high"
    />
    <link rel="modulepreload" href="./js/app.js?v=110" />
    <link rel="modulepreload" href="./js/catalog.js?v=110" />
    <link rel="modulepreload" href="./js/store-service.js?v=110" />
    <link rel="modulepreload" href="./js/perf-media.js?v=110" />

    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      rel="preload"
      as="style"
      href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
      onload="this.onload=null;this.rel='stylesheet'"
    />
    <noscript>
      <link
        href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        rel="stylesheet"
      />
    </noscript>

    <link rel="stylesheet" href="./css/styles.css?v=44" />

    <script type="application/ld+json" id="af-home-schema">
${safeJsonLd(homeGraph)}
    </script>
  </head>`;

indexHtml = indexHtml.replace(/<head>[\s\S]*?<\/head>/i, newIndexHead);

// 8A. Pre-render Hero Slides. Slide 1 = real eager LCP image (portrait mobile crop "mobp" 728w).
// Slides 2-4 are deferred (data-hero-src) so they don't steal mobile bandwidth from the LCP image;
// app.js hydrates them after page settles or on first swipe. All hero URLs stay in image-sitemap.xml for SEO.
const HERO_BLANK_GIF = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const prerenderedHeroSlides = HERO_SEO_SLIDES.map((h, idx) => {
  const src = `./images/webp-hero/hero-banner-${h.n}-mobp.webp?v=110`;
  const srcset = `./images/webp-hero/hero-banner-${h.n}-mobp.webp?v=110 728w, ./images/webp-hero/hero-banner-${h.n}-desk.webp?v=110 1440w`;
  const sizes = "(max-width: 720px) 96vw, 1280px";
  const imgAttrs =
    idx === 0
      ? `src="${src}"
                  srcset="${srcset}"
                  sizes="${sizes}"
                  fetchpriority="high"`
      : `src="${HERO_BLANK_GIF}"
                  data-hero-src="${src}"
                  data-hero-srcset="${srcset}"
                  data-hero-sizes="${sizes}"
                  loading="lazy" decoding="async"`;
  return `              <a href="#catalog" class="hero-slide" data-default-hero="${idx}" aria-label="Explore Collection Slide ${
    idx + 1
  }">
                <img
                  ${imgAttrs}
                  width="1280"
                  height="1424"
                  alt="${escHtml(h.title)}"
                />
              </a>`;
}).join("\n");

indexHtml = indexHtml.replace(
  /<div class="hero-slider-track" id="hero-slider-track">[\s\S]*?<\/div>\s*(?=<button type="button" class="hero-arrow prev")/i,
  `<div class="hero-slider-track" id="hero-slider-track">\n${prerenderedHeroSlides}\n            </div>\n\n            `
);

// 8B. Pre-render 11 Collection Slide Cards & Carousel Dots directly in index.html
const prerenderedCollectionsCards = COLLECTIONS.map((col) => {
  const cleanName = cleanColName(col.name);
  const m = String(col.cover || "").match(/images\/([^/?#]+)\.(jpe?g|png)(?:\?[^#]*)?$/i);
  const imgAttrs = m
    ? `src="./images/webp-sm/${m[1]}.webp?v=1" srcset="./images/webp-sm/${m[1]}.webp?v=1 340w, ./images/webp-md/${m[1]}.webp?v=1 660w" sizes="(max-width: 720px) 30vw, 180px" loading="lazy" decoding="async"`
    : `src="${escHtml(col.cover)}" loading="lazy" decoding="async"`;
  return `<button type="button" class="collection-slide-card" data-default-col="1" data-select-collection="${escHtml(
    col.id
  )}"><div class="collection-slide-img-wrap"><img ${imgAttrs} alt="${escHtml(
    cleanName
  )} — Azeem Fashion Karachi" /></div><span class="collection-slide-name">${escHtml(
    cleanName
  )}</span></button>`;
}).join("");

const prerenderedColDots = Array.from({ length: Math.ceil(COLLECTIONS.length / 3) })
  .map(
    (_, idx) =>
      `<span class="carousel-dot${idx === 0 ? " active" : ""}" data-carousel-page="${idx}"></span>`
  )
  .join("");

indexHtml = indexHtml.replace(
  /<div class="collections-carousel-track" id="collections-bento"([^>]*)>[\s\S]*?<\/div>\s*(?=<button\s+type="button"\s+class="carousel-nav-btn next")/i,
  `<div class="collections-carousel-track" id="collections-bento" role="region" aria-label="${N_COLS} Collections Carousel">${prerenderedCollectionsCards}</div>\n\n            `
);
indexHtml = indexHtml.replace(
  /<div class="collections-carousel-dots" id="collections-carousel-dots"([^>]*)>[\s\S]*?<\/div>/i,
  `<div class="collections-carousel-dots" id="collections-carousel-dots"$1>${prerenderedColDots}</div>`
);

// 8C. Pre-render crawlable high-res (900x1125) Collection & Product cards inside #catalog
//     so Google Mobile Search immediately builds the Multi-Image Domain Carousel under azeemfashion.github.io!
//     (js/app.js hydrates #catalog seamlessly on load with zero visual change for shoppers.)
const prerenderedHomeCatalog = orderHomeSections(COLLECTIONS).map((col) => {
  const cName = cleanColName(col.name);
  const colUrl = getCollectionCanonicalUrl(col.id);
  const topItems = PRODUCTS.filter((p) => p.collectionId === col.id).slice(0, 4);
  const cardsHtml = topItems.map((p) => renderStaticProductCard(p, cName)).join("\n          ");
  return `        <section class="category-showcase-section" data-seo-col="${escHtml(col.id)}">
          <div class="container">
            <div class="category-section-head">
              <div>
                <h2 class="category-section-title"><a href="${escHtml(colUrl)}">${escHtml(cName)}</a></h2>
                <p class="category-section-sub">${escHtml(col.shortDesc || "")}</p>
              </div>
              <a href="${escHtml(colUrl)}" class="btn-view-all-col">View All ${escHtml(cName)} →</a>
            </div>
            <div class="product-grid">
          ${cardsHtml}
            </div>
          </div>
        </section>`;
}).join("\n");

indexHtml = indexHtml.replace(
  /<div id="catalog" class="category-sections-root">[\s\S]*?<\/div>\s*(?=<!--\s*6\.\s*CUSTOMER REVIEWS)/i,
  `<div id="catalog" class="category-sections-root">\n${prerenderedHomeCatalog}\n      </div>\n\n      `
);

// 8D. Pre-render Boutique Gallery high-res images inside #boutique-photos-grid
const boutiqueGalleryItems = Array.isArray(STORE_INFO.gallery) ? STORE_INFO.gallery.slice(0, 6) : [];
const prerenderedBoutiqueHtml = boutiqueGalleryItems
  .map((g) => {
    const gUrl = toCleanSeoImageUrl(g.image || g);
    const gTitle = g.title || "Azeem Fashion Boutique — Basera Shopping Mall Gulistan-e-Johar Karachi";
    return `<figure class="boutique-photo-card"><img src="${escHtml(
      gUrl
    )}" width="900" height="1125" loading="lazy" decoding="async" alt="${escHtml(gTitle)}" /></figure>`;
  })
  .join("");

indexHtml = indexHtml.replace(
  /<div class="boutique-photos-grid" id="boutique-photos-grid">[\s\S]*?<\/div>\s*(?=<!--\s*Compact Store Location)/i,
  `<div class="boutique-photos-grid" id="boutique-photos-grid">${prerenderedBoutiqueHtml}</div>\n\n          `
);

const homeNoscript = `<noscript id="af-seo-noscript-directory">
      <section aria-label="Azeem Fashion Complete Store Directory">
        <h2>Azeem Fashion — ${COLLECTIONS.length} Signature Collections (Basera Shopping Mall, Block 17 Gulistan-e-Johar, Karachi)</h2>
        <ul>
          ${COLLECTIONS.map(
            (c) =>
              `<li><a href="${escHtml(getCollectionCanonicalUrl(c.id))}">${escHtml(
                cleanColName(c.name)
              )} — ${escHtml(c.shortDesc)}</a></li>`
          ).join("\n          ")}
        </ul>
        <h2>All ${PRODUCTS.length} Stitched Luxury Designs</h2>
        <ul>
          ${PRODUCTS.map(
            (p) =>
              `<li><a href="${escHtml(getProductCanonicalUrl(p))}">${escHtml(
                p.title
              )} — Rs. ${Number(p.price).toLocaleString("en-PK")} (${escHtml(
                cleanColName(p.collectionName)
              )})</a></li>`
          ).join("\n          ")}
        </ul>
      </section>
    </noscript>`;

indexHtml = indexHtml.replace(/<noscript id="af-seo-noscript-directory">[\s\S]*?<\/noscript>\s*/gi, "");
indexHtml = indexHtml.replace(
  /<script\s+type="module"\s+src="\.\/js\/app\.js\?v=\d+"><\/script>/i,
  `${homeNoscript}\n    <script type="module" src="./js/app.js?v=110"></script>`
);

fs.writeFileSync(path.join(ROOT, "index.html"), indexHtml, "utf8");

// v108 — ACCURATE <lastmod>: only move a URL's lastmod when its page content really
// changed (Ghulam Ali "Fast indexing": fresh, trustworthy crawl signals; Google
// ignores lastmod values that change on every build). Hashes live in data/lastmod.json.
{
  const crypto = await import("node:crypto");
  const mapPath = path.join(ROOT, "data", "lastmod.json");
  let lm = {};
  try { lm = JSON.parse(fs.readFileSync(mapPath, "utf8")); } catch (_) { lm = {}; }
  const smPath = path.join(ROOT, "sitemap.xml");
  let sm = fs.readFileSync(smPath, "utf8");
  sm = sm.replace(/<loc>([^<]+)<\/loc>(\s*)<lastmod>[^<]*<\/lastmod>/g, (all, loc, ws) => {
    const rel = loc.replace(SITE_ORIGIN, "").replace(/^\/+/, "");
    const file = path.join(ROOT, rel, rel === "" || rel.endsWith("/") ? "index.html" : "");
    let html = "";
    try { html = fs.readFileSync(file, "utf8"); } catch (_) { return all; }
    const norm = html.replace(/\d{4}-\d{2}-\d{2}(T[0-9:.]+Z)?/g, "").replace(/\?v=\d+/g, "");
    const h = crypto.createHash("sha1").update(norm).digest("hex");
    if (!lm[loc] || lm[loc].hash !== h) lm[loc] = { hash: h, date: TODAY };
    return `<loc>${loc}</loc>${ws}<lastmod>${lm[loc].date}</lastmod>`;
  });
  fs.writeFileSync(smPath, sm, "utf8");
  fs.writeFileSync(mapPath, JSON.stringify(lm, null, 0), "utf8");
}

console.log(
  `✅ Generated SEO suite: robots.txt, sitemap.xml (${
    (fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8").match(/<loc>/g) || []).length
  } URLs, ${homeImageNodes.length} homepage images, ${totalIndexedProductImages} product+variant images), image-sitemap.xml, google-shopping-feed.xml (${
    PRODUCTS.length
  } PKR items), llms.txt, ${COLLECTIONS.length} /collections/* pages, and ${
    PRODUCTS.length
  } /products/* pages.`
);
