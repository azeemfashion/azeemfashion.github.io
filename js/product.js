import {
  STORE_INFO as DEFAULT_STORE_INFO,
  COLLECTIONS as DEFAULT_COLLECTIONS,
  TROUSER_COLOR_VARIANTS as DEFAULT_TROUSERS,
  PRODUCTS as DEFAULT_PRODUCTS,
  DEFAULT_THEME,
} from "./catalog.js?v=109";
import {
  loadStoreState,
  subscribeToLiveUpdates,
  applyThemeToDocument,
  buildDirectWhatsAppBuyUrl,
  buildMultiItemWhatsAppBuyUrl,
  formatPKR,
} from "./store-service.js?v=109";
import { responsiveImgAttrs, applyResponsiveAttrsToElement, webpVariantUrls } from "./perf-media.js?v=109";
import { updateProductSeoHead, toProductSlug } from "./seo-runtime.js?v=109";
import { productSeoTitle, productSeoDescription, getColSeo, productTagsText, renderProductAboutHtml } from "./seo-keywords.js?v=109";
import { scheduleStorefrontVisitorTracking } from "./visitor-analytics.js?v=63";
import { initFacebookPixel, fbTrackViewContent, fbTrackAddToCart, fbTrackCheckout } from "./fb-pixel.js?v=109";
// v106: keyword-rich image alt (product title + collection type), no stuffing
const cardAlt = (p) => {
  const c = String((p && p.collectionName) || "").replace(/\s*\(All Colors\)/i, "").trim();
  const t = String((p && p.title) || "");
  return c && !t.toLowerCase().includes(c.toLowerCase()) ? `${t} – ${c} | Azeem Fashion` : `${t} | Azeem Fashion`;
};


scheduleStorefrontVisitorTracking("product");

let STORE_INFO = { ...DEFAULT_STORE_INFO };
let COLLECTIONS = [...DEFAULT_COLLECTIONS];
let TROUSER_COLOR_VARIANTS = [...DEFAULT_TROUSERS];
let PRODUCTS = [...DEFAULT_PRODUCTS];
let ACTIVE_THEME = { ...DEFAULT_THEME };

const state = {
  requestedId: "",
  requestedSlug: "",
  requestedColor: "",
  productId: "",
  colorIndex: 0,
  galleryIndex: 0,
  lastSwipeDir: 0,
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
  fbTrackCheckout(items);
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

function findMatchingProduct(idCandidate, slugCandidate) {
  const cleanId = String(idCandidate || "").trim().toLowerCase();
  const cleanSlug = String(slugCandidate || "").trim().toLowerCase();
  if (cleanId) {
    const byId = PRODUCTS.find((p) => String(p.id || "").toLowerCase() === cleanId);
    if (byId) return byId;
  }
  if (cleanSlug) {
    const bySlug = PRODUCTS.find((p) => toProductSlug(p) === cleanSlug);
    if (bySlug) return bySlug;
    // Also support prefix match by SKU inside slug (e.g. af-3p-09-...)
    const bySkuPrefix = PRODUCTS.find((p) =>
      cleanSlug.startsWith(`${String(p.id || "").toLowerCase()}-`)
    );
    if (bySkuPrefix) return bySkuPrefix;
  }
  return null;
}

function getCurrentProduct() {
  return (
    findMatchingProduct(state.productId || state.requestedId, state.requestedSlug) ||
    PRODUCTS[0]
  );
}

function parseInitialParams() {
  const params = new URLSearchParams(window.location.search);
  const pathSlugMatch = window.location.pathname.match(/\/products\/([^/]+)\/?$/i);
  const slugFromPath = pathSlugMatch ? decodeURIComponent(pathSlugMatch[1]).toLowerCase() : "";
  const rawId = params.get("id") || params.get("product") || window.__SEO_PRODUCT_ID__ || "";

  state.requestedId = rawId;
  state.requestedSlug = slugFromPath;
  state.requestedColor = params.get("color") || "";

  const matched = findMatchingProduct(rawId, slugFromPath) || PRODUCTS[0];

  state.productId = matched ? matched.id : "";
  state.qty = Math.max(1, Number(params.get("qty") || 1));

  applyProductDefaults(matched, params.get("size") || "", state.requestedColor);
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
  state.galleryIndex = 0;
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

  // Strictly ONLY this exact product's own color variants (never mix other dresses!)
  const ownColors =
    Array.isArray(prod?.colors) && prod.colors.length
      ? prod.colors
      : [{ name: "Signature Shade", hex: "#d4af37", image: prod?.image }];

  ownColors.forEach((c, idx) => {
    const rawName = String(c?.name || `Shade ${idx + 1}`).trim();
    const key = rawName.toLowerCase();
    if (seenNames.has(key)) return;
    seenNames.add(key);
    options.push({
      type: "own",
      colorIndex: idx,
      productId: prod.id,
      name: rawName,
      hex: c?.hex || "#d4af37",
      image: c?.image || prod.image,
      gallery: Array.isArray(c?.gallery) && c.gallery.length ? c.gallery : null,
      active: idx === state.colorIndex,
    });
  });

  if (options.length && !options.some((o) => o.active)) {
    options[0].active = true;
  }

  return options;
}

function getActiveGalleryItems(prod, colorOptions) {
  const opts = Array.isArray(colorOptions) ? colorOptions : buildColorOptionsForProduct(prod);
  const activeOpt = opts[state.colorIndex] || opts[0] || null;
  const rawGallery =
    opts.length > 1 && Array.isArray(activeOpt?.gallery) && activeOpt.gallery.length > 1
      ? activeOpt.gallery
      : Array.isArray(prod?.gallery) && prod.gallery.length > 1
      ? prod.gallery
      : [];
  return rawGallery.map((g, idx) =>
    typeof g === "string"
      ? { label: `Angle ${idx + 1}`, image: g }
      : { label: g?.label || `Angle ${idx + 1}`, image: g?.image || g?.url || g?.src || prod.image }
  );
}

function preloadAdjacentColorImages(opts, activeIdx) {
  if (!Array.isArray(opts) || opts.length <= 1) return;
  const neighbors = [
    opts[(activeIdx + 1) % opts.length],
    opts[(activeIdx - 1 + opts.length) % opts.length],
  ];
  // Warm the exact WebP the gallery will show (not the heavy JPG), and only once the page is idle
  const warm = () =>
    neighbors.forEach((opt) => {
      if (opt && opt.image) {
        const w = webpVariantUrls(opt.image);
        const pre = new Image();
        pre.decoding = "async";
        pre.src = w ? (window.innerWidth <= 720 && (window.devicePixelRatio || 1) < 2 ? w.sm : w.md) : opt.image;
      }
    });
  if (document.readyState === "complete") setTimeout(warm, 1200);
  else window.addEventListener("load", () => setTimeout(warm, 1800), { once: true });
}

function buildPoseOptionsForProduct(p) {
  if (!p) return [];
  const isMaxiCol = p.collectionId === "jorgat-long-maxi" || p.collectionId === "lawn-long-maxi-3pcs";
  if (!p.showPoseGallery && !isMaxiCol) return [];
  if (!Array.isArray(p.gallery) || p.gallery.length <= 1) return [];
  const seen = new Set();
  const out = [];
  p.gallery.forEach((g, i) => {
    const img = String(g?.image || "").trim();
    if (!img) return;
    const cleanKey = img.split("?")[0];
    if (seen.has(cleanKey)) return;
    seen.add(cleanKey);
    out.push({
      poseIndex: out.length,
      label: String(g?.label || `Pose ${i + 1}`).trim(),
      image: img,
    });
  });
  return out.length > 1 ? out : [];
}

function stepProductColor(direction = 1) {
  const p = getCurrentProduct();
  if (!p) return false;
  const opts = buildColorOptionsForProduct(p);
  const step = direction >= 0 ? 1 : -1;
  if (opts.length > 1) {
    const nextIdx = (state.colorIndex + step + opts.length) % opts.length;
    state.colorIndex = opts[nextIdx].colorIndex;
    state.galleryIndex = 0;
    state.lastSwipeDir = step;
    state.selectedColorName = opts[nextIdx].name;
    state.selectedImage = opts[nextIdx].image || p.image;
    syncUrlBar();
    renderProductPage();
  } else {
    const poses = buildPoseOptionsForProduct(p);
    if (poses.length <= 1) return false;
    const nextPose = (state.galleryIndex + step + poses.length) % poses.length;
    state.galleryIndex = nextPose;
    state.lastSwipeDir = step;
    state.selectedImage = poses[nextPose].image || p.image;
    renderProductPage();
  }

  const lb = document.getElementById("pdp-lightbox");
  const lbImg = document.getElementById("pdp-lightbox-img");
  if (lb && !lb.hidden && lbImg) {
    lbImg.src = state.selectedImage || p.image;
  }
  return true;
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

  document.title = productSeoTitle(p);

  const inStock = p.inStock !== false;
  const colObj = COLLECTIONS.find((c) => c.id === p.collectionId);
  updateProductSeoHead(p, colObj, STORE_INFO);
  const collectionTitle = colObj ? colObj.name : p.collectionName || "Signature Collection";
  const siblings = PRODUCTS.filter((x) => x.collectionId === p.collectionId);
  const designNumber = Math.max(1, siblings.findIndex((x) => x.id === p.id) + 1);
  const designShortLabel = state.selectedColorName
    ? `${p.title} (${state.selectedColorName})`
    : p.title;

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

  // Build color options (multi-color suits) & pose options (multi-pose Maxi showcase)
  const colorOptions = buildColorOptionsForProduct(p);
  const poseOptions = colorOptions.length <= 1 ? buildPoseOptionsForProduct(p) : [];

  if (colorOptions.length > 0 && (state.colorIndex < 0 || state.colorIndex >= colorOptions.length)) {
    state.colorIndex = 0;
  }
  if (poseOptions.length > 0 && (state.galleryIndex < 0 || state.galleryIndex >= poseOptions.length)) {
    state.galleryIndex = 0;
  }

  const activeColorOpt = colorOptions[state.colorIndex] || colorOptions[0] || null;
  if (activeColorOpt) {
    state.selectedColorName = activeColorOpt.name;
    state.selectedImage = activeColorOpt.image || p.image;
  } else {
    state.selectedImage = p.image;
  }

  const activePoseOpt = poseOptions.length > 1 ? poseOptions[state.galleryIndex] || poseOptions[0] : null;
  if (activePoseOpt) {
    state.selectedImage = activePoseOpt.image || state.selectedImage || p.image;
  }

  const mainMediaEl = document.getElementById("pdp-zoom-trigger");
  if (mainMediaEl) {
    mainMediaEl.classList.toggle("is-color-swipeable", colorOptions.length > 1 || poseOptions.length > 1);
  }

  const mainImg = document.getElementById("pdp-main-img");
  if (mainImg) {
    mainImg.style.transform = "";
    applyResponsiveAttrsToElement(mainImg, state.selectedImage || p.image, { eager: true });
    mainImg.alt = `${p.title}${
      activePoseOpt ? ` — ${activePoseOpt.label}` : state.selectedColorName ? ` (${state.selectedColorName})` : ""
    } — Azeem Fashion`;
    if (state.lastSwipeDir !== 0) {
      const cls = state.lastSwipeDir > 0 ? "pdp-img-slide-next" : "pdp-img-slide-prev";
      mainImg.classList.remove("pdp-img-slide-next", "pdp-img-slide-prev");
      void mainImg.offsetWidth;
      mainImg.classList.add(cls);
      state.lastSwipeDir = 0;
    }
  }

  if (colorOptions.length > 1) {
    preloadAdjacentColorImages(colorOptions, state.colorIndex);
  } else if (poseOptions.length > 1) {
    preloadAdjacentColorImages(poseOptions, state.galleryIndex);
  }

  const angleThumbsEl = document.getElementById("pdp-angle-thumbs");
  if (angleThumbsEl) {
    if (poseOptions.length > 1) {
      angleThumbsEl.hidden = false;
      angleThumbsEl.style.display = "";
      angleThumbsEl.classList.add("is-pose-strip");
      angleThumbsEl.innerHTML = poseOptions
        .map(
          (po, idx) => `
            <button
              type="button"
              class="pdp-pose-thumb ${idx === state.galleryIndex ? "active" : ""}"
              data-pose-thumb="${idx}"
              aria-label="${po.label}"
              title="${po.label}"
            >
              <img ${responsiveImgAttrs(po.image, { sizes: "96px", lazy: idx > 1 })} alt="${p.title} — ${po.label}" />
              <span class="pdp-pose-thumb-label">${po.label}</span>
            </button>
          `
        )
        .join("");

      angleThumbsEl.querySelectorAll("[data-pose-thumb]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.getAttribute("data-pose-thumb"));
          if (Number.isNaN(idx) || idx === state.galleryIndex || !poseOptions[idx]) return;
          state.lastSwipeDir = idx > state.galleryIndex ? 1 : -1;
          state.galleryIndex = idx;
          state.selectedImage = poseOptions[idx].image || p.image;
          renderProductPage();
        });
      });
    } else {
      angleThumbsEl.hidden = true;
      angleThumbsEl.style.display = "none";
      angleThumbsEl.classList.remove("is-pose-strip");
      angleThumbsEl.innerHTML = "";
    }
  }

  const angleCounterEl = document.getElementById("pdp-angle-counter");
  const prevArrowEl = document.getElementById("pdp-gallery-prev");
  const nextArrowEl = document.getElementById("pdp-gallery-next");
  const swipeDotsEl = document.getElementById("pdp-swipe-color-dots");
  const loupeEl = document.getElementById("pdp-magnifier-loupe");
  if (loupeEl) {
    const hiResSrc = state.selectedImage || p.image || "";
    loupeEl.dataset.zoomSrc = hiResSrc;
    if (!loupeEl.hidden && hiResSrc) {
      loupeEl.style.backgroundImage = `url("${hiResSrc.replace(/"/g, '\\"')}")`;
    }
  }

  if (colorOptions.length > 1) {
    if (angleCounterEl) {
      angleCounterEl.hidden = false;
      angleCounterEl.style.display = "";
      angleCounterEl.textContent = `${state.colorIndex + 1} / ${colorOptions.length}`;
      angleCounterEl.title = state.selectedColorName || "";
    }
    if (prevArrowEl) {
      prevArrowEl.hidden = false;
      prevArrowEl.style.display = "grid";
    }
    if (nextArrowEl) {
      nextArrowEl.hidden = false;
      nextArrowEl.style.display = "grid";
    }
    if (swipeDotsEl) {
      swipeDotsEl.hidden = false;
      swipeDotsEl.style.display = "inline-flex";
      swipeDotsEl.innerHTML = colorOptions
        .map(
          (opt, idx) => `
            <button
              type="button"
              class="pdp-swipe-dot ${idx === state.colorIndex ? "active" : ""}"
              data-swipe-color-dot="${idx}"
              style="background:${opt.hex || "#d4af37"};"
              aria-label="${opt.name}"
              title="${opt.name}"
            ></button>
          `
        )
        .join("");

      swipeDotsEl.querySelectorAll("[data-swipe-color-dot]").forEach((dotBtn) => {
        dotBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const idx = Number(dotBtn.getAttribute("data-swipe-color-dot"));
          const opt = colorOptions[idx];
          if (!opt || idx === state.colorIndex) return;
          state.lastSwipeDir = idx > state.colorIndex ? 1 : -1;
          state.colorIndex = opt.colorIndex;
          state.galleryIndex = 0;
          state.selectedColorName = opt.name;
          state.selectedImage = opt.image || p.image;
          syncUrlBar();
          renderProductPage();
        });
      });
    }
  } else if (poseOptions.length > 1) {
    if (angleCounterEl) {
      angleCounterEl.hidden = false;
      angleCounterEl.style.display = "";
      angleCounterEl.textContent = `${state.galleryIndex + 1} / ${poseOptions.length} · ${poseOptions[state.galleryIndex].label}`;
      angleCounterEl.title = poseOptions[state.galleryIndex].label || "";
    }
    if (prevArrowEl) {
      prevArrowEl.hidden = false;
      prevArrowEl.style.display = "grid";
    }
    if (nextArrowEl) {
      nextArrowEl.hidden = false;
      nextArrowEl.style.display = "grid";
    }
    if (swipeDotsEl) {
      swipeDotsEl.hidden = false;
      swipeDotsEl.style.display = "inline-flex";
      swipeDotsEl.innerHTML = poseOptions
        .map(
          (po, idx) => `
            <button
              type="button"
              class="pdp-swipe-dot ${idx === state.galleryIndex ? "active" : ""}"
              data-swipe-pose-dot="${idx}"
              style="background:${idx === state.galleryIndex ? "#f5d67b" : "rgba(255,255,255,0.45)"};"
              aria-label="${po.label}"
              title="${po.label}"
            ></button>
          `
        )
        .join("");

      swipeDotsEl.querySelectorAll("[data-swipe-pose-dot]").forEach((dotBtn) => {
        dotBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const idx = Number(dotBtn.getAttribute("data-swipe-pose-dot"));
          const po = poseOptions[idx];
          if (!po || idx === state.galleryIndex) return;
          state.lastSwipeDir = idx > state.galleryIndex ? 1 : -1;
          state.galleryIndex = idx;
          state.selectedImage = po.image || p.image;
          renderProductPage();
        });
      });
    }
  } else {
    if (angleCounterEl) {
      angleCounterEl.hidden = true;
      angleCounterEl.style.display = "none";
    }
    if (prevArrowEl) {
      prevArrowEl.hidden = true;
      prevArrowEl.style.display = "none";
    }
    if (nextArrowEl) {
      nextArrowEl.hidden = true;
      nextArrowEl.style.display = "none";
    }
    if (swipeDotsEl) {
      swipeDotsEl.hidden = true;
      swipeDotsEl.style.display = "none";
      swipeDotsEl.innerHTML = "";
    }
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
  {
    const kSeo = getColSeo(p.collectionId);
    const catEl = document.getElementById("pdp-spec-category");
    if (catEl) catEl.textContent = kSeo ? kSeo.productKw : "Stitched Women's Dress";
    const prEl = document.getElementById("pdp-spec-price");
    if (prEl) prEl.textContent = formatPKR(p.price);
    const seoLine = document.getElementById("pdp-seo-line");
    if (seoLine) seoLine.textContent = productSeoDescription(p);
    const seoTags = document.getElementById("pdp-seo-tags");
    if (seoTags) seoTags.textContent = productTagsText(p);
    const aboutEl = document.getElementById("pdp-about");
    if (aboutEl) aboutEl.innerHTML = renderProductAboutHtml(p, collectionTitle, STORE_INFO);
  }

  // 1. COLOR PHOTO THUMBNAIL STRIP (ONLY shown when THIS SAME DRESS has multiple color photos; NEVER shows other dresses!)
  const designSectionEl = document.getElementById("pdp-design-section");
  const designLabelEl = document.getElementById("pdp-active-design-label");
  const designsStrip = document.getElementById("pdp-designs-strip");
  if (designSectionEl) {
    if (colorOptions.length > 1) {
      designSectionEl.hidden = false;
      designSectionEl.style.display = "";
      const headLabelEl = designSectionEl.querySelector(".pdp-selector-label");
      if (headLabelEl) headLabelEl.textContent = "Available Shades:";
      if (designLabelEl) {
        designLabelEl.textContent = `${state.selectedColorName || colorOptions[0].name} (${state.colorIndex + 1} of ${colorOptions.length})`;
      }
      if (designsStrip) {
        designsStrip.innerHTML = colorOptions
          .map(
            (opt, idx) => `
              <button
                type="button"
                class="pdp-design-card ${opt.active ? "active" : ""}"
                data-select-shade-thumb="${idx}"
                title="${opt.name} — ${p.title}"
              >
                <div class="pdp-design-thumb">
                  <img ${responsiveImgAttrs(opt.image || p.image, { sizes: "96px" })} alt="${p.title} — ${opt.name}" />
                </div>
                <span class="pdp-design-caption">${opt.name}</span>
              </button>
            `
          )
          .join("");

        designsStrip.querySelectorAll("[data-select-shade-thumb]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const opt = colorOptions[Number(btn.getAttribute("data-select-shade-thumb"))];
            if (!opt) return;
            state.lastSwipeDir = opt.colorIndex >= state.colorIndex ? 1 : -1;
            state.colorIndex = opt.colorIndex;
            state.galleryIndex = 0;
            state.selectedColorName = opt.name;
            state.selectedImage = opt.image || p.image;
            syncUrlBar();
            renderProductPage();
          });
        });

        // Scroll ONLY the horizontal shade strip container — NEVER scroll the browser window vertically!
        const activeCard = designsStrip.querySelector(".pdp-design-card.active");
        if (activeCard && designsStrip.scrollWidth > designsStrip.clientWidth) {
          const targetLeft =
            activeCard.offsetLeft - designsStrip.clientWidth / 2 + activeCard.offsetWidth / 2;
          designsStrip.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
        }
      }
    } else {
      designSectionEl.hidden = true;
      designSectionEl.style.display = "none";
      if (designsStrip) designsStrip.innerHTML = "";
    }
  }

  // 2. SELECT COLOR SWATCHES (Strictly ONLY this dress's own colors)
  const colorLabelEl = document.getElementById("pdp-active-color-label");
  const colorSwatchesEl = document.getElementById("pdp-color-swatches");
  if (colorLabelEl) {
    colorLabelEl.textContent = state.selectedColorName || colorOptions[0]?.name || "Signature Shade";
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
        state.colorIndex = opt.colorIndex;
        state.galleryIndex = 0;
        state.selectedColorName = opt.name;
        state.selectedImage = opt.image || p.image;
        syncUrlBar();
        renderProductPage();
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
            <img ${responsiveImgAttrs(item.image, { spotlight: isSpotlight })} alt="${cardAlt(item)}" class="card-main-img" />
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
  return 3;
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
  const gap = window.innerWidth <= 720 ? 12 : 20;
  const perStep = 3;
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
          <img ${responsiveImgAttrs(col.cover, { sizes: "(max-width: 720px) 30vw, 180px" })} alt="${cleanName} — Azeem Fashion" />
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
  fbTrackAddToCart(item);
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

  // Prev/Next Color Arrows + Smooth Touch/Mouse Swipe on Main Photo & Lightbox to Change Dress Color
  document.getElementById("pdp-gallery-prev")?.addEventListener("click", (e) => {
    e.stopPropagation();
    stepProductColor(-1);
  });

  document.getElementById("pdp-gallery-next")?.addEventListener("click", (e) => {
    e.stopPropagation();
    stepProductColor(1);
  });

  const zoomTriggerEl = document.getElementById("pdp-zoom-trigger");
  const lensBtnEl = document.getElementById("pdp-lens-btn");
  const loupeEl = document.getElementById("pdp-magnifier-loupe");

  // Interactive Draggable Magnifying Lens (Bottom-Right Lens Icon -> Drag across outfit to zoom embroidery 2.8x)
  let isLensDragging = false;
  let isLensPinned = false;

  if (zoomTriggerEl && lensBtnEl && loupeEl) {
    const ZOOM_SCALE = 2.8;
    let focalX = 0;
    let focalY = 0;
    let grabOffsetX = 0;
    let grabOffsetY = 0;
    let downClientX = 0;
    let downClientY = 0;
    let movedDist = 0;
    let dragOrigin = ""; // "btn" | "loupe" | "stage"

    const ensureZoomBg = () => {
      const p = getCurrentProduct();
      const src = loupeEl.dataset.zoomSrc || state.selectedImage || p?.image || "";
      if (src) {
        const wanted = `url("${src.replace(/"/g, '\\"')}")`;
        if (loupeEl.style.backgroundImage !== wanted) {
          loupeEl.style.backgroundImage = wanted;
        }
      }
    };

    const positionLoupeAt = (fx, fy) => {
      const rect = zoomTriggerEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const clampedX = Math.max(0, Math.min(rect.width, fx));
      const clampedY = Math.max(0, Math.min(rect.height, fy));
      focalX = clampedX;
      focalY = clampedY;

      const loupeW = loupeEl.offsetWidth || 160;
      const loupeH = loupeEl.offsetHeight || 160;

      // Keep circular loupe comfortably inside/near the image card while centering on (clampedX, clampedY)
      const leftPx = Math.max(-loupeW * 0.22, Math.min(rect.width - loupeW * 0.78, clampedX - loupeW / 2));
      const topPx = Math.max(-loupeH * 0.22, Math.min(rect.height - loupeH * 0.78, clampedY - loupeH / 2));
      loupeEl.style.transform = `translate3d(${leftPx.toFixed(1)}px, ${topPx.toFixed(1)}px, 0)`;

      // Compute exact rendered image geometry for object-fit: cover; object-position: top center (50% 0%)
      const mainImg = document.getElementById("pdp-main-img");
      const natW = mainImg?.naturalWidth || rect.width;
      const natH = mainImg?.naturalHeight || rect.height;
      const coverScale = Math.max(rect.width / natW, rect.height / natH);
      const drawW = natW * coverScale;
      const drawH = natH * coverScale;
      const imgOffX = (rect.width - drawW) * 0.5;
      const imgOffY = 0;

      const imgX = clampedX - imgOffX;
      const imgY = clampedY - imgOffY;

      loupeEl.style.backgroundSize = `${(drawW * ZOOM_SCALE).toFixed(1)}px ${(drawH * ZOOM_SCALE).toFixed(1)}px`;
      loupeEl.style.backgroundPosition = `${(loupeW / 2 - imgX * ZOOM_SCALE).toFixed(1)}px ${(loupeH / 2 - imgY * ZOOM_SCALE).toFixed(1)}px`;
    };

    const openLoupe = (fx, fy) => {
      ensureZoomBg();
      loupeEl.hidden = false;
      zoomTriggerEl.classList.add("is-lens-active");
      positionLoupeAt(fx, fy);
    };

    const closeLoupe = () => {
      isLensDragging = false;
      isLensPinned = false;
      loupeEl.hidden = true;
      lensBtnEl.classList.remove("is-dragging", "is-pinned");
      zoomTriggerEl.classList.remove("is-lens-active");
    };

    const startLensDrag = (clientX, clientY, origin, isTouch) => {
      const rect = zoomTriggerEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      downClientX = clientX;
      downClientY = clientY;
      movedDist = 0;
      dragOrigin = origin;
      isLensDragging = true;

      const relX = clientX - rect.left;
      const relY = clientY - rect.top;

      if (origin === "loupe" && !loupeEl.hidden) {
        grabOffsetX = focalX - relX;
        grabOffsetY = focalY - relY;
      } else {
        grabOffsetX = 0;
        grabOffsetY = isTouch ? -36 : 0;
        if (origin === "stage") {
          openLoupe(relX + grabOffsetX, relY + grabOffsetY);
        }
      }
    };

    const moveLensDrag = (clientX, clientY) => {
      if (!isLensDragging) return;
      const dx = clientX - downClientX;
      const dy = clientY - downClientY;
      movedDist = Math.hypot(dx, dy);

      const rect = zoomTriggerEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      if (dragOrigin === "btn" && loupeEl.hidden) {
        if (movedDist < 5) return;
        lensBtnEl.classList.add("is-dragging");
        openLoupe(clientX - rect.left + grabOffsetX, clientY - rect.top + grabOffsetY);
        return;
      }

      if (!loupeEl.hidden) {
        positionLoupeAt(clientX - rect.left + grabOffsetX, clientY - rect.top + grabOffsetY);
      }
    };

    const endLensDrag = () => {
      if (!isLensDragging) return;
      isLensDragging = false;
      lensBtnEl.classList.remove("is-dragging");

      if (dragOrigin === "btn") {
        if (movedDist < 6) {
          // Quick tap on the Lens button toggles Pinned Lens Mode ON/OFF
          if (isLensPinned) {
            closeLoupe();
          } else {
            isLensPinned = true;
            lensBtnEl.classList.add("is-pinned");
            const rect = zoomTriggerEl.getBoundingClientRect();
            openLoupe(rect.width * 0.5, rect.height * 0.36);
          }
        } else if (!isLensPinned) {
          // Hold-and-drag from corner button finished -> dock lens cleanly back to bottom-right button
          closeLoupe();
        }
      }
      dragOrigin = "";
    };

    // Pointer / Touch / Mouse bindings on #pdp-lens-btn
    lensBtnEl.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      startLensDrag(e.clientX, e.clientY, "btn", false);
    });

    lensBtnEl.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length !== 1) return;
        e.stopPropagation();
        startLensDrag(e.touches[0].clientX, e.touches[0].clientY, "btn", true);
      },
      { passive: true }
    );

    // Dragging the pinned loupe directly or dragging anywhere on stage while pinned
    loupeEl.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      startLensDrag(e.clientX, e.clientY, "loupe", false);
    });

    loupeEl.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length !== 1) return;
        e.stopPropagation();
        startLensDrag(e.touches[0].clientX, e.touches[0].clientY, "loupe", true);
      },
      { passive: true }
    );

    zoomTriggerEl.addEventListener("mousedown", (e) => {
      if (!isLensPinned || e.button !== 0) return;
      if (
        e.target.closest("#pdp-lens-btn") ||
        e.target.closest("#pdp-magnifier-loupe") ||
        e.target.closest("#pdp-wish-btn") ||
        e.target.closest(".pdp-gallery-arrow") ||
        e.target.closest(".pdp-swipe-color-dots")
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      startLensDrag(e.clientX, e.clientY, "stage", false);
    });

    zoomTriggerEl.addEventListener(
      "touchstart",
      (e) => {
        if (!isLensPinned || e.touches.length !== 1) return;
        if (
          e.target.closest("#pdp-lens-btn") ||
          e.target.closest("#pdp-magnifier-loupe") ||
          e.target.closest("#pdp-wish-btn") ||
          e.target.closest(".pdp-gallery-arrow") ||
          e.target.closest(".pdp-swipe-color-dots")
        ) {
          return;
        }
        startLensDrag(e.touches[0].clientX, e.touches[0].clientY, "stage", true);
      },
      { passive: true }
    );

    window.addEventListener("mousemove", (e) => {
      if (!isLensDragging) return;
      moveLensDrag(e.clientX, e.clientY);
    });

    window.addEventListener(
      "touchmove",
      (e) => {
        if (!isLensDragging || e.touches.length !== 1) return;
        if (e.cancelable) e.preventDefault();
        moveLensDrag(e.touches[0].clientX, e.touches[0].clientY);
      },
      { passive: false }
    );

    window.addEventListener("mouseup", endLensDrag);
    window.addEventListener("touchend", endLensDrag, { passive: true });
    window.addEventListener("touchcancel", endLensDrag, { passive: true });
  }

  if (zoomTriggerEl) {
    let startX = 0;
    let startY = 0;
    let deltaX = 0;
    let isTracking = false;
    let isHorizontalSwipe = false;

    const beginSwipe = (x, y) => {
      if (isLensDragging || isLensPinned) {
        isTracking = false;
        return;
      }
      const p = getCurrentProduct();
      if (!p || (buildColorOptionsForProduct(p).length <= 1 && buildPoseOptionsForProduct(p).length <= 1)) {
        isTracking = false;
        return;
      }
      startX = x;
      startY = y;
      deltaX = 0;
      isTracking = true;
      isHorizontalSwipe = false;
    };

    const moveSwipe = (x, y) => {
      if (!isTracking || isLensDragging || isLensPinned) return;
      const dx = x - startX;
      const dy = y - startY;
      deltaX = dx;

      if (!isHorizontalSwipe) {
        if (Math.abs(dy) > 16 && Math.abs(dy) > Math.abs(dx)) {
          // Vertical scroll gesture — let browser scroll naturally
          isTracking = false;
          const img = document.getElementById("pdp-main-img");
          if (img) img.style.transform = "";
          return;
        }
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.1) {
          isHorizontalSwipe = true;
        }
      }

      if (isHorizontalSwipe) {
        const img = document.getElementById("pdp-main-img");
        if (img) {
          const clamped = Math.max(-72, Math.min(72, dx * 0.32));
          img.style.transform = `translateX(${clamped}px)`;
        }
      }
    };

    const finishSwipe = () => {
      if (!isTracking) return;
      isTracking = false;
      const img = document.getElementById("pdp-main-img");
      if (img) img.style.transform = "";

      if (isHorizontalSwipe) {
        if (Math.abs(deltaX) >= 34) {
          // Swipe Left (deltaX < 0) -> Next Color (+1); Swipe Right (deltaX > 0) -> Previous Color (-1)
          stepProductColor(deltaX < 0 ? 1 : -1);
        }
      }
      isHorizontalSwipe = false;
      deltaX = 0;
    };

    zoomTriggerEl.addEventListener(
      "touchstart",
      (e) => {
        if (
          isLensDragging ||
          isLensPinned ||
          e.target.closest("#pdp-lens-btn") ||
          e.target.closest("#pdp-magnifier-loupe") ||
          e.target.closest("#pdp-wish-btn") ||
          e.target.closest(".pdp-gallery-arrow") ||
          e.target.closest(".pdp-swipe-color-dots")
        ) {
          return;
        }
        if (e.touches.length !== 1) return;
        beginSwipe(e.touches[0].clientX, e.touches[0].clientY);
      },
      { passive: true }
    );

    zoomTriggerEl.addEventListener(
      "touchmove",
      (e) => {
        if (!isTracking || isLensDragging || isLensPinned || e.touches.length !== 1) return;
        moveSwipe(e.touches[0].clientX, e.touches[0].clientY);
        if (isHorizontalSwipe && e.cancelable) {
          e.preventDefault();
        }
      },
      { passive: false }
    );

    zoomTriggerEl.addEventListener("touchend", finishSwipe, { passive: true });
    zoomTriggerEl.addEventListener("touchcancel", finishSwipe, { passive: true });

    // Desktop mouse drag support to swipe colors
    zoomTriggerEl.addEventListener("mousedown", (e) => {
      if (
        e.button !== 0 ||
        isLensDragging ||
        isLensPinned ||
        e.target.closest("#pdp-lens-btn") ||
        e.target.closest("#pdp-magnifier-loupe") ||
        e.target.closest("#pdp-wish-btn") ||
        e.target.closest(".pdp-gallery-arrow") ||
        e.target.closest(".pdp-swipe-color-dots")
      ) {
        return;
      }
      beginSwipe(e.clientX, e.clientY);
    });

    window.addEventListener("mousemove", (e) => {
      if (!isTracking) return;
      moveSwipe(e.clientX, e.clientY);
    });

    window.addEventListener("mouseup", () => {
      if (isTracking) finishSwipe();
    });
  }

  // Also allow swiping left/right inside the full-screen zoom Lightbox to change color
  const lightboxEl = document.getElementById("pdp-lightbox");
  if (lightboxEl) {
    let lbStartX = 0;
    let lbStartY = 0;
    let lbActive = false;
    lightboxEl.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length !== 1) return;
        lbStartX = e.touches[0].clientX;
        lbStartY = e.touches[0].clientY;
        lbActive = true;
      },
      { passive: true }
    );
    lightboxEl.addEventListener(
      "touchend",
      (e) => {
        if (!lbActive || !e.changedTouches.length) return;
        lbActive = false;
        const dx = e.changedTouches[0].clientX - lbStartX;
        const dy = e.changedTouches[0].clientY - lbStartY;
        if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          stepProductColor(dx < 0 ? 1 : -1);
        }
      },
      { passive: true }
    );
  }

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
    if (e.key === "ArrowLeft") stepProductColor(-1);
    if (e.key === "ArrowRight") stepProductColor(1);
  });
}

function mergeProductsWithDefaults(liveProducts) {
  if (!Array.isArray(liveProducts) || !liveProducts.length) return [...DEFAULT_PRODUCTS];
  const filteredLive = liveProducts.filter(
    (p) =>
      !/^(af-jm-01|af-3p-0[2-8]|af-l2-0[1-8]|af-cs-0[1-8]|af-lm-0[1-8])$/i.test(
        String(p?.id || "").trim()
      )
  );
  const byId = new Map(filteredLive.map((p) => [String(p.id || "").toLowerCase(), p]));
  const merged = [...filteredLive];
  DEFAULT_PRODUCTS.forEach((defProd) => {
    const key = String(defProd.id || "").toLowerCase();
    if (!byId.has(key)) {
      merged.unshift(defProd);
    } else {
      // Ensure newly added multi-color images, multi-angle galleries & updated catalog specs stay synced
      const existing = byId.get(key);
      if (
        ["af-3p-01", "af-3p-09", "af-3p-10", "af-3p-11", "af-3p-12", "af-3p-13", "af-fs-09", "af-kp-07"].includes(key) ||
        /^af-jm-(09|1[0-2])$/.test(key) ||
        /^af-kp-(09|1\d|2[0-5])$/.test(key) ||
        /^af-lm-(09|1[0-9])$/.test(key) ||
        /^af-l2-(09|1[0-6])$/.test(key) ||
        /^af-cs-(09|1[0-2])$/.test(key) ||
        /^af-(jn|tr)-0[1-8]$/.test(key)
      ) {
        Object.assign(existing, {
          collectionId: defProd.collectionId,
          collectionName: defProd.collectionName,
          title: defProd.title,
          price: defProd.price,
          comparePrice: defProd.comparePrice,
          craftLabel: defProd.craftLabel,
          fabric: defProd.fabric,
          badge: defProd.badge,
          description: defProd.description,
          alsoInCollections: defProd.alsoInCollections,
          colors: defProd.colors,
          image: defProd.image,
          ogImage: defProd.ogImage,
          gallery: defProd.gallery,
          image: defProd.image,
        });
      } else {
        if (Array.isArray(defProd.gallery) && defProd.gallery.length > 1) {
          existing.gallery = defProd.gallery;
        }
        if (Array.isArray(defProd.colors) && defProd.colors.length > 0) {
          existing.colors = defProd.colors;
        }
        if (defProd.image) existing.image = defProd.image;
        if (defProd.ogImage) existing.ogImage = defProd.ogImage;
      }
    }
  });
  return merged;
}

function hydrateFromState(s) {
  if (!s) return;
  const prevSize = state.selectedSize;
  const prevColor = state.selectedColorName || state.requestedColor;
  if (s.storeInfo) STORE_INFO = { ...DEFAULT_STORE_INFO, ...s.storeInfo };
  initFacebookPixel(STORE_INFO);
  if (s.theme) ACTIVE_THEME = { ...DEFAULT_THEME, ...s.theme };
  if (Array.isArray(s.collections) && s.collections.length) {
    const defColMap = new Map(DEFAULT_COLLECTIONS.map((c) => [c.id, c]));
    COLLECTIONS = s.collections.map((c) => {
      const dc = defColMap.get(c.id);
      return dc ? { ...c, name: dc.name, urduHint: dc.urduHint, cover: dc.cover } : c;
    });
  }
  if (Array.isArray(s.trouserVariants) && s.trouserVariants.length) {
    TROUSER_COLOR_VARIANTS = [...DEFAULT_TROUSERS];
  }
  if (Array.isArray(s.products) && s.products.length) {
    PRODUCTS = mergeProductsWithDefaults(s.products);
  }

  // Always prioritize the URL's requestedId / requestedSlug so async state never switches to a wrong product!
  const matched =
    findMatchingProduct(state.requestedId || state.productId, state.requestedSlug) ||
    findMatchingProduct(state.productId, "") ||
    PRODUCTS[0];

  if (matched) {
    state.productId = matched.id;
    applyProductDefaults(matched, prevSize, prevColor);
    fbTrackViewContent(matched, state.selectedColorName);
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

// v108 — mobile: hide the fixed header while scrolling down so header + sticky
// buy bar never cover more than ~15% of the screen; it returns on scroll up.
(() => {
  if (typeof window === "undefined" || !window.matchMedia) return;
  const mq = window.matchMedia("(max-width: 720px)");
  let lastY = window.scrollY || 0;
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY || 0;
      const hide = mq.matches && y > 240 && y > lastY + 4 && !document.body.classList.contains("menu-open");
      if (hide) document.body.classList.add("af-hide-header");
      else if (y < lastY - 4 || y <= 240 || !mq.matches) document.body.classList.remove("af-hide-header");
      lastY = y;
      ticking = false;
    });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
})();
