// ============================================================================
// AZEEM FASHION — INVISIBLE TECHNICAL SEO & SCHEMA.ORG RUNTIME (js/seo-runtime.js)
// Updates <head> canonical, meta keywords/description, Open Graph, Twitter Cards,
// and Google Merchant JSON-LD Structured Data WITHOUT touching visible UI/DOM.
// ============================================================================

import {
  SEO_KEYWORDS,
  keywordsFor,
  collectionSeoTitle,
  collectionSeoDescription,
  productSeoTitle,
  productSeoDescription,
  getCollectionFaq,
  shortKeywordsFor,
} from "./seo-keywords.js?v=100";

export const SITE_ORIGIN = "https://azeemfashion.github.io";

export const COLLECTION_SEO_KEYWORDS = Object.fromEntries(
  Object.keys(SEO_KEYWORDS).map((id) => [id, keywordsFor(id)])
);

export function toCleanSeoImageUrl(imgPath) {
  if (!imgPath) return `${SITE_ORIGIN}/images/hero-banner-1.jpg`;
  const noQuery = String(imgPath).split("#")[0].split("?")[0];
  if (/^https?:\/\//i.test(noQuery)) return noQuery;
  const clean = noQuery.replace(/^\.?\//, "");
  return `${SITE_ORIGIN}/${clean}`;
}

export function toProductSlug(prod) {
  if (!prod || !prod.id) return "product";
  const raw = `${prod.id}-${prod.title || "design"}`
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return raw || String(prod.id).toLowerCase();
}

export function toAbsoluteImageUrl(imgPath) {
  if (!imgPath) return `${SITE_ORIGIN}/images/premium-boutique-racks.jpg`;
  if (/^https?:\/\//i.test(imgPath)) return imgPath;
  const clean = String(imgPath).replace(/^\.?\//, "");
  return `${SITE_ORIGIN}/${clean}`;
}

export function getCollectionCanonicalUrl(colId) {
  return `${SITE_ORIGIN}/collections/${encodeURIComponent(colId || "lawn-2pcs")}/`;
}

export function getProductCanonicalUrl(prod) {
  return `${SITE_ORIGIN}/products/${encodeURIComponent(toProductSlug(prod))}/`;
}

function upsertMeta(attrName, attrValue, content) {
  if (!content) return;
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute("content", String(content));
}

function upsertLink(rel, href, extraAttrs = {}) {
  if (!href) return;
  const selector = extraAttrs.hreflang
    ? `link[rel="${rel}"][hreflang="${extraAttrs.hreflang}"]`
    : `link[rel="${rel}"]:not([hreflang])`;
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    Object.entries(extraAttrs).forEach(([k, v]) => el.setAttribute(k, v));
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

function upsertJsonLd(id, graphObj) {
  let script = document.getElementById(id);
  if (!script) {
    script = document.createElement("script");
    script.type = "application/ld+json";
    script.id = id;
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(graphObj);
}

function buildShippingAndReturnSchema(storeInfo) {
  const karachiFee = Number(storeInfo?.deliveryKarachi || 250);
  return {
    shippingDetails: {
      "@type": "OfferShippingDetails",
      shippingRate: {
        "@type": "MonetaryAmount",
        value: String(karachiFee),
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

function toShortShareSlugRuntime(prod) {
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

export function updateCollectionSeoHead(activeCol, items = [], storeInfo = {}) {
  if (!activeCol || typeof document === "undefined") return;
  const cleanName = String(activeCol.name || "").replace(/\s*\(All Colors\)/i, "");
  const canonical = getCollectionCanonicalUrl(activeCol.id);
  const ogSquareUrl = `${SITE_ORIGIN}/images/og/col-${encodeURIComponent(activeCol.id)}.jpg?v=3`;
  const coverUrl = toAbsoluteImageUrl(activeCol.cover || items[0]?.image);
  const prices = items.map((p) => Number(p.price || 0)).filter((n) => n > 0);
  const minPrice = prices.length ? Math.min(...prices) : 799;
  const maxPrice = prices.length ? Math.max(...prices) : 8950;

  const desc = collectionSeoDescription(
    activeCol.id,
    { count: items.length, minPrice },
    cleanName
  );
  const seoTitle = collectionSeoTitle(activeCol.id, cleanName);
  const faqPairs = getCollectionFaq(activeCol.id, { count: items.length, minPrice, maxPrice });

  const keywords = keywordsFor(activeCol.id, [cleanName]);

  upsertLink("canonical", canonical);
  upsertLink("alternate", canonical, { hreflang: "en-PK" });
  upsertLink("alternate", canonical, { hreflang: "x-default" });

  upsertMeta("name", "description", desc);
  upsertMeta("name", "keywords", keywords);
  upsertMeta("name", "robots", "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1");

  upsertMeta("property", "og:type", "website");
  upsertMeta("property", "og:site_name", "Azeem Fashion");
  upsertMeta("property", "og:locale", "en_PK");
  upsertMeta("property", "og:title", seoTitle);
  upsertMeta("property", "og:description", desc);
  upsertMeta("property", "og:url", canonical);
  upsertMeta("property", "og:image", ogSquareUrl);
  upsertMeta("property", "og:image:secure_url", ogSquareUrl);
  upsertMeta("property", "og:image:type", "image/jpeg");
  upsertMeta("property", "og:image:width", "1200");
  upsertMeta("property", "og:image:height", "1200");
  upsertMeta("property", "og:image:alt", `${cleanName} — Azeem Fashion Luxury Couture Karachi`);

  upsertMeta("name", "twitter:card", "summary_large_image");
  upsertMeta("name", "twitter:title", seoTitle);
  upsertMeta("name", "twitter:description", desc);
  upsertMeta("name", "twitter:image", ogSquareUrl);

  const merchantExtras = buildShippingAndReturnSchema(storeInfo);

  upsertJsonLd("af-dynamic-schema", {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Azeem Fashion",
            item: `${SITE_ORIGIN}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: cleanName,
            item: canonical,
          },
        ],
      },
      {
        "@type": "CollectionPage",
        "@id": `${canonical}#collection`,
        url: canonical,
        keywords: keywords,
        name: `${cleanName} — Azeem Fashion`,
        description: desc,
        inLanguage: "en-PK",
        isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
        about: { "@id": `${SITE_ORIGIN}/#store` },
        primaryImageOfPage: {
          "@type": "ImageObject",
          url: coverUrl,
        },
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
              "@id": `${getProductCanonicalUrl(p)}#product`,
              url: getProductCanonicalUrl(p),
              mpn: p.id,
              ...(Array.isArray(p.colors) && p.colors[0] && p.colors[0].name
                ? { color: p.colors[0].name }
                : {}),
              size: (Array.isArray(p.sizes) ? p.sizes : ["S", "M", "L", "XL"]).filter(
                (x) => !/unstitch/i.test(String(x || ""))
              ),
              audience: { "@type": "PeopleAudience", suggestedGender: "female" },
              keywords: shortKeywordsFor(p.collectionId).join(", "),
              sku: p.id,
              name: p.title,
              image: toAbsoluteImageUrl(p.image),
              description:
                p.description ||
                `${p.title} crafted in ${p.fabric || "premium fabric"} by Azeem Fashion Karachi.`,
              brand: { "@type": "Brand", name: "Azeem Fashion" },
              category: cleanName,
              material: p.fabric || "Luxury Pakistani Couture Fabric",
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
      ...(faqPairs.length
        ? [
            {
              "@type": "FAQPage",
              "@id": `${canonical}#faq`,
              mainEntity: faqPairs.map(([q, a]) => ({
                "@type": "Question",
                name: q,
                acceptedAnswer: { "@type": "Answer", text: a },
              })),
            },
          ]
        : []),
    ],
  });
}

export function updateProductSeoHead(prod, col = null, storeInfo = {}) {
  if (!prod || typeof document === "undefined") return;
  const colId = prod.collectionId || col?.id || "lawn-2pcs";
  const colName = String(col?.name || prod.collectionName || "Luxury Collection").replace(
    /\s*\(All Colors\)/i,
    ""
  );
  const canonical = getProductCanonicalUrl(prod);
  const colCanonical = getCollectionCanonicalUrl(colId);
  const imgUrl = toAbsoluteImageUrl(prod.image);
  const priceNum = Number(prod.price || 0);
  const sizesList = (Array.isArray(prod.sizes) ? prod.sizes : ["S", "M", "L", "XL"])
    .filter((s) => !/unstitch/i.test(String(s || "")))
    .join(", ");
  const colorName =
    (Array.isArray(prod.colors) && prod.colors[0] && prod.colors[0].name) || "Signature Shade";

  const desc = `${productSeoDescription(prod)} ${prod.description || ""}`.trim();
  const seoTitle = productSeoTitle(prod);

  const keywords = keywordsFor(colId, [prod.title, prod.id, colName, colorName, prod.fabric || ""]);

  upsertLink("canonical", canonical);
  upsertLink("alternate", canonical, { hreflang: "en-PK" });
  upsertLink("alternate", canonical, { hreflang: "x-default" });

  upsertMeta("name", "description", desc);
  upsertMeta("name", "keywords", keywords);
  upsertMeta("name", "robots", "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1");

  const ogProdSquareUrl = prod.id
    ? `${SITE_ORIGIN}/images/og/${toShortShareSlugRuntime(prod)}.jpg?v=3`
    : imgUrl;

  upsertMeta("property", "og:type", "product");
  upsertMeta("property", "og:site_name", "Azeem Fashion");
  upsertMeta("property", "og:locale", "en_PK");
  upsertMeta("property", "og:title", seoTitle);
  upsertMeta("property", "og:description", desc);
  upsertMeta("property", "og:url", canonical);
  upsertMeta("property", "og:image", ogProdSquareUrl);
  upsertMeta("property", "og:image:secure_url", ogProdSquareUrl);
  upsertMeta("property", "og:image:type", "image/jpeg");
  upsertMeta("property", "og:image:width", "1200");
  upsertMeta("property", "og:image:height", "1200");
  upsertMeta("property", "og:image:alt", `${prod.title} — ${colName} at Azeem Fashion Karachi`);
  upsertMeta("property", "product:price:amount", String(priceNum));
  upsertMeta("property", "product:price:currency", "PKR");
  upsertMeta("property", "product:availability", prod.inStock === false ? "out of stock" : "in stock");

  upsertMeta("name", "twitter:card", "summary_large_image");
  upsertMeta("name", "twitter:title", seoTitle);
  upsertMeta("name", "twitter:description", desc);
  upsertMeta("name", "twitter:image", ogProdSquareUrl);

  const merchantExtras = buildShippingAndReturnSchema(storeInfo);

  upsertJsonLd("af-dynamic-schema", {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Azeem Fashion",
            item: `${SITE_ORIGIN}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: colName,
            item: colCanonical,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: prod.title,
            item: canonical,
          },
        ],
      },
      {
        "@type": "Product",
        "@id": `${canonical}#product`,
        keywords: shortKeywordsFor(colId).join(", "),
        sku: prod.id,
        mpn: prod.id,
        name: prod.title,
        description: desc,
        image: [imgUrl],
        url: canonical,
        category: colName,
        material: prod.fabric || "Premium Pakistani Couture Fabric",
        color: colorName,
        size: sizesList ? sizesList.split(", ") : ["S", "M", "L", "XL"],
        audience: {
          "@type": "PeopleAudience",
          suggestedGender: "female",
        },
        brand: {
          "@type": "Brand",
          name: "Azeem Fashion",
          slogan: "The Smart Choice",
        },
        aggregateRating: {
          "@type": "AggregateRating",
          ratingValue: String(storeInfo?.rating || 4.6),
          reviewCount: String(storeInfo?.reviewCount || 10),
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
  });
}
