// ==========================================================================
// AZEEM FASHION · FACEBOOK (META) PIXEL
// Seller Dashboard → Facebook Pixel tab me Pixel ID save hoti hai
// (storeInfo.facebookPixel). Ye file storefront par sirf tab pixel load
// karti hai jab seller ne usay enable kiya ho aur ID valid ho.
// ==========================================================================

const PIXEL_ID_RE = /^\d{15,16}$/;
let initializedId = "";
let cfg = null;
let lastCheckoutAt = 0;
const viewedIds = new Set();
let searchTimer = null;
let delegatedBound = false;

export function normalizePixelConfig(storeInfo) {
  const raw = (storeInfo && storeInfo.facebookPixel) || {};
  const pixelId = String(raw.pixelId || "").replace(/\D/g, "");
  const ev = raw.events || {};
  return {
    enabled: raw.enabled !== false && PIXEL_ID_RE.test(pixelId),
    pixelId,
    testEventCode: String(raw.testEventCode || "").trim().slice(0, 40),
    events: {
      pageView: ev.pageView !== false,
      viewContent: ev.viewContent !== false,
      addToCart: ev.addToCart !== false,
      initiateCheckout: ev.initiateCheckout !== false,
      lead: ev.lead !== false,
      contact: ev.contact !== false,
      search: ev.search !== false,
    },
  };
}

function loadFbq() {
  if (window.fbq) return;
  /* Official Meta Pixel base code (unminified) */
  const n = (window.fbq = function () {
    n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
  });
  if (!window._fbq) window._fbq = n;
  n.push = n;
  n.loaded = true;
  n.version = "2.0";
  n.queue = [];
  const t = document.createElement("script");
  t.async = true;
  t.src = "https://connect.facebook.net/en_US/fbevents.js";
  const s = document.getElementsByTagName("script")[0];
  if (s && s.parentNode) s.parentNode.insertBefore(t, s);
  else document.head.appendChild(t);
}

function bindDelegatedContact() {
  if (delegatedBound) return;
  delegatedBound = true;
  document.addEventListener(
    "click",
    (e) => {
      const a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
      if (!a) return;
      const href = String(a.getAttribute("href") || "");
      if (!/wa\.me|api\.whatsapp\.com|^tel:/i.test(href)) return;
      // Buy Now buttons already fired InitiateCheckout/Lead — avoid double counting
      if (Date.now() - lastCheckoutAt < 1500) return;
      fbTrack("Contact", { content_category: "WhatsApp" }, "contact");
    },
    true
  );
}

/** Call after storeInfo loads (safe to call many times). */
export function initFacebookPixel(storeInfo) {
  try {
    cfg = normalizePixelConfig(storeInfo);
    if (!cfg.enabled) return false;
    if (initializedId === cfg.pixelId) return true;
    if (initializedId) return true; // one pixel per page load
    loadFbq();
    window.fbq("init", cfg.pixelId);
    initializedId = cfg.pixelId;
    if (cfg.events.pageView) fbTrack("PageView", undefined, "pageView");
    bindDelegatedContact();
    return true;
  } catch (_) {
    return false;
  }
}

/** Generic track helper. eventKey = toggle key in config. */
export function fbTrack(eventName, params, eventKey) {
  try {
    if (!cfg || !cfg.enabled || !initializedId || typeof window.fbq !== "function") return;
    if (eventKey && cfg.events[eventKey] === false) return;
    const opts = cfg.testEventCode ? { test_event_code: cfg.testEventCode } : undefined;
    if (params && opts) window.fbq("track", eventName, params, opts);
    else if (params) window.fbq("track", eventName, params);
    else if (opts) window.fbq("track", eventName, {}, opts);
    else window.fbq("track", eventName);
  } catch (_) {}
}

function toContents(items) {
  return (items || []).map((i) => ({
    id: String(i.id || ""),
    quantity: Math.max(1, Number(i.qty) || 1),
    item_price: Number(i.price) || 0,
  }));
}

export function fbTrackViewContent(p, colorName) {
  if (!p || viewedIds.has(p.id)) return;
  if (!initializedId) return;
  viewedIds.add(p.id);
  fbTrack(
    "ViewContent",
    {
      content_ids: [String(p.id)],
      content_name: String(p.title || ""),
      content_category: String(p.collectionName || p.collectionId || ""),
      content_type: "product",
      value: Number(p.price) || 0,
      currency: "PKR",
      ...(colorName ? { color: String(colorName) } : {}),
    },
    "viewContent"
  );
}

export function fbTrackAddToCart(item) {
  if (!item) return;
  const qty = Math.max(1, Number(item.qty) || 1);
  fbTrack(
    "AddToCart",
    {
      content_ids: [String(item.id)],
      content_name: String(item.title || ""),
      content_type: "product",
      contents: toContents([item]),
      value: (Number(item.price) || 0) * qty,
      currency: "PKR",
    },
    "addToCart"
  );
}

/** Buy Now (WhatsApp) click = InitiateCheckout + Lead */
export function fbTrackCheckout(items) {
  if (!Array.isArray(items) || items.length === 0) return;
  lastCheckoutAt = Date.now();
  const value = items.reduce((s, i) => s + (Number(i.price) || 0) * Math.max(1, Number(i.qty) || 1), 0);
  const numItems = items.reduce((s, i) => s + Math.max(1, Number(i.qty) || 1), 0);
  const base = {
    content_ids: items.map((i) => String(i.id)),
    content_type: "product",
    contents: toContents(items),
    num_items: numItems,
    value,
    currency: "PKR",
  };
  fbTrack("InitiateCheckout", base, "initiateCheckout");
  fbTrack("Lead", { ...base, content_name: "WhatsApp Buy Now" }, "lead");
}

export function fbTrackSearch(query) {
  const q = String(query || "").trim();
  if (q.length < 2) return;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => fbTrack("Search", { search_string: q.slice(0, 80) }, "search"), 1200);
}
