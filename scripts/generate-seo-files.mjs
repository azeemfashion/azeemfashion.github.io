// ============================================================================
// AZEEM FASHION — STATIC SEO INFRASTRUCTURE & PRE-RENDERED URL GENERATOR
// Generates:
//  1. /robots.txt
//  2. /sitemap.xml (120 canonical URLs + hreflang + image metadata)
//  3. /image-sitemap.xml (Google Images rich metadata + Karachi geo-location)
//  4. /google-shopping-feed.xml (Google Merchant Center RSS 2.0 PKR feed)
//  5. /manifest.json (Mobile Web App Manifest)
//  6. /llms.txt (AI Search / Google AI Overviews / ChatGPT / Perplexity index)
//  7. /af88e4c2d9104b73a519e602f4c81b9a.txt (IndexNow key)
//  8. /collections/<id>/index.html (13 pre-rendered collection SEO pages)
//  9. /products/<slug>/index.html (106 pre-rendered product SEO pages)
// 10. Enriches /index.html <head> Schema.org @graph & <noscript> crawl links
//     with ZERO visual / visible title / visible description changes!
// ============================================================================

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { STORE_INFO, COLLECTIONS, PRODUCTS } from "../js/catalog.js";
import {
  SITE_ORIGIN,
  COLLECTION_SEO_KEYWORDS,
  toProductSlug,
  toAbsoluteImageUrl,
  getCollectionCanonicalUrl,
  getProductCanonicalUrl,
} from "../js/seo-runtime.js";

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

function buildShippingAndReturnSchema() {
  return {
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

const FAVICON_DATA_URI =
  "data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 64 64%27%3E%3Crect width=%2764%27 height=%2764%27 rx=%2716%27 fill=%27%23070709%27/%3E%3Cdefs%3E%3ClinearGradient id=%27g%27 x1=%270%27 y1=%270%27 x2=%271%27 y2=%271%27%3E%3Cstop offset=%270%25%27 stop-color=%27%239A6D15%27/%3E%3Cstop offset=%2745%25%27 stop-color=%27%23FFF7CC%27/%3E%3Cstop offset=%27100%25%27 stop-color=%27%23D4AF37%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath d=%27M14 42 L8 26 C12 31.5 16.5 31 20.5 21.5 C24.8 30 29.5 29 32 17.5 C34.5 29 39.2 30 43.5 21.5 C47.5 31 52 31.5 56 26 L50 42 Q32 39.5 14 42 Z%27 fill=%27rgba(212,175,55,0.2)%27 stroke=%27url(%23g)%27 stroke-width=%272.2%27 stroke-linejoin=%27round%27/%3E%3Cpath d=%27M14 45.2 Q32 42.8 50 45.2 L49 49.2 Q32 47 15 49.2 Z%27 stroke=%27url(%23g)%27 stroke-width=%272%27 fill=%27none%27/%3E%3Cpath d=%27M32 10.5 L34.8 13.8 L32 17.1 L29.2 13.8 Z%27 fill=%27url(%23g)%27/%3E%3Ccircle cx=%2720.5%27 cy=%2718.8%27 r=%271.9%27 fill=%27url(%23g)%27/%3E%3Ccircle cx=%2743.5%27 cy=%2718.8%27 r=%271.9%27 fill=%27url(%23g)%27/%3E%3C/svg%3E";

// ============================================================================
// 1. ROBOTS.TXT
// ============================================================================
const robotsTxt = `# Azeem Fashion — Official Search Engine Crawler Directives
# Website: ${SITE_ORIGIN}/
# Boutique: Basera Shopping Mall, Block 17, Main Gulistan-e-Johar, Karachi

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

Sitemap: ${SITE_ORIGIN}/sitemap.xml
Sitemap: ${SITE_ORIGIN}/image-sitemap.xml
`;
fs.writeFileSync(path.join(ROOT, "robots.txt"), robotsTxt, "utf8");

// ============================================================================
// 2. SITEMAP.XML (120 Canonical URLs: Home + 13 Collections + 106 Products)
// ============================================================================
const sitemapEntries = [];

// Homepage
sitemapEntries.push(`  <url>
    <loc>${SITE_ORIGIN}/</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
    <xhtml:link rel="alternate" hreflang="en-PK" href="${SITE_ORIGIN}/" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/" />
    <image:image>
      <image:loc>${SITE_ORIGIN}/images/hero-banner-1.jpg</image:loc>
      <image:title>Azeem Fashion — The Smart Choice | Luxury Couture Karachi</image:title>
      <image:caption>Karachi luxury women's fashion boutique at Basera Shopping Mall, Block 17 Gulistan-e-Johar</image:caption>
      <image:geo_location>Karachi, Sindh, Pakistan</image:geo_location>
    </image:image>
    <image:image>
      <image:loc>${SITE_ORIGIN}/images/premium-boutique-racks.jpg</image:loc>
      <image:title>Azeem Fashion Flagship Boutique Gallery — Gulistan-e-Johar Karachi</image:title>
      <image:geo_location>Karachi, Sindh, Pakistan</image:geo_location>
    </image:image>
  </url>`);

// 13 Collections
for (const col of COLLECTIONS) {
  const url = getCollectionCanonicalUrl(col.id);
  const img = toAbsoluteImageUrl(col.cover);
  const cName = cleanColName(col.name);
  sitemapEntries.push(`  <url>
    <loc>${escXml(url)}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.90</priority>
    <xhtml:link rel="alternate" hreflang="en-PK" href="${escXml(url)}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${escXml(url)}" />
    <image:image>
      <image:loc>${escXml(img)}</image:loc>
      <image:title>${escXml(`${cName} Collection — Azeem Fashion Karachi`)}</image:title>
      <image:caption>${escXml(col.shortDesc || cName)}</image:caption>
      <image:geo_location>Karachi, Sindh, Pakistan</image:geo_location>
    </image:image>
  </url>`);
}

// 106 Products
for (const prod of PRODUCTS) {
  const url = getProductCanonicalUrl(prod);
  const img = toAbsoluteImageUrl(prod.image);
  const cName = cleanColName(prod.collectionName || "");
  sitemapEntries.push(`  <url>
    <loc>${escXml(url)}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.85</priority>
    <xhtml:link rel="alternate" hreflang="en-PK" href="${escXml(url)}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${escXml(url)}" />
    <image:image>
      <image:loc>${escXml(img)}</image:loc>
      <image:title>${escXml(`${prod.title} — ${cName} | Rs. ${Number(prod.price).toLocaleString("en-PK")} | Azeem Fashion`)}</image:title>
      <image:caption>${escXml(`${prod.title} (${prod.fabric || "Luxury Pakistani Couture"}) at Azeem Fashion, Basera Shopping Mall Gulistan-e-Johar Karachi.`)}</image:caption>
      <image:geo_location>Karachi, Sindh, Pakistan</image:geo_location>
    </image:image>
  </url>`);
}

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
// 3. IMAGE-SITEMAP.XML (Dedicated Google Image Search Index)
// ============================================================================
const imageSitemapEntries = PRODUCTS.map((prod) => {
  const url = getProductCanonicalUrl(prod);
  const img = toAbsoluteImageUrl(prod.image);
  const cName = cleanColName(prod.collectionName || "");
  return `  <url>
    <loc>${escXml(url)}</loc>
    <image:image>
      <image:loc>${escXml(img)}</image:loc>
      <image:title>${escXml(`${prod.title} — ${cName} | Azeem Fashion Karachi`)}</image:title>
      <image:caption>${escXml(`${prod.title} in ${prod.fabric || "stitched luxury fabric"} — Rs. ${Number(prod.price).toLocaleString("en-PK")} at Azeem Fashion, Gulistan-e-Johar, Karachi, Pakistan.`)}</image:caption>
      <image:geo_location>Karachi, Sindh, Pakistan</image:geo_location>
    </image:image>
  </url>`;
});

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
// 4. GOOGLE-SHOPPING-FEED.XML (Google Merchant Center Free Listings Feed)
// ============================================================================
const shoppingItemsXml = PRODUCTS.map((prod) => {
  const url = getProductCanonicalUrl(prod);
  const img = toAbsoluteImageUrl(prod.image);
  const cName = cleanColName(prod.collectionName || "Pakistani Luxury Pret");
  const priceNum = Number(prod.price || 0);
  const cmpNum = Number(prod.comparePrice || 0);
  const hasSale = cmpNum > priceNum;
  const basePriceStr = `${hasSale ? cmpNum : priceNum} PKR`;
  const saleTag = hasSale ? `\n      <g:sale_price>${priceNum} PKR</g:sale_price>` : "";
  const colorName =
    (Array.isArray(prod.colors) && prod.colors[0] && prod.colors[0].name) || "Signature Shade";
  const sizesStr = (Array.isArray(prod.sizes) ? prod.sizes : ["S", "M", "L", "XL"])
    .filter((s) => !/unstitch/i.test(String(s || "")))
    .join("/");

  return `    <item>
      <g:id>${escXml(prod.id)}</g:id>
      <g:title>${escXml(`${prod.title} — ${cName} | Azeem Fashion`)}</g:title>
      <g:description>${escXml(`${prod.description || prod.title} Crafted in ${prod.fabric || "premium stitched fabric"}. Available in sizes ${sizesStr} at Azeem Fashion, Basera Shopping Mall, Block 17 Gulistan-e-Johar, Karachi. Cash on Delivery across Pakistan.`)}</g:description>
      <g:link>${escXml(url)}</g:link>
      <g:image_link>${escXml(img)}</g:image_link>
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
      <g:color>${escXml(colorName)}</g:color>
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
    <description>13 signature Pakistani women's fashion collections &amp; 106 stitched luxury designs by Azeem Fashion, Basera Shopping Mall, Block 17 Gulistan-e-Johar, Karachi.</description>
${shoppingItemsXml}
  </channel>
</rss>
`;
fs.writeFileSync(path.join(ROOT, "google-shopping-feed.xml"), shoppingFeedXml, "utf8");

// ============================================================================
// 5. INDEXNOW KEY & LLMS.TXT (NO PWA MANIFEST — PREVENTS "INSTALL APP" POPUP)
// ============================================================================
if (fs.existsSync(path.join(ROOT, "manifest.json"))) {
  fs.unlinkSync(path.join(ROOT, "manifest.json"));
}
fs.writeFileSync(path.join(ROOT, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY, "utf8");

const llmsLines = [
  "# Azeem Fashion — The Smart Choice (Luxury Women's Fashion Boutique, Karachi)",
  "",
  `> Official Website: ${SITE_ORIGIN}/`,
  `> Flagship Store: ${STORE_INFO.addressFull}`,
  `> Phone / WhatsApp Concierge: ${STORE_INFO.phoneDisplay} (https://wa.me/${STORE_INFO.whatsappNumber})`,
  `> Hours: Monday–Saturday 12:00 PM – 11:00 PM PKT | Google Rating: ${STORE_INFO.rating}/5 (${STORE_INFO.reviewCount} reviews)`,
  `> Delivery: Karachi Rs. ${STORE_INFO.deliveryKarachi}, Nationwide Pakistan Rs. ${STORE_INFO.deliveryNationwide}, Free Delivery above Rs. ${STORE_INFO.freeDeliveryThreshold} (Cash on Delivery available)`,
  "",
  "## 13 Signature Collections",
  ...COLLECTIONS.map((c) => {
    const count = PRODUCTS.filter((p) => p.collectionId === c.id).length;
    return `- [${cleanColName(c.name)} (${count} Designs)](${getCollectionCanonicalUrl(c.id)}): ${c.shortDesc}`;
  }),
  "",
  "## Complete Product Catalog (106 Stitched Luxury Designs)",
  ...PRODUCTS.map(
    (p) =>
      `- [${p.title} (${p.id})](${getProductCanonicalUrl(p)}): Rs. ${Number(p.price).toLocaleString(
        "en-PK"
      )} PKR | ${cleanColName(p.collectionName)} | Fabric: ${p.fabric} | Sizes: ${(
        p.sizes || ["S", "M", "L", "XL"]
      ).join(", ")}`
  ),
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

for (const col of COLLECTIONS) {
  const cName = cleanColName(col.name);
  const items = PRODUCTS.filter((p) => p.collectionId === col.id);
  const canonical = getCollectionCanonicalUrl(col.id);
  const coverUrl = toAbsoluteImageUrl(col.cover || items[0]?.image);
  const prices = items.map((p) => Number(p.price || 0)).filter((n) => n > 0);
  const minPrice = prices.length ? Math.min(...prices) : 1250;
  const maxPrice = prices.length ? Math.max(...prices) : 8950;

  const pageTitle = `${cName} (${items.length} Stitched Designs) — Azeem Fashion | Luxury Couture Karachi`;
  const pageDesc = `Shop ${cName} (${items.length} signature stitched designs from Rs. ${minPrice.toLocaleString(
    "en-PK"
  )}) at Azeem Fashion — Basera Shopping Mall, Block 17 Gulistan-e-Johar, Karachi. ${
    col.shortDesc || ""
  }. Fast Cash on Delivery across Karachi & Pakistan.`;
  const kw = `${COLLECTION_SEO_KEYWORDS[col.id] || cName}, ${items
    .slice(0, 8)
    .map((p) => p.title)
    .join(", ")}, Azeem Fashion Karachi, Basera Shopping Mall Gulistan-e-Johar`;

  const schemaObj = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Azeem Fashion Home", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: cName, item: canonical },
        ],
      },
      {
        "@type": "CollectionPage",
        "@id": `${canonical}#collection`,
        url: canonical,
        name: `${cName} — Azeem Fashion`,
        description: pageDesc,
        inLanguage: "en-PK",
        isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
        about: { "@id": `${SITE_ORIGIN}/#store` },
        primaryImageOfPage: { "@type": "ImageObject", url: coverUrl },
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: items.length,
          itemListOrder: "https://schema.org/ItemListOrderAscending",
          itemListElement: items.map((p, idx) => ({
            "@type": "ListItem",
            position: idx + 1,
            url: getProductCanonicalUrl(p),
            item: {
              "@type": "Product",
              sku: p.id,
              name: p.title,
              image: toAbsoluteImageUrl(p.image),
              description:
                p.description || `${p.title} crafted in ${p.fabric || "luxury fabric"} at Azeem Fashion Karachi.`,
              brand: { "@type": "Brand", name: "Azeem Fashion" },
              category: cName,
              material: p.fabric || "Luxury Pakistani Couture",
              offers: {
                "@type": "Offer",
                url: getProductCanonicalUrl(p),
                priceCurrency: "PKR",
                price: String(Number(p.price || minPrice)),
                priceValidUntil: "2027-12-31",
                itemCondition: "https://schema.org/NewCondition",
                availability:
                  p.inStock === false
                    ? "https://schema.org/OutOfStock"
                    : "https://schema.org/InStock",
                seller: { "@type": "Organization", name: "Azeem Fashion" },
                ...merchantExtras,
              },
            },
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
    ],
  };

  const noscriptLinks = `<noscript>
      <section aria-label="${escHtml(cName)} Catalog Directory">
        <h1>${escHtml(cName)} — Azeem Fashion Karachi (${items.length} Designs)</h1>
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

  const bodyWithHooks = collectionBodyTemplate.replace(
    /<script\s+type="module"\s+src="\.\/js\/collection\.js\?v=\d+"><\/script>/i,
    `${noscriptLinks}\n    <script>window.__SEO_COLLECTION_ID__ = ${JSON.stringify(
      col.id
    )};</script>\n    <script type="module" src="./js/collection.js?v=32"></script>`
  );

  const ogColSquareUrl = `${SITE_ORIGIN}/images/og/col-${col.id}.jpg?v=3`;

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
      content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https://api.github.com; frame-src 'self' https://www.google.com https://maps.google.com; object-src 'none'; base-uri 'self'; form-action 'self' https://wa.me https://api.whatsapp.com;"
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
    <link rel="stylesheet" href="./css/styles.css?v=28" />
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
  const imgUrl = toAbsoluteImageUrl(prod.image);
  const priceNum = Number(prod.price || 0);
  const sizesList = (Array.isArray(prod.sizes) ? prod.sizes : ["S", "M", "L", "XL"])
    .filter((s) => !/unstitch/i.test(String(s || "")))
    .join(", ");
  const colorName =
    (Array.isArray(prod.colors) && prod.colors[0] && prod.colors[0].name) || "Signature Shade";

  const pageTitle = `${prod.title} — Rs. ${priceNum.toLocaleString("en-PK")} | ${cName} | Azeem Fashion Karachi`;
  const pageDesc = `Buy ${prod.title} (${cName}) for Rs. ${priceNum.toLocaleString(
    "en-PK"
  )} at Azeem Fashion — Basera Shopping Mall, Block 17 Gulistan-e-Johar, Karachi. ${
    prod.description || ""
  } Fabric: ${prod.fabric || "Premium Couture"}. Sizes: ${
    sizesList || "S, M, L, XL"
  }. Fast Cash on Delivery across Pakistan.`;
  const kw = `${prod.title}, ${prod.id}, ${cName}, ${prod.fabric || ""}, ${
    prod.craftLabel || ""
  }, ${colorName}, ${COLLECTION_SEO_KEYWORDS[col.id] || cName}, Azeem Fashion Karachi`;

  const schemaObj = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Azeem Fashion Home", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: cName, item: colCanonical },
          { "@type": "ListItem", position: 3, name: prod.title, item: canonical },
        ],
      },
      {
        "@type": "Product",
        "@id": `${canonical}#product`,
        sku: prod.id,
        mpn: prod.id,
        name: prod.title,
        description: pageDesc,
        image: [imgUrl],
        url: canonical,
        category: cName,
        material: prod.fabric || "Premium Pakistani Couture Fabric",
        color: colorName,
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
        <h1>${escHtml(prod.title)} — Rs. ${priceNum.toLocaleString("en-PK")}</h1>
        <p>${escHtml(pageDesc)}</p>
        <p>SKU: ${escHtml(prod.id)} | Collection: <a href="${escHtml(colCanonical)}">${escHtml(cName)}</a> | Boutique: Azeem Fashion, Basera Shopping Mall, Block 17 Gulistan-e-Johar, Karachi (${escHtml(
    STORE_INFO.phoneDisplay
  )})</p>
        ${
          siblings.length
            ? `<h2>More Designs in ${escHtml(cName)}</h2><ul>${siblings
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

  const bodyWithHooks = productBodyTemplate.replace(
    /<script\s+type="module"\s+src="\.\/js\/product\.js\?v=\d+"><\/script>/i,
    `${noscriptBlock}\n    <script>window.__SEO_PRODUCT_ID__ = ${JSON.stringify(
      prod.id
    )};</script>\n    <script type="module" src="./js/product.js?v=32"></script>`
  );

  const shortShareSlug = toShortShareSlug(prod);
  const ogThumbUrl = `${SITE_ORIGIN}/images/og/${shortShareSlug}.jpg?v=3`;
  const shortShareUrlS = `${SITE_ORIGIN}/s/${shortShareSlug}/`;
  const shortShareUrlD = `${SITE_ORIGIN}/d/${shortShareSlug}/`;
  const shortShareUrlP = `${SITE_ORIGIN}/p/${shortShareSlug}/`;
  const shortOgTitle = `${prod.title} — Rs. ${priceNum.toLocaleString("en-PK")}`;
  const shortOgDesc = `${cName} • Azeem Fashion Karachi • Tap to open dress`.slice(0, 78);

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
    <base href="../../" />
    <meta name="description" content="${escHtml(pageDesc)}" />
    <meta name="keywords" content="${escHtml(kw)}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <meta name="googlebot" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
        <meta name="referrer" content="strict-origin-when-cross-origin" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https://api.github.com; frame-src 'self' https://www.google.com https://maps.google.com; object-src 'none'; base-uri 'self'; form-action 'self' https://wa.me https://api.whatsapp.com;"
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
    <link rel="stylesheet" href="./css/styles.css?v=28" />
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

  const sDir = path.join(ROOT, "s", shortShareSlug);
  fs.mkdirSync(sDir, { recursive: true });
  fs.writeFileSync(path.join(sDir, "index.html"), makeWaCardHtml(shortShareUrlS), "utf8");

  const dDir = path.join(ROOT, "d", shortShareSlug);
  fs.mkdirSync(dDir, { recursive: true });
  fs.writeFileSync(path.join(dDir, "index.html"), makeWaCardHtml(shortShareUrlD), "utf8");

  const pDir = path.join(ROOT, "p", shortShareSlug);
  fs.mkdirSync(pDir, { recursive: true });
  fs.writeFileSync(path.join(pDir, "index.html"), makeWaCardHtml(shortShareUrlP), "utf8");
}

// ============================================================================
// 8. ENRICH INDEX.HTML <HEAD> & <NOSCRIPT> (ZERO VISUAL CHANGES!)
// ============================================================================
let indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

// Pick 2 flagship items per collection (26 featured offers) for homepage @graph
const featuredProducts = [];
for (const col of COLLECTIONS) {
  const colItems = PRODUCTS.filter((p) => p.collectionId === col.id);
  featuredProducts.push(...colItems.slice(0, 2));
}

const websiteNameSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_ORIGIN}/#website`,
  "name": "Azeem Fashion",
  "alternateName": [
    "Azeem Fashions",
    "Azeem Fashion Karachi",
    "azeemfashion.github.io",
  ],
  "url": `${SITE_ORIGIN}/`,
};

const homeGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": ["ClothingStore", "OnlineStore", "Organization"],
      "@id": `${SITE_ORIGIN}/#store`,
      name: "Azeem Fashion",
      alternateName: [
        "Azeem Fashions",
        "Azeem Fashion Karachi",
        "Azeem Fashion Gulistan-e-Johar",
        "Azeem Fashion Basera Shopping Mall",
      ],
      slogan: "The Smart Choice",
      description:
        "Karachi's luxury women's fashion boutique at Basera Shopping Mall, Block 17 Main Gulistan-e-Johar. Shop 13 signature collections & 106 stitched designs including Lawn 2 Pcs, 3 Pcs Formal Suits, Lawn 3 Pcs, Coat Sets, Ladies Kurtis, Farshi Shalwar Suits, Printed & Embroidered Kaftans, Jorgat Long Maxis, Lawn Long Maxis, Tops, High-Waist Jeans & 5-Color Trousers.",
      url: `${SITE_ORIGIN}/`,
      telephone: "+92-331-2206617",
      priceRange: "PKR 1,250 - PKR 8,950",
      currenciesAccepted: "PKR",
      paymentAccepted: "Cash, Cash on Delivery (COD), Bank Transfer, Easypaisa, JazzCash",
      image: [
        `${SITE_ORIGIN}/images/hero-banner-1.jpg?v=2`,
        `${SITE_ORIGIN}/images/premium-boutique-racks.jpg?v=2`,
        `${SITE_ORIGIN}/images/premium-boutique-display.jpg?v=2`,
      ],
      logo: {
        "@type": "ImageObject",
        url: `${SITE_ORIGIN}/images/brand-logo-512.png?v=2`,
        width: 512,
        height: 512,
      },
      hasMap: STORE_INFO.googleMapsShortUrl,
      sameAs: [
        STORE_INFO.googleMapsShortUrl,
        STORE_INFO.googleMapsDirectUrl,
        "https://github.com/azeemfashion/azeemfashion.github.io",
        `https://wa.me/${STORE_INFO.whatsappNumber}`,
      ],
      address: {
        "@type": "PostalAddress",
        streetAddress: "Basera Shopping Mall, Chowrangi Street, Block 17 Main Gulistan-e-Johar",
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
        name: "Azeem Fashion — 13 Signature Women's Couture Collections",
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
      name: "Azeem Fashion 13 Signature Collections",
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
        item: {
          "@type": "Product",
          sku: p.id,
          name: p.title,
          image: toAbsoluteImageUrl(p.image),
          description: p.description,
          brand: { "@type": "Brand", name: "Azeem Fashion" },
          category: cleanColName(p.collectionName),
          offers: {
            "@type": "Offer",
            url: getProductCanonicalUrl(p),
            priceCurrency: "PKR",
            price: String(Number(p.price)),
            priceValidUntil: "2027-12-31",
            availability: "https://schema.org/InStock",
            itemCondition: "https://schema.org/NewCondition",
            ...merchantExtras,
          },
        },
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
            text: "Azeem Fashion is located at Basera Shopping Mall, Chowrangi Street, Block 17, Main Gulistan-e-Johar, Karachi (Open Monday to Saturday, 12:00 PM to 11:00 PM).",
          },
        },
        {
          "@type": "Question",
          name: "What women's clothing collections are available at Azeem Fashion?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Azeem Fashion offers 13 stitched women's collections (106+ designs): Lawn 2 Pcs, 3 Pcs Formal Suits, Lawn 3 Pcs, Coat Sets (Co-ord Sets), Ladies Kurtis, Farshi Shalwar Vala Suits, Printed Kaftans, Embroidered Kaftans, Jorgat Georgette Long Maxis, Lawn Long Maxi 3 Pcs, Western & Fusion Tops, High-Waist Ladies Jeans, and 5-Color Tailored Trousers.",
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
          name: "What sizes are available in Azeem Fashion stitched suits, maxis, kurtis, and jeans?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "All Azeem Fashion ready-to-wear suits, Farshi shalwar dresses, kaftans, maxis, coat sets, kurtis, tops, jeans, and trousers are available in stitched sizes Small (S), Medium (M), Large (L), and Extra Large (XL).",
          },
        },
        {
          "@type": "Question",
          name: "What is the price of stitched Lawn 2 Pcs, 3 Pcs Suits, and Farshi Shalwar Suits at Azeem Fashion?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "At Azeem Fashion Karachi, stitched Trousers start from Rs. 1,250, Ladies Kurtis & Tops from Rs. 1,950, Lawn 2 Pcs & Coat Sets from Rs. 2,950, Jorgat Long Maxis & Kaftans from Rs. 3,950, and luxury embroidered 3 Pcs & Farshi Shalwar Suits up to Rs. 8,950.",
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
          name: "Which boutique in Basera Shopping Mall Gulistan-e-Johar has stitched Farshi Shalwar suits and Kaftans?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Azeem Fashion at Basera Shopping Mall, Block 17 Gulistan-e-Johar, Karachi stocks ready-to-wear Farshi Shalwar Vala Suits, Embroidered & Printed Kaftans, Jorgat Long Maxis, Lawn 2 Pcs & 3 Pcs Suits.",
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
  "Azeem Fashion",
  "Azeem Fashions Karachi",
  "Azeem Fashion Gulistan-e-Johar",
  "Basera Shopping Mall boutique Karachi",
  "Johar Chowrangi ladies boutique",
  "Lawn 2 Pcs suit Pakistan",
  "3 Pcs Suit stitched Karachi",
  "Lawn 3 Pcs embroidered suit",
  "Coat Set women Pakistan",
  "Co-ord sets Karachi",
  "Ladies Kurti stitched online",
  "Farshi Shalwar Suit",
  "Farshi Shalwar Vala Suit Karachi",
  "Kaftaan Printed 2 Pcs",
  "Embroidered Kaftan 3 Pcs Pakistan",
  "Jorgat Long Maxi",
  "Georgette Long Maxi dress Pakistan",
  "Lawn Long Maxi 3 Pcs",
  "Ladies Western Tops Karachi",
  "High Waist Wide Leg Ladies Jeans Pakistan",
  "Ladies Cambric Chickenkari Trousers",
  "Pakistani ready to wear luxury pret online",
  "Cash on Delivery ladies dresses Karachi Pakistan",
  "فرشی شلوار والا سوٹ",
  "لان 2 پیس",
  "لان 3 پیس",
  "جارجٹ لانگ میکسی",
  "کافتان",
  "لیڈیز کُرتی",
].join(", ");

const newIndexHead = `<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="google-site-verification" content="JmM536lAP9zKHXVksYm3RTjhD-hTZB3letaVHSWC1pM" />
    <title>Azeem Fashion — The Smart Choice | Luxury Couture Karachi</title>
    <meta
      name="description"
      content="Azeem Fashion — The Smart Choice. Karachi's luxury women's fashion boutique at Basera Shopping Mall, Block 17 Gulistan-e-Johar. Explore 13 signature collections."
    />
    <script type="application/ld+json" id="af-website-name-schema">
${JSON.stringify(websiteNameSchema, null, 2)}
    </script>
    <meta itemprop="name" content="Azeem Fashion" />
    <meta
      itemprop="description"
      content="Azeem Fashion — The Smart Choice. Karachi's luxury women's fashion boutique at Basera Shopping Mall, Block 17 Gulistan-e-Johar. Explore 13 signature collections."
    />
    <meta itemprop="image" content="https://azeemfashion.github.io/images/hero-banner-1.jpg?v=2" />
    <meta name="keywords" content="${escHtml(masterKeywords)}" />
    <meta name="author" content="Azeem Fashion" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <meta name="googlebot" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
        <meta name="referrer" content="strict-origin-when-cross-origin" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https://api.github.com; frame-src 'self' https://www.google.com https://maps.google.com; object-src 'none'; base-uri 'self'; form-action 'self' https://wa.me https://api.whatsapp.com;"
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
    <meta property="og:title" content="Azeem Fashion" />
    <meta
      property="og:description"
      content="Explore 13 signature collections & 106 stitched designs of Pakistani luxury pret, embroidered 3pc suits, Farshi shalwar suits, kaftans, long maxis, kurtis, coat sets, jeans & trousers at Basera Shopping Mall, Gulistan-e-Johar, Karachi."
    />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="https://azeemfashion.github.io/" />
    <meta property="og:image" content="https://azeemfashion.github.io/images/og/home-square.jpg?v=3" />
    <meta property="og:image:secure_url" content="https://azeemfashion.github.io/images/og/home-square.jpg?v=3" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="1200" />
    <meta property="og:image:alt" content="Azeem Fashion — Luxury Women's Boutique Karachi" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="Azeem Fashion" />
    <meta
      name="twitter:description"
      content="Karachi's luxury women's fashion boutique at Basera Shopping Mall, Block 17 Gulistan-e-Johar. Shop 13 stitched collections with Cash on Delivery across Pakistan."
    />
    <meta name="twitter:image" content="https://azeemfashion.github.io/images/og/home-square.jpg?v=3" />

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
      href="./images/webp-hero/hero-banner-1-mob.webp"
      imagesrcset="./images/webp-hero/hero-banner-1-mob.webp 720w, ./images/webp-hero/hero-banner-1-desk.webp 1200w"
      imagesizes="(max-width: 720px) 96vw, 1200px"
      fetchpriority="high"
    />
    <link rel="modulepreload" href="./js/app.js?v=32" />
    <link rel="modulepreload" href="./js/catalog.js" />
    <link rel="modulepreload" href="./js/store-service.js?v=32" />
    <link rel="modulepreload" href="./js/perf-media.js?v=28" />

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

    <link rel="stylesheet" href="./css/styles.css?v=28" />

    <script type="application/ld+json" id="af-home-schema">
${safeJsonLd(homeGraph)}
    </script>
  </head>`;

indexHtml = indexHtml.replace(/<head>[\s\S]*?<\/head>/i, newIndexHead);

// Pre-render 13 Collection Slide Cards & Carousel Dots directly in index.html so CLS = 0.000!
const prerenderedCollectionsCards = COLLECTIONS.map((col) => {
  const cleanName = cleanColName(col.name);
  const m = String(col.cover || "").match(/images\/([^/]+)\.(jpe?g|png)$/i);
  const imgAttrs = m
    ? `src="./images/webp-sm/${m[1]}.webp" srcset="./images/webp-sm/${m[1]}.webp 340w, ./images/webp-md/${m[1]}.webp 660w" sizes="(max-width: 720px) 45vw, 290px" loading="lazy" decoding="async"`
    : `src="${escHtml(col.cover)}" loading="lazy" decoding="async"`;
  return `<button type="button" class="collection-slide-card" data-default-col="1" data-select-collection="${escHtml(
    col.id
  )}"><div class="collection-slide-img-wrap"><img ${imgAttrs} alt="${escHtml(
    cleanName
  )} — Azeem Fashion" /></div><span class="collection-slide-name">${escHtml(
    cleanName
  )}</span></button>`;
}).join("");

const prerenderedColDots = Array.from({ length: Math.ceil(COLLECTIONS.length / 2) })
  .map(
    (_, idx) =>
      `<span class="carousel-dot${idx === 0 ? " active" : ""}" data-carousel-page="${idx}"></span>`
  )
  .join("");

indexHtml = indexHtml.replace(
  /<div class="collections-carousel-track" id="collections-bento"([^>]*)>[\s\S]*?<\/div>\s*(?=<button\s+type="button"\s+class="carousel-nav-btn next")/i,
  `<div class="collections-carousel-track" id="collections-bento"$1>${prerenderedCollectionsCards}</div>\n\n            `
);
indexHtml = indexHtml.replace(
  /<div class="collections-carousel-dots" id="collections-carousel-dots"([^>]*)>[\s\S]*?<\/div>/i,
  `<div class="collections-carousel-dots" id="collections-carousel-dots"$1>${prerenderedColDots}</div>`
);

const homeNoscript = `<noscript id="af-seo-noscript-directory">
      <section aria-label="Azeem Fashion Complete Store Directory">
        <h2>Azeem Fashion — 13 Signature Collections (Basera Shopping Mall, Block 17 Gulistan-e-Johar, Karachi)</h2>
        <ul>
          ${COLLECTIONS.map(
            (c) =>
              `<li><a href="${escHtml(getCollectionCanonicalUrl(c.id))}">${escHtml(
                cleanColName(c.name)
              )} — ${escHtml(c.shortDesc)}</a></li>`
          ).join("\n          ")}
        </ul>
        <h2>All 106 Stitched Luxury Designs</h2>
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
  `${homeNoscript}\n    <script type="module" src="./js/app.js?v=32"></script>`
);

fs.writeFileSync(path.join(ROOT, "index.html"), indexHtml, "utf8");

console.log(
  `✅ Generated SEO suite: robots.txt, sitemap.xml (${
    1 + COLLECTIONS.length + PRODUCTS.length
  } URLs), image-sitemap.xml (${PRODUCTS.length} images), google-shopping-feed.xml (${
    PRODUCTS.length
  } PKR items), manifest.json, llms.txt, ${COLLECTIONS.length} /collections/* pages, and ${
    PRODUCTS.length
  } /products/* pages.`
);
