// ============================================================================
// AZEEM FASHION — DEDICATED COLLECTION PAGE CONTROLLER (collection.html)
// Displays ALL products in the selected collection + Live Seller Sync
// ============================================================================

import {
  STORE_INFO as DEFAULT_STORE_INFO,
  COLLECTIONS as DEFAULT_COLLECTIONS,
  PRODUCTS as DEFAULT_PRODUCTS,
  DEFAULT_THEME,
} from "./catalog.js?v=107";

import {
  loadStoreState,
  subscribeToLiveUpdates,
  applyThemeToDocument,
  buildMultiItemWhatsAppBuyUrl,
} from "./store-service.js?v=107";
import { responsiveImgAttrs } from "./perf-media.js?v=107";

import { updateCollectionSeoHead } from "./seo-runtime.js?v=107";
import { collectionSeoTitle, renderCollectionSeoGuideHtml, getColSeo, collectionIntroText } from "./seo-keywords.js?v=107";
import { scheduleStorefrontVisitorTracking } from "./visitor-analytics.js?v=63";
import { initFacebookPixel, fbTrackCheckout } from "./fb-pixel.js?v=107";
// v106: keyword-rich image alt (product title + collection type), no stuffing
const cardAlt = (p) => {
  const c = String((p && p.collectionName) || "").replace(/\s*\(All Colors\)/i, "").trim();
  const t = String((p && p.title) || "");
  return c && !t.toLowerCase().includes(c.toLowerCase()) ? `${t} – ${c} | Azeem Fashion` : `${t} | Azeem Fashion`;
};


scheduleStorefrontVisitorTracking("collection");

let STORE_INFO = { ...DEFAULT_STORE_INFO };
let COLLECTIONS = [...DEFAULT_COLLECTIONS];
let PRODUCTS = [...DEFAULT_PRODUCTS];
let ACTIVE_THEME = { ...DEFAULT_THEME };

const state = {
  collectionId: "lawn-2pcs",
  cart: JSON.parse(localStorage.getItem("af_cart_v2") || "[]"),
};

function formatPKR(n) {
  const v = String(Math.round(Number(n || 0)));
  return `Rs. ${v.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

function saveCart() {
  localStorage.setItem("af_cart_v2", JSON.stringify(state.cart));
  updateCartUI();
}

function parseCollectionIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const pathMatch = window.location.pathname.match(/\/collections\/([^/]+)\/?$/i);
  const raw =
    params.get("id") ||
    params.get("collection") ||
    (pathMatch && decodeURIComponent(pathMatch[1])) ||
    window.__SEO_COLLECTION_ID__ ||
    "";
  const match = COLLECTIONS.find((c) => c.id === raw);
  state.collectionId = match ? match.id : (COLLECTIONS[0] && COLLECTIONS[0].id) || "lawn-2pcs";
}

function setActiveCollection(colId, pushHistory = true) {
  if (!COLLECTIONS.some((c) => c.id === colId)) return;
  state.collectionId = colId;
  if (pushHistory) {
    const isCleanSeoPath = /\/collections\/[^/]+\/?$/i.test(window.location.pathname);
    const url = isCleanSeoPath
      ? new URL(`./collections/${encodeURIComponent(colId)}/`, document.baseURI).pathname
      : `${window.location.pathname}?id=${encodeURIComponent(colId)}`;
    window.history.pushState({ id: colId }, "", url);
  }
  renderCollectionPage();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderCollectionPage() {
  applyThemeToDocument(ACTIVE_THEME, document);

  const activeCol =
    COLLECTIONS.find((c) => c.id === state.collectionId) || COLLECTIONS[0];
  if (!activeCol) return;

  const cleanName = String(activeCol.name || "").replace(/\s*\(All Colors\)/i, "");
  const items = PRODUCTS.filter(
    (p) =>
      p.collectionId === activeCol.id ||
      (Array.isArray(p.alsoInCollections) && p.alsoInCollections.includes(activeCol.id))
  );

  document.title = collectionSeoTitle(activeCol.id, cleanName);
  updateCollectionSeoHead(activeCol, items, STORE_INFO);
  const guideEl = document.getElementById("col-seo-guide");
  if (guideEl) {
    const pr = items.map((p) => Number(p.price || 0)).filter((n) => n > 0);
    guideEl.innerHTML = renderCollectionSeoGuideHtml(activeCol.id, {
      count: items.length,
      minPrice: pr.length ? Math.min(...pr) : 0,
      maxPrice: pr.length ? Math.max(...pr) : 0,
    });
  }

  const backBtn = document.getElementById("col-back-btn");
  if (backBtn) {
    backBtn.href = `./#sec-${encodeURIComponent(activeCol.id)}`;
  }

  const titleEl = document.getElementById("col-page-title");
  if (titleEl) titleEl.textContent = (getColSeo(activeCol.id) || {}).h1 || cleanName;

  const introEl = document.getElementById("col-page-intro");
  if (introEl) {
    const prI = items.map((x) => Number(x.price || 0)).filter((n) => n > 0);
    introEl.textContent = collectionIntroText(activeCol.id, {
      count: items.length,
      minPrice: prI.length ? Math.min(...prI) : 0,
    });
  }

  const countEl = document.getElementById("col-page-count");
  if (countEl) {
    countEl.textContent = `${items.length} Signature ${
      items.length === 1 ? "Design" : "Designs"
    }`;
  }

  // Render Quick Horizontal Collection Switcher Pills
  const pillsEl = document.getElementById("col-switcher-pills");
  if (pillsEl) {
    pillsEl.innerHTML = COLLECTIONS.map((col) => {
      const label = String(col.name || "").replace(/\s*\(All Colors\)/i, "");
      const active = col.id === activeCol.id;
      return `
        <a
          href="./collection.html?id=${encodeURIComponent(col.id)}"
          class="col-switch-pill ${active ? "active" : ""}"
          data-col-switch="${col.id}"
        >
          ${label}
        </a>
      `;
    }).join("");

    pillsEl.querySelectorAll("[data-col-switch]").forEach((link) => {
      link.addEventListener("click", (e) => {
        e.preventDefault();
        setActiveCollection(link.getAttribute("data-col-switch"), true);
      });
    });

    const activePill = pillsEl.querySelector(".col-switch-pill.active");
    activePill?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }

  // Render ALL products belonging to this collection!
  // On mobile: clean 2-per-row pairs; if total is odd, final item spans full width cleanly.
  const gridEl = document.getElementById("col-products-grid");
  if (gridEl) {
    const oddTailIdx = items.length > 2 && items.length % 2 === 1 ? items.length - 1 : -1;
    gridEl.innerHTML = items
      .map((p, idx) => {
        const inStock = p.inStock !== false;
        const isSpotlight = idx === oddTailIdx;
        const hasDiscount =
          ACTIVE_THEME.showComparePrice !== false &&
          p.comparePrice &&
          Number(p.comparePrice) > Number(p.price);

        return `
          <a
            href="./product.html?id=${encodeURIComponent(p.id)}"
            class="product-card product-card--minimal ${
              isSpotlight ? "product-card--spotlight" : ""
            } ${inStock ? "" : "out-of-stock"}"
            aria-label="${p.title} — ${formatPKR(p.price)}"
          >
            <div class="product-media">
              <img ${responsiveImgAttrs(p.image, { spotlight: isSpotlight, eager: idx < 2 })} alt="${cardAlt(p)}" class="card-main-img" />
              ${
                !inStock
                  ? `<div class="product-badges"><span class="p-badge sold-out">Sold Out</span></div>`
                  : ""
              }
            </div>
            <div class="product-price-only-bar">
              <span class="price-current">${formatPKR(p.price)}</span>
              ${hasDiscount ? `<span class="price-compare">${formatPKR(p.comparePrice)}</span>` : ""}
            </div>
          </a>
        `;
      })
      .join("");
  }

  // Footer collection links
  const footerCols1 = document.getElementById("footer-collections-list");
  if (footerCols1) {
    footerCols1.innerHTML = COLLECTIONS.slice(0, 7)
      .map((c) => `<li><a href="./collection.html?id=${encodeURIComponent(c.id)}">${c.name}</a></li>`)
      .join("");
  }
  const footerCols2 = document.getElementById("footer-collections-list-2");
  if (footerCols2) {
    footerCols2.innerHTML = COLLECTIONS.slice(7)
      .map((c) => `<li><a href="./collection.html?id=${encodeURIComponent(c.id)}">${c.name}</a></li>`)
      .join("");
  }

  // Floating WhatsApp visibility
  const floatWa = document.getElementById("floating-wa-btn");
  if (floatWa) {
    floatWa.style.display = ACTIVE_THEME.showFloatingWhatsApp === false ? "none" : "inline-flex";
  }
}

function updateCartUI() {
  const badge = document.getElementById("cart-count");
  const totalQty = state.cart.reduce((sum, i) => sum + i.qty, 0);
  if (badge) {
    badge.textContent = totalQty > 0 ? String(totalQty) : "";
    badge.hidden = totalQty === 0;
  }

  const listEl = document.getElementById("cart-items-wrap");
  const subtotalEl = document.getElementById("cart-subtotal");
  const waBtn = document.getElementById("cart-direct-wa-btn");
  if (!listEl || !subtotalEl) return;

  const subtotal = state.cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  subtotalEl.textContent = formatPKR(subtotal);

  if (waBtn) {
    if (state.cart.length === 0) {
      const waClean = String(STORE_INFO.whatsappNumber || "923312206617").replace(/\D/g, "");
      waBtn.href = `https://wa.me/${waClean}?text=${encodeURIComponent(
        "Assalam-o-Alaikum Azeem Fashion! Mujhe suits buy krne hain."
      )}`;
    } else {
      waBtn.href = buildMultiItemWhatsAppBuyUrl(state.cart, STORE_INFO);
    }
  }

  if (state.cart.length === 0) {
    listEl.innerHTML = `
      <div class="cart-empty">
        <div style="font-size:2rem;margin-bottom:10px;">🛍️</div>
        <h4 style="font-family:var(--font-serif);font-size:1.3rem;color:var(--text-ivory);margin-bottom:6px;">
          Your Bag is Empty
        </h4>
        <p style="font-size:0.84rem;">Tap any outfit to select size &amp; color or Buy Now directly.</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = state.cart
    .map(
      (item, idx) => `
      <div class="cart-item">
        <img src="${item.image}" alt="${item.title}" />
        <div style="min-width:0;">
          <div class="cart-item-title">${item.title}</div>
          <div class="cart-item-meta">Size: ${item.size} · Shade: ${item.color}</div>
          <div class="cart-item-price">${formatPKR(item.price * item.qty)}</div>
          <div class="cart-qty-row">
            <button type="button" class="qty-btn" data-c-dec="${idx}">−</button>
            <span style="font-size:0.85rem;font-weight:700;min-width:20px;text-align:center;">${item.qty}</span>
            <button type="button" class="qty-btn" data-c-inc="${idx}">+</button>
            <button type="button" class="cart-remove-btn" data-c-rem="${idx}">Remove</button>
          </div>
        </div>
      </div>
    `
    )
    .join("");

  listEl.querySelectorAll("[data-c-inc]").forEach((b) =>
    b.addEventListener("click", () => {
      state.cart[Number(b.getAttribute("data-c-inc"))].qty += 1;
      saveCart();
    })
  );
  listEl.querySelectorAll("[data-c-dec]").forEach((b) =>
    b.addEventListener("click", () => {
      const idx = Number(b.getAttribute("data-c-dec"));
      if (state.cart[idx].qty > 1) state.cart[idx].qty -= 1;
      else state.cart.splice(idx, 1);
      saveCart();
    })
  );
  listEl.querySelectorAll("[data-c-rem]").forEach((b) =>
    b.addEventListener("click", () => {
      state.cart.splice(Number(b.getAttribute("data-c-rem")), 1);
      saveCart();
    })
  );
}

function hydrateState(s) {
  if (!s) return;
  if (s.storeInfo) STORE_INFO = { ...DEFAULT_STORE_INFO, ...s.storeInfo };
  initFacebookPixel(STORE_INFO);
  if (s.theme) ACTIVE_THEME = { ...DEFAULT_THEME, ...s.theme };
  if (Array.isArray(s.collections) && s.collections.length) {
    const defColMap = new Map(DEFAULT_COLLECTIONS.map((c, idx) => [c.id, { ...c, _idx: idx }]));
    COLLECTIONS = s.collections
      .map((c) => {
        const dc = defColMap.get(c.id);
        return dc ? { ...c, name: dc.name, urduHint: dc.urduHint, cover: dc.cover } : c;
      })
      .sort((a, b) => (defColMap.get(a.id)?._idx ?? 999) - (defColMap.get(b.id)?._idx ?? 999));
  }
  if (Array.isArray(s.products) && s.products.length) {
    const defById = new Map(DEFAULT_PRODUCTS.map((dp) => [String(dp.id || "").toLowerCase(), dp]));
    const synced = s.products
      .filter(
        (p) =>
          !/^(af-jm-01|af-3p-0[2-8]|af-l2-0[1-8]|af-cs-0[1-8]|af-lm-0[1-8])$/i.test(
            String(p.id || "").trim()
          )
      )
      .map((p) => {
        const k = String(p.id || "").toLowerCase();
        const dp = defById.get(k);
        if (dp) {
          if (
            ["af-3p-01", "af-3p-09", "af-3p-10", "af-3p-11", "af-3p-12", "af-3p-13", "af-fs-09", "af-kp-07"].includes(k) ||
            /^af-jm-(09|1[0-2])$/.test(k) ||
            /^af-kp-(09|1\d|2[0-5])$/.test(k) ||
            /^af-lm-(09|1[0-9])$/.test(k) ||
            /^af-l2-(09|1[0-6])$/.test(k) ||
            /^af-cs-(09|1[0-2])$/.test(k) ||
            /^af-(jn|tr)-0[1-8]$/.test(k)
          ) {
            return { ...p, ...dp };
          }
          return {
            ...p,
            image: dp.image || p.image,
            ogImage: dp.ogImage || p.ogImage,
            gallery: Array.isArray(dp.gallery) && dp.gallery.length > 1 ? dp.gallery : p.gallery,
            colors: Array.isArray(dp.colors) && dp.colors.length > 0 ? dp.colors : p.colors,
          };
        }
        return p;
      });
    const existingIds = new Set(synced.map((p) => String(p.id || "").toLowerCase()));
    const addedDefaults = DEFAULT_PRODUCTS.filter(
      (dp) => !existingIds.has(String(dp.id || "").toLowerCase())
    );
    PRODUCTS = addedDefaults.length ? [...addedDefaults, ...synced] : synced;
  }
  parseCollectionIdFromUrl();
  renderCollectionPage();
  updateCartUI();
}

function bindOverlayEvents() {
  document.getElementById("open-cart-btn")?.addEventListener("click", () => {
    document.getElementById("cart-drawer")?.classList.add("open");
    document.getElementById("modal-backdrop")?.classList.add("open");
  });
  const closeAll = () => {
    document.getElementById("cart-drawer")?.classList.remove("open");
    document.getElementById("modal-backdrop")?.classList.remove("open");
  };
  document.getElementById("close-cart-btn")?.addEventListener("click", closeAll);
  document.getElementById("modal-backdrop")?.addEventListener("click", closeAll);
  document.getElementById("cart-direct-wa-btn")?.addEventListener("click", () => {
    if (Array.isArray(state.cart) && state.cart.length > 0) fbTrackCheckout(state.cart);
  });
  window.addEventListener("popstate", () => {
    parseCollectionIdFromUrl();
    renderCollectionPage();
  });
}

async function bootstrap() {
  parseCollectionIdFromUrl();
  renderCollectionPage();
  updateCartUI();
  bindOverlayEvents();

  const live = await loadStoreState();
  if (live) hydrateState(live);

  subscribeToLiveUpdates((updated) => {
    hydrateState(updated);
  });
}

bootstrap();
