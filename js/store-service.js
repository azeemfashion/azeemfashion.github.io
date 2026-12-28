// Azeem Fashion — Hybrid Cloud/API + Local Persistence & WhatsApp Order Engine
// Powers both Storefront (index.html) and Seller Dashboard (seller.html)
// Works seamlessly on Live Node Server (/api/*) AND Static GitHub Pages (azeemfashions.com)

import {
  STORE_INFO,
  COLLECTIONS,
  TROUSER_COLOR_VARIANTS,
  PRODUCTS,
  DEFAULT_THEME,
  THEME_PRESETS,
} from "./catalog.js?v=104";

const LOCAL_DB_KEY = "af_store_db_v2";
const CHANNEL_NAME = "azeem_fashion_live_sync";
const RETIRED_INITIAL_ID_RE = /^(af-jm-0[1-8]|af-3p-0[2-8]|af-l2-0[1-8]|af-cs-0[1-8]|af-lm-0[1-8]|af-tp-0[1-8]|af-l3-0[1-8]|af-kr-0[1-9]|af-fs-0[1-8]|af-kp-0[1-8]|af-ke-0[1-8])$/i;
const RETIRED_COLLECTION_IDS = new Set(["top", "lawn-3pcs", "kaftaan-embroided-3pcs"]);

function stripRetiredCatalogEntries(obj) {
  if (!obj || typeof obj !== "object") return obj;
  if (Array.isArray(obj.collections)) {
    obj.collections = obj.collections.filter(
      (c) => !RETIRED_COLLECTION_IDS.has(String(c?.id || "").trim())
    );
  }
  if (Array.isArray(obj.products)) {
    obj.products = obj.products.filter(
      (p) =>
        !RETIRED_INITIAL_ID_RE.test(String(p?.id || "").trim()) &&
        !RETIRED_COLLECTION_IDS.has(String(p?.collectionId || "").trim())
    );
  }
  return obj;
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function createDefaultState() {
  return {
    version: 2,
    updatedAt: new Date().toISOString(),
    storeInfo: clone(STORE_INFO),
    theme: clone(DEFAULT_THEME),
    collections: clone(COLLECTIONS),
    trouserVariants: clone(TROUSER_COLOR_VARIANTS),
    products: PRODUCTS.map((p) => ({
      inStock: true,
      stockQty: 15,
      ...clone(p),
    })),
    orders: [
      {
        orderId: "AF-1001",
        createdAt: "2026-12-05T11:20:00.000Z",
        createdAtPKT: "05 Dec 2026, 04:20 PM",
        status: "Confirmed",
        source: "Website Order (azeemfashions.com)",
        customer: {
          name: "Sana Tariq",
          phone: "0321-8459920",
          city: "Karachi",
          address: "House R-42, Block 15, Gulistan-e-Johar, Near Continental Bakery, Karachi",
          paymentMethod: "Cash on Delivery (COD)",
          notes: "Call before rider arrival please.",
        },
        items: [
          {
            id: "AF-FRS-01",
            title: "Shahi Noir & 24K Gold Zardozi Farshi Shalwar Suit",
            collectionName: "Farshi Shalwar Dress",
            craftLabel: "Heavy Zardozi, Tilla & Gotta Work",
            size: "M",
            color: "Noir & 24K Gold",
            qty: 1,
            price: 7950,
            image: "./images/farshi-black-gold.jpg",
          },
          {
            id: "AF-TR-01",
            title: "Jet Black Tailored Trouser",
            collectionName: "Trouser (All Colors)",
            craftLabel: "Pintuck & Lace Detail",
            size: "M",
            color: "Black",
            qty: 1,
            price: 1250,
            image: "./images/trouser-black.jpg",
          },
        ],
        subtotal: 9200,
        deliveryFee: 0,
        total: 9200,
        trackingNote: "Bykea Evening Dispatch — Johar Block 15",
      },
      {
        orderId: "AF-1002",
        createdAt: "2026-12-05T14:05:00.000Z",
        createdAtPKT: "05 Dec 2026, 07:05 PM",
        status: "New",
        source: "Website Order (azeemfashions.com)",
        customer: {
          name: "Hira Zubair",
          phone: "0333-2910448",
          city: "Karachi",
          address: "Flat A-6, Saima Classic, Main Rashid Minhas Road, Karachi",
          paymentMethod: "Cash on Delivery (COD)",
          notes: "Size Large confirm kr dein.",
        },
        items: [
          {
            id: "AF-JM-01",
            title: "Midnight Rose Floral Pure Jorgat Long Maxi",
            collectionName: "Jorgat Long Maxi",
            craftLabel: "Digital Floral Print · Flared Kalidar",
            size: "L",
            color: "Midnight Black Floral",
            qty: 1,
            price: 4950,
            image: "./images/gmap-maxi-black.jpg",
          },
        ],
        subtotal: 4950,
        deliveryFee: 250,
        total: 5200,
        trackingNote: "",
      },
    ],
    settings: {
      pinEnabled: true,
      sellerPin: "1234",
      orderCounter: 1002,
      githubRepo: "azeemfashion/azeemfashion.github.io",
      githubBranch: "main",
    },
  };
}

let cachedState = null;
let apiAvailable = null;
let syncChannel = null;

// Private closure-scoped RAM credentials (populated ONLY while Seller Vault is unlocked)
let _runtimeGhToken = "";
let _runtimeApiToken = "";

export function setRuntimeAdminSession({ ghToken, apiToken } = {}) {
  if (typeof ghToken === "string") _runtimeGhToken = ghToken.trim();
  if (typeof apiToken === "string") _runtimeApiToken = apiToken.trim();
}

export function clearRuntimeAdminSession() {
  _runtimeGhToken = "";
  _runtimeApiToken = "";
  if (cachedState && Array.isArray(cachedState.orders)) {
    const clean = { ...cachedState };
    delete clean.orders;
    cachedState = clean;
  }
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeUrl(url, fallback = "#") {
  const raw = String(url ?? "").trim();
  if (!raw) return fallback;
  if (/^(javascript|vbscript|file):/i.test(raw)) return fallback;
  if (/^data:/i.test(raw) && !/^data:image\/(png|jpe?g|webp|gif|svg\+xml);/i.test(raw)) {
    return fallback;
  }
  return raw;
}

try {
  if (typeof BroadcastChannel !== "undefined") {
    syncChannel = new BroadcastChannel(CHANNEL_NAME);
  }
} catch (_) {
  syncChannel = null;
}

function readLocalState() {
  try {
    const raw = localStorage.getItem(LOCAL_DB_KEY);
    if (raw) {
      const parsed = stripRetiredCatalogEntries(JSON.parse(raw));
      const base = createDefaultState();
      return {
        ...base,
        ...parsed,
        storeInfo: { ...base.storeInfo, ...(parsed.storeInfo || {}) },
        theme: { ...base.theme, ...(parsed.theme || {}) },
        settings: { ...base.settings, ...(parsed.settings || {}) },
      };
    }
  } catch (err) {
    console.warn("Local DB parse fallback:", err);
  }
  return null;
}

function writeLocalState(stateObj) {
  try {
    localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(stateObj));
  } catch (err) {
    console.warn("LocalStorage quota warning:", err);
  }
}

// Perf: storefront visitors only need the local cache for next visit — write it when the browser is idle
function writeLocalStateDeferred(stateObj) {
  const run = () => writeLocalState(stateObj);
  try {
    if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(run, { timeout: 4000 });
    } else {
      setTimeout(run, 1500);
    }
  } catch (_) {
    run();
  }
}

function notifyBroadcast(type = "state-updated") {
  try {
    if (syncChannel) {
      syncChannel.postMessage({ type, ts: Date.now() });
    }
  } catch (_) {}
}

function getBrowserGitHubConfig(stateObj) {
  try {
    const token = _runtimeGhToken;
    const repo = (
      stateObj?.settings?.githubRepo ||
      localStorage.getItem("af_gh_repo") ||
      "azeemfashion/azeemfashion.github.io"
    ).trim();
    const branch = (stateObj?.settings?.githubBranch || "main").trim();
    return { token, repo, branch };
  } catch (_) {
    return { token: "", repo: "azeemfashion/azeemfashion.github.io", branch: "main" };
  }
}

function stripSensitiveStoreInfo(storeInfo) {
  const clean = { ...(storeInfo || {}) };
  // Never publish legacy unsalted SHA-256 hashes in public-catalog.json
  delete clean.adminPasswordHash;
  delete clean.adminPasswordUpdatedAt;
  return clean;
}

export async function syncPublicCatalogToGitHub(
  stateObj,
  commitMessage = "Update Azeem Fashion catalog & theme from Seller Dashboard"
) {
  const { token, repo, branch } = getBrowserGitHubConfig(stateObj);
  if (!token || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return false;

  const publicPayload = {
    version: 2,
    updatedAt: new Date().toISOString(),
    storeInfo: stripSensitiveStoreInfo(stateObj.storeInfo),
    theme: stateObj.theme,
    collections: stateObj.collections,
    trouserVariants: stateObj.trouserVariants,
    products: stateObj.products,
  };
  const contentBase64 = btoa(
    unescape(encodeURIComponent(JSON.stringify(publicPayload, null, 2)))
  );
  const apiUrl = `https://api.github.com/repos/${repo}/contents/data/public-catalog.json`;

  let sha = undefined;
  const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}&_=${Date.now()}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
    cache: "no-store",
  });
  if (getRes.ok) {
    const existing = await getRes.json();
    sha = existing.sha;
  }

  const putRes = await fetch(apiUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: commitMessage,
      content: contentBase64,
      branch,
      ...(sha ? { sha } : {}),
    }),
  });

  if (!putRes.ok) {
    const errTxt = await putRes.text();
    console.warn("GitHub auto-sync error:", errTxt);
    return false;
  }
  return true;
}

function isStaticGithubPagesHost() {
  return typeof window !== "undefined" && /\.github\.io$/i.test(window.location.hostname || "");
}

export async function loadStoreState({ includeOrders = false, forceRefresh = false } = {}) {
  if (cachedState && !forceRefresh && (!includeOrders || Array.isArray(cachedState.orders))) {
    return cachedState;
  }

  // 1. Try Live Backend API first (only when NOT on static *.github.io hosting to avoid 404 console logs)
  if (!isStaticGithubPagesHost()) {
    const useAdminEndpoint = Boolean(includeOrders && _runtimeApiToken);
    const endpoint = useAdminEndpoint ? "./api/admin/state" : "./api/state";
    const reqHeaders = { Accept: "application/json" };
    if (useAdminEndpoint && _runtimeApiToken) {
      reqHeaders.Authorization = `Bearer ${_runtimeApiToken}`;
    }
    try {
      const res = await fetch(endpoint, {
        method: "GET",
        headers: reqHeaders,
        cache: "no-store",
      });
      if (res.ok) {
        const contentType = res.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          const serverData = await res.json();
          apiAvailable = true;
          cachedState = serverData;
          writeLocalState(serverData);
          return cachedState;
        }
      }
    } catch (_) {
      // Static hosting fallback
    }
  }

  apiAvailable = false;
  const base = createDefaultState();
  const localSaved = readLocalState();

  // 2A. If Seller Dashboard has GitHub Token in browser, read latest public-catalog.json directly from GitHub API (0s CDN delay!)
  if (includeOrders) {
    const { token, repo, branch } = getBrowserGitHubConfig(localSaved);
    if (token && repo.includes("/")) {
      try {
        const ghRes = await fetch(
          `https://api.github.com/repos/${repo}/contents/data/public-catalog.json?ref=${encodeURIComponent(branch)}&_=${Date.now()}`,
          {
            headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
            cache: "no-store",
          }
        );
        if (ghRes.ok) {
          const fileMeta = await ghRes.json();
          const decoded = decodeURIComponent(escape(atob(fileMeta.content.replace(/\s/g, ""))));
          const ghData = JSON.parse(decoded);
          const mergedStoreInfo = { ...base.storeInfo, ...(ghData.storeInfo || {}) };
          if (
            Number(localSaved?.storeInfo?.adminPasswordUpdatedAt || 0) >
            Number(mergedStoreInfo.adminPasswordUpdatedAt || 0)
          ) {
            mergedStoreInfo.adminPasswordHash = localSaved.storeInfo.adminPasswordHash;
            mergedStoreInfo.adminPasswordUpdatedAt = localSaved.storeInfo.adminPasswordUpdatedAt;
          }
          cachedState = {
            ...base,
            ...(localSaved || {}),
            ...ghData,
            storeInfo: mergedStoreInfo,
            theme: { ...base.theme, ...(ghData.theme || {}) },
            orders: localSaved?.orders || base.orders,
            settings: { ...base.settings, ...(localSaved?.settings || {}) },
          };
          writeLocalState(cachedState);
          return cachedState;
        }
      } catch (_) {}
    }
  }

  // 2B. Fetch published ./data/public-catalog.json FIRST so customers on GitHub Pages always get newest products & theme!
  try {
    const pubRes = await fetch(`./data/public-catalog.json?t=${Date.now()}`, { cache: "no-store" });
    if (pubRes.ok) {
      const pubData = await pubRes.json();
      // If newer edits exist in localSaved (e.g. just saved in Seller Dashboard), prefer newer updatedAt
      const useLocal =
        Boolean(localSaved?.updatedAt) &&
        (!pubData?.updatedAt || new Date(localSaved.updatedAt) > new Date(pubData.updatedAt));

      const chosen = stripRetiredCatalogEntries(useLocal ? localSaved : pubData);
      const mergedPubInfo = { ...base.storeInfo, ...(chosen.storeInfo || {}) };
      if (
        Number(localSaved?.storeInfo?.adminPasswordUpdatedAt || 0) >
        Number(mergedPubInfo.adminPasswordUpdatedAt || 0)
      ) {
        mergedPubInfo.adminPasswordHash = localSaved.storeInfo.adminPasswordHash;
        mergedPubInfo.adminPasswordUpdatedAt = localSaved.storeInfo.adminPasswordUpdatedAt;
      }
      cachedState = stripRetiredCatalogEntries({
        ...base,
        ...(localSaved || {}),
        ...chosen,
        storeInfo: mergedPubInfo,
        theme: { ...base.theme, ...(chosen.theme || {}) },
        orders: localSaved?.orders || base.orders,
        settings: { ...base.settings, ...(localSaved?.settings || {}) },
      });
      writeLocalStateDeferred(cachedState);
      return cachedState;
    }
  } catch (_) {}

  if (localSaved) {
    cachedState = localSaved;
    return cachedState;
  }

  // 3. Factory catalog defaults
  cachedState = base;
  writeLocalState(cachedState);
  return cachedState;
}

export function isLiveApiConnected() {
  return Boolean(apiAvailable);
}

async function apiRequest(path, method, body) {
  const headers = { "Content-Type": "application/json", Accept: "application/json" };
  if (_runtimeApiToken) {
    headers.Authorization = `Bearer ${_runtimeApiToken}`;
  }
  const res = await fetch(path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(txt || `HTTP ${res.status}`);
  }
  return res.json();
}

// ==========================================================================
// PRODUCT CRUD
// ==========================================================================
export async function saveProduct(productData) {
  const state = await loadStoreState({ includeOrders: true });
  const col = state.collections.find((c) => c.id === productData.collectionId);
  const normalized = {
    ...productData,
    collectionName: col ? col.name : productData.collectionName || "Collection",
    price: Number(productData.price) || 0,
    comparePrice: productData.comparePrice ? Number(productData.comparePrice) : null,
    inStock: productData.inStock !== false,
    stockQty: Number(productData.stockQty ?? 15),
    featured: Boolean(productData.featured),
    sizes:
      Array.isArray(productData.sizes) && productData.sizes.length > 0
        ? productData.sizes
        : ["S", "M", "L", "XL"],
    colors:
      Array.isArray(productData.colors) && productData.colors.length > 0
        ? productData.colors
        : [{ name: "Classic", hex: "#D4AF37" }],
  };

  if (apiAvailable) {
    const exists = state.products.some((p) => p.id === normalized.id);
    const resp = exists
      ? await apiRequest(`./api/products/${encodeURIComponent(normalized.id)}`, "PUT", normalized)
      : await apiRequest("./api/products", "POST", normalized);
    cachedState = resp.state;
    writeLocalState(cachedState);
    notifyBroadcast("products-updated");
    return resp.product;
  }

  const idx = state.products.findIndex((p) => p.id === normalized.id);
  if (idx >= 0) {
    state.products[idx] = { ...state.products[idx], ...normalized };
  } else {
    state.products.unshift(normalized);
  }
  state.trouserVariants.forEach((tv) => {
    if (tv.productId === normalized.id) {
      tv.price = normalized.price;
      if (normalized.image) tv.image = normalized.image;
    }
  });
  state.updatedAt = new Date().toISOString();
  cachedState = state;
  writeLocalState(state);
  await syncPublicCatalogToGitHub(state, `Save product ${normalized.id}: ${normalized.title}`);
  notifyBroadcast("products-updated");
  return normalized;
}

export async function deleteProductById(productId) {
  const state = await loadStoreState({ includeOrders: true });
  if (apiAvailable) {
    const resp = await apiRequest(`./api/products/${encodeURIComponent(productId)}`, "DELETE");
    cachedState = resp.state;
    writeLocalState(cachedState);
    notifyBroadcast("products-updated");
    return true;
  }
  state.products = state.products.filter((p) => p.id !== productId);
  state.updatedAt = new Date().toISOString();
  cachedState = state;
  writeLocalState(state);
  await syncPublicCatalogToGitHub(state, `Delete product ${productId}`);
  notifyBroadcast("products-updated");
  return true;
}

// ==========================================================================
// COLLECTION CRUD
// ==========================================================================
export async function saveCollection(colData) {
  const state = await loadStoreState({ includeOrders: true });
  if (apiAvailable) {
    const exists = state.collections.some((c) => c.id === colData.id);
    const resp = exists
      ? await apiRequest(`./api/collections/${encodeURIComponent(colData.id)}`, "PUT", colData)
      : await apiRequest("./api/collections", "POST", colData);
    cachedState = resp.state;
    writeLocalState(cachedState);
    notifyBroadcast("collections-updated");
    return resp.collection;
  }

  const idx = state.collections.findIndex((c) => c.id === colData.id);
  if (idx >= 0) {
    state.collections[idx] = { ...state.collections[idx], ...colData };
  } else {
    state.collections.push(colData);
  }
  // Update collectionName on matching products
  state.products.forEach((p) => {
    if (p.collectionId === colData.id) p.collectionName = colData.name;
  });
  state.updatedAt = new Date().toISOString();
  cachedState = state;
  writeLocalState(state);
  await syncPublicCatalogToGitHub(state, `Update collection ${colData.name}`);
  notifyBroadcast("collections-updated");
  return colData;
}

export async function deleteCollectionById(colId) {
  const state = await loadStoreState({ includeOrders: true });
  if (apiAvailable) {
    const resp = await apiRequest(`./api/collections/${encodeURIComponent(colId)}`, "DELETE");
    cachedState = resp.state;
    writeLocalState(cachedState);
    notifyBroadcast("collections-updated");
    return true;
  }
  state.collections = state.collections.filter((c) => c.id !== colId);
  cachedState = state;
  writeLocalState(state);
  await syncPublicCatalogToGitHub(state, `Remove collection ${colId}`);
  notifyBroadcast("collections-updated");
  return true;
}

// ==========================================================================
// THEME & STORE INFO UPDATES
// ==========================================================================
export async function saveThemeAndStore({ theme, storeInfo, settings }) {
  const state = await loadStoreState({ includeOrders: true });
  if (apiAvailable) {
    const resp = await apiRequest("./api/theme", "PUT", { theme, storeInfo, settings });
    cachedState = resp.state;
    writeLocalState(cachedState);
    notifyBroadcast("theme-updated");
    return cachedState;
  }

  if (theme) state.theme = { ...state.theme, ...theme };
  if (storeInfo) state.storeInfo = { ...state.storeInfo, ...storeInfo };
  if (settings) state.settings = { ...state.settings, ...settings };
  state.updatedAt = new Date().toISOString();
  cachedState = state;
  writeLocalState(state);
  await syncPublicCatalogToGitHub(state, "Update Azeem Fashion theme & store settings");
  notifyBroadcast("theme-updated");
  return state;
}

// ==========================================================================
// IMAGE UPLOAD (NODE SERVER OR DIRECT GITHUB REPO COMMIT OR CANVAS FALLBACK)
// ==========================================================================
export async function uploadProductImage(file) {
  const compressedDataUrl = await compressImageFile(file, 1080, 0.85);
  if (apiAvailable) {
    try {
      const resp = await apiRequest("./api/upload", "POST", {
        filename: file.name || "product.jpg",
        dataUrl: compressedDataUrl,
      });
      if (resp && resp.url) return resp.url;
    } catch (err) {
      console.warn("Upload API fallback:", err);
    }
  }

  // Direct GitHub Repo Image Upload when Seller Token is connected on GitHub Pages!
  const { token, repo, branch } = getBrowserGitHubConfig(cachedState);
  if (token && repo.includes("/")) {
    try {
      const match = compressedDataUrl.match(/^data:image\/[a-zA-Z]+;base64,(.+)$/);
      if (match) {
        const safeBase = String(file.name || "outfit")
          .replace(/\.[^.]+$/, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .slice(0, 28);
        const fileName = `${safeBase || "item"}-${Date.now()}.jpg`;
        const ghPath = `images/uploads/${fileName}`;
        const putRes = await fetch(`https://api.github.com/repos/${repo}/contents/${ghPath}`, {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github+json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: `Upload product photo ${fileName}`,
            content: match[1],
            branch,
          }),
        });
        if (putRes.ok) {
          return `./${ghPath}`;
        }
      }
    } catch (err) {
      console.warn("GitHub image upload fallback to inline data URL:", err);
    }
  }

  return compressedDataUrl;
}

function compressImageFile(file, maxDim = 1080, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(reader.result);
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// ==========================================================================
// ORDERS & COMPLETE WHATSAPP ORDER DISPATCH
// ==========================================================================
export function calculateDeliveryFee(subtotal, city, paymentMethod, storeInfo = STORE_INFO) {
  if (paymentMethod && paymentMethod.toLowerCase().includes("pickup")) {
    return 0;
  }
  const freeMin = Number(storeInfo.freeDeliveryThreshold ?? 8000);
  if (freeMin > 0 && subtotal >= freeMin) {
    return 0;
  }
  const isKarachi = !city || city.trim().toLowerCase() === "karachi";
  return isKarachi
    ? Number(storeInfo.deliveryKarachi ?? 250)
    : Number(storeInfo.deliveryNationwide ?? 350);
}

export function formatPKTDateTime(date = new Date()) {
  try {
    return date.toLocaleString("en-GB", {
      timeZone: "Asia/Karachi",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch (_) {
    return date.toISOString();
  }
}

// Perf: plain-JS thousands grouping (same output as toLocaleString("en-PK") e.g. 150,000).
// Avoids Intl/ICU initialisation, which was the single slowest call during homepage render.
function groupThousands(n) {
  const num = Number(n) || 0;
  const neg = num < 0;
  const abs = Math.abs(num);
  const rounded = Math.round(abs * 1000) / 1000;
  const [intPart, decPart] = String(rounded).split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-" : "") + grouped + (decPart ? "." + decPart : "");
}
/** Short, attractive product name for cards (seller can set `shortTitle`). */
export function cardShortName(p) {
  const st = String(p?.shortTitle || "").trim();
  if (st) return st;
  const stop = /^(pcs|pc|2|3|suit|kurti|jeans|trouser|ladies|long|style|set|co-ord|korean|the|and|&|with)$/i;
  const words = String(p?.title || "")
    .replace(/\(.*?\)/g, " ")
    .replace(/[-–—]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !stop.test(w));
  return words.slice(0, 2).join(" ") || String(p?.title || "");
}

const escCardName = (s) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** HTML for the name line shown above the price on product cards. */
export function cardNameHtml(p) {
  return `<span class="card-name">${escCardName(cardShortName(p))}</span>`;
}

export function formatPKR(amount) {
  return "Rs. " + groupThousands(amount || 0);
}

function toCleanProductSlug(prod) {
  if (!prod || !prod.id) return "";
  return `${prod.id}-${prod.title || "design"}`
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toShortShareSlug(prod) {
  if (!prod || !prod.id) return "";
  const words = String(prod.title || "dress")
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join("-");
  return `${String(prod.id).toLowerCase()}${words ? `-${words}` : ""}`;
}

export function getPublicSiteOrigin(storeInfo = STORE_INFO) {
  const dom = (storeInfo?.domain || "azeemfashion.github.io")
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
  if (typeof window !== "undefined" && window.location) {
    const host = window.location.hostname;
    if (host === "azeemfashion.github.io" || (dom && host === dom)) {
      return window.location.origin;
    }
  }
  return `https://${dom || "azeemfashion.github.io"}`;
}

export function buildProductDeepLink(
  productOrId,
  size = "",
  colorName = "",
  storeInfo = STORE_INFO,
  qty = 1
) {
  const base = getPublicSiteOrigin(storeInfo);
  const passedObj = typeof productOrId === "object" && productOrId ? productOrId : null;
  const rawId = passedObj ? passedObj.id : String(productOrId || "");
  const staticProd =
    (passedObj &&
      PRODUCTS.find(
        (p) =>
          p.id.toLowerCase() === String(passedObj.id || "").toLowerCase() &&
          (!passedObj.title || p.title === passedObj.title)
      )) ||
    PRODUCTS.find((p) => p.id.toLowerCase() === rawId.toLowerCase());

  if (staticProd) {
    // Undecorated short /s/<slug>/ endpoint (<1.8KB HTML + 1200x1200 full-bleed square OG image)
    // Guarantees WhatsApp FULL-SIZE 1:1 Square Dress Preview Card & opens exact product on tap!
    return `${base}/s/${toShortShareSlug(staticProd)}/`;
  }

  const params = new URLSearchParams();
  params.set("id", rawId);
  if (size) params.set("size", size);
  if (colorName) params.set("color", colorName);
  if (Number(qty) > 1) params.set("qty", String(qty));
  return `${base}/product.html?${params.toString()}`;
}

export function resolveAbsoluteAssetUrl(relOrAbsUrl, storeInfo = STORE_INFO) {
  if (!relOrAbsUrl) return "";
  if (/^https?:\/\//i.test(relOrAbsUrl) || relOrAbsUrl.startsWith("data:")) {
    return relOrAbsUrl;
  }
  const base = getPublicSiteOrigin(storeInfo);
  const cleanRel = String(relOrAbsUrl).replace(/^\.\//, "/").replace(/^([^/])/, "/$1");
  return `${base}${cleanRel}`;
}

export const DEFAULT_BUY_NOW_WHATSAPP_TEMPLATE = [
  `Assalam-o-Alaikum *{store_name}* ✨`,
  `Mujhe aapki website par ye dress pasand aaya hai, iska order book krwana hai:`,
  ``,
  `👗 *Dress:* {dress_name}`,
  `📂 *Collection:* {collection} ({code})`,
  `🎨 *Color:* {color}`,
  `📏 *Size:* {size}`,
  `🔢 *Quantity:* {qty}`,
  `💰 *Price:* {price}`,
  ``,
  `Kindly availability confirm kr dein taake delivery address share kr ke order confirm kiya ja sake. Shukriya! 🤍`,
].join("\n");

export function renderBuyNowWhatsAppBody(
  product,
  size = "",
  colorName = "",
  storeInfo = STORE_INFO,
  extra = {},
  templateOverride = null
) {
  const qty = Math.max(1, Number(extra?.qty || 1));
  const unitPrice = Number(product?.price) || 0;
  const lineTotal = unitPrice * qty;
  const cleanCollection = String(product?.collectionName || "")
    .replace(/\s*\(All Colors\)/i, "")
    .trim();
  const rawTpl =
    typeof templateOverride === "string" && templateOverride.trim()
      ? templateOverride
      : typeof storeInfo?.buyNowMessageTemplate === "string" &&
        storeInfo.buyNowMessageTemplate.trim()
      ? storeInfo.buyNowMessageTemplate
      : DEFAULT_BUY_NOW_WHATSAPP_TEMPLATE;

  const qtyText = `${qty}${qty > 1 ? ` (${formatPKR(unitPrice)} each)` : ""}`;
  const productUrl = extra?.productUrl || buildProductDeepLink(product, size, colorName, storeInfo, qty);

  return rawTpl
    .split(/\r?\n/)
    .map((line) => {
      if (/\{color\}/i.test(line) && !colorName) return null;
      if (/\{size\}/i.test(line) && !size) return null;
      if (/\{collection\}/i.test(line) && !cleanCollection) {
        if (/\{code\}|\{id\}/i.test(line)) {
          return `🏷️ *Design Code:* ${product?.id || ""}`;
        }
        return null;
      }
      return line
        .replace(/\{store_name\}/gi, storeInfo?.name || "Azeem Fashion")
        .replace(/\{dress_name\}|\{title\}/gi, product?.title || "")
        .replace(/\{collection\}/gi, cleanCollection)
        .replace(/\{code\}|\{id\}/gi, product?.id || "")
        .replace(/\{color\}/gi, colorName || "")
        .replace(/\{size\}/gi, size || "")
        .replace(/\{qty\}|\{quantity\}/gi, qtyText)
        .replace(/\{price\}|\{total\}/gi, formatPKR(lineTotal))
        .replace(/\{unit_price\}/gi, formatPKR(unitPrice))
        .replace(/\{link\}|\{url\}/gi, productUrl);
    })
    .filter((line) => line !== null)
    .join("\n")
    .trim();
}

// Direct 1-Click Customer -> Seller WhatsApp Redirect URL
// Uses clean static /d/<slug>/ link on Line 1 so WhatsApp displays the FULL-WIDTH 1200x630 Dress Preview Card!
export function buildDirectWhatsAppBuyUrl(
  product,
  size = "",
  colorName = "",
  customImage = "",
  storeInfo = STORE_INFO,
  extra = {}
) {
  const cleanNumber = String(storeInfo?.whatsappNumber || "923312206617").replace(/\D/g, "");
  const qty = Math.max(1, Number(extra?.qty || 1));
  const productUrl = buildProductDeepLink(product, size, colorName, storeInfo, qty);
  const bodyText = renderBuyNowWhatsAppBody(product, size, colorName, storeInfo, {
    ...extra,
    qty,
    productUrl,
  });

  // Put undecorated /d/<slug>/ URL on Line 1 (before any UTF-16 emoji) so Android/iOS WhatsApp
  // attaches the FULL-WIDTH 1200x630 Dress Preview Card above the message!
  const text = `${productUrl}\n\n${bodyText}`;
  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(text)}`;
}

// Direct Multi-Item Bag -> Seller WhatsApp Redirect URL (WITH Clickable Website Links & Photo Preview!)
export function buildMultiItemWhatsAppBuyUrl(cartItems = [], storeInfo = STORE_INFO) {
  const cleanNumber = String(storeInfo?.whatsappNumber || "923312206617").replace(/\D/g, "");
  const subtotal = cartItems.reduce((s, i) => s + Number(i.price) * Number(i.qty || 1), 0);

  const itemBlocks = cartItems.map((it, idx) => {
    const link = buildProductDeepLink(it, it.size, it.color, storeInfo, it.qty);
    return [
      `*${idx + 1}. ${it.title}* (${it.id})`,
      `   • Size: *${it.size || "M"}*${it.color ? ` | Color: *${it.color}*` : ""} | Qty: ${it.qty || 1}`,
      `   • Price: *${formatPKR(Number(it.price) * Number(it.qty || 1))}*`,
      `   ${link}`,
    ].join("\n");
  });

  const firstLink =
    cartItems.length > 0
      ? buildProductDeepLink(cartItems[0], cartItems[0].size, cartItems[0].color, storeInfo, cartItems[0].qty)
      : "";

  const lines = [
    ...(firstLink ? [firstLink, ``] : []),
    `Assalam-o-Alaikum *${storeInfo?.name || "Azeem Fashion"}* ✨`,
    `Mujhe aapki website par ye *${cartItems.length} dresses* pasand aaye hain, inka order book krwana hai:`,
    ``,
    ...itemBlocks,
    ``,
    `💰 *Total Amount:* ${formatPKR(subtotal)}`,
    ``,
    `Kindly availability confirm kr dein taake delivery address share kr ke order confirm kiya ja sake. Shukriya! 🤍`,
  ];

  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export function buildCompleteWhatsAppOrderMessage(order, storeInfo = STORE_INFO) {
  const itemLines = (order.items || []).map((it, idx) => {
    const lineTotal = Number(it.price) * Number(it.qty || 1);
    const details = [
      `   • Code: ${it.id}`,
      it.collectionName ? `   • Collection: ${it.collectionName}` : null,
      it.craftLabel ? `   • Work/Fabric: ${it.craftLabel}` : null,
      `   • Size: *${it.size || "Standard"}*${it.color ? ` | Color: *${it.color}*` : ""}`,
      `   • Qty: ${it.qty} × ${formatPKR(it.price)} = *${formatPKR(lineTotal)}*`,
    ].filter(Boolean);
    return `${idx + 1}. *${it.title}*\n${details.join("\n")}`;
  });

  const c = order.customer || {};
  const deliveryText =
    order.deliveryFee === 0 ? "FREE" : formatPKR(order.deliveryFee);

  const lines = [
    `🛍️ *NEW WEBSITE ORDER — ${(storeInfo.name || "AZEEM FASHION").toUpperCase()}*`,
    `🌐 *Website:* ${storeInfo.domain || "azeemfashions.com"}`,
    `🧾 *Order ID:* #${order.orderId}`,
    `📅 *Date:* ${order.createdAtPKT || formatPKTDateTime()} (PKT)`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `👤 *CUSTOMER DETAILS:*`,
    `• *Name:* ${c.name || "Valued Customer"}`,
    `• *Phone / WhatsApp:* ${c.phone || "-"}`,
    `• *City:* ${c.city || "Karachi"}`,
    `• *Full Address:* ${c.address || "-"}`,
    `• *Payment / Delivery:* ${c.paymentMethod || "Cash on Delivery (COD)"}`,
    c.notes ? `• *Special Note:* ${c.notes}` : null,
    `━━━━━━━━━━━━━━━━━━━━`,
    `👗 *ORDERED ITEMS (${(order.items || []).reduce((s, x) => s + Number(x.qty || 1), 0)}):*`,
    ...itemLines,
    `━━━━━━━━━━━━━━━━━━━━`,
    `💰 *BILL SUMMARY:*`,
    `• Items Subtotal: ${formatPKR(order.subtotal)}`,
    `• Delivery Charges (${c.city || "Karachi"}): ${deliveryText}`,
    `• *TOTAL PAYABLE: ${formatPKR(order.total)}*`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `Kindly mera order #${order.orderId} confirm kr dein. JazakAllah! ✨`,
  ].filter(Boolean);

  return lines.join("\n");
}

export function buildSellerWhatsAppUrl(order, storeInfo = STORE_INFO) {
  const cleanNumber = String(storeInfo.whatsappNumber || "923312206617").replace(/\D/g, "");
  const msg = buildCompleteWhatsAppOrderMessage(order, storeInfo);
  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(msg)}`;
}

export function buildCustomerReplyWhatsAppUrl(order, templateType = "confirm", storeInfo = STORE_INFO) {
  let rawPhone = String(order.customer?.phone || "").replace(/\D/g, "");
  if (rawPhone.startsWith("03")) {
    rawPhone = "92" + rawPhone.slice(1);
  } else if (rawPhone.startsWith("3") && rawPhone.length === 10) {
    rawPhone = "92" + rawPhone;
  }

  const itemSummary = (order.items || [])
    .map((i) => `• ${i.title} (${i.size}${i.color ? `, ${i.color}` : ""}) × ${i.qty}`)
    .join("\n");

  let msg = "";
  if (templateType === "dispatch") {
    msg = [
      `Assalam-o-Alaikum *${order.customer?.name || ""}*! ✨`,
      `Aap ka *Azeem Fashion* (${storeInfo.domain || "azeemfashions.com"}) Order *#${order.orderId}* dispatch kr diya gaya hai! 🚚`,
      "",
      itemSummary,
      `*Total Amount:* ${formatPKR(order.total)} (${order.customer?.paymentMethod || "COD"})`,
      order.trackingNote ? `*Courier / Rider Info:* ${order.trackingNote}` : null,
      "",
      `Shukriya Azeem Fashion se shopping krne ka! ♥️`,
    ]
      .filter(Boolean)
      .join("\n");
  } else {
    msg = [
      `Assalam-o-Alaikum *${order.customer?.name || ""}*! ✨`,
      `Shukriya *Azeem Fashion* (${storeInfo.domain || "azeemfashions.com"}) par order dene ka!`,
      `Aap ka Order *#${order.orderId}* receive aur *CONFIRM* ho gaya hai:`,
      "",
      itemSummary,
      "",
      `*Delivery Address:* ${order.customer?.address || ""}, ${order.customer?.city || "Karachi"}`,
      `*Total Bill:* ${formatPKR(order.total)} (${order.customer?.paymentMethod || "COD"})`,
      "",
      `Hum jald aap ka parcel dispatch kr ke update bhejein ge. JazakAllah! 💖`,
    ].join("\n");
  }

  return `https://wa.me/${rawPhone}?text=${encodeURIComponent(msg)}`;
}

export async function createOrder(orderInput) {
  const state = await loadStoreState({ includeOrders: true });
  const storeInfo = state.storeInfo || STORE_INFO;
  const catalogList = Array.isArray(state.products) && state.products.length ? state.products : PRODUCTS;

  const rawItems = Array.isArray(orderInput?.items) ? orderInput.items.slice(0, 30) : [];
  if (rawItems.length === 0) {
    throw new Error("Unable to process order or payment details. Please check your information and try again.");
  }

  // Enforce canonical catalog pricing & sanitize item fields even in static mode
  const verifiedItems = rawItems.map((it) => {
    const match = catalogList.find((p) => String(p.id) === String(it?.id || ""));
    const unitPrice = match ? Math.max(1, Number(match.price) || 0) : Math.max(1, Number(it?.price) || 0);
    const qty = Math.min(50, Math.max(1, Math.floor(Number(it?.qty) || 1)));
    return {
      ...it,
      title: String(match?.title || it?.title || "Item").replace(/[<>]/g, "").slice(0, 180),
      qty,
      price: unitPrice,
    };
  });

  const subtotal = verifiedItems.reduce(
    (sum, it) => sum + Number(it.price) * Number(it.qty || 1),
    0
  );
  const deliveryFee = calculateDeliveryFee(
    subtotal,
    orderInput.customer?.city,
    orderInput.customer?.paymentMethod,
    storeInfo
  );
  const total = subtotal + deliveryFee;

  const payload = {
    source: `Website (${storeInfo.domain || "azeemfashions.com"})`,
    status: "New",
    createdAt: new Date().toISOString(),
    createdAtPKT: formatPKTDateTime(new Date()),
    customer: orderInput.customer,
    items: verifiedItems,
    subtotal,
    deliveryFee,
    total,
    trackingNote: "",
  };

  // Try saving to backend API (works even from public storefront)
  try {
    const resp = await apiRequest("./api/orders", "POST", payload);
    if (resp && resp.order) {
      if (resp.state) {
        cachedState = resp.state;
        writeLocalState(cachedState);
      }
      notifyBroadcast("orders-updated");
      const whatsappUrl = buildSellerWhatsAppUrl(resp.order, storeInfo);
      return { order: resp.order, whatsappUrl };
    }
  } catch (_) {}

  // Fallback local order creation (static mode)
  const nextNum = Number(state.settings?.orderCounter || 1002) + 1;
  state.settings = { ...(state.settings || {}), orderCounter: nextNum };
  const localOrder = {
    orderId: `AF-${nextNum}`,
    ...payload,
  };
  if (!Array.isArray(state.orders)) state.orders = [];
  state.orders.unshift(localOrder);
  cachedState = state;
  writeLocalState(state);
  notifyBroadcast("orders-updated");

  const whatsappUrl = buildSellerWhatsAppUrl(localOrder, storeInfo);
  return { order: localOrder, whatsappUrl };
}

export async function updateOrderRecord(orderId, updates) {
  const state = await loadStoreState({ includeOrders: true });
  if (apiAvailable) {
    const resp = await apiRequest(`./api/orders/${encodeURIComponent(orderId)}`, "PUT", updates);
    cachedState = resp.state;
    writeLocalState(cachedState);
    notifyBroadcast("orders-updated");
    return resp.order;
  }
  const idx = (state.orders || []).findIndex((o) => o.orderId === orderId);
  if (idx >= 0) {
    state.orders[idx] = { ...state.orders[idx], ...updates };
  }
  cachedState = state;
  writeLocalState(state);
  notifyBroadcast("orders-updated");
  return state.orders[idx];
}

export async function deleteOrderRecord(orderId) {
  const state = await loadStoreState({ includeOrders: true });
  if (apiAvailable) {
    const resp = await apiRequest(`./api/orders/${encodeURIComponent(orderId)}`, "DELETE");
    cachedState = resp.state;
    writeLocalState(cachedState);
    notifyBroadcast("orders-updated");
    return true;
  }
  state.orders = (state.orders || []).filter((o) => o.orderId !== orderId);
  cachedState = state;
  writeLocalState(state);
  notifyBroadcast("orders-updated");
  return true;
}

export async function resetStoreToDefaults() {
  if (apiAvailable) {
    const resp = await apiRequest("./api/reset", "POST", {});
    cachedState = resp.state;
    writeLocalState(cachedState);
    notifyBroadcast("state-reset");
    return cachedState;
  }
  const fresh = createDefaultState();
  cachedState = fresh;
  writeLocalState(fresh);
  notifyBroadcast("state-reset");
  return fresh;
}

export async function importFullState(importedState) {
  if (apiAvailable) {
    const resp = await apiRequest("./api/import", "POST", importedState);
    cachedState = resp.state;
    writeLocalState(cachedState);
    notifyBroadcast("state-imported");
    return cachedState;
  }
  cachedState = importedState;
  writeLocalState(importedState);
  notifyBroadcast("state-imported");
  return importedState;
}

// ==========================================================================
// LIVE THEME APPLICATION ENGINE
// ==========================================================================
function hexToRgba(hex, alpha) {
  const clean = String(hex || "#d4af37").replace("#", "");
  if (clean.length !== 6) return `rgba(212, 175, 55, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const GOOGLE_FONT_MAP = {
  "Playfair Display": "Playfair+Display:ital,wght@0,500;0,600;0,700;1,600",
  Cinzel: "Cinzel:wght@500;600;700",
  "Libre Baskerville": "Libre+Baskerville:ital,wght@0,400;0,700;1,400",
  Inter: "Inter:wght@400;500;600;700;800",
  "DM Sans": "DM+Sans:wght@400;500;600;700",
  Montserrat: "Montserrat:wght@400;500;600;700;800",
};

function ensureDynamicGoogleFonts(theme, doc = document) {
  if (!doc?.head) return;
  const families = [];
  for (const [name, spec] of Object.entries(GOOGLE_FONT_MAP)) {
    if (
      String(theme.headingFont || "").includes(name) ||
      String(theme.bodyFont || "").includes(name)
    ) {
      families.push(spec);
    }
  }
  if (!families.length) return;
  const href = `https://fonts.googleapis.com/css2?${families
    .map((f) => `family=${f}`)
    .join("&")}&display=swap`;
  let link = doc.getElementById("af-dynamic-gfonts");
  if (!link) {
    link = doc.createElement("link");
    link.id = "af-dynamic-gfonts";
    link.rel = "stylesheet";
    doc.head.appendChild(link);
  }
  if (link.href !== href) link.href = href;
}

function getLogoCrestSvg(style = "crown", gradId = "afLiveCrestGrad") {
  if (style === "diamond") {
    return `
      <svg viewBox="0 0 64 64" fill="none" style="width:100%;height:100%;display:block;">
        <defs>
          <linearGradient id="${gradId}" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="var(--gold-deep)" />
            <stop offset="35%" stop-color="var(--gold-light)" />
            <stop offset="68%" stop-color="var(--gold-primary)" />
            <stop offset="100%" stop-color="var(--gold-deep)" />
          </linearGradient>
        </defs>
        <polygon points="32,3 57,17.5 57,46.5 32,61 7,46.5 7,17.5" stroke="url(#${gradId})" stroke-width="2.2" fill="rgba(212,175,55,0.06)"/>
        <polygon points="32,12 49,32 32,52 15,32" stroke="url(#${gradId})" stroke-width="2.2" fill="rgba(212,175,55,0.12)"/>
        <path d="M32 19 L35.5 28.5 L45 32 L35.5 35.5 L32 45 L28.5 35.5 L19 32 L28.5 28.5 Z" fill="url(#${gradId})"/>
      </svg>
    `;
  }
  const fillId = `${gradId}Fill`;
  return `
    <svg viewBox="0 0 96 54" fill="none" style="width:100%;height:100%;display:block;">
      <defs>
        <linearGradient id="${gradId}" x1="8" y1="4" x2="88" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="var(--gold-deep, #9A6D15)" />
          <stop offset="22%" stop-color="var(--gold-primary, #E2BD4E)" />
          <stop offset="46%" stop-color="var(--gold-light, #FFF7CC)" />
          <stop offset="66%" stop-color="var(--gold-primary, #D4AF37)" />
          <stop offset="84%" stop-color="var(--gold-light, #FBF0AD)" />
          <stop offset="100%" stop-color="var(--gold-deep, #8E6212)" />
        </linearGradient>
        <linearGradient id="${fillId}" x1="48" y1="10" x2="48" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="var(--gold-light, #FCF6BA)" stop-opacity="0.30" />
          <stop offset="100%" stop-color="var(--gold-primary, #D4AF37)" stop-opacity="0.08" />
        </linearGradient>
      </defs>
      <!-- Sculpted 5-Spire Imperial Couture Crown Silhouette -->
      <path
        d="M20 39.5 L11.5 20.5 C16.8 27.5 22.8 27.2 28.5 14.5 C34.2 25.8 41.5 24.8 48 9.2 C54.5 24.8 61.8 25.8 67.5 14.5 C73.2 27.2 79.2 27.5 84.5 20.5 L76 39.5 Q48 36.6 20 39.5 Z"
        fill="url(#${fillId})"
        stroke="url(#${gradId})"
        stroke-width="2.15"
        stroke-linejoin="round"
      />
      <!-- Delicate Inner Filigree Ribbing -->
      <path
        d="M48 11.5 V37.8 M28.8 16.5 C32.2 25.5 34.8 31.8 36.2 38.2 M67.2 16.5 C63.8 25.5 61.2 31.8 59.8 38.2"
        stroke="url(#${gradId})"
        stroke-width="1.05"
        stroke-opacity="0.62"
        stroke-linecap="round"
      />
      <!-- Jeweled Double Royal Circlet Band -->
      <path
        d="M19.5 42.6 Q48 39.6 76.5 42.6 L75.2 47.4 Q48 44.6 20.8 47.4 Z"
        fill="url(#${fillId})"
        stroke="url(#${gradId})"
        stroke-width="1.85"
        stroke-linejoin="round"
      />
      <!-- Center Sovereign Diamond Finial & Flanking Pearl Spires -->
      <path d="M48 1.8 L51.4 5.6 L48 9.4 L44.6 5.6 Z" fill="url(#${gradId})" />
      <circle cx="28.5" cy="11.2" r="2.2" fill="url(#${gradId})" />
      <circle cx="67.5" cy="11.2" r="2.2" fill="url(#${gradId})" />
      <circle cx="10.8" cy="17.6" r="1.95" fill="url(#${gradId})" />
      <circle cx="85.2" cy="17.6" r="1.95" fill="url(#${gradId})" />
      <!-- Faceted Circlet Band Jewels -->
      <path d="M48 41.3 L50.4 43.6 L48 45.9 L45.6 43.6 Z" fill="url(#${gradId})" />
      <circle cx="34" cy="43.9" r="1.35" fill="url(#${gradId})" />
      <circle cx="62" cy="43.9" r="1.35" fill="url(#${gradId})" />
    </svg>
  `;
}

export function applyThemeToDocument(theme = DEFAULT_THEME, doc = document) {
  if (!theme || !doc?.documentElement) return;
  const root = doc.documentElement;
  const t = { ...DEFAULT_THEME, ...theme };

  ensureDynamicGoogleFonts(t, doc);

  root.style.setProperty("--bg-obsidian", t.bgObsidian);
  root.style.setProperty("--bg-charcoal", t.bgCharcoal);
  root.style.setProperty("--bg-card", t.bgCard);
  root.style.setProperty("--bg-card-hover", t.bgCard);
  root.style.setProperty("--gold-primary", t.goldPrimary);
  root.style.setProperty("--gold-light", t.goldLight);
  root.style.setProperty("--gold-champagne", t.goldChampagne);
  root.style.setProperty("--gold-deep", t.goldDeep);
  root.style.setProperty("--text-ivory", t.textIvory);
  root.style.setProperty("--text-cream", t.textCream);
  root.style.setProperty("--text-muted", t.textMuted);

  if (t.headingFont) {
    root.style.setProperty("--font-serif", t.headingFont);
  }
  if (t.bodyFont) {
    root.style.setProperty("--font-sans", t.bodyFont);
  }
  if (t.containerWidth) {
    root.style.setProperty("--container-max", `${Number(t.containerWidth) || 1280}px`);
  }
  if (t.cardRadius !== undefined) {
    const r = Number(t.cardRadius);
    root.style.setProperty("--radius-md", `${r}px`);
    root.style.setProperty("--radius-lg", `${Math.round(r * 1.45)}px`);
  }

  const borderAlpha =
    t.cardBorderStyle === "strong" ? 0.55 : t.cardBorderStyle === "medium" ? 0.36 : 0.2;

  root.style.setProperty(
    "--gold-gradient",
    `linear-gradient(135deg, ${t.goldDeep} 0%, ${t.goldLight} 35%, ${t.goldPrimary} 68%, ${t.goldDeep} 100%)`
  );
  root.style.setProperty(
    "--gold-btn-gradient",
    `linear-gradient(135deg, ${t.goldDeep} 0%, ${t.goldLight} 48%, ${t.goldPrimary} 100%)`
  );
  root.style.setProperty("--border-gold-subtle", hexToRgba(t.goldPrimary, borderAlpha));
  root.style.setProperty("--border-gold-mid", hexToRgba(t.goldPrimary, Math.min(0.75, borderAlpha + 0.16)));
  root.style.setProperty("--border-gold-strong", hexToRgba(t.goldPrimary, Math.min(0.9, borderAlpha + 0.35)));

  // Dynamic Shopify Theme Rules (Typography Scale, Button Style, Card Image Ratio, Header, Custom CSS)
  const hScale = Math.max(80, Math.min(130, Number(t.headingScale || 100))) / 100;
  const bScale = Math.max(85, Math.min(120, Number(t.bodyScale || 100))) / 100;
  const btnRad =
    t.buttonStyle === "pill" ? "999px" : t.buttonStyle === "sharp" ? "3px" : "11px";
  const imgRatio = t.cardImageRatio || "3 / 3.9";
  const heroDesktopRatio =
    t.heroHeightPreset === "compact"
      ? "16 / 6.8"
      : t.heroHeightPreset === "medium"
      ? "16 / 7.8"
      : t.heroHeightPreset === "cinema"
      ? "16 / 9.8"
      : "16 / 8.8";
  const heroMobRatio =
    t.heroHeightPreset === "compact"
      ? "4 / 3.5"
      : t.heroHeightPreset === "medium"
      ? "4 / 4.0"
      : t.heroHeightPreset === "cinema"
      ? "4 / 5.0"
      : "4 / 4.45";

  let dynStyle = doc.getElementById("af-shopify-theme-vars");
  if (!dynStyle && doc.head) {
    dynStyle = doc.createElement("style");
    dynStyle.id = "af-shopify-theme-vars";
    doc.head.appendChild(dynStyle);
  }
  if (dynStyle) {
    dynStyle.textContent = `
      html { font-size: ${(16 * bScale).toFixed(2)}px; }
      .section-title, .cat-showcase-title, .collection-page-title, .pdp-title {
        transform-origin: center;
        font-size: calc(clamp(1.6rem, 4.2vw, 2.55rem) * ${hScale.toFixed(2)});
      }
      .btn-gold, .btn-outline-gold, .btn-buy-gold { border-radius: ${btnRad} !important; }
      .product-card:not(.product-card--spotlight) .product-media { aspect-ratio: ${imgRatio}; }
      .hero-slide { aspect-ratio: ${heroDesktopRatio}; }
      @media (max-width: 720px) { .hero-slide { aspect-ratio: ${heroMobRatio}; } }
      ${t.stickyHeader === false ? ".site-header { position: relative !important; }" : ""}
      ${
        t.floatingWaPosition === "left"
          ? ".floating-wa { right: auto !important; left: 20px !important; }"
          : ""
      }
      ${t.customCss || ""}
    `;
  }

  // Optional Shopify Announcement Bar
  const existingAnn = doc.getElementById("af-dynamic-announcement");
  if (t.showAnnouncementBar && Array.isArray(t.announcementItems) && t.announcementItems.length) {
    const bar = existingAnn || doc.createElement("div");
    bar.id = "af-dynamic-announcement";
    bar.style.cssText = `background:${t.announcementBg || "#12100b"};color:${
      t.announcementText || "#f5df98"
    };border-bottom:1px solid var(--border-gold-subtle);padding:7px 14px;text-align:center;font-size:0.73rem;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;`;
    bar.textContent = t.announcementItems.join("   ✦   ");
    if (!existingAnn && doc.body) {
      doc.body.insertBefore(bar, doc.body.firstChild);
    }
  } else if (existingAnn) {
    existingAnn.remove();
  }

  // Apply Header & Footer Logo & Brand Wordmark Customization
  const headerEl = doc.querySelector(".site-header");
  if (headerEl) {
    const logoSizePx = Math.max(24, Math.min(58, Number(t.logoSize || 34)));
    const activeLogoStyle = t.logoStyle || "crown";
    headerEl.querySelectorAll(".brand-crest").forEach((crest, idx) => {
      if (activeLogoStyle === "none") {
        crest.style.display = "none";
      } else {
        crest.style.display = "grid";
        if (activeLogoStyle === "image" && t.customLogoUrl) {
          crest.style.width = `${logoSizePx + 8}px`;
          crest.style.height = `${logoSizePx + 8}px`;
          crest.innerHTML = `<img src="${t.customLogoUrl}" alt="Logo" style="width:100%;height:100%;object-fit:contain;border-radius:8px;" />`;
        } else if (activeLogoStyle === "diamond") {
          crest.style.width = `${logoSizePx + 4}px`;
          crest.style.height = `${logoSizePx + 4}px`;
          crest.innerHTML = getLogoCrestSvg("diamond", `afHdrCrest${idx}`);
        } else {
          const crownW = Math.round(logoSizePx * 1.42);
          const crownH = Math.round(crownW * 0.56);
          crest.style.width = `${crownW}px`;
          crest.style.height = `${crownH}px`;
          crest.innerHTML = getLogoCrestSvg("crown", `afHdrCrest${idx}`);
        }
      }
    });
    doc.querySelectorAll(".site-footer .brand-crest").forEach((fCrest, idx) => {
      if (activeLogoStyle === "none") {
        fCrest.style.display = "none";
      } else if (!t.customLogoUrl && activeLogoStyle !== "diamond") {
        fCrest.style.display = "grid";
        fCrest.style.width = "44px";
        fCrest.style.height = "25px";
        fCrest.innerHTML = getLogoCrestSvg("crown", `afFtrCrest${idx}`);
      }
    });
    if (t.brandTitleText) {
      doc.querySelectorAll(".brand-wordmark-main").forEach((wm) => {
        wm.textContent = t.brandTitleText;
        wm.classList.add("gold-text");
      });
    }
    const wishBtn = doc.getElementById("open-wish-btn");
    if (wishBtn) wishBtn.style.display = t.showHeaderWishlist === false ? "none" : "";
    const cartBtn = doc.getElementById("open-cart-btn");
    if (cartBtn) cartBtn.style.display = t.showHeaderBag === false ? "none" : "";

    const inner = headerEl.querySelector(".header-inner");
    if (inner) {
      if (t.headerLayout === "left") {
        inner.style.display = "flex";
        inner.style.justifyContent = "space-between";
      } else {
        inner.style.display = "";
        inner.style.justifyContent = "";
      }
    }
  }

  // Toggle light-mode header/surface adjustments if Ivory Daylight theme is active
  const isLight =
    t.presetId === "ivory-luxe" ||
    (String(t.bgObsidian).toLowerCase().startsWith("#f") &&
      String(t.textIvory).toLowerCase().startsWith("#1"));
  doc.body?.classList.toggle("theme-light-mode", isLight);
}

// ==========================================================================
// REAL-TIME SUBSCRIPTION (SSE + BroadcastChannel + Storage + Shopify Preview Bridge)
// ==========================================================================
export function subscribeToLiveUpdates(onChange, { includeOrders = false } = {}) {
  const trigger = async () => {
    const wantOrders = Boolean(includeOrders && (_runtimeApiToken || isStaticGithubPagesHost()));
    const fresh = await loadStoreState({ includeOrders: wantOrders, forceRefresh: true });
    onChange(fresh);
  };

  if (syncChannel) {
    syncChannel.onmessage = () => trigger();
  }

  window.addEventListener("storage", (e) => {
    if (e.key === LOCAL_DB_KEY) trigger();
  });

  // Strict Same-Origin Shopify Theme Customizer iframe preview bridge
  const msgHandler = (e) => {
    if (e.origin !== window.location.origin) return;
    if (e?.data && e.data.type === "AF_LIVE_THEME_PREVIEW" && e.data.state) {
      onChange(e.data.state);
    }
  };
  window.addEventListener("message", msgHandler);

  // Connect Server-Sent Events only when NOT on static *.github.io hosting
  let es = null;
  if (!isStaticGithubPagesHost()) {
    try {
      es = new EventSource("./api/events");
      es.addEventListener("update", () => trigger());
      es.onerror = () => {
        if (es) es.close();
      };
    } catch (_) {}
  }

  return () => {
    window.removeEventListener("message", msgHandler);
    if (es) es.close();
  };
}

export { THEME_PRESETS, DEFAULT_THEME };
