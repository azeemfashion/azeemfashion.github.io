import {
  STORE_INFO as DEFAULT_STORE_INFO,
  COLLECTIONS as DEFAULT_COLLECTIONS,
  TROUSER_COLOR_VARIANTS as DEFAULT_TROUSERS,
  PRODUCTS as DEFAULT_PRODUCTS,
  DEFAULT_THEME,
  orderHomeSections,
} from "./catalog.js?v=110";
import {
  loadStoreState,
  subscribeToLiveUpdates,
  applyThemeToDocument,
  buildMultiItemWhatsAppBuyUrl,
  formatPKR,
} from "./store-service.js?v=110";
import { responsiveImgAttrs, applyResponsiveAttrsToElement } from "./perf-media.js?v=110";
import { scheduleStorefrontVisitorTracking } from "./visitor-analytics.js?v=63";
import { initFacebookPixel, fbTrackCheckout, fbTrackSearch } from "./fb-pixel.js?v=110";
// v106: keyword-rich image alt (product title + collection type), no stuffing
const cardAlt = (p) => {
  const c = String((p && p.collectionName) || "").replace(/\s*\(All Colors\)/i, "").trim();
  const t = String((p && p.title) || "");
  return c && !t.toLowerCase().includes(c.toLowerCase()) ? `${t} – ${c} | Azeem Fashion` : `${t} | Azeem Fashion`;
};


let isPageLoadedReady = document.readyState === "complete";
const onAfterPageSettledCallbacks = [];
function runAfterPageSettled(fn, delayMs = 2600) {
  if (isPageLoadedReady) {
    setTimeout(fn, delayMs);
  } else {
    onAfterPageSettledCallbacks.push(() => setTimeout(fn, delayMs));
  }
}
window.addEventListener(
  "load",
  () => {
    isPageLoadedReady = true;
    while (onAfterPageSettledCallbacks.length) {
      const cb = onAfterPageSettledCallbacks.shift();
      cb();
    }
  },
  { once: true }
);

runAfterPageSettled(() => scheduleStorefrontVisitorTracking("home"), 1200);

// ==========================================================================
// DYNAMIC STORE DATA (SYNCED WITH SELLER DASHBOARD)
// ==========================================================================
let STORE_INFO = { ...DEFAULT_STORE_INFO };
let COLLECTIONS = [...DEFAULT_COLLECTIONS];
let TROUSER_COLOR_VARIANTS = [...DEFAULT_TROUSERS];
let PRODUCTS = [...DEFAULT_PRODUCTS];
let ACTIVE_THEME = { ...DEFAULT_THEME };

const state = {
  activeCollection: "all",
  activeCraft: "all",
  searchQuery: "",
  sortBy: "featured",
  trouserStudioIndex: 0,
  trouserStudioSize: "M",
  wishlist: JSON.parse(localStorage.getItem("af_wishlist") || "[]"),
  cart: JSON.parse(localStorage.getItem("af_cart") || "[]"),
  deepLinkHandled: false,
};

function saveCart() {
  localStorage.setItem("af_cart", JSON.stringify(state.cart));
  updateCartUI();
}

let toastTimer = null;
function showToast(message) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3000);
}

// Non-blocking background log so Seller Dashboard sees WhatsApp Buy clicks
function logWhatsAppBuyClick(items) {
  fbTrackCheckout(items);
  try {
    const subtotal = items.reduce((s, i) => s + Number(i.price) * Number(i.qty || 1), 0);
    const payload = JSON.stringify({
      source: "WhatsApp Direct Buy Click",
      status: "WhatsApp Inquiry",
      customer: {
        name: "WhatsApp Customer",
        phone: "Via WhatsApp Chat",
        city: "WhatsApp Order",
        address: "Customer shifted directly to WhatsApp (+92 331 2206617)",
        paymentMethod: "WhatsApp Direct Order",
        notes: "Clicked Buy Now -> Shifted to WhatsApp with Product Link",
      },
      items,
      subtotal,
      deliveryFee: 0,
      total: subtotal,
    });
    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: "application/json" });
      navigator.sendBeacon("./api/orders", blob);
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

// ==========================================================================
// APPLY DYNAMIC THEME, HERO & STORE SETTINGS
// ==========================================================================
function applyDynamicStoreShell() {
  applyThemeToDocument(ACTIVE_THEME, document);

  if (ACTIVE_THEME.seoTitle) document.title = ACTIVE_THEME.seoTitle;
  if (ACTIVE_THEME.seoDescription) {
    const md = document.querySelector('meta[name="description"]');
    if (md && md.getAttribute("content") !== ACTIVE_THEME.seoDescription) md.setAttribute("content", ACTIVE_THEME.seoDescription);
  }

  const taglineEl = document.getElementById("header-tagline-text");
  if (taglineEl) {
    taglineEl.textContent = `✦ ${STORE_INFO.tagline || "The Smart Choice"} ✦`;
  }

  // Reorder Homepage Sections dynamically if customized in Shopify Theme Editor
  const mainEl = document.getElementById("top");
  const secMap = {
    hero: document.querySelector(".hero-slideshow-section"),
    collections: document.getElementById("collections"),
    catalog: document.getElementById("catalog"),
    reviews: document.getElementById("reviews"),
    boutique: document.getElementById("boutique"),
  };
  if (mainEl && Array.isArray(ACTIVE_THEME.homeSectionOrder)) {
    const desiredNodes = ACTIVE_THEME.homeSectionOrder.map((k) => secMap[k]).filter(Boolean);
    const currentNodes = Array.from(mainEl.children).filter((el) => desiredNodes.includes(el));
    const orderChanged =
      desiredNodes.length !== currentNodes.length ||
      desiredNodes.some((el, i) => el !== currentNodes[i]);
    if (orderChanged) {
      desiredNodes.forEach((el) => mainEl.appendChild(el));
    }
  }

  // Section Visibility Toggles
  if (secMap.hero) secMap.hero.style.display = ACTIVE_THEME.showHeroSection === false ? "none" : "";
  if (secMap.collections) {
    secMap.collections.style.display = ACTIVE_THEME.showCollectionsSection === false ? "none" : "";
    const eye = secMap.collections.querySelector(".section-eyebrow");
    const ttl = secMap.collections.querySelector(".section-title");
    if (eye && ACTIVE_THEME.collectionsEyebrow !== undefined) eye.textContent = ACTIVE_THEME.collectionsEyebrow;
    if (ttl && ACTIVE_THEME.collectionsHeading) ttl.innerHTML = ACTIVE_THEME.collectionsHeading;
  }
  if (secMap.catalog) {
    secMap.catalog.style.display = ACTIVE_THEME.showCatalogSection === false ? "none" : "";
  }
  if (secMap.reviews) {
    secMap.reviews.style.display = ACTIVE_THEME.showReviewsSection === false ? "none" : "";
    const eye = secMap.reviews.querySelector(".section-eyebrow");
    const ttl = secMap.reviews.querySelector(".section-title");
    if (eye && ACTIVE_THEME.reviewsEyebrow !== undefined) eye.textContent = ACTIVE_THEME.reviewsEyebrow;
    if (ttl && ACTIVE_THEME.reviewsHeading) ttl.innerHTML = ACTIVE_THEME.reviewsHeading;
  }
  if (secMap.boutique) {
    secMap.boutique.style.display = ACTIVE_THEME.showBoutiqueSection === false ? "none" : "";
    const eye = secMap.boutique.querySelector(".section-eyebrow");
    const ttl = secMap.boutique.querySelector(".section-title");
    if (eye && ACTIVE_THEME.boutiqueEyebrow !== undefined) eye.textContent = ACTIVE_THEME.boutiqueEyebrow;
    if (ttl && ACTIVE_THEME.boutiqueHeading) ttl.innerHTML = ACTIVE_THEME.boutiqueHeading;
    const galGrid = document.getElementById("boutique-photos-grid");
    if (galGrid) galGrid.style.display = ACTIVE_THEME.showBoutiqueGallery === false ? "none" : "";
    const mapBox = secMap.boutique.querySelector(".compact-map-box");
    if (mapBox) mapBox.style.display = ACTIVE_THEME.showGoogleMap === false ? "none" : "";
    const addrHeading = secMap.boutique.querySelector(".compact-loc-heading");
    if (addrHeading && STORE_INFO.mallName) {
      addrHeading.textContent = STORE_INFO.addressShort || "Basera Shopping Mall, Chowrangi Street, Block 17, Gulistan-e-Johar, Karachi";
    }
  }

  renderAndSetupHeroSlideshow();

  const trouserSec = document.getElementById("trouser-studio");
  if (trouserSec) trouserSec.style.display = ACTIVE_THEME.showTrouserStudio === false ? "none" : "";

  const waClean = String(STORE_INFO.whatsappNumber || "923312206617").replace(/\D/g, "");
  const floatWa = document.getElementById("floating-wa-btn");
  if (floatWa) {
    floatWa.style.display = ACTIVE_THEME.showFloatingWhatsApp === false ? "none" : "";
    floatWa.href = `https://wa.me/${waClean}?text=${encodeURIComponent(
      `Assalam-o-Alaikum ${STORE_INFO.name}! Mujhe website (${STORE_INFO.domain || "azeemfashion.github.io"}) se suits ki details chahiye.`
    )}`;
  }

  const footerDomain = document.getElementById("footer-domain-label");
  if (footerDomain) footerDomain.textContent = STORE_INFO.domain || "azeemfashion.github.io";

  const footerBottomSpans = document.querySelectorAll(".footer-bottom span");
  if (footerBottomSpans[0] && ACTIVE_THEME.footerCopyright) {
    footerBottomSpans[0].textContent = ACTIVE_THEME.footerCopyright;
  }
  const sellerPill = document.querySelector(".seller-footer-pill");
  if (sellerPill) {
    sellerPill.style.display = ACTIVE_THEME.showSellerFooterLink === true ? "" : "none";
  }
}

// Secret Owner-Only Access Gesture (5 rapid taps on Brand Logo or Ctrl+Shift+S)
(function bindSecretOwnerPortalGesture() {
  let tapCount = 0;
  let tapResetTimer = null;
  const brandLogo = document.querySelector(".brand-logo");
  if (brandLogo) {
    brandLogo.addEventListener("click", (e) => {
      tapCount += 1;
      if (tapCount > 1) {
        e.preventDefault();
      }
      if (tapResetTimer) clearTimeout(tapResetTimer);
      if (tapCount >= 5) {
        tapCount = 0;
        window.location.href = "./seller.html";
        return;
      }
      tapResetTimer = setTimeout(() => {
        tapCount = 0;
      }, 2200);
    });
  }
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "s") {
      e.preventDefault();
      window.location.href = "./seller.html";
    }
  });
})();

// ==========================================================================
// 0. PURE TEXT-FREE LUXURY HERO SLIDESHOW (AUTO-PLAY + TOUCH SWIPE)
// ==========================================================================
let heroTimer = null;
let heroResumeTimer = null;
let heroPaused = false;
let heroBound = false;
let heroIndex = 0;

function getHeroBannerList() {
  if (Array.isArray(ACTIVE_THEME.heroBanners) && ACTIVE_THEME.heroBanners.length) {
    return ACTIVE_THEME.heroBanners;
  }
  return [
    "./images/hero-banner-1.jpg",
    "./images/hero-banner-2.jpg",
    "./images/hero-banner-3.jpg",
    "./images/hero-banner-4.jpg",
  ];
}

let heroDeferredHydrated = false;
function hydrateDeferredHeroSlides(track) {
  if (heroDeferredHydrated || !track) return;
  heroDeferredHydrated = true;
  track.querySelectorAll("img[data-hero-src]").forEach((img) => {
    const s = img.getAttribute("data-hero-src");
    const ss = img.getAttribute("data-hero-srcset");
    const sz = img.getAttribute("data-hero-sizes");
    if (sz) img.sizes = sz;
    if (ss) img.srcset = ss;
    if (s) img.src = s;
    img.removeAttribute("data-hero-src");
    img.removeAttribute("data-hero-srcset");
    img.removeAttribute("data-hero-sizes");
  });
}

function renderAndSetupHeroSlideshow() {
  const track = document.getElementById("hero-slider-track");
  const dotsWrap = document.getElementById("hero-dots");
  const frame = document.getElementById("hero-slider-frame");
  if (!track || !dotsWrap) return;

  const banners = getHeroBannerList();
  const links = Array.isArray(ACTIVE_THEME.heroBannerLinks) ? ACTIVE_THEME.heroBannerLinks : [];
  const defaultList = [
    "./images/hero-banner-1.jpg",
    "./images/hero-banner-2.jpg",
    "./images/hero-banner-3.jpg",
    "./images/hero-banner-4.jpg",
  ];
  const isDefaultHero =
    banners.length === 4 &&
    banners.every((b, i) => (typeof b === "string" ? b : b?.image) === defaultList[i]);
  const existingDefaultSlides = track.querySelectorAll("a.hero-slide[data-default-hero]");

  if (isDefaultHero && existingDefaultSlides.length === 4) {
    // Preserve static DOM <a><img></a> nodes so Hero LCP element is NEVER detached!
    existingDefaultSlides.forEach((a, idx) => {
      const href = (typeof banners[idx] === "object" && banners[idx]?.link) || links[idx] || "#catalog";
      if (a.getAttribute("href") !== href) a.setAttribute("href", href);
    });
  } else {
    heroDeferredHydrated = false;
    track.innerHTML = banners
      .map((item, idx) => {
        const src = typeof item === "string" ? item : item?.image || "./images/hero-banner-1.jpg";
        const href = (typeof item === "object" && item?.link) || links[idx] || "#catalog";
        const hm = String(src).match(/hero-banner-([1-4])\.jpg$/i);
        if (hm) {
          const n = hm[1];
          const heroAlts = {
            "1": "Azeem Fashion Crimson Zari Embroidered 3 Pcs Festive Suit — Luxury Women's Boutique Karachi",
            "2": "Azeem Fashion Ivory & Gold Couture Formal Dress — Gulistan-e-Johar Karachi",
            "3": "Azeem Fashion Signature Stitched Lawn & Co-Ord Collection — Basera Shopping Mall Karachi",
            "4": "Azeem Fashion Royal Festive & Farshi Shalwar Showcase — Karachi Pakistan",
          };
          const altText = heroAlts[n] || `Azeem Fashion Couture Banner ${idx + 1}`;
          if (idx === 0) {
            return `<a href="${href}" class="hero-slide" aria-label="Azeem Fashion Showcase 1"><img src="./images/webp-hero/hero-banner-${n}-mobp.webp?v=110" srcset="./images/webp-hero/hero-banner-${n}-mobp.webp?v=110 728w, ./images/webp-hero/hero-banner-${n}-desk.webp?v=110 1440w" sizes="(max-width: 720px) 96vw, 1280px" width="1280" height="1424" alt="${altText}" fetchpriority="high" /></a>`;
          }
          return `<a href="${href}" class="hero-slide" aria-label="Azeem Fashion Showcase ${idx + 1}"><img src="./images/webp-hero/hero-banner-${n}-mobp.webp?v=110" srcset="./images/webp-hero/hero-banner-${n}-mobp.webp?v=110 728w, ./images/webp-hero/hero-banner-${n}-desk.webp?v=110 1440w" sizes="(max-width: 720px) 96vw, 1280px" width="1280" height="1424" alt="${altText}" loading="lazy" decoding="async" /></a>`;
        }
        return `
        <a href="${href}" class="hero-slide" aria-label="Azeem Fashion Showcase ${idx + 1}">
          <img src="${src}" alt="Azeem Fashion Couture Banner ${idx + 1}" ${
          idx === 0 ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'
        } />
        </a>
      `;
      })
      .join("");
  }

  runAfterPageSettled(() => hydrateDeferredHeroSlides(track), 4500);

  dotsWrap.innerHTML = banners
    .map(
      (_, idx) =>
        `<span class="hero-dot ${
          idx === heroIndex ? "active" : ""
        }" data-hero-idx="${idx}"></span>`
    )
    .join("");

  const goToHeroSlide = (idx) => {
    hydrateDeferredHeroSlides(track);
    const count = banners.length;
    heroIndex = ((idx % count) + count) % count;
    requestAnimationFrame(() => {
      track.scrollTo({ left: heroIndex * track.clientWidth, behavior: "smooth" });
    });
    dotsWrap.querySelectorAll(".hero-dot").forEach((d, i) => {
      d.classList.toggle("active", i === heroIndex);
    });
  };

  dotsWrap.querySelectorAll("[data-hero-idx]").forEach((dot) => {
    dot.addEventListener("click", () => {
      goToHeroSlide(Number(dot.getAttribute("data-hero-idx") || 0));
      pauseHeroTemporarily();
    });
  });

  clearInterval(heroTimer);
  if (ACTIVE_THEME.heroAutoplay !== false && banners.length > 1) {
    const heroIntervalMs = Math.max(1500, Number(ACTIVE_THEME.heroSpeedSec || 3) * 1000);
    runAfterPageSettled(() => {
      clearInterval(heroTimer);
      heroTimer = setInterval(() => {
        if (!heroPaused && !document.hidden) {
          goToHeroSlide(heroIndex + 1);
        }
      }, heroIntervalMs);
    }, 4800);
  }

  if (heroBound) return;
  heroBound = true;

  const pauseHeroTemporarily = (ms = 4200) => {
    heroPaused = true;
    clearTimeout(heroResumeTimer);
    heroResumeTimer = setTimeout(() => {
      heroPaused = false;
    }, ms);
  };

  track.addEventListener(
    "scroll",
    () => {
      hydrateDeferredHeroSlides(track);
      if (!track.clientWidth) return;
      const idx = Math.round(track.scrollLeft / track.clientWidth);
      if (idx !== heroIndex && idx >= 0 && idx < getHeroBannerList().length) {
        heroIndex = idx;
        dotsWrap.querySelectorAll(".hero-dot").forEach((d, i) => {
          d.classList.toggle("active", i === heroIndex);
        });
      }
    },
    { passive: true }
  );

  track.addEventListener("touchstart", () => {
    hydrateDeferredHeroSlides(track);
    heroPaused = true;
    clearTimeout(heroResumeTimer);
  }, { passive: true });
  track.addEventListener("touchend", () => pauseHeroTemporarily(4000), { passive: true });

  if (frame) {
    frame.addEventListener("mouseenter", () => {
      hydrateDeferredHeroSlides(track);
      heroPaused = true;
    });
    frame.addEventListener("mouseleave", () => {
      heroPaused = false;
    });
  }

  document.getElementById("hero-prev-btn")?.addEventListener("click", () => {
    goToHeroSlide(heroIndex - 1);
    pauseHeroTemporarily();
  });

  document.getElementById("hero-next-btn")?.addEventListener("click", () => {
    goToHeroSlide(heroIndex + 1);
    pauseHeroTemporarily();
  });
}

// ==========================================================================
// 1. RENDER 13 COLLECTIONS — CLEAN IMAGE + SIMPLE NAME BELOW + SWIPY AUTO-PLAY CAROUSEL
// ==========================================================================
let carouselAutoTimer = null;
let carouselResumeTimer = null;
let carouselPaused = false;
let carouselBound = false;

function renderCollectionsGrid() {
  const track = document.getElementById("collections-bento");
  if (!track) return;

  const existingDefaultCards = track.querySelectorAll("button.collection-slide-card[data-default-col]");
  const isUnchangedDefault =
    existingDefaultCards.length === COLLECTIONS.length &&
    COLLECTIONS.every(
      (col, idx) =>
        existingDefaultCards[idx]?.getAttribute("data-select-collection") === col.id &&
        col.cover === DEFAULT_COLLECTIONS[idx]?.cover &&
        col.name === DEFAULT_COLLECTIONS[idx]?.name
    );

  if (isUnchangedDefault) {
    existingDefaultCards.forEach((btn) => {
      const colId = btn.getAttribute("data-select-collection");
      btn.classList.toggle("active", state.activeCollection === colId);
      if (!btn.dataset.boundClick) {
        btn.dataset.boundClick = "1";
        btn.addEventListener("click", () => {
          selectCollectionAndScroll(colId);
        });
      }
    });
  } else {
    track.innerHTML = COLLECTIONS.map((col) => {
      const cleanName = String(col.name || "").replace(/\s*\(All Colors\)/i, "");
      const isActive = state.activeCollection === col.id;
      return `
        <button
          type="button"
          class="collection-slide-card ${isActive ? "active" : ""}"
          data-select-collection="${col.id}"
        >
          <div class="collection-slide-img-wrap">
            <img ${responsiveImgAttrs(col.cover, { sizes: "(max-width: 720px) 30vw, 180px" })} alt="${cleanName} — Azeem Fashion" />
          </div>
          <span class="collection-slide-name">${cleanName}</span>
        </button>
      `;
    }).join("");

    track.querySelectorAll("[data-select-collection]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectCollectionAndScroll(btn.getAttribute("data-select-collection"));
      });
    });
  }

  renderCarouselDots();
  setupCollectionsCarousel();
}

function getCarouselPerView() {
  return 3;
}

function renderCarouselDots() {
  const dotsWrap = document.getElementById("collections-carousel-dots");
  const track = document.getElementById("collections-bento");
  if (!dotsWrap || !track) return;

  requestAnimationFrame(() => {
    const perView = getCarouselPerView();
    const pageCount = Math.max(1, Math.ceil(COLLECTIONS.length / perView));
    const existingDots = dotsWrap.querySelectorAll(".carousel-dot");
    if (existingDots.length !== pageCount) {
      dotsWrap.innerHTML = Array.from({ length: pageCount })
        .map(
          (_, idx) =>
            `<span class="carousel-dot ${idx === 0 ? "active" : ""}" data-carousel-page="${idx}"></span>`
        )
        .join("");
    }

    dotsWrap.querySelectorAll("[data-carousel-page]").forEach((dot) => {
      if (dot.dataset.boundClick) return;
      dot.dataset.boundClick = "1";
      dot.addEventListener("click", () => {
        const pageIdx = Number(dot.getAttribute("data-carousel-page") || 0);
        const stepWidth = track.clientWidth;
        track.scrollTo({ left: pageIdx * stepWidth, behavior: "smooth" });
        pauseCarouselTemporarily();
      });
    });
  });
}

let carouselDotRaf = 0;
function updateActiveCarouselDot() {
  if (carouselDotRaf) return;
  carouselDotRaf = requestAnimationFrame(() => {
    carouselDotRaf = 0;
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

function stepCollectionsCarousel(direction = 1) {
  const track = document.getElementById("collections-bento");
  if (!track) return;
  const cards = track.querySelectorAll(".collection-slide-card");
  if (!cards.length) return;

  const cardRect = cards[0].getBoundingClientRect();
  const gap = window.innerWidth <= 720 ? 12 : 20;
  // Advance by 3 cards (shows next clean trio of round collections)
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

function pauseCarouselTemporarily(resumeMs = 4500) {
  carouselPaused = true;
  clearTimeout(carouselResumeTimer);
  carouselResumeTimer = setTimeout(() => {
    carouselPaused = false;
  }, resumeMs);
}

function setupCollectionsCarousel() {
  const track = document.getElementById("collections-bento");
  const shell = document.getElementById("collections-carousel-shell");
  if (!track) return;

  clearInterval(carouselAutoTimer);
  if (ACTIVE_THEME.collectionsAutoplay !== false) {
    const colIntervalMs = Math.max(1200, Number(ACTIVE_THEME.collectionsSpeedSec || 2.8) * 1000);
    runAfterPageSettled(() => {
      clearInterval(carouselAutoTimer);
      carouselAutoTimer = setInterval(() => {
        if (!carouselPaused && !document.hidden) {
          stepCollectionsCarousel(1);
        }
      }, colIntervalMs);
    }, 5000);
  }

  if (carouselBound) return;
  carouselBound = true;

  track.addEventListener("scroll", () => updateActiveCarouselDot(), { passive: true });
  track.addEventListener("touchstart", () => {
    carouselPaused = true;
    clearTimeout(carouselResumeTimer);
  }, { passive: true });
  track.addEventListener("touchend", () => pauseCarouselTemporarily(4200), { passive: true });
  track.addEventListener("pointerdown", () => pauseCarouselTemporarily(4200), { passive: true });

  if (shell) {
    shell.addEventListener("mouseenter", () => {
      carouselPaused = true;
    });
    shell.addEventListener("mouseleave", () => {
      carouselPaused = false;
    });
  }

  document.getElementById("collections-prev-btn")?.addEventListener("click", () => {
    stepCollectionsCarousel(-1);
    pauseCarouselTemporarily(5000);
  });

  document.getElementById("collections-next-btn")?.addEventListener("click", () => {
    stepCollectionsCarousel(1);
    pauseCarouselTemporarily(5000);
  });

  window.addEventListener("resize", () => {
    renderCarouselDots();
    updateActiveCarouselDot();
  });
}

function selectCollectionAndScroll(colId) {
  state.activeCollection = colId;
  renderCollectionsGrid();
  const targetSec = document.getElementById(`sec-${colId}`) || document.getElementById("catalog");
  targetSec?.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ==========================================================================
// 2. INTERACTIVE 5-COLOR TROUSER STUDIO PREVIEW (LINKS TO PRODUCT PAGE)
// ==========================================================================
function renderTrouserStudio() {
  const active = TROUSER_COLOR_VARIANTS[state.trouserStudioIndex] || TROUSER_COLOR_VARIANTS[0];
  if (!active) return;

  const imgEl = document.getElementById("trouser-studio-img");
  const dotEl = document.getElementById("trouser-studio-dot");
  const labelEl = document.getElementById("trouser-studio-pill-text");
  const titleEl = document.getElementById("trouser-studio-color-title");
  const priceEl = document.getElementById("trouser-studio-price");
  const fabricEl = document.getElementById("trouser-studio-fabric");
  const detailEl = document.getElementById("trouser-studio-detail");
  const swatchesWrap = document.getElementById("trouser-swatches-row");
  const sizesWrap = document.getElementById("trouser-size-row");
  const openPageBtn = document.getElementById("trouser-open-page-btn");

  if (!imgEl || !swatchesWrap) return;

  applyResponsiveAttrsToElement(imgEl, active.image, {
    sizes: "(max-width: 720px) 92vw, 480px",
  });
  imgEl.alt = `${active.label} Ladies Trouser — Azeem Fashion`;
  imgEl.style.cursor = "pointer";
  dotEl.style.background = active.hex;
  labelEl.textContent = `Selected: ${active.colorName}`;
  titleEl.textContent = `${active.label} Tailored Trouser`;
  priceEl.textContent = formatPKR(active.price);
  fabricEl.textContent = active.fabric;
  detailEl.textContent = active.detail;

  const productPageUrl = `./product.html?id=${encodeURIComponent(
    active.productId
  )}&color=${encodeURIComponent(active.colorName)}&size=${encodeURIComponent(
    state.trouserStudioSize
  )}`;

  if (openPageBtn) {
    openPageBtn.href = productPageUrl;
  }
  imgEl.onclick = () => {
    window.location.href = productPageUrl;
  };

  swatchesWrap.innerHTML = TROUSER_COLOR_VARIANTS.map(
    (v, idx) => `
      <button
        type="button"
        class="trouser-swatch-btn ${idx === state.trouserStudioIndex ? "active" : ""}"
        data-trouser-idx="${idx}"
      >
        <span class="swatch-circle" style="background:${v.hex};"></span>
        <span>${v.colorName}</span>
      </button>
    `
  ).join("");

  swatchesWrap.querySelectorAll("[data-trouser-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.trouserStudioIndex = Number(btn.getAttribute("data-trouser-idx"));
      renderTrouserStudio();
    });
  });

  const sizes = ["S", "M", "L", "XL"];
  if (sizesWrap) {
    sizesWrap.innerHTML =
      `<span style="font-size:0.82rem;color:var(--text-muted);margin-right:4px;">Preview Size:</span>` +
      sizes
        .map(
          (s) => `
          <button type="button" class="size-chip ${
            state.trouserStudioSize === s ? "active" : ""
          }" data-trouser-size="${s}">${s}</button>
        `
        )
        .join("");

    sizesWrap.querySelectorAll("[data-trouser-size]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.trouserStudioSize = btn.getAttribute("data-trouser-size");
        renderTrouserStudio();
      });
    });
  }
}

// ==========================================================================
// 3. CATALOG FILTERING & EDITORIAL 2-UP + OCCASIONAL SINGLE MINIMAL PRODUCT CARDS
//    (Home Page shows ONLY Image + Price below; clicking opens dedicated product.html)
// ==========================================================================
function renderCategoryPills() {
  const wrap = document.getElementById("category-tabs");
  if (!wrap) return;

  const allPill = `
    <button type="button" class="cat-pill ${
      state.activeCollection === "all" ? "active" : ""
    }" data-cat-pill="all">
      <span>All Collections</span>
      <span class="cat-pill-count">${PRODUCTS.length}</span>
    </button>
  `;

  const matchesCol = (p, colId) =>
    p.collectionId === colId ||
    (Array.isArray(p.alsoInCollections) && p.alsoInCollections.includes(colId));

  const colPills = COLLECTIONS.map((col) => {
    const count = PRODUCTS.filter((p) => matchesCol(p, col.id)).length;
    return `
      <button type="button" class="cat-pill ${
        state.activeCollection === col.id ? "active" : ""
      }" data-cat-pill="${col.id}">
        <span>${col.name}</span>
        <span class="cat-pill-count">${count}</span>
      </button>
    `;
  }).join("");

  wrap.innerHTML = allPill + colPills;

  wrap.querySelectorAll("[data-cat-pill]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeCollection = btn.getAttribute("data-cat-pill");
      renderCollectionsGrid();
      renderCategoryPills();
      renderCatalog();
    });
  });
}

function renderCraftButtons() {
  document.querySelectorAll("[data-craft]").forEach((btn) => {
    const craft = btn.getAttribute("data-craft");
    btn.classList.toggle("active", state.activeCraft === craft);
  });
}

function getFilteredProducts() {
  const q = state.searchQuery.trim().toLowerCase();

  let list = PRODUCTS.filter((p) => {
    if (
      state.activeCollection !== "all" &&
      p.collectionId !== state.activeCollection &&
      !(Array.isArray(p.alsoInCollections) && p.alsoInCollections.includes(state.activeCollection))
    )
      return false;
    if (state.activeCraft === "printed" && p.craft !== "printed") return false;
    if (state.activeCraft === "embroidered" && p.craft !== "embroidered") return false;
    if (state.activeCraft === "western" && p.craft !== "western") return false;
    if (state.activeCraft === "store" && !p.isStorePhoto) return false;

    if (q) {
      const colObj = COLLECTIONS.find((c) => c.id === p.collectionId);
      const haystack = [
        p.title,
        p.collectionName,
        p.craftLabel,
        p.fabric,
        p.description,
        p.id,
        colObj ? colObj.searchTerms : "",
        ...(p.colors || []).map((c) => c.name),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    }
    return true;
  });

  if (state.sortBy === "price-asc") list.sort((a, b) => a.price - b.price);
  else if (state.sortBy === "price-desc") list.sort((a, b) => b.price - a.price);
  else if (state.sortBy === "store-first") {
    list.sort((a, b) => Number(b.isStorePhoto) - Number(a.isStorePhoto));
  } else {
    list.sort((a, b) => Number(b.featured) - Number(a.featured));
  }

  return list;
}

// Editorial rhythm: mostly 2 per row on mobile, with periodic single full-width spotlight cards
// (2, 2, 1, 2, 2, 1...) and never leaving an empty half-row or two singles back-to-back!
function computeSpotlightSet(total) {
  const set = new Set();
  let i = 0;
  while (i < total) {
    if (total - i === 1) {
      set.add(i);
      break;
    }
    i += 2; // Row of 2
    if (i >= total) break;
    if (total - i === 1) {
      set.add(i);
      break;
    }
    i += 2; // Second row of 2
    if (i >= total) break;
    if (total - i === 2) {
      // Keep final 2 items as a clean pair rather than 2 singles back-to-back
      break;
    }
    set.add(i); // Occasional single full-width spotlight row!
    i += 1;
  }
  return set;
}

let catalogRenderToken = 0;
function renderMobileNav() {
  const drawer = document.getElementById("mobile-nav-drawer");
  if (!drawer) return;
  const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const colLinks = orderHomeSections(COLLECTIONS)
    .filter((c) => PRODUCTS.some((p) => p.collectionId === c.id))
    .map(
      (c) =>
        `<a href="#sec-${encodeURIComponent(c.id)}" class="nav-link">${esc(
          String(c.name || "").replace(/\s*\(All Colors\)/i, "")
        )}</a>`
    )
    .join("");
  const rating = STORE_INFO.rating ? ` (${STORE_INFO.rating} ★)` : "";
  drawer.innerHTML = `<a href="#collections" class="nav-link">All Collections</a>${colLinks}<a href="#reviews" class="nav-link">Customer Reviews${rating}</a><a href="#boutique" class="nav-link">Store Location &amp; Google Map</a>`;
  drawer.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => drawer.classList.remove("open")));
}

function renderCatalog({ chunked = false } = {}) {
  const root = document.getElementById("catalog");
  if (!root) return;
  renderMobileNav();
  const myToken = ++catalogRenderToken;

  const basePairCount = Math.max(2, Number(ACTIVE_THEME.sectionProductsCount || 6));
  const wantSpotlight = ACTIVE_THEME.sectionShowSpotlight !== false;
  const maxPerSec = wantSpotlight ? basePairCount + 1 : basePairCount;
  const showViewAll = ACTIVE_THEME.sectionShowViewAll !== false;
  const viewAllText = ACTIVE_THEME.sectionViewAllLabel || "View All";
  const showCompare = ACTIVE_THEME.showComparePrice !== false;

  // Render dedicated Category-by-Category Sections:
  // Default formula: 6 products + 1 big single spotlight product below them + compact "View All" button -> collection.html
  const sectionsArr = orderHomeSections(COLLECTIONS).map((col) => {
    const colItems = PRODUCTS.filter(
      (p) =>
        p.collectionId === col.id ||
        (Array.isArray(p.alsoInCollections) && p.alsoInCollections.includes(col.id))
    );
    if (!colItems.length) return "";

    const cleanName = String(col.name || "").replace(/\s*\(All Colors\)/i, "");
    const previewItems = colItems.slice(0, maxPerSec);
    const spotlightIdx = wantSpotlight
      ? previewItems.length >= maxPerSec
        ? maxPerSec - 1
        : previewItems.length % 2 === 1
        ? previewItems.length - 1
        : -1
      : -1;

    const cardsHtml = previewItems
      .map((p, idx) => {
        const inStock = p.inStock !== false;
        const isSpotlight = idx === spotlightIdx;
        const hasDiscount =
          showCompare && p.comparePrice && Number(p.comparePrice) > Number(p.price);

        return `
          <a
            href="./product.html?id=${encodeURIComponent(p.id)}"
            class="product-card product-card--minimal ${
              isSpotlight ? "product-card--spotlight" : ""
            } ${inStock ? "" : "out-of-stock"}"
            aria-label="${p.title} — ${formatPKR(p.price)}"
          >
            <div class="product-media">
              <img ${responsiveImgAttrs(p.image, { spotlight: isSpotlight })} alt="${cardAlt(p)}" class="card-main-img" />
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

    const colPageUrl = `./collection.html?id=${encodeURIComponent(col.id)}`;

    return `
      <section class="cat-showcase-block" id="sec-${col.id}">
        <div class="container">
          <div class="cat-showcase-header">
            <span class="cat-showcase-line" aria-hidden="true"></span>
            <h2 class="cat-showcase-title">${cleanName}</h2>
            <span class="cat-showcase-line" aria-hidden="true"></span>
          </div>
          <div class="product-grid cat-showcase-grid">
            ${cardsHtml}
          </div>
          ${
            showViewAll
              ? `<div class="cat-view-all-wrap">
                  <a href="${colPageUrl}" class="btn-view-all-sm" aria-label="${viewAllText} ${cleanName}">
                    <span>${viewAllText}</span>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
                      <path d="M5 12h14M13 5l7 7-7 7" />
                    </svg>
                  </a>
                </div>`
              : ""
          }
        </div>
      </section>
    `;
  });

  if (!chunked) {
    root.innerHTML = sectionsArr.join("");
    return;
  }
  // First paint: top 2 sections now, the rest in small batches so the main thread stays responsive
  root.innerHTML = sectionsArr.slice(0, 2).join("");
  return (async () => {
    for (let i = 2; i < sectionsArr.length; i += 3) {
      await yieldToMain();
      if (myToken !== catalogRenderToken) return;
      root.insertAdjacentHTML("beforeend", sectionsArr.slice(i, i + 3).join(""));
    }
  })();
}

// Redirect legacy ?product=AF-... links directly to the new dedicated Product Page (product.html)
function handleUrlDeepLink() {
  if (state.deepLinkHandled) return;
  const params = new URLSearchParams(window.location.search);
  const prodId = params.get("product");
  if (prodId) {
    state.deepLinkHandled = true;
    const nextParams = new URLSearchParams();
    nextParams.set("id", prodId);
    if (params.get("size")) nextParams.set("size", params.get("size"));
    if (params.get("color")) nextParams.set("color", params.get("color"));
    window.location.replace(`./product.html?${nextParams.toString()}`);
    return;
  }
  const colId = params.get("collection");
  if (colId && COLLECTIONS.some((c) => c.id === colId)) {
    state.deepLinkHandled = true;
    setTimeout(() => selectCollectionAndScroll(colId), 80);
  }
}

// ==========================================================================
// 4. MULTI-SUIT SHORTLIST BAG (GOLD BUY BUTTON -> WHATSAPP)
// ==========================================================================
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
      <div style="text-align:center;padding:48px 14px;color:var(--text-muted);">
        <p style="font-family:var(--font-serif);font-size:1.5rem;color:var(--gold-light);margin-bottom:6px;">No Suits Selected Yet</p>
        <p style="font-size:0.84rem;">Tap any product to open its Product Page, select Design, Color &amp; Size, and tap <strong>Buy Now</strong>.</p>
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
          )}" style="font-size:0.86rem;font-weight:700;color:var(--text-ivory);line-height:1.25;display:block;">${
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
      const key = b.getAttribute("data-cart-rm");
      state.cart = state.cart.filter((x) => x.key !== key);
      saveCart();
    });
  });
}

function updateWishlistBadge() {
  const el = document.getElementById("wish-count");
  if (el) {
    el.textContent = state.wishlist.length > 0 ? String(state.wishlist.length) : "";
    el.hidden = state.wishlist.length === 0;
  }
}

function openCartDrawer() {
  closeOverlays();
  updateCartUI();
  document.getElementById("cart-drawer")?.classList.add("open");
  document.getElementById("modal-backdrop")?.classList.add("open");
}

function renderWishDrawer() {
  const listEl = document.getElementById("wish-items-wrap");
  if (!listEl) return;
  const items = state.wishlist
    .slice()
    .reverse()
    .map((id) => PRODUCTS.find((p) => p.id === id))
    .filter(Boolean);
  if (!items.length) {
    listEl.innerHTML = `<div style="text-align:center;padding:48px 14px;color:var(--text-muted);">
        <p style="font-family:var(--font-serif);font-size:1.5rem;color:var(--gold-light);margin-bottom:6px;">No Favorites Yet</p>
        <p style="font-size:0.84rem;">Tap ♥ on any Product Page to save it here.</p></div>`;
    return;
  }
  listEl.innerHTML = items
    .map(
      (p) => `
      <div class="cart-item">
        <a href="./product.html?id=${encodeURIComponent(p.id)}"><img src="${p.image}" alt="${p.title}" loading="lazy" /></a>
        <div>
          <a href="./product.html?id=${encodeURIComponent(p.id)}" style="font-size:0.86rem;font-weight:700;color:var(--text-ivory);line-height:1.25;display:block;">${p.title}</a>
          <div style="font-size:0.84rem;font-weight:700;color:var(--gold-light);margin-top:4px;">${formatPKR(p.price)}</div>
          <a href="./product.html?id=${encodeURIComponent(p.id)}" class="btn-view-all-sm" style="margin-top:8px;display:inline-flex;padding:6px 12px;font-size:0.7rem;">View &amp; Buy</a>
        </div>
        <button type="button" data-wish-rm="${p.id}" style="color:var(--text-dim);padding:6px;" title="Remove">✕</button>
      </div>`
    )
    .join("");
  listEl.querySelectorAll("[data-wish-rm]").forEach((b) =>
    b.addEventListener("click", () => {
      const id = b.getAttribute("data-wish-rm");
      state.wishlist = state.wishlist.filter((x) => x !== id);
      try {
        localStorage.setItem("af_wishlist", JSON.stringify(state.wishlist));
      } catch {}
      const wc = document.getElementById("wish-count");
      if (wc) {
        wc.textContent = state.wishlist.length ? String(state.wishlist.length) : "";
        wc.hidden = state.wishlist.length === 0;
      }
      renderWishDrawer();
      if (!state.wishlist.length) closeOverlays();
    })
  );
}

function openWishDrawer() {
  let drawer = document.getElementById("wish-drawer");
  if (!drawer) {
    drawer = document.createElement("aside");
    drawer.className = "cart-drawer";
    drawer.id = "wish-drawer";
    drawer.setAttribute("aria-label", "My Favorites");
    drawer.innerHTML = `<div class="cart-header"><h3>My Favorites ♥</h3>
      <button type="button" class="modal-close-btn" style="position:static;" id="close-wish-btn" aria-label="Close Favorites">✕</button></div>
      <div class="cart-items-wrap" id="wish-items-wrap"></div>`;
    document.body.appendChild(drawer);
    drawer.querySelector("#close-wish-btn").addEventListener("click", closeOverlays);
  }
  renderWishDrawer();
  drawer.classList.add("open");
  document.getElementById("modal-backdrop")?.classList.add("open");
}

function closeOverlays() {
  document.getElementById("wish-drawer")?.classList.remove("open");
  document.getElementById("cart-drawer")?.classList.remove("open");
  document.getElementById("quickview-modal")?.classList.remove("open");
  document.getElementById("modal-backdrop")?.classList.remove("open");
}

// ==========================================================================
// 5. BOUTIQUE GALLERY, LIVE KARACHI HOURS & GOOGLE REVIEWS
// ==========================================================================
function renderStoreGalleryAndHours() {
  const galleryEl = document.getElementById("boutique-photos-grid");
  if (galleryEl && Array.isArray(STORE_INFO.storePhotos)) {
    const cleanBoutiquePhotos = STORE_INFO.storePhotos.filter(
      (ph) =>
        ph &&
        ph.src &&
        !ph.src.includes("storefront-main.jpg") &&
        !ph.src.includes("gmap-lawnmaxi-crimson.jpg")
    );
    galleryEl.innerHTML = cleanBoutiquePhotos
      .map(
        (ph) => `
        <div class="boutique-photo-card">
          <img ${responsiveImgAttrs(ph.src, { sizes: "(max-width: 720px) 92vw, 420px" })} alt="${ph.title}" />
          <div class="boutique-photo-caption">
            <h3>${ph.title}</h3>
            <p>${ph.caption}</p>
          </div>
        </div>
      `
      )
      .join("");
  }

  // Pakistan Standard Time is fixed UTC+5 (no DST) — avoids slow Intl timezone initialisation on page load
  const _pk = new Date(Date.now() + 5 * 3600 * 1000);
  const nowPKT = new Date(
    _pk.getUTCFullYear(), _pk.getUTCMonth(), _pk.getUTCDate(),
    _pk.getUTCHours(), _pk.getUTCMinutes(), _pk.getUTCSeconds()
  );
  const dayIndex = nowPKT.getDay();
  const hour = nowPKT.getHours();
  const isSunday = dayIndex === 0;
  const isOpenNow = !isSunday && hour >= 12 && hour < 23;

  const statusEl = document.getElementById("live-store-status");
  if (statusEl) {
    statusEl.className = `live-status-pill ${isOpenNow ? "open" : "closed"}`;
    statusEl.innerHTML = isOpenNow
      ? `<span class="hero-pill-dot" style="background:var(--gold-primary);box-shadow:0 0 8px var(--gold-primary);"></span> Open Now at Basera Mall · Closes 11:00 PM`
      : `<span class="hero-pill-dot"></span> ${
          isSunday
            ? "Closed Today (Sunday) · Opens Monday 12:00 PM"
            : dayIndex === 6 && hour >= 23
            ? "Currently Closed · Opens Monday 12:00 PM"
            : "Currently Closed · Opens 12:00 PM PKT"
        }`;
  }

  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const todayName = dayNames[dayIndex];
  const hoursEl = document.getElementById("store-hours-list");
  if (hoursEl && Array.isArray(STORE_INFO.hours)) {
    hoursEl.innerHTML = STORE_INFO.hours
      .map(
        (h) => `
        <div class="hours-row ${h.day === todayName ? "today" : ""}">
          <span>${h.day} ${h.day === todayName ? "(Today)" : ""}</span>
          <span>${h.hours}</span>
        </div>
      `
      )
      .join("");
  }

  const revEl = document.getElementById("reviews-grid");
  if (revEl && Array.isArray(STORE_INFO.reviews)) {
    revEl.innerHTML = STORE_INFO.reviews
      .map(
        (r) => `
        <div class="review-slide-card">
          <div class="review-stars">★★★★★</div>
          <p class="review-quote">“${r.text}”</p>
          <div class="review-author-row">
            <div class="review-avatar">${String(r.author || "A").charAt(0)}</div>
            <div style="min-width:0;">
              <div class="review-author-name">${r.author}</div>
              <div class="review-author-sub">${r.date || "Verified Buyer"}</div>
            </div>
          </div>
        </div>
      `
      )
      .join("");
    setupReviewsCarousel();
  }

  const footerCols = document.getElementById("footer-collections-list");
  if (footerCols) {
    footerCols.innerHTML = COLLECTIONS.slice(0, 7)
      .map((c) => `<li><a href="./collection.html?id=${encodeURIComponent(c.id)}">${c.name}</a></li>`)
      .join("");
  }

  const footerCols2 = document.getElementById("footer-collections-list-2");
  if (footerCols2) {
    footerCols2.innerHTML = COLLECTIONS.slice(7)
      .map((c) => `<li><a href="./collection.html?id=${encodeURIComponent(c.id)}">${c.name}</a></li>`)
      .join("");
  }
}

// 1-Second Auto-Swipe Reviews Carousel (2 visible per row on mobile!)
let reviewsAutoTimer = null;
let reviewsResumeTimer = null;
let reviewsPaused = false;
let reviewsBound = false;

function setupReviewsCarousel() {
  const track = document.getElementById("reviews-grid");
  if (!track) return;

  const stepReview = () => {
    const cards = track.querySelectorAll(".review-slide-card");
    if (cards.length < 2) return;
    const stepPx =
      cards[1].offsetLeft - cards[0].offsetLeft ||
      cards[0].getBoundingClientRect().width + 12;
    const maxScroll = track.scrollWidth - track.clientWidth;

    if (track.scrollLeft >= maxScroll - 12) {
      track.scrollTo({ left: 0, behavior: "smooth" });
    } else {
      track.scrollBy({ left: stepPx, behavior: "smooth" });
    }
  };

  clearInterval(reviewsAutoTimer);
  if (ACTIVE_THEME.reviewsAutoplay !== false) {
    const revIntervalMs = Math.max(800, Number(ACTIVE_THEME.reviewsSpeedSec || 1) * 1000);
    runAfterPageSettled(() => {
      clearInterval(reviewsAutoTimer);
      reviewsAutoTimer = setInterval(() => {
        if (!reviewsPaused && !document.hidden) {
          stepReview();
        }
      }, revIntervalMs);
    }, 5200);
  }

  if (reviewsBound) return;
  reviewsBound = true;

  track.addEventListener(
    "touchstart",
    () => {
      reviewsPaused = true;
      clearTimeout(reviewsResumeTimer);
    },
    { passive: true }
  );

  track.addEventListener(
    "touchend",
    () => {
      clearTimeout(reviewsResumeTimer);
      reviewsResumeTimer = setTimeout(() => {
        reviewsPaused = false;
      }, 2200);
    },
    { passive: true }
  );

  track.addEventListener("mouseenter", () => {
    reviewsPaused = true;
  });
  track.addEventListener("mouseleave", () => {
    reviewsPaused = false;
  });
}

// ==========================================================================
// 6. GLOBAL EVENT LISTENERS & LIVE SYNC INIT
// ==========================================================================
let lastRenderedSignature = "";
function computeRenderSignature() {
  return JSON.stringify({
    storeInfo: STORE_INFO,
    theme: ACTIVE_THEME,
    collections: COLLECTIONS,
    trouserVariants: TROUSER_COLOR_VARIANTS,
    products: PRODUCTS,
  });
}

function renderEntireStorefront() {
  applyDynamicStoreShell();
  renderCollectionsGrid();
  renderTrouserStudio();
  renderCategoryPills();
  renderCraftButtons();
  renderCatalog();
  renderStoreGalleryAndHours();
  updateCartUI();
  updateWishlistBadge();
  handleUrlDeepLink();
  lastRenderedSignature = computeRenderSignature();
}

// Perf: split the first storefront paint into small main-thread tasks (lower TBT / faster input response)
const yieldToMain = () =>
  new Promise((resolve) => {
    if (globalThis.scheduler && typeof globalThis.scheduler.yield === "function") {
      globalThis.scheduler.yield().then(resolve, () => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });

async function renderEntireStorefrontChunked() {
  applyDynamicStoreShell();
  updateCartUI();
  updateWishlistBadge();
  handleUrlDeepLink();
  await yieldToMain();
  renderCollectionsGrid();
  await yieldToMain();
  await renderCatalog({ chunked: true });
  await yieldToMain();
  renderTrouserStudio();
  renderCategoryPills();
  renderCraftButtons();
  await yieldToMain();
  renderStoreGalleryAndHours();
  lastRenderedSignature = computeRenderSignature();
}

function hydrateFromState(s) {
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
  if (Array.isArray(s.trouserVariants) && s.trouserVariants.length) {
    TROUSER_COLOR_VARIANTS = [...DEFAULT_TROUSERS];
  }
  if (Array.isArray(s.products)) {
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
  const nextSig = computeRenderSignature();
  if (nextSig !== lastRenderedSignature) {
    lastRenderedSignature = nextSig;
    renderEntireStorefrontChunked();
  }
}

function setupLazyGoogleMap() {
  const mapIframe = document.querySelector("iframe[data-map-src]");
  if (!mapIframe) return;
  const loadMap = () => {
    const src = mapIframe.getAttribute("data-map-src");
    if (src) {
      mapIframe.removeAttribute("data-map-src");
      mapIframe.src = src;
    }
  };
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          loadMap();
        }
      },
      { rootMargin: "700px 0px" }
    );
    io.observe(mapIframe);
  } else {
    runAfterPageSettled(loadMap, 3000);
  }
}

function initEvents() {
  document.getElementById("catalog-search")?.addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderCatalog();
    fbTrackSearch(state.searchQuery);
  });

  document.querySelectorAll("[data-craft]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeCraft = btn.getAttribute("data-craft");
      renderCraftButtons();
      renderCatalog();
    });
  });

  document.getElementById("catalog-sort")?.addEventListener("change", (e) => {
    state.sortBy = e.target.value;
    renderCatalog();
  });

  document.getElementById("open-cart-btn")?.addEventListener("click", openCartDrawer);
  document.getElementById("close-cart-btn")?.addEventListener("click", closeOverlays);
  document.getElementById("close-qv-btn")?.addEventListener("click", closeOverlays);
  document.getElementById("modal-backdrop")?.addEventListener("click", closeOverlays);

  document.getElementById("cart-direct-wa-btn")?.addEventListener("click", () => {
    if (state.cart.length > 0) {
      logWhatsAppBuyClick(state.cart);
    }
  });

  document.getElementById("open-wish-btn")?.addEventListener("click", () => {
    if (state.wishlist.length === 0) {
      showToast("Open any outfit's Product Page to save favorites ♥");
      return;
    }
    openWishDrawer();
  });

  const mobBtn = document.getElementById("mobile-menu-btn");
  const mobDrawer = document.getElementById("mobile-nav-drawer");
  if (mobBtn && mobDrawer) {
    mobBtn.addEventListener("click", () => mobDrawer.classList.toggle("open"));
    mobDrawer.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => mobDrawer.classList.remove("open"));
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeOverlays();
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  handleUrlDeepLink();
  const liveStatePromise = loadStoreState({ includeOrders: false });
  await renderEntireStorefrontChunked();
  initEvents();
  setupLazyGoogleMap();

  const liveState = await liveStatePromise;
  await yieldToMain();
  hydrateFromState(liveState);

  subscribeToLiveUpdates((updatedState) => {
    hydrateFromState(updatedState);
  });
});
