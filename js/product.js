import {
  STORE_INFO as DEFAULT_STORE_INFO,
  COLLECTIONS as DEFAULT_COLLECTIONS,
  TROUSER_COLOR_VARIANTS as DEFAULT_TROUSERS,
  PRODUCTS as DEFAULT_PRODUCTS,
  DEFAULT_THEME,
} from "./catalog.js";
import {
  loadStoreState,
  subscribeToLiveUpdates,
  applyThemeToDocument,
  buildDirectWhatsAppBuyUrl,
  buildMultiItemWhatsAppBuyUrl,
  formatPKR,
} from "./store-service.js?v=32";
import { responsiveImgAttrs } from "./perf-media.js?v=28";
import { updateProductSeoHead, toProductSlug } from "./seo-runtime.js?v=32";
import { scheduleStorefrontVisitorTracking } from "./visitor-analytics.js?v=34";

scheduleStorefrontVisitorTracking("product");

let STORE_INFO = { ...DEFAULT_STORE_INFO };
let COLLECTIONS = [...DEFAULT_COLLECTIONS];
let TROUSER_COLOR_VARIANTS = [...DEFAULT_TROUSERS];
let PRODUCTS = [...DEFAULT_PRODUCTS];
let ACTIVE_THEME = { ...DEFAULT_THEME };

const state = {
  productId: "",
  colorIndex: 0,
  selectedColorName: "",
  selectedImage: "",
  selectedSize: "M",
  qty: 1,
  wishlist: JSON.parse(localStorage.getItem("af_wishlist") || "[]"),
  cart: JSON.parse(localStorage.getItem("af_cart") || "[]"),
};

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
}

function saveWishlist() {
  localStorage.setItem("af_wishlist", JSON.stringify(state.wishlist));
  updateWishUI();
}

function saveCart() {
  localStorage.setItem("af_cart", JSON.stringify(state.cart));
  updateCartUI();
}

function logWhatsAppBuyClick(items) {
  try {
    const subtotal = items.reduce((s, i) => s + Number(i.price) * Number(i.qty || 1), 0);
    const payload = JSON.stringify({
      source: "Product Page Gold Buy Now",
      status: "WhatsApp Inquiry",
      customer: {
        name: "WhatsApp Customer",
        phone: "Via WhatsApp Chat",
        city: "WhatsApp Order",
        address: "Shifted from Product Page directly to WhatsApp (+92 331 2206617)",
        paymentMethod: "WhatsApp Direct Order",
        notes: "Selected Design, Color & Size on Product Page",
      },
      items,
      subtotal,
      deliveryFee: 0,
      total: subtotal,
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon("./api/orders", new Blob([payload], { type: "application/json" }));
    } else {
      fetch("./api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    }
  } catch (_) {}
}

function getCurrentProduct() {
  return (
    PRODUCTS.find((p) => p.id.toLowerCase() === String(state.productId).toLowerCase()) ||
    PRODUCTS[0]
  );
}

function parseInitialParams() {
  const params = new URLSearchParams(window.location.search);
  const pathSlugMatch = window.location.pathname.match(/\/products\/([^/]+)\/?$/i);
  const slugFromPath = pathSlugMatch ? decodeURIComponent(pathSlugMatch[1]).toLowerCase() : "";
  const rawId = params.get("id") || params.get("product") || window.__SEO_PRODUCT_ID__ || "";
  const matched =
    PRODUCTS.find((p) => p.id.toLowerCase() === rawId.toLowerCase()) ||
    (slugFromPath && PRODUCTS.find((p) => toProductSlug(p) === slugFromPath)) ||
    PRODUCTS[0];

  state.productId = matched ? matched.id : "";
  state.qty = Math.max(1, Number(params.get("qty") || 1));

  applyProductDefaults(matched, params.get("size") || "", params.get("color") || "");
}

function getCleanSizes(prod) {
  const raw = Array.isArray(prod?.sizes) && prod.sizes.length ? prod.sizes : ["S", "M", "L", "XL"];
  const filtered = raw.filter((sz) => !/unstitch/i.test(String(sz || "").trim()));
  return filtered.length ? filtered : ["S", "M", "L", "XL"];
}

function applyProductDefaults(prod, preferredSize = "", preferredColor = "") {
  if (!prod) return;
  const sizes = getCleanSizes(prod);
  state.selectedSize =
    preferredSize && sizes.includes(preferredSize)
      ? preferredSize
      : sizes.includes(state.selectedSize)
      ? state.selectedSize
      : sizes[0];

  let cIdx = 0;
  if (preferredColor && Array.isArray(prod.colors)) {
    const found = prod.colors.findIndex(
      (c) => String(c.name).toLowerCase() === String(preferredColor).toLowerCase()
    );
    if (found >= 0) cIdx = found;
  }
  state.colorIndex = cIdx;
  const cObj = prod.colors && prod.colors[cIdx] ? prod.colors[cIdx] : null;
  state.selectedColorName = cObj ? cObj.name : preferredColor || "Signature Shade";
  state.selectedImage = (cObj && cObj.image) || prod.image;
}

function syncUrlBar() {
  const prod = getCurrentProduct();
  if (!prod) return;
  if (/\/products\/[^/]+\/?$/i.test(window.location.pathname)) {
    const cleanPath = new URL(`./products/${encodeURIComponent(toProductSlug(prod))}/`, document.baseURI).pathname;
    window.history.replaceState({}, "", cleanPath);
    return;
  }
  const params = new URLSearchParams();
  params.set("id", prod.id);
  if (state.selectedSize) params.set("size", state.selectedSize);
  if (state.selectedColorName) params.set("color", state.selectedColorName);
  if (state.qty > 1) params.set("qty", String(state.qty));
  window.history.replaceState({}, "", `${window.location.pathname}?${params.toString()}`);
}

function buildColorOptionsForProduct(prod) {
  const options = [];
  const seenNames = new Set();

  // 1. If Trouser collection, include all 5 signature Trouser colors first
  if (prod.collectionId === "trouser" && TROUSER_COLOR_VARIANTS.length) {
    TROUSER_COLOR_VARIANTS.forEach((tv) => {
      const key = tv.colorName.toLowerCase();
      seenNames.add(key);
      options.push({
        type: "trouser-variant",
        productId: tv.productId,
        name: tv.colorName,
        hex: tv.hex || "#d4af37",
        image: tv.image,
        active:
          prod.id === tv.productId ||
          String(state.selectedColorName).toLowerCase() === key,
      });
    });
  }

  // 2. Current product's own color swatches
  (prod.colors || []).forEach((c, idx) => {
    const key = String(c.name || "").toLowerCase();
    if (seenNames.has(key)) return;
    seenNames.add(key);
    options.push({
      type: "own",
      colorIndex: idx,
      productId: prod.id,
      name: c.name,
      hex: c.hex || "#d4af37",
      image: c.image || prod.image,
      active: idx === state.colorIndex && state.productId === prod.id,
    });
  });

  // 3. Sibling colorways in the same collection so customers can switch shades right here too
  const siblings = PRODUCTS.filter(
    (s) => s.collectionId === prod.collectionId && s.id !== prod.id
  );
  siblings.forEach((sib) => {
    const firstCol = sib.colors && sib.colors[0];
    if (!firstCol) return;
    const key = String(firstCol.name || "").toLowerCase();
    if (seenNames.has(key)) return;
    seenNames.add(key);
    options.push({
      type: "sibling",
      productId: sib.id,
      name: firstCol.name,
      hex: firstCol.hex || "#d4af37",
      image: firstCol.image || sib.image,
      active: false,
    });
  });

  return options;
}

function renderProductPage() {
  applyThemeToDocument(ACTIVE_THEME, document);

  const marqueeEl = document.getElementById("marquee-track");
  if (marqueeEl && Array.isArray(ACTIVE_THEME.announcementItems) && ACTIVE_THEME.announcementItems.length) {
    const itemsHtml = ACTIVE_THEME.announcementItems
      .map((txt) => `<span class="marquee-item"><span class="marquee-dot">✦</span> ${txt}</span>`)
      .join("");
    marqueeEl.innerHTML = itemsHtml + itemsHtml;
  }

  const p = getCurrentProduct();
  if (!p) return;

  document.title = `${p.title} — ${STORE_INFO.name || "Azeem Fashion"}`;

  const inStock = p.inStock !== false;
  const colObj = COLLECTIONS.find((c) => c.id === p.collectionId);
  updateProductSeoHead(p, colObj, STORE_INFO);
  const collectionTitle = colObj ? colObj.name : p.collectionName || "Signature Collection";
  const siblings = PRODUCTS.filter((x) => x.collectionId === p.collectionId);
  const designNumber = Math.max(1, siblings.findIndex((x) => x.id === p.id) + 1);
  const designShortLabel = `Design ${designNumber} — ${p.title}`;

  // Breadcrumb & Back links -> dedicated Collection Page!
  const colUrl = `./collection.html?id=${encodeURIComponent(p.collectionId)}`;
  const backBtn = document.getElementById("pdp-back-btn");
  if (backBtn) {
    backBtn.href = colUrl;
  }
  const bcCol = document.getElementById("pdp-bc-collection");
  if (bcCol) {
    bcCol.textContent = collectionTitle;
    bcCol.href = colUrl;
  }
  const bcTitle = document.getElementById("pdp-bc-title");
  if (bcTitle) bcTitle.textContent = p.title;

  const colTag = document.getElementById("pdp-col-tag");
  if (colTag) {
    colTag.textContent = collectionTitle;
    colTag.href = colUrl;
  }

  const skuEl = document.getElementById("pdp-sku-code");
  if (skuEl) skuEl.textContent = `SKU: ${p.id}`;

  // Main Image
  const mainImg = document.getElementById("pdp-main-img");
  if (mainImg) {
    mainImg.src = state.selectedImage || p.image;
    mainImg.alt = `${p.title} — Azeem Fashion`;
  }

  const stockPill = document.getElementById("pdp-stock-pill");
  if (stockPill) {
    stockPill.textContent = inStock ? "In Stock" : "Sold Out";
    stockPill.classList.toggle("sold-out", !inStock);
  }

  // Title, Price & Description
  document.getElementById("pdp-title").textContent = p.title;
  document.getElementById("pdp-price-current").textContent = formatPKR(p.price);

  const cmpEl = document.getElementById("pdp-price-compare");
  const saveEl = document.getElementById("pdp-save-badge");
  if (p.comparePrice && Number(p.comparePrice) > Number(p.price)) {
    cmpEl.textContent = formatPKR(p.comparePrice);
    const pct = Math.round(((p.comparePrice - p.price) / p.comparePrice) * 100);
    saveEl.textContent = `SAVE ${pct}%`;
    saveEl.style.display = "inline-flex";
  } else {
    cmpEl.textContent = "";
    saveEl.style.display = "none";
  }

  document.getElementById("pdp-description").textContent =
    p.description || `${p.craftLabel || ""} crafted in ${p.fabric || "luxury fabric"}.`;

  // 1. SELECT DESIGN THUMBNAIL STRIP
  const designLabelEl = document.getElementById("pdp-active-design-label");
  const designsStrip = document.getElementById("pdp-designs-strip");
  if (designLabelEl) {
    designLabelEl.textContent = `Design ${designNumber} of ${siblings.length}`;
  }
  if (designsStrip) {
    designsStrip.innerHTML = siblings
      .map((item, idx) => {
        const active = item.id === p.id;
        return `
          <button
            type="button"
            class="pdp-design-card ${active ? "active" : ""}"
            data-select-design="${item.id}"
            title="${item.title}"
          >
            <div class="pdp-design-thumb">
              <img ${responsiveImgAttrs(item.image, { sizes: "96px" })} alt="${item.title}" />
            </div>
            <span class="pdp-design-caption">Design ${idx + 1}</span>
            <span class="pdp-design-price">${formatPKR(item.price)}</span>
          </button>
        `;
      })
      .join("");

    designsStrip.querySelectorAll("[data-select-design]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextId = btn.getAttribute("data-select-design");
        if (nextId === p.id) return;
        const nextProd = PRODUCTS.find((x) => x.id === nextId);
        if (!nextProd) return;
        state.productId = nextProd.id;
        applyProductDefaults(nextProd, state.selectedSize, "");
        syncUrlBar();
        renderProductPage();
      });
    });
  }

  // 2. SELECT COLOR SWATCHES
  const colorLabelEl = document.getElementById("pdp-active-color-label");
  const colorSwatchesEl = document.getElementById("pdp-color-swatches");
  const colorOptions = buildColorOptionsForProduct(p);
  if (colorLabelEl) {
    colorLabelEl.textContent = state.selectedColorName || "Signature Shade";
  }
  if (colorSwatchesEl) {
    colorSwatchesEl.innerHTML = colorOptions
      .map(
        (opt, idx) => `
          <button
            type="button"
            class="pdp-color-pill ${opt.active ? "active" : ""}"
            data-color-opt="${idx}"
          >
            <span class="swatch-circle" style="background:${opt.hex};"></span>
            <span>${opt.name}</span>
          </button>
        `
      )
      .join("");

    colorSwatchesEl.querySelectorAll("[data-color-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const opt = colorOptions[Number(btn.getAttribute("data-color-opt"))];
        if (!opt) return;
        if (opt.type === "own") {
          state.colorIndex = opt.colorIndex;
          state.selectedColorName = opt.name;
          state.selectedImage = opt.image || p.image;
          syncUrlBar();
          renderProductPage();
        } else {
          const targetProd = PRODUCTS.find((x) => x.id === opt.productId);
          if (targetProd) {
            state.productId = targetProd.id;
            applyProductDefaults(targetProd, state.selectedSize, opt.name);
            if (opt.image) state.selectedImage = opt.image;
            state.selectedColorName = opt.name;
            syncUrlBar();
            renderProductPage();
          }
        }
      });
    });
  }

  // 3. SELECT SIZE CHIPS + DYNAMIC SIZE CHART
  const sizes = getCleanSizes(p);
  document.getElementById("pdp-active-size-label").textContent = state.selectedSize;

  const sizeChipsEl = document.getElementById("pdp-size-chips");
  if (sizeChipsEl) {
    sizeChipsEl.innerHTML = sizes
      .map(
        (sz) => `
          <button
            type="button"
            class="pdp-size-btn ${state.selectedSize === sz ? "active" : ""}"
            data-select-size="${sz}"
          >${sz}</button>
        `
      )
      .join("");

    sizeChipsEl.querySelectorAll("[data-select-size]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedSize = btn.getAttribute("data-select-size");
        syncUrlBar();
        renderProductPage();
      });
    });
  }

  // Update size chart for Jeans vs Pret
  const sizeChartEl = document.getElementById("pdp-size-chart");
  if (sizeChartEl) {
    if (p.collectionId === "jeans") {
      sizeChartEl.innerHTML = `
        <div class="pdp-size-chart-title">Ladies High-Waist Denim Measurements</div>
        <div class="pdp-size-chart-grid">
          <div><strong>26 / 28</strong><span>Waist 26–28" · Length 39"</span></div>
          <div><strong>30 / 32</strong><span>Waist 30–32" · Length 40"</span></div>
          <div><strong>34 / 36</strong><span>Waist 34–36" · Length 40.5"</span></div>
        </div>
      `;
    }
  }

  // 4. QUANTITY & GOLD BUY NOW LINKS
  document.getElementById("pdp-qty-val").textContent = String(state.qty);
  const totalAmount = Number(p.price) * state.qty;
  const buyUrl = buildDirectWhatsAppBuyUrl(
    p,
    state.selectedSize,
    state.selectedColorName,
    state.selectedImage || p.image,
    STORE_INFO,
    {
      qty: state.qty,
      designLabel: designShortLabel,
    }
  );

  const mainBuyBtn = document.getElementById("pdp-buy-now-btn");
  const mainBuyTxt = document.getElementById("pdp-buy-now-text");
  const stickyBuyBtn = document.getElementById("pdp-sticky-buy-btn");
  const stickyPrice = document.getElementById("pdp-sticky-price");
  const stickySub = document.getElementById("pdp-sticky-sub");

  const buyLbl = ACTIVE_THEME.buyNowLabel || "Buy Now";
  if (mainBuyBtn) {
    if (inStock) {
      mainBuyBtn.href = buyUrl;
      mainBuyBtn.classList.remove("disabled");
      mainBuyTxt.textContent =
        state.qty > 1
          ? `${buyLbl} (${state.qty}) — ${formatPKR(totalAmount)}`
          : `${buyLbl} — ${formatPKR(totalAmount)}`;
    } else {
      mainBuyBtn.removeAttribute("href");
      mainBuyBtn.classList.add("disabled");
      mainBuyTxt.textContent = "Currently Sold Out";
    }
  }

  if (stickyBuyBtn) {
    const stickyLblSpan = stickyBuyBtn.querySelector("span");
    if (stickyLblSpan) stickyLblSpan.textContent = buyLbl;
    if (inStock) {
      stickyBuyBtn.href = buyUrl;
      stickyBuyBtn.classList.remove("disabled");
    } else {
      stickyBuyBtn.removeAttribute("href");
      stickyBuyBtn.classList.add("disabled");
    }
  }
  if (stickyPrice) stickyPrice.textContent = formatPKR(totalAmount);
  if (stickySub) {
    stickySub.textContent = `${state.selectedColorName} · Size ${state.selectedSize}${
      state.qty > 1 ? ` × ${state.qty}` : ""
    }`;
  }

  // Specs table
  document.getElementById("pdp-spec-collection").textContent = collectionTitle;
  document.getElementById("pdp-spec-craft").textContent = p.craftLabel || "Luxury Couture Finish";
  document.getElementById("pdp-spec-fabric").textContent = p.fabric || "Premium Boutique Fabric";

  updateWishUI();
  renderRelatedProducts(p);
  renderPdpCollectionsSlideshow(p);
}

// Same 2-up + occasional single minimal card layout (Image + Price ONLY)
function computeSpotlightSet(total) {
  const set = new Set();
  let i = 0;
  while (i < total) {
    if (total - i === 1) {
      set.add(i);
      break;
    }
    i += 2;
    if (i >= total) break;
    if (total - i === 1) {
      set.add(i);
      break;
    }
    i += 2;
    if (i >= total) break;
    if (total - i === 2) break;
    set.add(i);
    i += 1;
  }
  return set;
}

function renderRelatedProducts(currentProd) {
  const grid = document.getElementById("pdp-related-grid");
  if (!grid) return;

  const sameCol = PRODUCTS.filter(
    (x) => x.collectionId === currentProd.collectionId && x.id !== currentProd.id
  );
  const otherFeatured = PRODUCTS.filter(
    (x) => x.collectionId !== currentProd.collectionId && x.featured
  );
  const restItems = PRODUCTS.filter(
    (x) => x.id !== currentProd.id && !sameCol.includes(x) && !otherFeatured.includes(x)
  );

  const seen = new Set();
  const related = [];
  for (const cand of [...sameCol, ...otherFeatured, ...restItems]) {
    if (!cand || seen.has(cand.id)) continue;
    seen.add(cand.id);
    related.push(cand);
    if (related.length === 7) break;
  }

  // Exact 6 + 1 Formula: 6 products (2 per row) + 1 single spotlight product below them!
  const spotlightIdx =
    related.length >= 7
      ? 6
      : related.length > 2 && related.length % 2 === 1
      ? related.length - 1
      : -1;

  grid.innerHTML = related
    .map((item, idx) => {
      const inStock = item.inStock !== false;
      const isSpotlight = idx === spotlightIdx;
      const hasDiscount = item.comparePrice && Number(item.comparePrice) > Number(item.price);
      return `
        <a
          href="./product.html?id=${encodeURIComponent(item.id)}"
          class="product-card product-card--minimal ${
            isSpotlight ? "product-card--spotlight" : ""
          } ${inStock ? "" : "out-of-stock"}"
          aria-label="${item.title} — ${formatPKR(item.price)}"
        >
          <div class="product-media">
            <img ${responsiveImgAttrs(item.image, { spotlight: isSpotlight })} alt="${item.title} — Azeem Fashion" class="card-main-img" />
            ${
              !inStock
                ? `<div class="product-badges"><span class="p-badge sold-out">Sold Out</span></div>`
                : ""
            }
          </div>
          <div class="product-price-only-bar">
            <span class="price-current">${formatPKR(item.price)}</span>
            ${hasDiscount ? `<span class="price-compare">${formatPKR(item.comparePrice)}</span>` : ""}
          </div>
        </a>
      `;
    })
    .join("");

  const viewAllBtn = document.getElementById("pdp-related-view-all-btn");
  const viewAllLabel = document.getElementById("pdp-related-view-all-label");
  if (viewAllBtn) {
    const colObj = COLLECTIONS.find((c) => c.id === currentProd.collectionId);
    const cleanColName = String(colObj?.name || currentProd.collectionName || "Collection").replace(
      /\s*\(All Colors\)/i,
      ""
    );
    const btnText = ACTIVE_THEME.viewAllButtonText || "View All";
    viewAllBtn.href = `./collection.html?id=${encodeURIComponent(currentProd.collectionId)}`;
    viewAllBtn.setAttribute("aria-label", `${btnText} ${cleanColName}`);
    if (viewAllLabel) viewAllLabel.textContent = btnText;
  }
}

// ==========================================================================
// BOTTOM COLLECTION SLIDESHOW (SAME AS HOME PAGE — 13 COLLECTIONS AUTO-PLAY)
// ==========================================================================
let pdpCarouselAutoTimer = null;
let pdpCarouselResumeTimer = null;
let pdpCarouselPaused = false;
let pdpCarouselBound = false;

function getPdpCarouselPerView() {
  const w = window.innerWidth;
  if (w <= 720) return 2;
  if (w <= 1040) return 3;
  return 4;
}

function renderPdpCarouselDots() {
  const dotsWrap = document.getElementById("collections-carousel-dots");
  const track = document.getElementById("collections-bento");
  if (!dotsWrap || !track) return;

  requestAnimationFrame(() => {
    const perView = getPdpCarouselPerView();
    const pageCount = Math.max(1, Math.ceil(COLLECTIONS.length / perView));
    dotsWrap.innerHTML = Array.from({ length: pageCount })
      .map(
        (_, idx) =>
          `<span class="carousel-dot ${idx === 0 ? "active" : ""}" data-carousel-page="${idx}"></span>`
      )
      .join("");

    dotsWrap.querySelectorAll("[data-carousel-page]").forEach((dot) => {
      dot.addEventListener("click", () => {
        const pageIdx = Number(dot.getAttribute("data-carousel-page") || 0);
        const stepWidth = track.clientWidth;
        track.scrollTo({ left: pageIdx * stepWidth, behavior: "smooth" });
        pausePdpCarouselTemporarily();
      });
    });
  });
}

let pdpCarouselDotRaf = 0;
function updatePdpActiveCarouselDot() {
  if (pdpCarouselDotRaf) return;
  pdpCarouselDotRaf = requestAnimationFrame(() => {
    pdpCarouselDotRaf = 0;
    const track = document.getElementById("collections-bento");
    const dotsWrap = document.getElementById("collections-carousel-dots");
    if (!track || !dotsWrap) return;
    const dots = dotsWrap.querySelectorAll(".carousel-dot");
    if (!dots.length) return;
    const maxScroll = Math.max(1, track.scrollWidth - track.clientWidth);
    const progress = Math.min(1, Math.max(0, track.scrollLeft / maxScroll));
    const activeIdx = Math.min(dots.length - 1, Math.round(progress * (dots.length - 1)));
    dots.forEach((d, i) => d.classList.toggle("active", i === activeIdx));
  });
}

function stepPdpCollectionsCarousel(direction = 1) {
  const track = document.getElementById("collections-bento");
  if (!track) return;
  const cards = track.querySelectorAll(".collection-slide-card");
  if (!cards.length) return;

  const cardRect = cards[0].getBoundingClientRect();
  const gap = window.innerWidth <= 720 ? 12 : 16;
  const perStep = 2;
  const delta = (cardRect.width + gap) * perStep * direction;
  const maxScroll = track.scrollWidth - track.clientWidth;

  if (direction > 0 && track.scrollLeft >= maxScroll - 14) {
    track.scrollTo({ left: 0, behavior: "smooth" });
  } else if (direction < 0 && track.scrollLeft <= 14) {
    track.scrollTo({ left: maxScroll, behavior: "smooth" });
  } else {
    track.scrollBy({ left: delta, behavior: "smooth" });
  }
}

function pausePdpCarouselTemporarily(resumeMs = 4500) {
  pdpCarouselPaused = true;
  clearTimeout(pdpCarouselResumeTimer);
  pdpCarouselResumeTimer = setTimeout(() => {
    pdpCarouselPaused = false;
  }, resumeMs);
}

function setupPdpCollectionsCarousel() {
  const track = document.getElementById("collections-bento");
  const shell = document.getElementById("collections-carousel-shell");
  if (!track) return;

  clearInterval(pdpCarouselAutoTimer);
  if (ACTIVE_THEME.collectionsAutoplay !== false) {
    const colIntervalMs = Math.max(1200, Number(ACTIVE_THEME.collectionsSpeedSec || 2.8) * 1000);
    pdpCarouselAutoTimer = setInterval(() => {
      if (!pdpCarouselPaused && !document.hidden) {
        stepPdpCollectionsCarousel(1);
      }
    }, colIntervalMs);
  }

  if (pdpCarouselBound) return;
  pdpCarouselBound = true;

  track.addEventListener("scroll", () => updatePdpActiveCarouselDot(), { passive: true });
  track.addEventListener(
    "touchstart",
    () => {
      pdpCarouselPaused = true;
      clearTimeout(pdpCarouselResumeTimer);
    },
    { passive: true }
  );
  track.addEventListener("touchend", () => pausePdpCarouselTemporarily(4200), { passive: true });
  track.addEventListener("pointerdown", () => pausePdpCarouselTemporarily(4200), { passive: true });

  if (shell) {
    shell.addEventListener("mouseenter", () => {
      pdpCarouselPaused = true;
    });
    shell.addEventListener("mouseleave", () => {
      pdpCarouselPaused = false;
    });
  }

  document.getElementById("collections-prev-btn")?.addEventListener("click", () => {
    stepPdpCollectionsCarousel(-1);
    pausePdpCarouselTemporarily(5000);
  });

  document.getElementById("collections-next-btn")?.addEventListener("click", () => {
    stepPdpCollectionsCarousel(1);
    pausePdpCarouselTemporarily(5000);
  });

  window.addEventListener("resize", () => {
    renderPdpCarouselDots();
  });
}

function renderPdpCollectionsSlideshow(currentProd) {
  const track = document.getElementById("collections-bento");
  if (!track) return;

  track.innerHTML = COLLECTIONS.map((col) => {
    const cleanName = String(col.name || "").replace(/\s*\(All Colors\)/i, "");
    const isActive = currentProd && currentProd.collectionId === col.id;
    return `
      <a
        href="./collection.html?id=${encodeURIComponent(col.id)}"
        class="collection-slide-card ${isActive ? "active" : ""}"
      >
        <div class="collection-slide-img-wrap">
          <img ${responsiveImgAttrs(col.cover, { sizes: "(max-width: 720px) 46vw, 290px" })} alt="${cleanName} — Azeem Fashion" />
        </div>
        <span class="collection-slide-name">${cleanName}</span>
      </a>
    `;
  }).join("");

  renderPdpCarouselDots();
  setupPdpCollectionsCarousel();
}

function updateWishUI() {
  const p = getCurrentProduct();
  const wishCountEl = document.getElementById("wish-count");
  if (wishCountEl) {
    wishCountEl.textContent = state.wishlist.length > 0 ? String(state.wishlist.length) : "";
    wishCountEl.hidden = state.wishlist.length === 0;
  }

  const wishBtn = document.getElementById("pdp-wish-btn");
  if (wishBtn && p) {
    const isWished = state.wishlist.includes(p.id);
    wishBtn.classList.toggle("active", isWished);
    const svg = wishBtn.querySelector("svg");
    if (svg) svg.setAttribute("fill", isWished ? "currentColor" : "none");
  }
}

function addToCart(item) {
  const key = `${item.id}__${item.size}__${item.color}`;
  const existing = state.cart.find((c) => c.key === key);
  if (existing) existing.qty += item.qty || 1;
  else state.cart.push({ ...item, key, qty: item.qty || 1 });
  saveCart();
  showToast(`Added "${item.title}" to Bag ✨`);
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
      <div style="text-align:center;padding:44px 14px;color:var(--text-muted);">
        <p style="font-family:var(--font-serif);font-size:1.45rem;color:var(--gold-light);margin-bottom:6px;">Your Bag is Empty</p>
        <p style="font-size:0.84rem;">Tap the Gold <strong>Buy Now</strong> button to order this outfit directly, or add multiple suits here.</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = state.cart
    .map(
      (item) => `
      <div class="cart-item">
        <a href="./product.html?id=${encodeURIComponent(item.id)}">
          <img src="${item.image}" alt="${item.title}" />
        </a>
        <div>
          <a href="./product.html?id=${encodeURIComponent(
            item.id
          )}" style="font-size:0.85rem;font-weight:700;color:var(--text-ivory);display:block;">${
            item.title
          }</a>
          <div style="font-size:0.73rem;color:var(--text-muted);margin-top:3px;">
            Size: ${item.size}${item.color ? ` · ${item.color}` : ""}
          </div>
          <div style="font-size:0.84rem;font-weight:700;color:var(--gold-light);margin-top:4px;">
            ${formatPKR(item.price * item.qty)}
          </div>
          <div class="qty-controls">
            <button type="button" data-cart-dec="${item.key}">−</button>
            <span style="font-size:0.78rem;font-weight:700;">${item.qty}</span>
            <button type="button" data-cart-inc="${item.key}">+</button>
          </div>
        </div>
        <button type="button" data-cart-rm="${
          item.key
        }" style="color:var(--text-dim);padding:6px;" title="Remove">✕</button>
      </div>
    `
    )
    .join("");

  listEl.querySelectorAll("[data-cart-inc]").forEach((b) => {
    b.addEventListener("click", () => {
      const it = state.cart.find((x) => x.key === b.getAttribute("data-cart-inc"));
      if (it) it.qty += 1;
      saveCart();
    });
  });

  listEl.querySelectorAll("[data-cart-dec]").forEach((b) => {
    b.addEventListener("click", () => {
      const key = b.getAttribute("data-cart-dec");
      const it = state.cart.find((x) => x.key === key);
      if (it) {
        it.qty -= 1;
        if (it.qty <= 0) state.cart = state.cart.filter((x) => x.key !== key);
      }
      saveCart();
    });
  });

  listEl.querySelectorAll("[data-cart-rm]").forEach((b) => {
    b.addEventListener("click", () => {
      state.cart = state.cart.filter((x) => x.key !== b.getAttribute("data-cart-rm"));
      saveCart();
    });
  });
}

function openCartDrawer() {
  updateCartUI();
  document.getElementById("cart-drawer")?.classList.add("open");
  document.getElementById("modal-backdrop")?.classList.add("open");
}

function closeOverlays() {
  document.getElementById("cart-drawer")?.classList.remove("open");
  document.getElementById("modal-backdrop")?.classList.remove("open");
  const lb = document.getElementById("pdp-lightbox");
  if (lb) lb.hidden = true;
}

function initProductEvents() {
  document.getElementById("pdp-qty-dec")?.addEventListener("click", () => {
    if (state.qty > 1) {
      state.qty -= 1;
      syncUrlBar();
      renderProductPage();
    }
  });

  document.getElementById("pdp-qty-inc")?.addEventListener("click", () => {
    state.qty = Math.min(20, state.qty + 1);
    syncUrlBar();
    renderProductPage();
  });

  document.getElementById("pdp-size-guide-toggle")?.addEventListener("click", () => {
    const chart = document.getElementById("pdp-size-chart");
    if (chart) chart.hidden = !chart.hidden;
  });

  document.getElementById("pdp-wish-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const p = getCurrentProduct();
    if (!p) return;
    const idx = state.wishlist.indexOf(p.id);
    if (idx >= 0) {
      state.wishlist.splice(idx, 1);
      showToast("Removed from saved favorites");
    } else {
      state.wishlist.push(p.id);
      showToast("Saved to your wishlist ♥");
    }
    saveWishlist();
  });

  document.getElementById("pdp-header-wish-btn")?.addEventListener("click", () => {
    if (!state.wishlist.length) {
      showToast("Tap the ♥ button on the outfit photo to save it!");
      return;
    }
    showToast(`You have ${state.wishlist.length} saved design(s) ♥`);
  });

  const handleBuyClickLog = () => {
    const p = getCurrentProduct();
    if (!p || p.inStock === false) return;
    logWhatsAppBuyClick([
      {
        id: p.id,
        title: p.title,
        collectionName: p.collectionName,
        size: state.selectedSize,
        color: state.selectedColorName,
        qty: state.qty,
        price: p.price,
        image: state.selectedImage || p.image,
      },
    ]);
  };

  document.getElementById("pdp-buy-now-btn")?.addEventListener("click", handleBuyClickLog);
  document.getElementById("pdp-sticky-buy-btn")?.addEventListener("click", handleBuyClickLog);

  document.getElementById("pdp-add-bag-btn")?.addEventListener("click", () => {
    const p = getCurrentProduct();
    if (!p || p.inStock === false) return;
    addToCart({
      id: p.id,
      title: p.title,
      collectionName: p.collectionName,
      craftLabel: p.craftLabel,
      price: p.price,
      image: state.selectedImage || p.image,
      size: state.selectedSize,
      color: state.selectedColorName,
      qty: state.qty,
    });
    openCartDrawer();
  });

  // Full-screen zoom lightbox
  document.getElementById("pdp-zoom-trigger")?.addEventListener("click", (e) => {
    if (e.target.closest("#pdp-wish-btn")) return;
    const lb = document.getElementById("pdp-lightbox");
    const lbImg = document.getElementById("pdp-lightbox-img");
    const p = getCurrentProduct();
    if (lb && lbImg && p) {
      lbImg.src = state.selectedImage || p.image;
      lb.hidden = false;
    }
  });

  document.getElementById("pdp-lightbox-close")?.addEventListener("click", closeOverlays);
  document.getElementById("pdp-lightbox")?.addEventListener("click", (e) => {
    if (e.target.id === "pdp-lightbox") closeOverlays();
  });

  document.getElementById("open-cart-btn")?.addEventListener("click", openCartDrawer);
  document.getElementById("close-cart-btn")?.addEventListener("click", closeOverlays);
  document.getElementById("modal-backdrop")?.addEventListener("click", closeOverlays);

  document.getElementById("cart-direct-wa-btn")?.addEventListener("click", () => {
    if (state.cart.length > 0) logWhatsAppBuyClick(state.cart);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeOverlays();
  });
}

function hydrateFromState(s) {
  if (!s) return;
  const prevId = state.productId;
  const prevSize = state.selectedSize;
  const prevColor = state.selectedColorName;
  if (s.storeInfo) STORE_INFO = { ...DEFAULT_STORE_INFO, ...s.storeInfo };
  if (s.theme) ACTIVE_THEME = { ...DEFAULT_THEME, ...s.theme };
  if (Array.isArray(s.collections) && s.collections.length) COLLECTIONS = s.collections;
  if (Array.isArray(s.trouserVariants) && s.trouserVariants.length) {
    TROUSER_COLOR_VARIANTS = s.trouserVariants;
  }
  if (Array.isArray(s.products) && s.products.length) PRODUCTS = s.products;

  const matched = PRODUCTS.find((p) => p.id.toLowerCase() === String(prevId).toLowerCase()) || PRODUCTS[0];
  if (matched) {
    state.productId = matched.id;
    applyProductDefaults(matched, prevSize, prevColor);
  }
  renderProductPage();
  updateCartUI();
}

document.addEventListener("DOMContentLoaded", async () => {
  parseInitialParams();
  renderProductPage();
  updateCartUI();
  initProductEvents();

  const liveState = await loadStoreState({ includeOrders: false });
  hydrateFromState(liveState);

  subscribeToLiveUpdates((updatedState) => {
    hydrateFromState(updatedState);
  });
});
