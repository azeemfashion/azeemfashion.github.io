// Azeem Fashion — Complete Shopify-Style Store Admin, Product Manager, Order Center & Theme Studio
import {
  loadStoreState,
  subscribeToLiveUpdates,
  isLiveApiConnected,
  saveProduct,
  deleteProductById,
  saveCollection,
  deleteCollectionById,
  saveThemeAndStore,
  uploadProductImage,
  createOrder,
  updateOrderRecord,
  deleteOrderRecord,
  resetStoreToDefaults,
  importFullState,
  buildSellerWhatsAppUrl,
  buildCustomerReplyWhatsAppUrl,
  DEFAULT_BUY_NOW_WHATSAPP_TEMPLATE,
  renderBuyNowWhatsAppBody,
  formatPKR,
  THEME_PRESETS,
  DEFAULT_THEME,
  setRuntimeAdminSession,
  clearRuntimeAdminSession,
} from "./store-service.js?v=110";

import {
  PBKDF2_ITERATIONS,
  isVaultUnlocked,
  isTwoFactorEnabled,
  isUsingDefaultPassword,
  getLockoutStatus,
  getDecryptedGitHubToken,
  hasEncryptedGitHubToken,
  storeEncryptedGitHubToken,
  getApiSessionToken,
  setApiSessionToken,
  verifyAndUnlockVault,
  updateVaultPassword,
  getPasswordWeakness,
  configureTwoFactorPin,
  lockSecurityVault,
  getIdleTimeoutMinutes,
  setIdleTimeoutMinutes,
  startIdleWatchdog,
  getAuditLog,
  clearAuditLog,
  evaluatePasswordStrength,
} from "./security-vault.js?v=110";

import {
  COURIER_PRESETS,
  DEFAULT_CUSTOM_JSON_TEMPLATE,
  getSavedCouriers,
  saveCouriersList,
  getDefaultCourier,
  bookParcelOneClick,
  openPrintableCodLabel,
  buildCustomerTrackingWaUrl,
  getShipmentsHistory,
} from "./courier-service.js?v=110";

import {
  loadVisitorAnalyticsReport,
  extractOrderPKTParts,
  getPKTParts,
  getRecentPKTDays,
} from "./visitor-analytics.js?v=63";

const ui = {
  activeTab: "dashboard",
  homeMetricTab: "sessions",
  homeDateRange: "today",
  homeRangeMenuOpen: false,
  visitorReport: null,
  visitorLoading: false,
  setupOpen: false,
  prodTab: "all",
  prodSearch: "",
  prodColFilter: "all",
  prodCraftFilter: "all",
  prodSearchOpen: false,
  prodSort: "default",
  prodPage: 1,
  prodPerPage: 25,
  selectedProdIds: new Set(),
  prodEditorDraft: null,
  prodEditorOriginalId: null,
  prodEditorIsEditing: false,
  prodEditorDirty: false,
  prodEditorSeoOpen: false,
  filesSearch: "",
  discountPct: 15,
  discountCol: "all",
  colViewMode: "table",
  invSearch: "",
  invColFilter: "all",
  invEdits: {},
  orderStatusFilter: "all",
  orderSearch: "",
  custSearch: "",
  storeImages: [],
  adminDark: localStorage.getItem("af_admin_theme") === "dark",
  // Always require password on every Seller Dashboard link open / reload
  unlocked: false,
  serverTwoFactorHint: false,
};

let storeState = null;
let liveSubUnsubscribe = null;
let lockoutCountdownTimer = null;
let visitorRefreshTimer = null;

function formatShopifyPKR(amount) {
  const n = Math.round(Number(amount || 0));
  return `PKR${n.toLocaleString("en-PK")}`;
}

function computeDeltaInfo(currVal, prevVal) {
  const c = Number(currVal || 0);
  const p = Number(prevVal || 0);
  if (c === 0 && p === 0) return { text: "", cls: "flat" };
  if (p === 0 && c > 0) return { text: `+${Math.min(999, c * 100)}%`, cls: "up" };
  const pct = Math.round(((c - p) / p) * 100);
  if (pct > 0) return { text: `+${pct}%`, cls: "up" };
  if (pct < 0) return { text: `${pct}%`, cls: "down" };
  return { text: "0%", cls: "flat" };
}

function buildSmoothSvgPath(values, maxVal, width = 620, height = 136, padTop = 10, padBottom = 8) {
  const list = Array.isArray(values) && values.length ? values : [0, 0];
  const pts = list.map((v, idx) => {
    const x = list.length === 1 ? width / 2 : (idx / (list.length - 1)) * width;
    const ratio = Math.min(1, Math.max(0, Number(v || 0) / Math.max(1, maxVal)));
    const usableH = height - padTop - padBottom;
    const y = padTop + usableH * (1 - ratio);
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });
  if (pts.length < 2) return `M0,${height - padBottom} L${width},${height - padBottom}`;

  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i === 0 ? i : i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2 < pts.length ? i + 2 : i + 1];
    const cp1x = Number((p1.x + (p2.x - p0.x) / 6).toFixed(1));
    const cp1y = Number(
      Math.min(height - padBottom, Math.max(padTop, p1.y + (p2.y - p0.y) / 6)).toFixed(1)
    );
    const cp2x = Number((p2.x - (p3.x - p1.x) / 6).toFixed(1));
    const cp2y = Number(
      Math.min(height - padBottom, Math.max(padTop, p2.y - (p3.y - p1.y) / 6)).toFixed(1)
    );
    d += ` C${cp1x},${cp1y} ${cp2x},${cp2y} ${p2.x},${p2.y}`;
  }
  return d;
}

function computeOrdersByDateMap(orders) {
  const byDate = {};
  const byHour2 = {};
  (orders || []).forEach((o) => {
    if (o.status === "Cancelled") return;
    const parts = extractOrderPKTParts(o);
    if (!parts) return;
    if (!byDate[parts.dateKey]) byDate[parts.dateKey] = { count: 0, sales: 0 };
    byDate[parts.dateKey].count += 1;
    byDate[parts.dateKey].sales += Number(o.total || 0);

    const hKey = `${parts.dateKey}-${parts.bucket2h}`;
    if (!byHour2[hKey]) byHour2[hKey] = { count: 0, sales: 0 };
    byHour2[hKey].count += 1;
    byHour2[hKey].sales += Number(o.total || 0);
  });
  return { byDate, byHour2 };
}

async function refreshVisitorAnalytics(force = false) {
  if (ui.visitorLoading) return;
  ui.visitorLoading = true;
  try {
    const report = await loadVisitorAnalyticsReport({ daysCount: 30, forceRefresh: force });
    ui.visitorReport = report;
  } catch (_) {
    // Keep fallback report if offline
  } finally {
    ui.visitorLoading = false;
    if (ui.unlocked && isVaultUnlocked() && (ui.activeTab === "dashboard" || ui.activeTab === "analytics")) {
      renderActiveTab();
    }
  }
}

function startVisitorLiveRefreshLoop() {
  if (visitorRefreshTimer) clearInterval(visitorRefreshTimer);
  visitorRefreshTimer = setInterval(() => {
    if (ui.unlocked && isVaultUnlocked() && document.visibilityState !== "hidden") {
      refreshVisitorAnalytics(true);
    }
  }, 45000);
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

let toastTimer = null;
// v109 security: mandatory password change when the factory default is still in use
function showForcedPasswordChange(currentPw) {
  if (document.getElementById("af-force-pw")) return;
  const wrap = document.createElement("div");
  wrap.id = "af-force-pw";
  wrap.setAttribute("role", "dialog");
  wrap.setAttribute("aria-modal", "true");
  wrap.style.cssText =
    "position:fixed;inset:0;z-index:99999;background:rgba(10,10,12,0.86);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;";
  wrap.innerHTML = `
    <form id="af-force-pw-form" autocomplete="off" style="width:100%;max-width:380px;box-sizing:border-box;background:#fff;color:#111;border-radius:14px;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.4);">
      <h3 style="margin:0 0 6px;font-size:1.05rem;">🔐 Set your own password</h3>
      <p style="margin:0 0 14px;font-size:0.85rem;color:#555;line-height:1.45;">
        Dashboard abhi default password par hai jo safe nahi. Aage barhne se pehle naya password set karein
        (kam az kam 8 characters, letters + numbers).
      </p>
      <input id="af-force-pw-new" type="password" placeholder="New password" autocomplete="new-password"
        style="width:100%;box-sizing:border-box;font-size:16px;padding:11px 12px;border:1px solid #ccc;border-radius:9px;margin-bottom:10px;" />
      <input id="af-force-pw-confirm" type="password" placeholder="Confirm new password" autocomplete="new-password"
        style="width:100%;box-sizing:border-box;font-size:16px;padding:11px 12px;border:1px solid #ccc;border-radius:9px;margin-bottom:10px;" />
      <p id="af-force-pw-err" style="display:none;margin:0 0 10px;color:#b42318;font-size:0.82rem;"></p>
      <button type="submit" style="width:100%;min-height:46px;border:0;border-radius:9px;background:#111;color:#fff;font-size:0.95rem;font-weight:600;cursor:pointer;">Save new password</button>
    </form>`;
  document.body.appendChild(wrap);
  const form = wrap.querySelector("#af-force-pw-form");
  const errEl = wrap.querySelector("#af-force-pw-err");
  const showErr = (m) => {
    errEl.textContent = m;
    errEl.style.display = "block";
  };
  wrap.querySelector("#af-force-pw-new")?.focus();
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const next = (wrap.querySelector("#af-force-pw-new")?.value || "").trim();
    const conf = (wrap.querySelector("#af-force-pw-confirm")?.value || "").trim();
    const weak = getPasswordWeakness(next);
    if (weak) return showErr(weak);
    if (next !== conf) return showErr("Dono passwords match nahi kar rahe.");
    const btn = form.querySelector("button");
    btn.disabled = true;
    btn.textContent = "Saving...";
    try {
      const updatedRec = await updateVaultPassword({
        currentPassword: currentPw,
        newPassword: next,
        cloudSecurityMeta: storeState?.adminSecurity,
      });
      if (storeState) storeState.adminSecurity = updatedRec;
      if (getApiSessionToken()) await syncVaultRecordEverywhere(updatedRec);
      currentPw = "";
      wrap.remove();
      showToast("✅ New password saved. Default password ab kaam nahi karega.");
      if (ui.activeTab === "security") renderActiveTab();
    } catch (err) {
      btn.disabled = false;
      btn.textContent = "Save new password";
      showErr(err?.message || "Password save nahi hua. Dobara try karein.");
    }
  });
}

function showToast(msg) {
  const el = document.getElementById("s-toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
}

function applyAdminAppearance() {
  document.body.classList.toggle("admin-dark", Boolean(ui.adminDark));
  const ico = document.getElementById("admin-theme-icon");
  if (ico) {
    ico.innerHTML = ui.adminDark
      ? `<svg width="16" height="16" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="3.6" stroke="currentColor" stroke-width="1.65"/><path d="M10 2.2v2m0 11.6v2M2.2 10h2m11.6 0h2m-13.3-5.5 1.4 1.4m8.2 8.2 1.4 1.4m0-11-1.4 1.4m-8.2 8.2-1.4 1.4" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/></svg>`
      : `<svg width="16" height="16" viewBox="0 0 20 20" fill="none"><path d="M15.5 12.6A6.5 6.5 0 0 1 7.4 4.5a6.5 6.5 0 1 0 8.1 8.1Z" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/></svg>`;
  }
}

function downloadCsv(filename, headers, rows) {
  const csvLine = (arr) =>
    arr
      .map((cell) => {
        const s = String(cell ?? "").replace(/"/g, '""');
        return /[",\n]/.test(s) ? `"${s}"` : s;
      })
      .join(",");
  const csv = [csvLine(headers), ...rows.map(csvLine)].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  showToast(`Exported ${filename}`);
}

function getMergedCustomers() {
  const map = new Map();
  const orders = storeState?.orders || [];
  orders.forEach((o) => {
    const c = o.customer || {};
    const rawPhone = String(c.phone || "").trim();
    const key = rawPhone.replace(/\D/g, "") || (c.name || "guest").toLowerCase();
    const existing = map.get(key) || {
      id: key,
      name: c.name || "Walk-in Customer",
      phone: rawPhone || "—",
      city: c.city || "Karachi",
      address: c.address || "",
      ordersCount: 0,
      totalSpent: 0,
      tag: "Online Order",
      lastOrder: o.createdAtPKT || "",
    };
    existing.ordersCount += 1;
    if (o.status !== "Cancelled") {
      existing.totalSpent += Number(o.total || 0);
    }
    if (c.name) existing.name = c.name;
    if (c.city) existing.city = c.city;
    if (c.address) existing.address = c.address;
    map.set(key, existing);
  });

  const vips = storeState?.settings?.vipCustomers || [];
  vips.forEach((v) => {
    const key = String(v.phone || "").replace(/\D/g, "") || v.id || v.name;
    if (map.has(key)) {
      const ex = map.get(key);
      ex.tag = v.tag || "VIP Client";
      if (v.notes) ex.notes = v.notes;
    } else {
      map.set(key, {
        id: v.id || key,
        name: v.name || "Boutique Client",
        phone: v.phone || "—",
        city: v.city || "Karachi",
        address: v.address || "",
        ordersCount: 0,
        totalSpent: 0,
        tag: v.tag || "VIP Boutique",
        notes: v.notes || "",
      });
    }
  });

  return Array.from(map.values());
}

async function fetchStoreImageLibrary() {
  try {
    const res = await fetch("./api/images", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.images)) {
        ui.storeImages = data.images;
        return;
      }
    }
  } catch (_) {}

  const set = new Set();
  (storeState?.products || []).forEach((p) => {
    if (p.image) set.add(p.image);
    (p.colors || []).forEach((c) => c.image && set.add(c.image));
  });
  (storeState?.collections || []).forEach((c) => c.cover && set.add(c.cover));
  ui.storeImages = Array.from(set);
}

const TAB_TITLES = {
  dashboard: [
    "Home",
    "Live store performance, actionable tasks & quick controls for azeemfashion.github.io",
  ],
  orders: [
    "Orders",
    "Track customer orders, print parcel slips & send 1-tap WhatsApp confirmations",
  ],
  products: [
    "Products",
    "Manage all catalog designs, prices, variants, stock status & bulk actions",
  ],
  collections: [
    "Collections",
    "",
  ],
  inventory: [
    "Inventory",
    "",
  ],
  customers: [
    "Customers",
    "",
  ],
  files: [
    "Files",
    "Upload, manage, and copy media URLs across your storefront and product catalog",
  ],
  analytics: [
    "Analytics",
    "",
  ],
  marketing: [
    "Marketing",
    "WhatsApp Status campaigns, automated Buy Now templates & store announcement promos",
  ],
  "facebook-pixel": [
    "Facebook Pixel",
    "Meta Pixel connect karein — Facebook ads se aane wali website traffic, product views & Buy Now clicks track honge",
  ],
  discounts: [
    "Discounts",
    "Manage compare-at sale markdowns & apply collection-wide percentage promotions",
  ],
  couriers: [
    "Shipping & Couriers",
    "Connect PostEx, Leopards, Trax, TCS, M&P, CallCourier or custom APIs for 1-click COD booking",
  ],
  security: [
    "Security Vault",
    "Zero-trust PBKDF2-256 password protection, 2-step PIN & encrypted GitHub token vault",
  ],
  theme: [
    "Themes",
    "",
  ],
  pages: [
    "Pages",
    "Manage boutique address, opening hours, customer reviews & Google SEO metadata",
  ],
  settings: [
    "Settings",
    "Store details, GitHub Pages live cloud sync & full JSON catalog backup",
  ],
  "product-editor": [
    "Product",
    "",
  ],
  "store-hub": [
    "Menu",
    "All Seller Dashboard sections & sales channels",
  ],
};

function closeMobileSidebar() {
  document.getElementById("seller-sidebar")?.classList.remove("mob-open");
  document.getElementById("mob-drawer-backdrop")?.classList.remove("open");
}

function renderTopbarActionsForTab(tabId) {
  const headerEl = document.getElementById("seller-page-header");
  const actWrap = document.getElementById("topbar-default-actions");
  if (!headerEl || !actWrap) return;

  if (tabId === "dashboard" || tabId === "product-editor") {
    headerEl.style.display = "none";
    return;
  }
  headerEl.style.display = "";

  if (tabId === "products") {
    actWrap.innerHTML = `
      <button type="button" class="sp-btn-ghost" id="hdr-prod-export-btn">Export</button>
      <label class="sp-btn-ghost" style="cursor:pointer;">
        Import
        <input type="file" id="hdr-prod-import-input" accept=".csv,.json" style="display:none;" />
      </label>
      <button type="button" class="s-btn-gold" id="hdr-prod-add-btn">Add product</button>
    `;
    document.getElementById("hdr-prod-add-btn")?.addEventListener("click", () => openProductModal(null));
    document.getElementById("hdr-prod-export-btn")?.addEventListener("click", () => {
      document.getElementById("prod-export-csv-btn")?.click();
    });
    document.getElementById("hdr-prod-import-input")?.addEventListener("change", handleProductsImportFile);
  } else if (tabId === "collections") {
    actWrap.innerHTML = `
      <button type="button" class="s-btn-gold" id="hdr-col-add-btn">Create collection</button>
    `;
    document.getElementById("hdr-col-add-btn")?.addEventListener("click", () => openCollectionModal(null));
  } else if (tabId === "inventory") {
    actWrap.innerHTML = `
      <button type="button" class="sp-btn-ghost" data-go-tab="products">View products</button>
    `;
  } else if (tabId === "orders") {
    actWrap.innerHTML = `
      <button type="button" class="sp-btn-ghost" data-go-tab="couriers">Shipping &amp; Couriers</button>
      <button type="button" class="s-btn-gold" id="hdr-order-create-btn">Create order</button>
    `;
    document.getElementById("hdr-order-create-btn")?.addEventListener("click", () => openManualOrderModal());
  } else if (tabId === "customers") {
    actWrap.innerHTML = `
      <button type="button" class="s-btn-gold" id="hdr-cust-add-btn">Add customer</button>
    `;
    document.getElementById("hdr-cust-add-btn")?.addEventListener("click", () => openCustomerModal());
  } else if (tabId === "files") {
    actWrap.innerHTML = `
      <label class="s-btn-gold" style="cursor:pointer;">
        Upload files
        <input type="file" id="hdr-files-upload" accept="image/*" multiple style="display:none;" />
      </label>
    `;
    document.getElementById("hdr-files-upload")?.addEventListener("change", async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      for (const f of files) {
        showToast(`Uploading ${f.name}...`);
        const u = await uploadProductImage(f);
        if (!ui.storeImages.includes(u)) ui.storeImages.unshift(u);
      }
      showToast(`Uploaded ${files.length} file(s)!`);
      renderActiveTab();
    });
  } else if (tabId === "theme") {
    actWrap.innerHTML = `
      <a href="./index.html" target="_blank" class="s-btn-outline">View your store</a>
      <button type="button" class="s-btn-gold" id="hdr-open-customizer-btn">Customize</button>
    `;
    document.getElementById("hdr-open-customizer-btn")?.addEventListener("click", () => openShopifyCustomizer());
  } else if (tabId === "settings") {
    actWrap.innerHTML = `
      <button type="button" class="s-btn-outline" data-go-tab="security">Security Vault</button>
    `;
  } else if (tabId === "security") {
    actWrap.innerHTML = `
      <button type="button" class="s-btn-outline" data-go-tab="settings">General Settings</button>
    `;
  } else {
    actWrap.innerHTML = `
      <a href="./index.html" target="_blank" class="s-btn-outline">View store</a>
    `;
  }

  actWrap.querySelectorAll("[data-go-tab]").forEach((b) => {
    b.addEventListener("click", () => switchTab(b.getAttribute("data-go-tab")));
  });
}

function switchTab(tabId) {
  if (!ui.unlocked || !isVaultUnlocked()) return;
  ui.activeTab = tabId;
  closeMobileSidebar();
  document.getElementById("sgb-notif-popover")?.classList.remove("open");

  const navHighlightTab = tabId === "product-editor" ? "products" : tabId;
  document.querySelectorAll("[data-tab]").forEach((btn) => {
    if (
      btn.classList.contains("s-nav-btn") ||
      btn.classList.contains("s-subnav-btn") ||
      btn.classList.contains("mob-tab-btn")
    ) {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === navHighlightTab);
    }
  });

  const [title, sub] = TAB_TITLES[tabId] || TAB_TITLES.dashboard;
  const hEl = document.getElementById("topbar-heading");
  const sEl = document.getElementById("topbar-subheading");
  if (hEl) hEl.textContent = title;
  if (sEl) sEl.textContent = sub || "";

  renderTopbarActionsForTab(tabId);
  renderActiveTab();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function updateShellBadges() {
  if (!storeState) return;
  const prodCount = (storeState.products || []).length;
  const colCount = (storeState.collections || []).length;
  const orders = storeState.orders || [];
  const newOrderCount = orders.filter((o) => o.status === "New").length;
  const custCount = getMergedCustomers().length;

  const pEl = document.getElementById("nav-prod-count");
  if (pEl) pEl.textContent = prodCount;

  const cEl = document.getElementById("nav-col-count");
  if (cEl) cEl.textContent = colCount;

  const custEl = document.getElementById("nav-cust-count");
  if (custEl) custEl.textContent = custCount;

  const oEl = document.getElementById("nav-order-count");
  if (oEl) {
    oEl.textContent = newOrderCount > 0 ? `${newOrderCount}` : String(orders.length);
    oEl.classList.toggle("alert", newOrderCount > 0);
  }

  const mobBadge = document.getElementById("mob-order-badge");
  if (mobBadge) {
    mobBadge.style.display = newOrderCount > 0 ? "grid" : "none";
    mobBadge.textContent = String(newOrderCount);
  }

  const notifDot = document.getElementById("sgb-notif-count");
  if (notifDot) {
    notifDot.style.display = newOrderCount > 0 ? "grid" : "none";
    notifDot.textContent = String(newOrderCount);
  }

  const domEl = document.getElementById("sidebar-domain");
  if (domEl) domEl.textContent = storeState.storeInfo?.domain || "azeemfashion.github.io";

  const courCntEl = document.getElementById("nav-courier-count");
  if (courCntEl) {
    courCntEl.textContent = String(getSavedCouriers(storeState.storeInfo).length);
  }

  const syncBadge = document.getElementById("sync-status-badge");
  if (syncBadge) {
    const live = isLiveApiConnected();
    const hasGhToken = hasEncryptedGitHubToken();
    syncBadge.innerHTML = live
      ? `<span class="s-live-dot"></span><span>Server Sync</span>`
      : hasGhToken
      ? `<span class="s-live-dot"></span><span>AES-256 Cloud</span>`
      : `<span class="s-live-dot" style="background:#f5b041;box-shadow:none;"></span><span>Connect Cloud</span>`;
  }
}

function updateLockoutBannerUI() {
  const errEl = document.getElementById("pin-unlock-error");
  const submitBtn = document.getElementById("pin-unlock-submit-btn");
  const status = getLockoutStatus();
  clearInterval(lockoutCountdownTimer);

  if (status.locked) {
    if (submitBtn) submitBtn.disabled = true;
    if (errEl) {
      errEl.style.display = "block";
      errEl.textContent = `🛡️ Brute-Force Shield Active — retry in ${status.remainingSec}s.`;
    }
    lockoutCountdownTimer = setInterval(() => {
      const next = getLockoutStatus();
      if (!next.locked) {
        clearInterval(lockoutCountdownTimer);
        if (submitBtn) submitBtn.disabled = false;
        if (errEl) errEl.style.display = "none";
      } else if (errEl) {
        errEl.textContent = `🛡️ Brute-Force Shield Active — retry in ${next.remainingSec}s.`;
      }
    }, 1000);
  } else if (submitBtn) {
    submitBtn.disabled = false;
  }
}

function checkPinLock() {
  const overlay = document.getElementById("pin-lock-overlay");
  const gBar = document.getElementById("seller-global-bar");
  const shell = document.getElementById("seller-shell-wrap");
  const mNav = document.getElementById("seller-mobile-nav");
  const root = document.getElementById("seller-view-root");
  const twoFaWrap = document.getElementById("pin-2fa-wrap");
  if (!overlay) return;

  const isOpen = Boolean(ui.unlocked && isVaultUnlocked());
  if (!isOpen) {
    // Zero-DOM Pre-Auth Gate: unmounted admin UI & hidden shell (DevTools-proof)
    if (root) root.innerHTML = "";
    if (gBar) gBar.hidden = true;
    if (shell) shell.hidden = true;
    if (mNav) mNav.hidden = true;
    overlay.classList.add("open");
    document.body.classList.add("seller-locked");
    const need2fa = isTwoFactorEnabled(storeState?.adminSecurity) || ui.serverTwoFactorHint;
    if (twoFaWrap) twoFaWrap.style.display = need2fa ? "block" : "none";
    updateLockoutBannerUI();
  } else {
    if (gBar) gBar.hidden = false;
    if (shell) shell.hidden = false;
    if (mNav) mNav.hidden = false;
    overlay.classList.remove("open");
    document.body.classList.remove("seller-locked");
  }
}

function lockSellerDashboard(reason = "Manual Lock") {
  const activeApiTok = getApiSessionToken();
  if (activeApiTok) {
    fetch("./api/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${activeApiTok}` },
    }).catch(() => {});
  }
  ui.unlocked = false;
  lockSecurityVault(reason);
  clearRuntimeAdminSession();
  if (typeof liveSubUnsubscribe === "function") {
    liveSubUnsubscribe();
    liveSubUnsubscribe = null;
  }
  storeState = null;
  closeModals();
  closeMobileSidebar();
  for (const id of [
    "seller-view-root",
    "product-modal-body",
    "collection-modal-body",
    "manual-order-body",
    "customer-modal-body",
    "cmd-search-results",
  ]) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = "";
  }
  checkPinLock();
  const inp = document.getElementById("pin-unlock-input");
  const pinInp = document.getElementById("pin-2fa-input");
  if (pinInp) pinInp.value = "";
  if (inp) {
    inp.value = "";
    setTimeout(() => inp.focus(), 40);
  }
}

function openCommandSearch() {
  if (!storeState || !ui.unlocked) return;
  document.getElementById("s-backdrop")?.classList.add("open");
  const modal = document.getElementById("cmd-search-modal");
  modal?.classList.add("open");
  const inp = document.getElementById("cmd-search-input");
  if (inp) {
    inp.value = "";
    renderCommandResults("");
    setTimeout(() => inp.focus(), 40);
  }
}

function renderCommandResults(query) {
  const box = document.getElementById("cmd-search-results");
  if (!box || !storeState) return;
  const q = query.trim().toLowerCase();

  const quickActions = [
    { label: "➕ Add new product", sub: "Create a new suit or outfit listing", act: "add-prod" },
    { label: "🎨 Customize Online Store Theme", sub: "Open live Seller Dashboard Visual Customizer", act: "customize" },
    { label: "🔒 Security · Seller Dashboard Password", sub: "Change Seller Dashboard password", tab: "security" },
    { label: "📥 Create manual / walk-in order", sub: "Log a WhatsApp or boutique sale", act: "add-order" },
    { label: "📊 Open Bulk Inventory & Price Matrix", sub: "Edit prices & stock across all products", tab: "inventory" },
    { label: "📣 Share Collection Links on WhatsApp", sub: "Open WhatsApp & Promotions center", tab: "marketing" },
    { label: "🚀 GitHub Pages Cloud Sync & Backup", sub: "Publish updates to azeemfashion.github.io", tab: "settings" },
  ].filter((a) => !q || `${a.label} ${a.sub}`.toLowerCase().includes(q));

  const matchedProds = (storeState.products || [])
    .filter((p) => !q || `${p.title} ${p.id} ${p.collectionName} ${p.fabric}`.toLowerCase().includes(q))
    .slice(0, q ? 8 : 4);

  const matchedCols = (storeState.collections || [])
    .filter((c) => q && `${c.name} ${c.urduHint || ""}`.toLowerCase().includes(q))
    .slice(0, 4);

  const matchedOrders = (storeState.orders || [])
    .filter((o) => q && `${o.orderId} ${o.customer?.name} ${o.customer?.phone}`.toLowerCase().includes(q))
    .slice(0, 4);

  box.innerHTML = `
    ${
      quickActions.length
        ? `<div style="font-size:0.7rem;font-weight:700;color:var(--s-muted);padding:6px 10px;text-transform:uppercase;">Quick Actions</div>
           ${quickActions
             .map(
               (a) => `
               <button type="button" class="s-cmd-item" data-cmd-act="${a.act || ""}" data-cmd-tab="${a.tab || ""}">
                 <div>
                   <div style="font-weight:600;font-size:0.83rem;">${a.label}</div>
                   <div style="font-size:0.73rem;color:var(--s-muted);">${a.sub}</div>
                 </div>
                 <span style="font-size:0.72rem;color:var(--s-muted);">↵</span>
               </button>
             `
             )
             .join("")}`
        : ""
    }
    ${
      matchedCols.length
        ? `<div style="font-size:0.7rem;font-weight:700;color:var(--s-muted);padding:8px 10px 4px;text-transform:uppercase;">Collections</div>
           ${matchedCols
             .map(
               (c) => `
               <button type="button" class="s-cmd-item" data-cmd-col="${esc(c.id)}">
                 <div style="display:flex;align-items:center;gap:10px;">
                   <img src="${esc(c.cover)}" alt="" style="width:32px;height:32px;border-radius:6px;object-fit:cover;" />
                   <div>
                     <div style="font-weight:600;font-size:0.83rem;">${esc(c.name)}</div>
                     <div style="font-size:0.72rem;color:var(--s-muted);">Collection</div>
                   </div>
                 </div>
                 <span class="sp-badge active">View</span>
               </button>
             `
             )
             .join("")}`
        : ""
    }
    ${
      matchedOrders.length
        ? `<div style="font-size:0.7rem;font-weight:700;color:var(--s-muted);padding:8px 10px 4px;text-transform:uppercase;">Orders</div>
           ${matchedOrders
             .map(
               (o) => `
               <button type="button" class="s-cmd-item" data-cmd-order="${esc(o.orderId)}">
                 <div>
                   <div style="font-weight:700;font-size:0.83rem;">Order #${esc(o.orderId)} · ${esc(o.customer?.name)}</div>
                   <div style="font-size:0.72rem;color:var(--s-muted);">${esc(o.customer?.phone)} · ${formatPKR(o.total)}</div>
                 </div>
                 <span class="status-pill status-${esc(o.status)}">${esc(o.status)}</span>
               </button>
             `
             )
             .join("")}`
        : ""
    }
    ${
      matchedProds.length
        ? `<div style="font-size:0.7rem;font-weight:700;color:var(--s-muted);padding:8px 10px 4px;text-transform:uppercase;">Products</div>
           ${matchedProds
             .map(
               (p) => `
               <button type="button" class="s-cmd-item" data-cmd-prod="${esc(p.id)}">
                 <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                   <img src="${esc(p.image)}" alt="" style="width:34px;height:42px;border-radius:6px;object-fit:cover;flex-shrink:0;" />
                   <div style="min-width:0;">
                     <div style="font-weight:600;font-size:0.82rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(p.title)}</div>
                     <div style="font-size:0.72rem;color:var(--s-muted);">${esc(p.id)} · ${esc(p.collectionName)}</div>
                   </div>
                 </div>
                 <strong style="font-size:0.82rem;white-space:nowrap;">${formatPKR(p.price)}</strong>
               </button>
             `
             )
             .join("")}`
        : `<div style="padding:18px;text-align:center;color:var(--s-muted);font-size:0.82rem;">No matching items found.</div>`
    }
  `;

  box.querySelectorAll("[data-cmd-act]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const act = btn.getAttribute("data-cmd-act");
      const tab = btn.getAttribute("data-cmd-tab");
      closeModals();
      if (tab) switchTab(tab);
      else if (act === "add-prod") openProductModal(null);
      else if (act === "customize") {
        switchTab("theme");
        openShopifyCustomizer();
      } else if (act === "add-order") openManualOrderModal();
    });
  });

  box.querySelectorAll("[data-cmd-prod]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-cmd-prod");
      const p = (storeState.products || []).find((x) => x.id === id);
      closeModals();
      if (p) openProductModal(p);
    });
  });

  box.querySelectorAll("[data-cmd-col]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.prodColFilter = btn.getAttribute("data-cmd-col");
      closeModals();
      switchTab("products");
    });
  });

  box.querySelectorAll("[data-cmd-order]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.orderSearch = btn.getAttribute("data-cmd-order");
      closeModals();
      switchTab("orders");
    });
  });
}

function renderNotifPopover() {
  const pop = document.getElementById("sgb-notif-popover");
  if (!pop || !storeState || !ui.unlocked || !isVaultUnlocked()) return;
  const orders = storeState.orders || [];
  const newOrders = orders.filter((o) => o.status === "New");
  const hasGh = hasEncryptedGitHubToken();

  pop.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:8px;border-bottom:1px solid var(--s-border);margin-bottom:8px;">
      <strong style="font-size:0.84rem;">Alerts &amp; Activity</strong>
      <span class="sp-badge ${newOrders.length ? "amber" : "active"}">${newOrders.length ? `${newOrders.length} Unfulfilled` : "All caught up"}</span>
    </div>
    ${
      newOrders.length
        ? newOrders
            .slice(0, 4)
            .map(
              (o) => `
              <button type="button" class="s-cmd-item" data-notif-order="${esc(o.orderId)}" style="padding:8px;">
                <div>
                  <div style="font-weight:700;font-size:0.8rem;">New Order #${esc(o.orderId)} · ${formatPKR(o.total)}</div>
                  <div style="font-size:0.72rem;color:var(--s-muted);">${esc(o.customer?.name)} (${esc(o.customer?.city)})</div>
                </div>
                <span style="color:var(--s-blue);font-size:0.75rem;font-weight:700;">View →</span>
              </button>
            `
            )
            .join("")
        : `<div style="padding:10px 6px;font-size:0.79rem;color:var(--s-muted);">No pending unfulfilled orders right now.</div>`
    }
    <div style="border-top:1px solid var(--s-border);margin-top:8px;padding-top:8px;display:flex;justify-content:space-between;align-items:center;font-size:0.75rem;">
      <span style="color:var(--s-muted);">${hasGh ? "🟢 GitHub Cloud Connected" : "⚠️ Cloud Token Not Set"}</span>
      <button type="button" style="background:none;border:none;color:var(--s-blue);font-weight:700;cursor:pointer;" id="notif-goto-settings">Settings</button>
    </div>
  `;

  pop.querySelectorAll("[data-notif-order]").forEach((b) => {
    b.addEventListener("click", () => {
      pop.classList.remove("open");
      ui.orderStatusFilter = "New";
      switchTab("orders");
    });
  });

  pop.querySelector("#notif-goto-settings")?.addEventListener("click", () => {
    pop.classList.remove("open");
    switchTab("settings");
  });
}

function renderActiveTab() {
  const root = document.getElementById("seller-view-root");
  if (!ui.unlocked || !isVaultUnlocked()) {
    if (root) root.innerHTML = "";
    return;
  }
  updateShellBadges();
  renderTopbarActionsForTab(ui.activeTab);
  if (!root || !storeState) return;

  if (ui.activeTab === "dashboard") renderDashboardTab(root);
  else if (ui.activeTab === "products") renderProductsTab(root);
  else if (ui.activeTab === "product-editor") renderProductEditorTab(root);
  else if (ui.activeTab === "orders") renderOrdersTab(root);
  else if (ui.activeTab === "couriers") renderCouriersTab(root);
  else if (ui.activeTab === "collections") renderCollectionsTab(root);
  else if (ui.activeTab === "inventory") renderInventoryTab(root);
  else if (ui.activeTab === "customers") renderCustomersTab(root);
  else if (ui.activeTab === "files") renderFilesTab(root);
  else if (ui.activeTab === "analytics") renderAnalyticsTab(root);
  else if (ui.activeTab === "marketing") renderMarketingTab(root);
  else if (ui.activeTab === "facebook-pixel") renderFacebookPixelTab(root);
  else if (ui.activeTab === "discounts") renderDiscountsTab(root);
  else if (ui.activeTab === "security") renderSecurityTab(root);
  else if (ui.activeTab === "theme") renderThemeTab(root);
  else if (ui.activeTab === "pages") renderPagesTab(root);
  else if (ui.activeTab === "settings") renderSettingsTab(root);
  else if (ui.activeTab === "store-hub") renderStoreHubTab(root);
}

// ==========================================================================
// TAB 1: SHOPIFY HOME FEED (DARK HERO SESSIONS ANALYTICS, ACTIVITY & DAILY LOG)
// ==========================================================================
function renderDashboardTab(root) {
  const products = storeState.products || [];
  const collections = storeState.collections || [];
  const orders = storeState.orders || [];

  if (!ui.visitorReport && !ui.visitorLoading) {
    refreshVisitorAnalytics(false);
  }

  const activeOrders = orders.filter((o) => o.status !== "Cancelled");
  const totalRevenueAll = activeOrders.reduce((s, o) => s + Number(o.total || 0), 0);
  const newOrdersCount = orders.filter((o) => o.status === "New").length;
  const unfulfilledCount = orders.filter(
    (o) => o.status === "New" || o.status === "Confirmed" || o.status === "Packed"
  ).length;
  const pendingCodCount = orders.filter(
    (o) => o.status !== "Delivered" && o.status !== "Cancelled"
  ).length;
  const inStockCount = products.filter((p) => p.inStock !== false).length;
  const outStockCount = products.length - inStockCount;
  const hasGhToken = hasEncryptedGitHubToken();

  const maxColCount = Math.max(
    1,
    ...collections.map((c) => products.filter((p) => p.collectionId === c.id).length)
  );

  // Build 30-day fallback structure if report is still fetching on first frame
  const fallbackDays = getRecentPKTDays(30).map((d) => ({ ...d, sessions: 0, pageviews: 0 }));
  const report = ui.visitorReport || {
    pktNow: getPKTParts(new Date()),
    cloudConnected: false,
    liveVisitors: 0,
    allTimeSessions: 0,
    days: fallbackDays,
    todaySeries: Array.from({ length: 12 }, (_, i) => ({
      bucket: String(i * 2).padStart(2, "0"),
      label: `${i * 2}:00`,
      value: 0,
    })),
    yesterdaySeries: Array.from({ length: 12 }, (_, i) => ({
      bucket: String(i * 2).padStart(2, "0"),
      label: `${i * 2}:00`,
      value: 0,
    })),
  };

  const { byDate: ordersByDate, byHour2: ordersByHour2 } = computeOrdersByDateMap(orders);
  const days30 = report.days.length >= 30 ? report.days : [
    ...report.days,
    ...fallbackDays.slice(report.days.length),
  ];
  const todayObj = days30[0];
  const yesterdayObj = days30[1] || todayObj;

  const sumRange = (arr, fn) => arr.reduce((acc, item) => acc + Number(fn(item) || 0), 0);

  let rangeLabel = "Today";
  let compLabel = "Yesterday";
  let currSessions = 0;
  let prevSessions = 0;
  let currSales = 0;
  let prevSales = 0;
  let currOrders = 0;
  let prevOrders = 0;
  let chartCurr = [];
  let chartPrev = [];
  let xAxisLabels = ["10:00 AM", "8:00 PM"];

  const bucketCodes = ["00", "02", "04", "06", "08", "10", "12", "14", "16", "18", "20", "22"];
  const metricMode = ui.homeMetricTab || "sessions";

  if (ui.homeDateRange === "yesterday") {
    rangeLabel = "Yesterday";
    compLabel = "Day before";
    const dayBeforeObj = days30[2] || yesterdayObj;
    currSessions = yesterdayObj.sessions;
    prevSessions = dayBeforeObj.sessions;
    currOrders = ordersByDate[yesterdayObj.dateKey]?.count || 0;
    prevOrders = ordersByDate[dayBeforeObj.dateKey]?.count || 0;
    currSales = ordersByDate[yesterdayObj.dateKey]?.sales || 0;
    prevSales = ordersByDate[dayBeforeObj.dateKey]?.sales || 0;

    chartCurr = bucketCodes.map((b, i) => {
      if (metricMode === "sales") return ordersByHour2[`${yesterdayObj.dateKey}-${b}`]?.sales || 0;
      if (metricMode === "orders") return ordersByHour2[`${yesterdayObj.dateKey}-${b}`]?.count || 0;
      return report.yesterdaySeries[i]?.value || 0;
    });
    chartPrev = bucketCodes.map((b) => {
      if (metricMode === "sales") return ordersByHour2[`${dayBeforeObj.dateKey}-${b}`]?.sales || 0;
      if (metricMode === "orders") return ordersByHour2[`${dayBeforeObj.dateKey}-${b}`]?.count || 0;
      return Math.round((dayBeforeObj.sessions || 0) / 12);
    });
    xAxisLabels = ["10:00 AM", "8:00 PM"];
  } else if (ui.homeDateRange === "7d") {
    rangeLabel = "Last 7 days";
    compLabel = "Previous 7 days";
    const cur7 = days30.slice(0, 7);
    const prv7 = days30.slice(7, 14);
    currSessions = sumRange(cur7, (d) => d.sessions);
    prevSessions = sumRange(prv7, (d) => d.sessions);
    currOrders = sumRange(cur7, (d) => ordersByDate[d.dateKey]?.count || 0);
    prevOrders = sumRange(prv7, (d) => ordersByDate[d.dateKey]?.count || 0);
    currSales = sumRange(cur7, (d) => ordersByDate[d.dateKey]?.sales || 0);
    prevSales = sumRange(prv7, (d) => ordersByDate[d.dateKey]?.sales || 0);

    const cur7Asc = [...cur7].reverse();
    const prv7Asc = [...prv7].reverse();
    chartCurr = cur7Asc.map((d) => {
      if (metricMode === "sales") return ordersByDate[d.dateKey]?.sales || 0;
      if (metricMode === "orders") return ordersByDate[d.dateKey]?.count || 0;
      return d.sessions;
    });
    chartPrev = prv7Asc.map((d) => {
      if (metricMode === "sales") return ordersByDate[d.dateKey]?.sales || 0;
      if (metricMode === "orders") return ordersByDate[d.dateKey]?.count || 0;
      return d.sessions;
    });
    xAxisLabels = [cur7Asc[1]?.shortDate || "", cur7Asc[4]?.shortDate || "", "Today"];
  } else if (ui.homeDateRange === "30d") {
    rangeLabel = "Last 30 days";
    compLabel = "15d trend";
    const cur30 = days30.slice(0, 30);
    const cur15 = days30.slice(0, 15);
    const prv15 = days30.slice(15, 30);
    currSessions = sumRange(cur30, (d) => d.sessions);
    prevSessions = sumRange(prv15, (d) => d.sessions);
    currOrders = sumRange(cur30, (d) => ordersByDate[d.dateKey]?.count || 0);
    prevOrders = sumRange(prv15, (d) => ordersByDate[d.dateKey]?.count || 0);
    currSales = sumRange(cur30, (d) => ordersByDate[d.dateKey]?.sales || 0);
    prevSales = sumRange(prv15, (d) => ordersByDate[d.dateKey]?.sales || 0);

    const cur15Asc = [...cur15].reverse();
    const prv15Asc = [...prv15].reverse();
    chartCurr = cur15Asc.map((d) => {
      if (metricMode === "sales") return ordersByDate[d.dateKey]?.sales || 0;
      if (metricMode === "orders") return ordersByDate[d.dateKey]?.count || 0;
      return d.sessions;
    });
    chartPrev = prv15Asc.map((d) => {
      if (metricMode === "sales") return ordersByDate[d.dateKey]?.sales || 0;
      if (metricMode === "orders") return ordersByDate[d.dateKey]?.count || 0;
      return d.sessions;
    });
    xAxisLabels = [cur15Asc[2]?.shortDate || "", cur15Asc[8]?.shortDate || "", "Today"];
  } else if (ui.homeDateRange === "all") {
    rangeLabel = "All time";
    compLabel = "Last 15 days";
    currSessions = Math.max(report.allTimeSessions, sumRange(days30, (d) => d.sessions));
    prevSessions = sumRange(days30.slice(15, 30), (d) => d.sessions);
    currOrders = activeOrders.length;
    prevOrders = sumRange(days30.slice(15, 30), (d) => ordersByDate[d.dateKey]?.count || 0);
    currSales = totalRevenueAll;
    prevSales = sumRange(days30.slice(15, 30), (d) => ordersByDate[d.dateKey]?.sales || 0);

    const cur15Asc = [...days30.slice(0, 15)].reverse();
    const prv15Asc = [...days30.slice(15, 30)].reverse();
    chartCurr = cur15Asc.map((d) => {
      if (metricMode === "sales") return ordersByDate[d.dateKey]?.sales || 0;
      if (metricMode === "orders") return ordersByDate[d.dateKey]?.count || 0;
      return d.sessions;
    });
    chartPrev = prv15Asc.map((d) => {
      if (metricMode === "sales") return ordersByDate[d.dateKey]?.sales || 0;
      if (metricMode === "orders") return ordersByDate[d.dateKey]?.count || 0;
      return d.sessions;
    });
    xAxisLabels = [cur15Asc[0]?.shortDate || "", cur15Asc[7]?.shortDate || "", "Today"];
  } else {
    // Default: Today vs Yesterday (matches Shopify Mobile Home 1:1)
    rangeLabel = "Today";
    compLabel = "Yesterday";
    currSessions = todayObj.sessions;
    prevSessions = yesterdayObj.sessions;
    currOrders = ordersByDate[todayObj.dateKey]?.count || 0;
    prevOrders = ordersByDate[yesterdayObj.dateKey]?.count || 0;
    currSales = ordersByDate[todayObj.dateKey]?.sales || 0;
    prevSales = ordersByDate[yesterdayObj.dateKey]?.sales || 0;

    chartCurr = bucketCodes.map((b, i) => {
      if (metricMode === "sales") return ordersByHour2[`${todayObj.dateKey}-${b}`]?.sales || 0;
      if (metricMode === "orders") return ordersByHour2[`${todayObj.dateKey}-${b}`]?.count || 0;
      return report.todaySeries[i]?.value || 0;
    });
    chartPrev = bucketCodes.map((b, i) => {
      if (metricMode === "sales") return ordersByHour2[`${yesterdayObj.dateKey}-${b}`]?.sales || 0;
      if (metricMode === "orders") return ordersByHour2[`${yesterdayObj.dateKey}-${b}`]?.count || 0;
      return report.yesterdaySeries[i]?.value || 0;
    });
    xAxisLabels = ["10:00 AM", "8:00 PM"];
  }

  const sesDelta = computeDeltaInfo(currSessions, prevSessions);
  const salesDelta = computeDeltaInfo(currSales, prevSales);
  const ordDelta = computeDeltaInfo(currOrders, prevOrders);

  const rawMax = Math.max(0, ...chartCurr, ...chartPrev);
  let yMax = 6;
  if (metricMode === "sales") {
    yMax = rawMax <= 0 ? 6000 : Math.ceil(rawMax / 3000) * 3000;
  } else if (rawMax > 6) {
    yMax = Math.ceil(rawMax / 3) * 3;
  }
  const formatYTick = (v) => {
    if (metricMode === "sales" && v >= 1000) return `${Math.round(v / 1000)}k`;
    return String(Math.round(v));
  };
  const yTicks = [yMax, (yMax * 2) / 3, yMax / 3, 0].map(formatYTick);

  const solidPath = buildSmoothSvgPath(chartCurr, yMax, 620, 140, 10, 8);
  const dashedPath = buildSmoothSvgPath(chartPrev, yMax, 620, 140, 10, 8);

  const dailyRows14 = days30.slice(0, 14);
  const maxDailySessions = Math.max(1, ...dailyRows14.map((d) => d.sessions));

  root.innerHTML = `
    <div class="sp-sh-home-wrap">
      <div class="sp-home-top-pills">
        <div class="sp-home-pill-group">
          <button type="button" class="sp-home-chip" id="dash-top-range-btn">
            <svg width="14" height="14" viewBox="0 0 20 20" fill="none"><rect x="3" y="4" width="14" height="13" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M6.5 2.5v3M13.5 2.5v3M3 8.2h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
            <span>${esc(rangeLabel)}</span>
            <span style="opacity:0.6;">▾</span>
          </button>
          <span class="sp-home-chip" style="cursor:default;">All channels</span>
          <span class="sp-home-chip" style="cursor:default;">
            <span style="width:7px;height:7px;border-radius:50%;background:#10b981;display:inline-block;"></span>
            <span>${report.liveVisitors} live visitor${report.liveVisitors === 1 ? "" : "s"}</span>
          </span>
        </div>
        <div class="sp-home-pill-group">
          <button type="button" class="s-btn-outline" data-go-home-tab="products">Manage ${products.length} products</button>
          <button type="button" class="s-btn-gold" id="dash-quick-add-prod">Add product</button>
        </div>
      </div>

      <!-- SHOPIFY POLARIS HERO ANALYTICS CARD -->
      <section class="sp-sh-hero-card" aria-label="Storefront Live Visitors and Sales Analytics">
        <div class="sp-sh-metric-strip">
          <button type="button" class="sp-sh-metric-pill is-live-pill ${metricMode === "live" ? "active" : ""}" data-hm-tab="live">
            <span class="sp-sh-metric-title">Live</span>
            <div class="sp-sh-metric-val-row">
              <span class="sp-sh-live-radar" aria-hidden="true">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <circle class="radar-ring" cx="12" cy="12" r="9.5" stroke="#22c55e" stroke-width="1.5" stroke-dasharray="1.5 3.2" stroke-linecap="round" opacity="0.88" />
                  <circle cx="12" cy="12" r="6.2" stroke="#22c55e" stroke-width="1.1" stroke-dasharray="1.2 2.8" opacity="0.55" />
                  <circle class="radar-core" cx="12" cy="12" r="3.4" fill="#22c55e" />
                </svg>
              </span>
              <span class="sp-sh-metric-num">${report.liveVisitors}</span>
            </div>
          </button>

          <button type="button" class="sp-sh-metric-pill ${metricMode === "sessions" ? "active" : ""}" data-hm-tab="sessions">
            <span class="sp-sh-metric-title">Sessions</span>
            <div class="sp-sh-metric-val-row">
              <span class="sp-sh-metric-num">${currSessions.toLocaleString("en-PK")}</span>
              ${sesDelta.text ? `<span class="sp-sh-delta ${sesDelta.cls}">${esc(sesDelta.text)}</span>` : ""}
            </div>
          </button>

          <button type="button" class="sp-sh-metric-pill ${metricMode === "sales" ? "active" : ""}" data-hm-tab="sales">
            <span class="sp-sh-metric-title">Total sales</span>
            <div class="sp-sh-metric-val-row">
              <span class="sp-sh-metric-num">${esc(formatShopifyPKR(currSales))}</span>
              ${salesDelta.text ? `<span class="sp-sh-delta ${salesDelta.cls}">${esc(salesDelta.text)}</span>` : ""}
            </div>
          </button>

          <button type="button" class="sp-sh-metric-pill ${metricMode === "orders" ? "active" : ""}" data-hm-tab="orders">
            <span class="sp-sh-metric-title">Orders</span>
            <div class="sp-sh-metric-val-row">
              <span class="sp-sh-metric-num">${currOrders}</span>
              ${ordDelta.text ? `<span class="sp-sh-delta ${ordDelta.cls}">${esc(ordDelta.text)}</span>` : ""}
            </div>
          </button>
        </div>

        <div class="sp-sh-notice-row">
          <div class="sp-sh-notice-left">
            <span class="sp-sh-status-dot ${ui.visitorLoading ? "syncing" : ""}"></span>
            <span>
              ${
                ui.visitorLoading
                  ? "Syncing live visitor sessions from azeemfashion.github.io…"
                  : `Live PKT tracking · ${esc(report.pktNow.fullDate)} · All-time visits: ${report.allTimeSessions.toLocaleString("en-PK")}`
              }
            </span>
          </div>
          <button type="button" class="sp-sh-refresh-btn" id="dash-refresh-visitors" title="Refresh live visitor count">
            ${ui.visitorLoading ? "Syncing…" : "↻ Live sync"}
          </button>
        </div>

        <div class="sp-sh-chart-wrap">
          <div class="sp-sh-chart-grid">
            <div class="sp-sh-yaxis">
              <span>${esc(yTicks[0])}</span>
              <span>${esc(yTicks[1])}</span>
              <span>${esc(yTicks[2])}</span>
              <span>${esc(yTicks[3])}</span>
            </div>
            <div class="sp-sh-svg-box">
              <svg viewBox="0 0 620 140" width="100%" height="148" preserveAspectRatio="none" style="display:block;overflow:visible;">
                <defs>
                  <linearGradient id="spHeroGlowGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.22" />
                    <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.0" />
                  </linearGradient>
                </defs>
                <line x1="0" y1="10" x2="620" y2="10" stroke="${ui.adminDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.07)"}" stroke-width="1" />
                <line x1="0" y1="51" x2="620" y2="51" stroke="${ui.adminDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.07)"}" stroke-width="1" />
                <line x1="0" y1="91" x2="620" y2="91" stroke="${ui.adminDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.07)"}" stroke-width="1" />
                <line x1="0" y1="132" x2="620" y2="132" stroke="${ui.adminDark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.10)"}" stroke-width="1" />

                <path d="${dashedPath}" fill="none" stroke="${ui.adminDark ? "rgba(147, 197, 253, 0.62)" : "rgba(2, 132, 199, 0.42)"}" stroke-width="2" stroke-dasharray="5 5" stroke-linecap="round" />
                <path d="${solidPath} L620,132 L0,132 Z" fill="url(#spHeroGlowGrad)" />
                <path d="${solidPath}" fill="none" stroke="#0094d5" stroke-width="2.6" stroke-linecap="round" />
              </svg>
              <div class="sp-sh-xaxis">
                ${xAxisLabels.map((lbl) => `<span>${esc(lbl)}</span>`).join("")}
              </div>
            </div>
          </div>
          <div class="sp-sh-legend-mini">
            <span class="sp-sh-legend-item"><span class="sp-sh-line-solid"></span> ${esc(rangeLabel)}</span>
            <span class="sp-sh-legend-item"><span class="sp-sh-line-dashed"></span> ${esc(compLabel)}</span>
          </div>
        </div>

        <div class="sp-sh-bottom-bar">
          <button type="button" class="sp-sh-pill-btn" id="dash-toggle-range-menu">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="3" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <span>${esc(rangeLabel)}</span>
            <span style="font-size:0.7rem;opacity:0.75;">▾</span>
          </button>

          <button type="button" class="sp-sh-pill-btn" id="dash-view-visitor-report">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="18" y1="20" x2="18" y2="10" />
              <line x1="12" y1="20" x2="12" y2="4" />
              <line x1="6" y1="20" x2="6" y2="14" />
            </svg>
            <span>View report</span>
          </button>
        </div>

        ${
          ui.homeRangeMenuOpen
            ? `<div class="sp-sh-range-menu" role="listbox" aria-label="Select visitor date range">
                ${[
                  { id: "today", label: "Today" },
                  { id: "yesterday", label: "Yesterday" },
                  { id: "7d", label: "Last 7 days" },
                  { id: "30d", label: "Last 30 days" },
                  { id: "all", label: "All time" },
                ]
                  .map(
                    (opt) => `
                    <button type="button" class="sp-sh-range-opt ${ui.homeDateRange === opt.id ? "active" : ""}" data-hm-range="${opt.id}">
                      ${esc(opt.label)}
                    </button>
                  `
                  )
                  .join("")}
              </div>`
            : ""
        }
      </section>

      <!-- SHOPIFY WHITE ACTIVITY SHEET ("Hey there! Here's your activity") -->
      <section class="sp-sh-activity-sheet" aria-label="Store Activity Quick Cards">
        <h2 class="sp-sh-greeting">Hey there! Here's your activity</h2>
        <div class="sp-sh-activity-grid">
          <button type="button" class="sp-sh-act-card" id="dash-act-fulfill">
            <span class="sp-sh-act-label">Fulfill orders</span>
            <div class="sp-sh-act-bottom">
              <span class="sp-sh-act-num">${unfulfilledCount}</span>
              <span class="sp-sh-act-icon" aria-hidden="true">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
                  <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
                </svg>
              </span>
            </div>
          </button>

          <button type="button" class="sp-sh-act-card" id="dash-act-capture">
            <span class="sp-sh-act-label">Capture payments</span>
            <div class="sp-sh-act-bottom">
              <span class="sp-sh-act-num">${pendingCodCount}</span>
              <span class="sp-sh-act-icon" aria-hidden="true">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="2" y="5" width="20" height="14" rx="2" />
                  <line x1="2" y1="10" x2="22" y2="10" />
                </svg>
              </span>
            </div>
          </button>
        </div>
      </section>
    </div>

    <!-- DAY-BY-DAY VISITORS BOX ("KIS DIN KITNE VISITORS AAYE") -->
    <div class="s-panel no-pad sp-daily-visitors-panel" id="dash-daily-visitors-box">
      <div class="s-panel-header" style="padding:16px 18px 10px;flex-wrap:wrap;gap:10px;">
        <div>
          <h3 class="s-panel-title">📅 Daily Store Visitors — Kis Din Kitne Visitors Aaye</h3>
          <div style="font-size:0.76rem;color:var(--s-muted);margin-top:2px;">
            Real-time daily customer sessions on <strong>${esc(storeState.storeInfo?.domain || "azeemfashion.github.io")}</strong> (Pakistan Time · PKT)
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="s-btn-outline" id="dash-export-visitors-csv">📥 Export CSV</button>
          <button type="button" class="s-btn-outline" data-jump-tab="analytics">📊 Full 30-Day Report →</button>
        </div>
      </div>

      <div class="s-table-wrap">
        <table class="s-table">
          <thead>
            <tr>
              <th>Date (PKT)</th>
              <th>Visitors (Sessions)</th>
              <th>Traffic Share</th>
              <th>Page Views</th>
              <th>Orders</th>
              <th>Day Sales</th>
            </tr>
          </thead>
          <tbody>
            ${dailyRows14
              .map((d) => {
                const dayOrd = ordersByDate[d.dateKey]?.count || 0;
                const daySales = ordersByDate[d.dateKey]?.sales || 0;
                const barPct = d.sessions > 0 ? Math.max(8, Math.round((d.sessions / maxDailySessions) * 100)) : 0;
                return `
                  <tr>
                    <td>
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <strong>${esc(d.fullDate)}</strong>
                        ${
                          d.offsetDays === 0
                            ? `<span class="sp-dv-today-pill">● Today</span>`
                            : d.offsetDays === 1
                            ? `<span class="sp-badge">Yesterday</span>`
                            : ""
                        }
                      </div>
                    </td>
                    <td>
                      <strong style="font-size:0.95rem;">${d.sessions.toLocaleString("en-PK")}</strong>
                      <span style="font-size:0.74rem;color:var(--s-muted);"> visitor${d.sessions === 1 ? "" : "s"}</span>
                    </td>
                    <td>
                      <div class="sp-dv-bar-wrap">
                        <div class="sp-dv-bar-track">
                          <div class="sp-dv-bar-fill" style="width:${barPct}%;"></div>
                        </div>
                      </div>
                    </td>
                    <td style="color:var(--s-muted);font-weight:600;">${d.pageviews.toLocaleString("en-PK")}</td>
                    <td>${dayOrd > 0 ? `<strong>${dayOrd}</strong>` : `<span style="color:var(--s-muted);">0</span>`}</td>
                    <td>${daySales > 0 ? `<strong>${formatPKR(daySales)}</strong>` : `<span style="color:var(--s-muted);">Rs. 0</span>`}</td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </div>

    <div class="sp-todo-strip">
      <button type="button" class="sp-todo-card" data-jump-tab="orders">
        <span>📥 ${newOrdersCount > 0 ? `${newOrdersCount} order${newOrdersCount > 1 ? "s" : ""} to confirm on WhatsApp` : `Review ${orders.length} customer orders`}</span>
        <span>→</span>
      </button>

      <button type="button" class="sp-todo-card" id="dash-todo-customize">
        <span>🎨 Customize Online Store sections &amp; banners</span>
        <span>→</span>
      </button>

      <button type="button" class="sp-todo-card" data-jump-tab="inventory">
        <span>🏷️ ${outStockCount > 0 ? `${outStockCount} sold-out items · Manage inventory` : `Bulk edit ${products.length} product prices`}</span>
        <span>→</span>
      </button>

      <button type="button" class="sp-todo-card" data-jump-tab="${hasGhToken ? "marketing" : "settings"}">
        <span>${hasGhToken ? "📣 Share collection links on WhatsApp Status" : "☁️ Connect GitHub Cloud Sync token"}</span>
        <span>→</span>
      </button>
    </div>

    <div class="s-panel" style="padding:14px 18px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;cursor:pointer;" id="toggle-setup-guide">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <strong style="font-size:0.88rem;">Store launch &amp; readiness guide</strong>
          <span class="sp-badge active">5 of 5 completed</span>
          <div class="sp-progress-track"><div class="sp-progress-fill" style="width:100%;"></div></div>
        </div>
        <button type="button" class="s-btn-outline" style="padding:4px 10px;font-size:0.74rem;">
          ${ui.setupOpen ? "Hide ▲" : "Details ▼"}
        </button>
      </div>

      ${
        ui.setupOpen
          ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--s-border);display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;font-size:0.8rem;">
              <div>✅ <strong>${(storeState.products || []).length} Products Listed</strong> across ${(storeState.collections || []).length} collections</div>
              <div>✅ <strong>Direct WhatsApp Buy Now</strong> active (${esc(storeState.storeInfo?.phoneDisplay || "+92 331 2206617")})</div>
              <div>✅ <strong>Free Lifetime Domain</strong> live on <code>azeemfashion.github.io</code></div>
              <div>✅ <strong>Seller Dashboard Visual Theme Customizer</strong> enabled with live preview</div>
              <div>${hasGhToken ? "✅" : "⚡"} <strong>GitHub Cloud Sync:</strong> ${hasGhToken ? "Connected & pushing live" : "Open Settings to connect token"}</div>
            </div>`
          : ""
      }
    </div>

    <div class="dash-two-col">
      <div class="s-panel no-pad">
        <div class="s-panel-header" style="padding:15px 18px 0;">
          <h3 class="s-panel-title">Recent orders</h3>
          <button type="button" class="s-btn-outline" data-jump-tab="orders">View all orders</button>
        </div>

        ${
          orders.length === 0
            ? `<p style="padding:18px;color:var(--s-muted);font-size:0.84rem;">No orders yet. Orders logged or placed appear here.</p>`
            : `<div class="s-table-wrap" style="margin-top:10px;">
                <table class="s-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer</th>
                      <th>Total</th>
                      <th>Fulfillment</th>
                      <th>WhatsApp</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${orders
                      .slice(0, 6)
                      .map(
                        (o) => `
                        <tr>
                          <td>
                            <strong>#${esc(o.orderId)}</strong>
                            <div style="font-size:0.7rem;color:var(--s-muted);">${esc(o.createdAtPKT || "")}</div>
                          </td>
                          <td>
                            <div style="font-weight:600;">${esc(o.customer?.name)}</div>
                            <div style="font-size:0.72rem;color:var(--s-muted);">${esc(o.customer?.city)} · ${(o.items || []).length} item(s)</div>
                          </td>
                          <td><strong>${formatPKR(o.total)}</strong></td>
                          <td>
                            <select class="s-select" style="padding:4px 8px;font-size:0.75rem;" data-dash-order-status="${esc(
                              o.orderId
                            )}">
                              ${["New", "Confirmed", "Packed", "Dispatched", "Delivered", "Cancelled"]
                                .map(
                                  (st) =>
                                    `<option value="${st}" ${o.status === st ? "selected" : ""}>${st}</option>`
                                )
                                .join("")}
                            </select>
                          </td>
                          <td>
                            <a href="${buildCustomerReplyWhatsAppUrl(
                              o,
                              "confirm",
                              storeState.storeInfo
                            )}" target="_blank" rel="noopener" class="s-btn-wa" style="padding:5px 10px;font-size:0.72rem;">
                              💬 Confirm
                            </a>
                          </td>
                        </tr>
                      `
                      )
                      .join("")}
                  </tbody>
                </table>
              </div>`
        }
      </div>

      <div class="s-panel">
        <div class="s-panel-header">
          <h3 class="s-panel-title">Products by collection (${collections.length})</h3>
          <button type="button" class="s-btn-outline" data-jump-tab="collections">Manage</button>
        </div>
        <div>
          ${collections
            .map((c) => {
              const cnt = products.filter((p) => p.collectionId === c.id).length;
              const pct = Math.round((cnt / maxColCount) * 100);
              return `
                <div class="col-stat-row">
                  <button type="button" data-filter-col-jump="${esc(
                    c.id
                  )}" style="background:none;border:none;color:var(--s-text);text-align:left;cursor:pointer;font-size:0.79rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                    ${esc(c.name)}
                  </button>
                  <div class="col-bar-track"><div class="col-bar-fill" style="width:${pct}%;"></div></div>
                  <span style="text-align:right;color:var(--s-muted);font-weight:700;font-size:0.75rem;">${cnt} items</span>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    </div>
  `;

  root.querySelectorAll("[data-hm-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.homeMetricTab = btn.getAttribute("data-hm-tab");
      renderDashboardTab(root);
    });
  });

  document.getElementById("dash-toggle-range-menu")?.addEventListener("click", () => {
    ui.homeRangeMenuOpen = !ui.homeRangeMenuOpen;
    renderDashboardTab(root);
  });

  root.querySelectorAll("[data-hm-range]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.homeDateRange = btn.getAttribute("data-hm-range");
      ui.homeRangeMenuOpen = false;
      renderDashboardTab(root);
    });
  });

  document.getElementById("dash-refresh-visitors")?.addEventListener("click", async () => {
    await refreshVisitorAnalytics(true);
    showToast("✅ Live visitor sessions synced!");
  });

  document.getElementById("dash-view-visitor-report")?.addEventListener("click", () => {
    switchTab("analytics");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  document.getElementById("dash-act-fulfill")?.addEventListener("click", () => {
    ui.orderStatusFilter = newOrdersCount > 0 ? "New" : "all";
    switchTab("orders");
  });

  document.getElementById("dash-act-capture")?.addEventListener("click", () => {
    ui.orderStatusFilter = "all";
    switchTab("orders");
  });

  document.getElementById("dash-export-visitors-csv")?.addEventListener("click", () => {
    const csvRows = days30.map((d) => [
      d.dateKey,
      d.fullDate,
      d.sessions,
      d.pageviews,
      ordersByDate[d.dateKey]?.count || 0,
      ordersByDate[d.dateKey]?.sales || 0,
    ]);
    downloadCsv(
      `azeem-fashion-daily-visitors-${report.pktNow.dateKey}.csv`,
      ["Date_PKT", "Day", "Visitors_Sessions", "Page_Views", "Orders", "Sales_PKR"],
      csvRows
    );
    showToast("📥 Exported 30-day daily visitors CSV!");
  });

  document.getElementById("toggle-setup-guide")?.addEventListener("click", () => {
    ui.setupOpen = !ui.setupOpen;
    renderDashboardTab(root);
  });

  document.getElementById("dash-todo-customize")?.addEventListener("click", () => {
    switchTab("theme");
    openShopifyCustomizer();
  });

  root.querySelectorAll("[data-jump-tab]").forEach((b) => {
    b.addEventListener("click", () => switchTab(b.getAttribute("data-jump-tab")));
  });

  root.querySelectorAll("[data-filter-col-jump]").forEach((b) => {
    b.addEventListener("click", () => {
      ui.prodColFilter = b.getAttribute("data-filter-col-jump");
      switchTab("products");
    });
  });

  root.querySelectorAll("[data-dash-order-status]").forEach((sel) => {
    sel.addEventListener("change", async (e) => {
      const orderId = sel.getAttribute("data-dash-order-status");
      await updateOrderRecord(orderId, { status: e.target.value });
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      showToast(`Order #${orderId} marked as ${e.target.value}`);
      renderActiveTab();
    });
  });
}

// ==========================================================================
// CSV / JSON PRODUCT IMPORT HANDLER (SHOPIFY IMPORT)
// ==========================================================================
async function handleProductsImportFile(e) {
  const file = e.target?.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    if (file.name.toLowerCase().endsWith(".json")) {
      const parsed = JSON.parse(text);
      const arr = Array.isArray(parsed) ? parsed : parsed.products || [];
      let count = 0;
      for (const item of arr) {
        if (item && item.title) {
          await saveProduct({
            id: item.id || `AF-${Math.floor(100 + Math.random() * 900)}`,
            collectionId: item.collectionId || storeState.collections?.[0]?.id || "ladies-kurti",
            title: item.title,
            price: Number(item.price || 2950),
            comparePrice: item.comparePrice ? Number(item.comparePrice) : null,
            craft: item.craft || "embroidered",
            craftLabel: item.craftLabel || "Designer Stitch",
            fabric: item.fabric || "Premium Lawn",
            image: item.image || "./images/kurti-ivory-gold.jpg",
            sizes: Array.isArray(item.sizes) ? item.sizes : ["S", "M", "L", "XL"],
            colors: Array.isArray(item.colors) ? item.colors : [{ name: "Classic", hex: "#D4AF37" }],
            inStock: item.inStock !== false,
            stockQty: Number(item.stockQty ?? 15),
          });
          count++;
        }
      }
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      showToast(`Imported ${count} product(s) into catalog!`);
      renderActiveTab();
      return;
    }

    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) {
      showToast("CSV file is empty.");
      return;
    }
    const headers = lines[0].split(",").map((h) => h.replace(/^"|"$/g, "").trim().toLowerCase());
    let imported = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",").map((c) => c.replace(/^"|"$/g, "").trim());
      const row = {};
      headers.forEach((h, idx) => (row[h] = cols[idx] || ""));
      const title = row.title || row.name;
      if (!title) continue;
      await saveProduct({
        id: row.sku || row.id || `AF-${Math.floor(100 + Math.random() * 900)}`,
        collectionId: row.collectionid || storeState.collections?.[0]?.id || "ladies-kurti",
        title,
        price: Number(row.price_pkr || row.price || 2950),
        comparePrice: row.compareprice_pkr ? Number(row.compareprice_pkr) : null,
        craft: row.craft || "embroidered",
        craftLabel: row.craft || "Designer Stitch",
        fabric: row.fabric || "Premium Lawn",
        image: row.image || "./images/kurti-ivory-gold.jpg",
        sizes: row.sizes ? row.sizes.split("|").filter(Boolean) : ["S", "M", "L", "XL"],
        colors: [{ name: "Default", hex: "#D4AF37" }],
        inStock: !/sold|draft|out/i.test(row.status || ""),
        stockQty: 15,
      });
      imported++;
    }
    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    showToast(`Imported ${imported} product(s) from CSV!`);
    renderActiveTab();
  } catch (err) {
    showToast(`Import failed: ${err.message || err}`);
  } finally {
    if (e.target) e.target.value = "";
  }
}

// ==========================================================================
// TAB 2: AUTHENTIC SHOPIFY PRODUCTS INDEX (POLARIS INDEXTABLE)
// ==========================================================================
function renderProductsTab(root, { preserveSearchFocus = false, cursorPos = null } = {}) {
  const products = storeState.products || [];
  const collections = storeState.collections || [];
  const q = ui.prodSearch.trim().toLowerCase();

  Array.from(ui.selectedProdIds).forEach((id) => {
    if (!products.some((p) => p.id === id)) ui.selectedProdIds.delete(id);
  });

  const filtered = products.filter((p) => {
    if (ui.prodColFilter !== "all" && p.collectionId !== ui.prodColFilter) return false;
    if (ui.prodCraftFilter !== "all" && p.craft !== ui.prodCraftFilter) return false;
    if (ui.prodTab === "active" && p.inStock === false) return false;
    if (ui.prodTab === "out" && p.inStock !== false) return false;
    if (ui.prodTab === "featured" && !p.featured) return false;
    if (ui.prodTab === "sale" && !(Number(p.comparePrice || 0) > Number(p.price || 0))) return false;
    if (ui.prodTab === "embroidered" && p.craft !== "embroidered") return false;
    if (ui.prodTab === "printed" && p.craft !== "printed") return false;
    if (q) {
      const hay = `${p.title} ${p.id} ${p.collectionName} ${p.craftLabel || ""} ${p.fabric || ""}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  });

  const sorted = [...filtered];
  if (ui.prodSort === "title-asc") sorted.sort((a, b) => a.title.localeCompare(b.title));
  else if (ui.prodSort === "title-desc") sorted.sort((a, b) => b.title.localeCompare(a.title));
  else if (ui.prodSort === "price-asc") sorted.sort((a, b) => Number(a.price) - Number(b.price));
  else if (ui.prodSort === "price-desc") sorted.sort((a, b) => Number(b.price) - Number(a.price));
  else if (ui.prodSort === "stock-asc") {
    sorted.sort(
      (a, b) =>
        (a.inStock === false ? 0 : Number(a.stockQty ?? 15)) -
        (b.inStock === false ? 0 : Number(b.stockQty ?? 15))
    );
  } else if (ui.prodSort === "collection") {
    sorted.sort((a, b) => String(a.collectionName || "").localeCompare(String(b.collectionName || "")));
  }

  const perPage = ui.prodPerPage === "all" ? Math.max(1, sorted.length) : Number(ui.prodPerPage || 25);
  const totalPages = Math.max(1, Math.ceil(sorted.length / perPage));
  if (ui.prodPage > totalPages) ui.prodPage = totalPages;
  if (ui.prodPage < 1) ui.prodPage = 1;
  const startIdx = (ui.prodPage - 1) * perPage;
  const pageItems = sorted.slice(startIdx, startIdx + perPage);

  const inStockTotal = products.filter((p) => p.inStock !== false).length;
  const outTotal = products.length - inStockTotal;
  const featuredTotal = products.filter((p) => p.featured).length;
  const onSaleTotal = products.filter((p) => Number(p.comparePrice || 0) > Number(p.price || 0)).length;
  const stockRatePct = products.length ? Math.round((inStockTotal / products.length) * 100) : 100;
  const totalCatalogValue = products.reduce(
    (sum, p) => sum + (p.inStock === false ? 0 : Number(p.price || 0) * Number(p.stockQty ?? 15)),
    0
  );

  const showFilterRow =
    ui.prodSearchOpen ||
    Boolean(ui.prodSearch) ||
    ui.prodColFilter !== "all" ||
    ui.prodCraftFilter !== "all";

  const allPageSelected =
    pageItems.length > 0 && pageItems.every((p) => ui.selectedProdIds.has(p.id));

  const craftTypeLabel = (c) =>
    c === "embroidered" ? "Embroidered" : c === "printed" ? "Printed" : "Denim & Solids";

  root.innerHTML = `
    <!-- SHOPIFY 3-COLUMN PRODUCTS INSIGHTS RIBBON -->
    <section class="sp-insights-bar" aria-label="Product Catalog Insights">
      <div class="sp-insight-cell">
        <span class="sp-insight-label">Active inventory rate</span>
        <div class="sp-insight-val">
          <span>${stockRatePct}%</span>
          <span style="font-size:0.75rem;color:var(--s-green);font-weight:600;">${inStockTotal} active</span>
        </div>
        <span class="sp-insight-sub">${products.length} total products across ${collections.length} collections</span>
      </div>
      <div class="sp-insight-cell">
        <span class="sp-insight-label">Total inventory retail value</span>
        <div class="sp-insight-val">Rs ${totalCatalogValue.toLocaleString("en-PK")}</div>
        <span class="sp-insight-sub">Calculated across stocked units at Shop location</span>
      </div>
      <div class="sp-insight-cell">
        <span class="sp-insight-label">Promotions &amp; highlights</span>
        <div class="sp-insight-val">${onSaleTotal} on sale <span style="font-size:0.78rem;color:var(--s-muted);font-weight:500;">· ${featuredTotal} featured</span></div>
        <span class="sp-insight-sub">${outTotal === 0 ? "0 drafts / out-of-stock items" : `${outTotal} draft / sold-out items`}</span>
      </div>
    </section>

    <button type="button" id="prod-export-csv-btn" style="display:none;"></button>

    <!-- SHOPIFY POLARIS INDEXTABLE CARD -->
    <section class="sp-index-card">
      <div class="sp-index-top">
        <div class="sp-view-tabs" role="tablist">
          ${[
            ["all", "All"],
            ["active", "Active"],
            ["out", `Draft${outTotal ? ` (${outTotal})` : ""}`],
            ["featured", "Featured"],
            ["sale", `On sale (${onSaleTotal})`],
            ["embroidered", "Embroidered"],
            ["printed", "Printed"],
          ]
            .map(
              ([id, label]) => `
              <button type="button" class="sp-view-tab ${ui.prodTab === id ? "active" : ""}" data-ptab="${id}">
                ${esc(label)}
              </button>
            `
            )
            .join("")}
        </div>

        <div class="sp-index-tools">
          <button
            type="button"
            class="sp-icon-tool-btn ${showFilterRow ? "active" : ""}"
            id="sp-toggle-prod-search"
            title="Search and filter"
          >
            <svg width="15" height="15" viewBox="0 0 20 20" fill="none"><circle cx="8.5" cy="8.5" r="5.2" stroke="currentColor" stroke-width="1.7"/><path d="M12.5 12.5 16.5 16.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
            <svg width="14" height="14" viewBox="0 0 20 20" fill="none"><path d="M3 5.5h14M6 10h8M8.5 14.5h3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
          </button>

          <select id="prod-sort-select" class="s-select" style="height:30px;padding:0 24px 0 9px;font-size:0.76rem;border-radius:7px;" title="Sort products">
            <option value="default" ${ui.prodSort === "default" ? "selected" : ""}>⇅ Sort: Catalog order</option>
            <option value="title-asc" ${ui.prodSort === "title-asc" ? "selected" : ""}>Title: A–Z</option>
            <option value="title-desc" ${ui.prodSort === "title-desc" ? "selected" : ""}>Title: Z–A</option>
            <option value="price-asc" ${ui.prodSort === "price-asc" ? "selected" : ""}>Price: Low to high</option>
            <option value="price-desc" ${ui.prodSort === "price-desc" ? "selected" : ""}>Price: High to low</option>
            <option value="stock-asc" ${ui.prodSort === "stock-asc" ? "selected" : ""}>Inventory: Low to high</option>
            <option value="collection" ${ui.prodSort === "collection" ? "selected" : ""}>Collection A–Z</option>
          </select>
        </div>
      </div>

      ${
        showFilterRow
          ? `<div class="sp-filter-drawer">
              <div class="sp-search-field">
                <svg width="15" height="15" viewBox="0 0 20 20" fill="none"><circle cx="9" cy="9" r="5.6" stroke="currentColor" stroke-width="1.7"/><path d="M13.2 13.2 17 17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
                <input
                  type="search"
                  id="prod-search-input"
                  placeholder="Searching all products by title, SKU (AF-...), fabric, or work..."
                  value="${esc(ui.prodSearch)}"
                />
              </div>

              <select id="prod-col-filter" class="s-select" style="height:34px;font-size:0.78rem;">
                <option value="all">Collection: All (${collections.length})</option>
                ${collections
                  .map(
                    (c) =>
                      `<option value="${esc(c.id)}" ${ui.prodColFilter === c.id ? "selected" : ""}>${esc(
                        c.name
                      )}</option>`
                  )
                  .join("")}
              </select>

              <select id="prod-craft-filter" class="s-select" style="height:34px;font-size:0.78rem;">
                <option value="all" ${ui.prodCraftFilter === "all" ? "selected" : ""}>Product type: All</option>
                <option value="embroidered" ${ui.prodCraftFilter === "embroidered" ? "selected" : ""}>Embroidered &amp; Zari</option>
                <option value="printed" ${ui.prodCraftFilter === "printed" ? "selected" : ""}>Prints &amp; Floral</option>
                <option value="western" ${ui.prodCraftFilter === "western" ? "selected" : ""}>Denim &amp; Trousers</option>
              </select>

              ${
                ui.prodColFilter !== "all" || ui.prodCraftFilter !== "all" || ui.prodSearch || ui.prodTab !== "all"
                  ? `<button type="button" class="s-btn-outline" style="height:34px;font-size:0.76rem;" id="prod-clear-filters">Clear all</button>`
                  : `<button type="button" class="s-btn-outline" style="height:34px;font-size:0.76rem;" id="prod-cancel-search">Cancel</button>`
              }
            </div>`
          : ""
      }

      <div class="s-table-wrap">
        <table class="sp-index-table">
          <thead>
            <tr>
              <th style="width:36px;padding-right:4px;">
                <input type="checkbox" id="prod-select-all" ${allPageSelected ? "checked" : ""} />
              </th>
              <th style="width:48px;padding-left:4px;padding-right:4px;"></th>
              <th>Product</th>
              <th>Status</th>
              <th>Inventory</th>
              <th>Collection</th>
              <th>Type</th>
              <th>Price</th>
              <th>Vendor</th>
              <th style="text-align:right;"></th>
            </tr>
          </thead>
          <tbody>
            ${
              pageItems.length === 0
                ? `<tr>
                    <td colspan="10" style="text-align:center;padding:48px 20px;">
                      <div style="font-weight:700;font-size:0.95rem;color:var(--s-text);margin-bottom:4px;">No products found</div>
                      <div style="font-size:0.8rem;color:var(--s-muted);margin-bottom:14px;">Try changing the filters or search term, or add a new product.</div>
                      <button type="button" class="s-btn-gold" id="empty-add-prod-btn">Add product</button>
                    </td>
                  </tr>`
                : pageItems
                    .map((p) => {
                      const isSel = ui.selectedProdIds.has(p.id);
                      const qty = p.inStock === false ? 0 : Number(p.stockQty ?? 15);
                      const vCount = Math.max(1, (p.colors || []).length) * Math.max(1, (p.sizes || []).length);
                      const hasSale = Number(p.comparePrice || 0) > Number(p.price || 0);
                      return `
                      <tr class="${isSel ? "is-selected" : ""}">
                        <td style="padding-right:4px;">
                          <input type="checkbox" data-sel-prod="${esc(p.id)}" ${isSel ? "checked" : ""} />
                        </td>
                        <td style="padding-left:4px;padding-right:4px;">
                          <img src="${esc(p.image)}" alt="" class="sp-thumb-40" loading="lazy" data-edit-prod="${esc(p.id)}" style="cursor:pointer;" />
                        </td>
                        <td style="min-width:220px;">
                          <div class="sp-prod-title-cell">
                            <div>
                              <button type="button" class="sp-prod-link" data-edit-prod="${esc(p.id)}">
                                ${esc(p.title)}
                              </button>
                              <div style="font-size:0.71rem;color:var(--s-muted);margin-top:1px;">
                                <span>${esc(p.id)}</span>
                                ${p.featured ? `<span style="color:#b98900;font-weight:600;margin-left:5px;">★ Featured</span>` : ""}
                              </div>
                            </div>
                            <a href="./product.html?id=${encodeURIComponent(p.id)}" target="_blank" class="sp-eye-preview" title="Preview on Online Store">
                              <svg width="14" height="14" viewBox="0 0 20 20" fill="none"><path d="M2.2 10S5 4.8 10 4.8 17.8 10 17.8 10 15 15.2 10 15.2 2.2 10 2.2 10Z" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="2.3" stroke="currentColor" stroke-width="1.6"/></svg>
                            </a>
                          </div>
                        </td>
                        <td>
                          <button type="button" class="sp-status-pill ${p.inStock !== false ? "is-active" : "is-draft"}" data-toggle-stock-pill="${esc(p.id)}" title="Click to switch Active / Draft">
                            ${p.inStock !== false ? "Active" : "Draft"}
                          </button>
                        </td>
                        <td style="white-space:nowrap;">
                          <div class="${qty === 0 ? "sp-inv-zero" : ""}">
                            ${qty} in stock
                            <span style="color:var(--s-muted);font-weight:400;">for ${vCount} variant${vCount === 1 ? "" : "s"}</span>
                          </div>
                          <div style="display:flex;align-items:center;gap:4px;margin-top:3px;">
                            ${(p.colors || [])
                              .slice(0, 6)
                              .map(
                                (c) =>
                                  `<span title="${esc(c.name)}" style="width:10px;height:10px;border-radius:50%;background:${esc(
                                    c.hex || "#d4af37"
                                  )};border:1px solid rgba(0,0,0,0.22);display:inline-block;"></span>`
                              )
                              .join("")}
                            <span style="font-size:0.69rem;color:var(--s-muted);">${(p.colors || []).length} color${(p.colors || []).length === 1 ? "" : "s"}</span>
                          </div>
                        </td>
                        <td style="white-space:nowrap;">${esc(p.collectionName)}</td>
                        <td style="white-space:nowrap;color:var(--s-muted);">${esc(craftTypeLabel(p.craft))}</td>
                        <td style="white-space:nowrap;">
                          <div style="display:inline-flex;align-items:center;gap:5px;">
                            <span style="font-weight:600;color:var(--s-text);">Rs ${Number(p.price).toLocaleString("en-PK")}</span>
                            ${
                              hasSale
                                ? `<del style="font-size:0.71rem;color:var(--s-muted);">Rs ${Number(p.comparePrice).toLocaleString("en-PK")}</del>`
                                : ""
                            }
                          </div>
                        </td>
                        <td style="white-space:nowrap;color:var(--s-muted);">Azeem Fashion</td>
                        <td style="text-align:right;white-space:nowrap;">
                          <div style="display:inline-flex;gap:4px;">
                            <button type="button" class="s-btn-outline" style="padding:4px 8px;font-size:0.72rem;" data-dup-prod="${esc(p.id)}" title="Duplicate">Duplicate</button>
                            <button type="button" class="s-btn-outline" style="padding:4px 7px;font-size:0.72rem;color:var(--s-red);" data-del-prod="${esc(p.id)}" title="Delete">
                              <svg width="13" height="13" viewBox="0 0 20 20" fill="none"><path d="M4.5 6h11m-9.5 0 .7 10a1.3 1.3 0 0 0 1.3 1.2h4a1.3 1.3 0 0 0 1.3-1.2L14 6M8 6V4.2c0-.5.4-.9.9-.9h2.2c.5 0 .9.4.9.9V6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    `;
                    })
                    .join("")
            }
          </tbody>
        </table>
      </div>

      <!-- SHOPIFY PAGINATION FOOTER -->
      <div class="sp-pagination-bar">
        <div>
          ${
            sorted.length === 0
              ? "0 products"
              : `${startIdx + 1}–${Math.min(startIdx + pageItems.length, sorted.length)} of ${sorted.length} products`
          }
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <select id="prod-per-page" class="s-select" style="height:28px;padding:0 22px 0 8px;font-size:0.74rem;">
            <option value="25" ${String(ui.prodPerPage) === "25" ? "selected" : ""}>25 per page</option>
            <option value="50" ${String(ui.prodPerPage) === "50" ? "selected" : ""}>50 per page</option>
            <option value="all" ${String(ui.prodPerPage) === "all" ? "selected" : ""}>Show all (${sorted.length})</option>
          </select>
          <button type="button" class="s-btn-outline" style="padding:4px 9px;font-size:0.75rem;" id="prod-prev-page" ${ui.prodPage <= 1 ? "disabled style='opacity:0.45;padding:4px 9px;'" : ""}>◀</button>
          <span style="font-weight:600;color:var(--s-text);">${ui.prodPage} / ${totalPages}</span>
          <button type="button" class="s-btn-outline" style="padding:4px 9px;font-size:0.75rem;" id="prod-next-page" ${ui.prodPage >= totalPages ? "disabled style='opacity:0.45;padding:4px 9px;'" : ""}>▶</button>
        </div>
      </div>
    </section>

    ${
      ui.selectedProdIds.size > 0
        ? `<div class="sp-floating-bulk" role="region" aria-label="Bulk actions">
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="font-weight:700;font-size:0.8rem;">${ui.selectedProdIds.size} selected</span>
              <button type="button" id="bulk-clear-sel" style="background:transparent;border:none;color:#93c5fd;padding:2px 4px;">Deselect</button>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              <button type="button" data-bulk-act="instock">Set as active</button>
              <button type="button" data-bulk-act="out">Set as draft</button>
              <button type="button" data-bulk-act="feature">Feature ★</button>
              <button type="button" data-bulk-act="sale15">15% Off Sale</button>
              <button type="button" class="is-danger" data-bulk-act="delete">Delete</button>
            </div>
          </div>`
        : ""
    }
  `;

  if (preserveSearchFocus) {
    const sInp = document.getElementById("prod-search-input");
    if (sInp) {
      sInp.focus();
      const pos = cursorPos != null ? cursorPos : sInp.value.length;
      try {
        sInp.setSelectionRange(pos, pos);
      } catch (_) {}
    }
  }

  document.getElementById("empty-add-prod-btn")?.addEventListener("click", () => openProductModal(null));

  document.getElementById("sp-toggle-prod-search")?.addEventListener("click", () => {
    ui.prodSearchOpen = !showFilterRow;
    if (!ui.prodSearchOpen) {
      ui.prodSearch = "";
      ui.prodColFilter = "all";
      ui.prodCraftFilter = "all";
    }
    renderProductsTab(root, { preserveSearchFocus: ui.prodSearchOpen });
  });

  document.getElementById("prod-cancel-search")?.addEventListener("click", () => {
    ui.prodSearchOpen = false;
    renderProductsTab(root);
  });

  document.getElementById("prod-sort-select")?.addEventListener("change", (e) => {
    ui.prodSort = e.target.value;
    ui.prodPage = 1;
    renderProductsTab(root);
  });

  document.getElementById("prod-per-page")?.addEventListener("change", (e) => {
    ui.prodPerPage = e.target.value === "all" ? "all" : Number(e.target.value);
    ui.prodPage = 1;
    renderProductsTab(root);
  });

  document.getElementById("prod-prev-page")?.addEventListener("click", () => {
    if (ui.prodPage > 1) {
      ui.prodPage--;
      renderProductsTab(root);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });

  document.getElementById("prod-next-page")?.addEventListener("click", () => {
    if (ui.prodPage < totalPages) {
      ui.prodPage++;
      renderProductsTab(root);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });

  document.getElementById("prod-export-csv-btn")?.addEventListener("click", () => {
    downloadCsv(
      "azeem-fashion-seller-dashboard-products.csv",
      ["SKU", "Title", "CollectionId", "Collection", "Status", "Price_PKR", "ComparePrice_PKR", "Craft", "Fabric", "Sizes", "Image"],
      sorted.map((p) => [
        p.id,
        p.title,
        p.collectionId,
        p.collectionName,
        p.inStock !== false ? "Active" : "Draft",
        p.price,
        p.comparePrice || "",
        p.craftLabel || p.craft,
        p.fabric || "",
        (p.sizes || []).join("|"),
        p.image,
      ])
    );
  });

  root.querySelectorAll("[data-ptab]").forEach((b) => {
    b.addEventListener("click", () => {
      ui.prodTab = b.getAttribute("data-ptab");
      ui.prodPage = 1;
      renderProductsTab(root);
    });
  });

  document.getElementById("prod-search-input")?.addEventListener("input", (e) => {
    ui.prodSearch = e.target.value;
    ui.prodPage = 1;
    const pos = e.target.selectionStart;
    renderProductsTab(root, { preserveSearchFocus: true, cursorPos: pos });
  });

  document.getElementById("prod-col-filter")?.addEventListener("change", (e) => {
    ui.prodColFilter = e.target.value;
    ui.prodPage = 1;
    renderProductsTab(root);
  });

  document.getElementById("prod-craft-filter")?.addEventListener("change", (e) => {
    ui.prodCraftFilter = e.target.value;
    ui.prodPage = 1;
    renderProductsTab(root);
  });

  document.getElementById("prod-clear-filters")?.addEventListener("click", () => {
    ui.prodColFilter = "all";
    ui.prodCraftFilter = "all";
    ui.prodSearch = "";
    ui.prodTab = "all";
    ui.prodPage = 1;
    renderProductsTab(root);
  });

  document.getElementById("prod-select-all")?.addEventListener("change", (e) => {
    if (e.target.checked) {
      pageItems.forEach((p) => ui.selectedProdIds.add(p.id));
    } else {
      pageItems.forEach((p) => ui.selectedProdIds.delete(p.id));
    }
    renderProductsTab(root);
  });

  root.querySelectorAll("[data-sel-prod]").forEach((chk) => {
    chk.addEventListener("change", (e) => {
      const id = chk.getAttribute("data-sel-prod");
      if (e.target.checked) ui.selectedProdIds.add(id);
      else ui.selectedProdIds.delete(id);
      renderProductsTab(root);
    });
  });

  document.getElementById("bulk-clear-sel")?.addEventListener("click", () => {
    ui.selectedProdIds.clear();
    renderProductsTab(root);
  });

  root.querySelectorAll("[data-bulk-act]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const act = btn.getAttribute("data-bulk-act");
      const ids = Array.from(ui.selectedProdIds);
      if (!ids.length) return;
      if (act === "delete" && !confirm(`Delete ${ids.length} selected product(s)?`)) return;

      for (const id of ids) {
        const p = storeState.products.find((x) => x.id === id);
        if (!p) continue;
        if (act === "instock") await saveProduct({ ...p, inStock: true });
        else if (act === "out") await saveProduct({ ...p, inStock: false });
        else if (act === "feature") await saveProduct({ ...p, featured: true });
        else if (act === "sale15") {
          const base = Number(p.comparePrice || p.price || 0);
          await saveProduct({ ...p, comparePrice: base, price: Math.round((base * 0.85) / 10) * 10 });
        } else if (act === "delete") await deleteProductById(id);
      }

      if (act === "delete") ui.selectedProdIds.clear();
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      showToast(`Updated ${ids.length} product(s)`);
      renderProductsTab(root);
      updateShellBadges();
    });
  });

  root.querySelectorAll("[data-toggle-stock-pill]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-toggle-stock-pill");
      const prod = storeState.products.find((x) => x.id === id);
      if (!prod) return;
      const next = prod.inStock === false;
      await saveProduct({ ...prod, inStock: next });
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      showToast(`${prod.id} set as ${next ? "Active" : "Draft"}`);
      renderProductsTab(root);
    });
  });

  root.querySelectorAll("[data-edit-prod]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const prod = storeState.products.find((x) => x.id === btn.getAttribute("data-edit-prod"));
      if (prod) openProductModal(prod);
    });
  });

  root.querySelectorAll("[data-dup-prod]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const prod = storeState.products.find((x) => x.id === btn.getAttribute("data-dup-prod"));
      if (!prod) return;
      const copy = {
        ...JSON.parse(JSON.stringify(prod)),
        id: `${prod.id}-COPY`,
        title: `${prod.title} (Copy)`,
      };
      openProductModal(copy, true);
    });
  });

  root.querySelectorAll("[data-del-prod]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-del-prod");
      const prod = storeState.products.find((x) => x.id === id);
      if (!prod) return;
      if (!confirm(`Delete "${prod.title}" (${id}) from your store?`)) return;
      await deleteProductById(id);
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      showToast(`Deleted "${prod.title}"`);
      renderProductsTab(root);
      updateShellBadges();
    });
  });
}

// ==========================================================================
// SHOPIFY FULL-PAGE 2-COLUMN PRODUCT EDITOR (admin.shopify.com/products/...)
// ==========================================================================
const COMMON_SIZES = ["XS", "S", "M", "L", "XL", "Free Size", "26", "28", "30", "32", "34"];

async function openProductModal(existingProduct = null, isNewCopy = false) {
  closeModals();
  const isEditing = Boolean(existingProduct) && !isNewCopy;
  const collections = storeState?.collections || [];
  const defaultCol =
    ui.prodColFilter !== "all" ? ui.prodColFilter : collections[0]?.id || "ladies-kurti";

  const draft = existingProduct
    ? JSON.parse(JSON.stringify(existingProduct))
    : {
        id: `AF-${Math.floor(100 + Math.random() * 900)}`,
        collectionId: defaultCol,
        title: "",
        price: 3450,
        comparePrice: 4200,
        costPerItem: 2100,
        craft: "embroidered",
        craftLabel: "Zari & Resham Embroidery",
        fabric: "Premium Lawn / Cambric",
        image: "./images/kurti-ivory-gold.jpg",
        sizes: ["S", "M", "L", "XL"],
        colors: [{ name: "Signature Gold", hex: "#D4AF37", image: "" }],
        badge: "New Arrival",
        inStock: true,
        stockQty: 15,
        weightKg: 0.65,
        barcode: "",
        featured: false,
        isStorePhoto: false,
        description: "",
        seoTitle: "",
        seoDescription: "",
      };

  if (!Array.isArray(draft.colors) || draft.colors.length === 0) {
    draft.colors = [{ name: "Classic", hex: "#D4AF37", image: "" }];
  }
  if (draft.stockQty == null) draft.stockQty = draft.inStock === false ? 0 : 15;
  if (draft.weightKg == null) draft.weightKg = 0.65;

  ui.prodEditorDraft = draft;
  ui.prodEditorOriginalId = isEditing ? draft.id : null;
  ui.prodEditorIsEditing = isEditing;
  ui.prodEditorDirty = Boolean(!isEditing);
  ui.prodEditorSeoOpen = false;

  fetchStoreImageLibrary().then(() => {
    if (ui.activeTab === "product-editor") {
      const libCnt = document.getElementById("pe-lib-count");
      if (libCnt) libCnt.textContent = String(ui.storeImages.length);
    }
  });

  switchTab("product-editor");
}

function renderProductEditorTab(root) {
  if (!ui.prodEditorDraft) {
    switchTab("products");
    return;
  }

  const draft = ui.prodEditorDraft;
  const isEditing = ui.prodEditorIsEditing;
  const collections = storeState.collections || [];
  const allProducts = storeState.products || [];
  const curIdx = isEditing ? allProducts.findIndex((p) => p.id === draft.id) : -1;
  const prevProd = curIdx > 0 ? allProducts[curIdx - 1] : null;
  const nextProd = curIdx >= 0 && curIdx < allProducts.length - 1 ? allProducts[curIdx + 1] : null;

  const priceNum = Number(draft.price || 0);
  const costNum = Number(draft.costPerItem || 0);
  const profitVal = costNum > 0 ? priceNum - costNum : null;
  const marginPct = costNum > 0 && priceNum > 0 ? Math.round(((priceNum - costNum) / priceNum) * 100) : null;

  const slugPreview = `${draft.id || "af-item"}-${draft.title || "design"}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const variantMediaThumbs = (draft.colors || [])
    .map((c, idx) => ({ idx, name: c.name || `Color ${idx + 1}`, img: (c.image || "").trim() }))
    .filter((x) => x.img && x.img !== draft.image);

  const selectedColObj = collections.find((c) => c.id === draft.collectionId);
  const taxonomyLabel =
    draft.collectionId === "jeans" || draft.collectionId === "trouser"
      ? "Apparel & Accessories › Clothing › Pants & Bottoms"
      : "Apparel & Accessories › Clothing › Traditional & Ceremonial Clothing › Pakistani Luxury Pret";

  root.innerHTML = `
    <form id="product-editor-form" class="sp-pe-wrap" autocomplete="off">
      <!-- SHOPIFY STICKY UNSAVED CHANGES BAR -->
      <div class="sp-save-bar ${ui.prodEditorDirty ? "is-dirty" : ""}" id="pe-save-bar">
        <div style="display:flex;align-items:center;gap:8px;font-size:0.82rem;font-weight:600;">
          <span style="width:8px;height:8px;border-radius:50%;background:#fbbf24;display:inline-block;"></span>
          <span>${isEditing ? "Unsaved changes" : "Unsaved product"}</span>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="s-btn-outline" style="background:#303030;color:#fff;border-color:#484848;padding:5px 12px;" id="pe-discard-top">Discard</button>
          <button type="submit" class="s-btn-gold" style="background:#ffffff;color:#1a1a1a;border-color:#ffffff;padding:5px 15px;">Save</button>
        </div>
      </div>

      <!-- SHOPIFY PRODUCT BREADCRUMB & ACTION HEADER -->
      <div class="sp-pe-header">
        <div class="sp-pe-title-left">
          <button type="button" class="sp-back-btn" id="pe-back-btn" title="Back to Products">
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none"><path d="M12.5 4.5 7 10l5.5 5.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
          <h2 id="pe-live-heading">${esc(draft.title || "Add product")}</h2>
          <span class="sp-status-pill ${draft.inStock !== false ? "is-active" : "is-draft"}" id="pe-header-status-pill" style="cursor:default;">
            ${draft.inStock !== false ? "Active" : "Draft"}
          </span>
        </div>

        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:7px;">
          ${
            isEditing
              ? `
                <button type="button" class="sp-btn-ghost" id="pe-dup-btn">Duplicate</button>
                <a href="./product.html?id=${encodeURIComponent(draft.id)}" target="_blank" class="sp-btn-ghost">View</a>
                <button type="button" class="sp-btn-ghost" id="pe-share-btn">Share</button>
                <div style="display:inline-flex;gap:3px;">
                  <button type="button" class="s-btn-outline" style="padding:5px 9px;" id="pe-prev-prod" ${prevProd ? "" : "disabled style='opacity:0.4;padding:5px 9px;'"} title="${prevProd ? esc(prevProd.title) : ""}">◀</button>
                  <button type="button" class="s-btn-outline" style="padding:5px 9px;" id="pe-next-prod" ${nextProd ? "" : "disabled style='opacity:0.4;padding:5px 9px;'"} title="${nextProd ? esc(nextProd.title) : ""}">▶</button>
                </div>
              `
              : ""
          }
          <button type="submit" class="s-btn-gold" style="padding:7px 16px;">Save</button>
        </div>
      </div>

      <!-- SHOPIFY 2-COLUMN MAIN LAYOUT -->
      <div class="sp-pe-layout">
        <!-- LEFT MAIN COLUMN -->
        <div>
          <!-- 1. TITLE & RICH DESCRIPTION CARD -->
          <div class="sp-card">
            <div class="s-field">
              <label>Title</label>
              <input
                type="text"
                id="pm-title"
                class="s-input"
                value="${esc(draft.title)}"
                placeholder="Short sleeve t-shirt / Ruby Crimson Zardozi 3 Pcs Suit"
                required
              />
            </div>

            <div class="s-field" style="margin-bottom:0;">
              <label>Description</label>
              <div class="sp-rte-box">
                <div class="sp-rte-toolbar">
                  <button type="button" class="sp-rte-btn" data-rte="bold" title="Bold"><b>B</b></button>
                  <button type="button" class="sp-rte-btn" data-rte="italic" title="Italic"><i>I</i></button>
                  <button type="button" class="sp-rte-btn" data-rte="bullet" title="Bullet list">• List</button>
                  <button type="button" class="sp-rte-btn" data-rte="fabric" title="Insert fabric & care template">+ Care note</button>
                </div>
                <textarea
                  id="pm-desc"
                  rows="5"
                  placeholder="Write product details — fabric weave, embroidery craft, shirt length, trouser cut, and dupatta..."
                >${esc(draft.description || "")}</textarea>
              </div>
            </div>
          </div>

          <!-- 2. MEDIA CARD -->
          <div class="sp-card">
            <div class="sp-card-head">
              <span class="sp-card-title">Media</span>
              <span style="font-size:0.73rem;color:var(--s-muted);">First image is main storefront cover</span>
            </div>

            <div class="sp-media-grid" style="margin-bottom:10px;">
              <div class="sp-media-tile is-primary">
                <img src="${esc(draft.image)}" id="pm-img-preview" alt="Primary product media" />
                <span class="sp-media-badge">Main cover</span>
              </div>

              ${variantMediaThumbs
                .map(
                  (vm) => `
                  <div class="sp-media-tile" title="${esc(vm.name)}">
                    <img src="${esc(vm.img)}" alt="${esc(vm.name)}" />
                    <span class="sp-media-badge">${esc(vm.name)}</span>
                  </div>
                `
                )
                .join("")}

              <div class="sp-media-dropzone" id="pe-dropzone" style="grid-column: span ${variantMediaThumbs.length ? "1" : "2"};">
                <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:6px;">
                  <label class="s-btn-outline" style="cursor:pointer;font-size:0.76rem;padding:5px 10px;">
                    Upload new
                    <input type="file" id="pm-file-input" accept="image/*" style="display:none;" />
                  </label>
                  <button type="button" class="sp-btn-ghost" style="font-size:0.75rem;padding:5px 10px;" id="pm-toggle-gallery">
                    Select existing (<span id="pe-lib-count">${ui.storeImages.length}</span>)
                  </button>
                </div>
                <span style="font-size:0.71rem;color:var(--s-muted);">Accepts JPG, PNG, WebP (auto-optimized)</span>
              </div>
            </div>

            <div class="s-field" style="margin-bottom:0;">
              <label style="font-size:0.73rem;color:var(--s-muted);">Main image path or URL</label>
              <input
                type="text"
                id="pm-image-url"
                class="s-input"
                value="${esc(draft.image)}"
                placeholder="./images/... or https://..."
              />
            </div>

            <div id="pm-gallery-drawer" style="display:none;margin-top:10px;">
              <div class="gallery-picker-grid">
                ${ui.storeImages
                  .map(
                    (imgUrl) => `
                    <button type="button" class="gallery-thumb-btn ${
                      draft.image === imgUrl ? "active" : ""
                    }" data-pick-img="${esc(imgUrl)}">
                      <img src="${esc(imgUrl)}" loading="lazy" alt="" />
                    </button>
                  `
                  )
                  .join("")}
              </div>
            </div>
          </div>

          <!-- 3. CATEGORY CARD -->
          <div class="sp-card">
            <div class="sp-card-head" style="margin-bottom:6px;">
              <span class="sp-card-title">Category</span>
            </div>
            <div class="s-input sp-pe-category-box">
              <span>${esc(taxonomyLabel)}</span>
              <span style="font-size:0.7rem;color:var(--s-green);font-weight:600;white-space:nowrap;">Auto-matched · ${esc(selectedColObj?.name || "")}</span>
            </div>
            <div style="font-size:0.72rem;color:var(--s-muted);margin-top:5px;">
              Determines Google Merchant taxonomy &amp; structured product schema on azeemfashion.github.io.
            </div>
          </div>

          <!-- 4. PRICING CARD (PRICE, COMPARE-AT, COST, PROFIT, MARGIN) -->
          <div class="sp-card">
            <div class="sp-card-head">
              <span class="sp-card-title">Pricing</span>
              <span id="pe-sale-badge" class="sp-status-pill is-active" style="${
                Number(draft.comparePrice || 0) > priceNum ? "" : "display:none;"
              }">
                ${
                  Number(draft.comparePrice || 0) > priceNum
                    ? `${Math.round(((draft.comparePrice - priceNum) / draft.comparePrice) * 100)}% OFF`
                    : ""
                }
              </span>
            </div>

            <div class="form-grid-2">
              <div class="s-field" style="margin-bottom:8px;">
                <label>Price</label>
                <div class="sp-input-prefix">
                  <span>Rs</span>
                  <input type="number" id="pm-price" class="s-input" value="${priceNum}" min="0" required />
                </div>
              </div>
              <div class="s-field" style="margin-bottom:8px;">
                <label>Compare-at price</label>
                <div class="sp-input-prefix">
                  <span>Rs</span>
                  <input type="number" id="pm-compare" class="s-input" value="${
                    draft.comparePrice ? Number(draft.comparePrice) : ""
                  }" placeholder="0" />
                </div>
              </div>
            </div>

            <label class="s-switch" style="font-size:0.78rem;margin-top:2px;">
              <input type="checkbox" checked disabled />
              <span>Tax included in displayed retail PKR price</span>
            </label>

            <div class="sp-profit-grid">
              <div class="s-field" style="margin-bottom:0;">
                <label>Cost per item</label>
                <div class="sp-input-prefix">
                  <span>Rs</span>
                  <input type="number" id="pm-cost" class="s-input" value="${costNum || ""}" placeholder="0" />
                </div>
                <span style="font-size:0.68rem;color:var(--s-muted);">Customers won't see this</span>
              </div>
              <div class="s-field" style="margin-bottom:0;">
                <label>Profit</label>
                <input type="text" id="pe-profit-display" class="s-input" style="background:var(--s-surface-2);" readonly value="${
                  profitVal != null ? `Rs ${profitVal.toLocaleString("en-PK")}` : "--"
                }" />
              </div>
              <div class="s-field" style="margin-bottom:0;">
                <label>Margin</label>
                <input type="text" id="pe-margin-display" class="s-input" style="background:var(--s-surface-2);" readonly value="${
                  marginPct != null ? `${marginPct}%` : "--"
                }" />
              </div>
            </div>
          </div>

          <!-- 5. INVENTORY CARD -->
          <div class="sp-card">
            <div class="sp-card-head">
              <span class="sp-card-title">Inventory</span>
            </div>

            <label class="s-switch" style="margin-bottom:12px;">
              <input type="checkbox" id="pe-track-qty" checked />
              <span>Track quantity</span>
            </label>

            <div style="border-top:1px solid var(--s-border);border-bottom:1px solid var(--s-border);padding:10px 0;margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <div>
                <div style="font-weight:600;font-size:0.81rem;color:var(--s-text);">Basera Shopping Mall, Chowrangi Street, Block 17, Gulistan-e-Johar</div>
                <div style="font-size:0.72rem;color:var(--s-muted);">Karachi Flagship Boutique &amp; Online Warehouse</div>
              </div>
              <div style="width:110px;">
                <input type="number" id="pm-stock-qty" class="s-input" style="text-align:right;font-weight:700;" min="0" value="${Number(
                  draft.stockQty ?? 15
                )}" />
              </div>
            </div>

            <div class="form-grid-2">
              <div class="s-field" style="margin-bottom:0;">
                <label>SKU (Stock Keeping Unit)</label>
                <input type="text" id="pm-id" class="s-input" value="${esc(draft.id)}" ${
    isEditing ? "readonly style='background:var(--s-surface-2);'" : ""
  } required />
              </div>
              <div class="s-field" style="margin-bottom:0;">
                <label>Barcode (ISBN, UPC, GTIN, etc.)</label>
                <input type="text" id="pm-barcode" class="s-input" value="${esc(draft.barcode || "")}" placeholder="Optional" />
              </div>
            </div>
          </div>

          <!-- 6. SHIPPING CARD -->
          <div class="sp-card">
            <div class="sp-card-head">
              <span class="sp-card-title">Shipping</span>
            </div>
            <label class="s-switch" style="margin-bottom:10px;">
              <input type="checkbox" checked disabled />
              <span>This is a physical stitched garment</span>
            </label>
            <div style="display:flex;align-items:center;gap:10px;max-width:240px;">
              <div class="s-field" style="margin-bottom:0;flex:1;">
                <label>Package weight</label>
                <input type="number" step="0.05" id="pm-weight" class="s-input" value="${Number(
                  draft.weightKg ?? 0.65
                )}" />
              </div>
              <span class="s-input" style="width:60px;margin-top:19px;text-align:center;background:var(--s-surface-2);">kg</span>
            </div>
          </div>

          <!-- 7. VARIANTS CARD (SIZES + COLOR SWATCH PHOTOS + MATRIX) -->
          <div class="sp-card">
            <div class="sp-card-head">
              <span class="sp-card-title">Variants</span>
              <span style="font-size:0.73rem;color:var(--s-muted);">Swipeable color photos on storefront PDP</span>
            </div>

            <div class="s-field">
              <label>Option 1 · Size</label>
              <div class="size-check-wrap">
                ${COMMON_SIZES.map(
                  (sz) => `
                  <label class="size-check-pill">
                    <input type="checkbox" value="${sz}" class="pm-size-chk" ${
                    (draft.sizes || []).includes(sz) ? "checked" : ""
                  } />
                    <span>${sz}</span>
                  </label>
                `
                ).join("")}
              </div>
            </div>

            <div class="s-field" style="margin-bottom:10px;">
              <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px;">
                <label style="margin:0;">Option 2 · Color &amp; Variant Photo</label>
                <button type="button" class="s-btn-outline" style="padding:4px 10px;font-size:0.74rem;" id="pm-add-color-btn">
                  + Add another color
                </button>
              </div>
              <div id="pm-colors-list" style="display:flex;flex-direction:column;gap:8px;">
                ${draft.colors
                  .map(
                    (c, idx) => `
                    <div class="color-row-item sp-pe-color-row" data-color-idx="${idx}">
                      <input type="color" class="pm-c-hex" value="${esc(
                        c.hex || "#d4af37"
                      )}" style="width:36px;height:34px;border:1px solid var(--s-border-strong);border-radius:7px;background:none;cursor:pointer;" />
                      <input type="text" class="s-input pm-c-name" value="${esc(
                        c.name || ""
                      )}" placeholder="Color (e.g. Ruby Red)" />
                      <input type="text" class="s-input pm-c-img" value="${esc(
                        c.image || ""
                      )}" placeholder="Variant photo URL (optional)" />
                      <label class="s-btn-outline sp-color-up-btn" style="cursor:pointer;padding:5px 8px;font-size:0.72rem;white-space:nowrap;" title="Upload photo for this color">
                        Upload
                        <input type="file" accept="image/*" data-upload-color-idx="${idx}" style="display:none;" />
                      </label>
                      ${
                        draft.colors.length > 1
                          ? `<button type="button" class="s-btn-outline sp-color-rm-btn" style="padding:5px 8px;color:var(--s-red);" data-rm-color="${idx}" title="Remove color">✕</button>`
                          : `<span class="sp-color-rm-empty"></span>`
                      }
                    </div>
                  `
                  )
                  .join("")}
              </div>
            </div>

            <!-- LIVE VARIANT MATRIX TABLE -->
            <div class="s-table-wrap">
              <table class="sp-variant-matrix">
                <thead>
                  <tr>
                    <th style="width:44px;">Image</th>
                    <th>Color variant</th>
                    <th>Sizes</th>
                    <th>Price</th>
                    <th>Available</th>
                  </tr>
                </thead>
                <tbody>
                  ${draft.colors
                    .map(
                      (c, idx) => `
                    <tr>
                      <td>
                        <img src="${esc((c.image || "").trim() || draft.image)}" class="sp-thumb-40" style="width:34px;height:34px;" alt="" />
                      </td>
                      <td style="font-weight:600;color:var(--s-text);white-space:nowrap;">
                        <span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${esc(
                          c.hex || "#d4af37"
                        )};margin-right:5px;border:1px solid rgba(0,0,0,0.2);"></span>
                        ${esc(c.name || `Variant ${idx + 1}`)}
                      </td>
                      <td style="color:var(--s-muted);white-space:nowrap;">${esc((draft.sizes || []).join(", "))}</td>
                      <td style="white-space:nowrap;">Rs ${priceNum.toLocaleString("en-PK")}</td>
                      <td>${draft.inStock === false ? 0 : Number(draft.stockQty ?? 15)}</td>
                    </tr>
                  `
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>

          <!-- 8. SEARCH ENGINE LISTING (GOOGLE SNIPPET PREVIEW) -->
          <div class="sp-card">
            <div class="sp-card-head">
              <span class="sp-card-title">Search engine listing</span>
              <button type="button" class="sp-btn-ghost" style="font-size:0.73rem;padding:4px 9px;" id="pe-toggle-seo">
                ${ui.prodEditorSeoOpen ? "Done" : "Edit"}
              </button>
            </div>
            <div class="sp-seo-snippet">
              <div class="sp-seo-site">Azeem Fashion</div>
              <div class="sp-seo-url">https://azeemfashion.github.io › products › ${esc(slugPreview)}</div>
              <div class="sp-seo-title" id="pe-seo-prev-title">${esc(
                draft.seoTitle || `${draft.title || "New Design"} — Buy Online | Azeem Fashion`
              )}</div>
              <div class="sp-seo-desc" id="pe-seo-prev-desc">${esc(
                draft.seoDescription ||
                  draft.description ||
                  `Shop ${draft.title || "stitched luxury pret"} (Rs. ${priceNum.toLocaleString(
                    "en-PK"
                  )}) at Azeem Fashion, Basera Shopping Mall, Karachi. Nationwide COD.`
              )}</div>
            </div>

            ${
              ui.prodEditorSeoOpen
                ? `<div style="margin-top:12px;display:flex;flex-direction:column;gap:10px;">
                    <div class="s-field" style="margin-bottom:0;">
                      <label>Page title</label>
                      <input type="text" id="pm-seo-title" class="s-input" value="${esc(draft.seoTitle || "")}" placeholder="${esc(
                    draft.title
                  )} — Azeem Fashion" />
                    </div>
                    <div class="s-field" style="margin-bottom:0;">
                      <label>Meta description</label>
                      <textarea id="pm-seo-desc" class="s-textarea" rows="2" placeholder="Custom Google Search description...">${esc(
                        draft.seoDescription || ""
                      )}</textarea>
                    </div>
                  </div>`
                : ""
            }
          </div>
        </div>

        <!-- RIGHT SIDEBAR COLUMN -->
        <div>
          <!-- STATUS CARD -->
          <div class="sp-card">
            <div class="sp-card-head" style="margin-bottom:8px;">
              <span class="sp-card-title">Status</span>
            </div>
            <select id="pm-status-select" class="s-select" style="width:100%;font-weight:600;">
              <option value="active" ${draft.inStock !== false ? "selected" : ""}>Active (In stock)</option>
              <option value="draft" ${draft.inStock === false ? "selected" : ""}>Draft / Sold out</option>
            </select>
          </div>

          <!-- PUBLISHING / SALES CHANNELS CARD -->
          <div class="sp-card">
            <div class="sp-card-head" style="margin-bottom:8px;">
              <span class="sp-card-title">Publishing</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:7px;font-size:0.79rem;">
              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:7px;height:7px;border-radius:50%;background:#008060;"></span> Online Store</span>
                <span style="font-size:0.7rem;color:var(--s-muted);">Live</span>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:7px;height:7px;border-radius:50%;background:#008060;"></span> WhatsApp Direct &amp; COD</span>
                <span style="font-size:0.7rem;color:var(--s-muted);">Active</span>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:7px;height:7px;border-radius:50%;background:#008060;"></span> Google &amp; YouTube Feed</span>
                <span style="font-size:0.7rem;color:var(--s-muted);">Synced</span>
              </div>
            </div>
          </div>

          <!-- PRODUCT ORGANIZATION CARD -->
          <div class="sp-card">
            <div class="sp-card-head">
              <span class="sp-card-title">Product organization</span>
            </div>

            <div class="s-field">
              <label>Collection</label>
              <select id="pm-collection" class="s-select">
                ${collections
                  .map(
                    (c) =>
                      `<option value="${esc(c.id)}" ${
                        draft.collectionId === c.id ? "selected" : ""
                      }>${esc(c.name)}</option>`
                  )
                  .join("")}
              </select>
            </div>

            <div class="s-field">
              <label>Product type</label>
              <select id="pm-craft" class="s-select">
                <option value="embroidered" ${
                  draft.craft === "embroidered" ? "selected" : ""
                }>Embroidered &amp; Zari</option>
                <option value="printed" ${
                  draft.craft === "printed" ? "selected" : ""
                }>Prints &amp; Floral</option>
                <option value="western" ${
                  draft.craft === "western" ? "selected" : ""
                }>Denim &amp; Tailored Bottoms</option>
              </select>
            </div>

            <div class="s-field">
              <label>Work / Craft detail</label>
              <input type="text" id="pm-craft-label" class="s-input" value="${esc(
                draft.craftLabel || ""
              )}" placeholder="e.g. Heavy Tilla & Sequins Work" />
            </div>

            <div class="s-field">
              <label>Fabric</label>
              <input type="text" id="pm-fabric" class="s-input" value="${esc(
                draft.fabric || ""
              )}" placeholder="e.g. Pure Lawn + Chiffon Dupatta" />
            </div>

            <div class="s-field">
              <label>Vendor</label>
              <input type="text" class="s-input" value="Azeem Fashion" readonly style="background:var(--s-surface-2);" />
            </div>

            <div class="s-field">
              <label>Badge tag</label>
              <input type="text" id="pm-badge" class="s-input" value="${esc(
                draft.badge || "New Arrival"
              )}" placeholder="New Arrival / Bestseller" />
            </div>

            <div style="display:flex;flex-direction:column;gap:8px;padding-top:4px;">
              <label class="s-switch">
                <input type="checkbox" id="pm-featured" ${draft.featured ? "checked" : ""} />
                <span>★ Pin in Featured Highlights</span>
              </label>
              <label class="s-switch">
                <input type="checkbox" id="pm-storephoto" ${draft.isStorePhoto ? "checked" : ""} />
                <span>Authentic Boutique Photo</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      <!-- BOTTOM SHOPIFY FOOTER ACTIONS -->
      <div style="display:flex;align-items:center;justify-content:space-between;padding-top:14px;margin-top:4px;border-top:1px solid var(--s-border);">
        <div>
          ${
            isEditing
              ? `<button type="button" class="s-btn-danger" id="pe-delete-btn">Delete product</button>`
              : ""
          }
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="s-btn-outline" id="pm-cancel-btn">Back to products</button>
          <button type="submit" class="s-btn-gold" style="padding:8px 20px;">
            ${isEditing ? "Save" : "Save product"}
          </button>
        </div>
      </div>
    </form>
  `;

  function markDirty() {
    ui.prodEditorDirty = true;
    document.getElementById("pe-save-bar")?.classList.add("is-dirty");
  }

  function captureDraftFields() {
    draft.title = document.getElementById("pm-title")?.value || "";
    draft.collectionId = document.getElementById("pm-collection")?.value || draft.collectionId;
    draft.price = Number(document.getElementById("pm-price")?.value || 0);
    const cmp = document.getElementById("pm-compare")?.value;
    draft.comparePrice = cmp ? Number(cmp) : null;
    const costVal = document.getElementById("pm-cost")?.value;
    draft.costPerItem = costVal ? Number(costVal) : null;
    draft.id = (document.getElementById("pm-id")?.value || draft.id).trim();
    draft.barcode = document.getElementById("pm-barcode")?.value || "";
    draft.stockQty = Number(document.getElementById("pm-stock-qty")?.value ?? 15);
    draft.weightKg = Number(document.getElementById("pm-weight")?.value ?? 0.65);
    draft.craft = document.getElementById("pm-craft")?.value || "embroidered";
    draft.craftLabel = document.getElementById("pm-craft-label")?.value || "";
    draft.badge = document.getElementById("pm-badge")?.value || "New Arrival";
    draft.fabric = document.getElementById("pm-fabric")?.value || "";
    draft.image = document.getElementById("pm-image-url")?.value || draft.image;
    draft.description = document.getElementById("pm-desc")?.value || "";
    draft.inStock = (document.getElementById("pm-status-select")?.value || "active") === "active";
    draft.featured = Boolean(document.getElementById("pm-featured")?.checked);
    draft.isStorePhoto = Boolean(document.getElementById("pm-storephoto")?.checked);
    if (ui.prodEditorSeoOpen) {
      draft.seoTitle = document.getElementById("pm-seo-title")?.value || "";
      draft.seoDescription = document.getElementById("pm-seo-desc")?.value || "";
    }

    const checkedSizes = Array.from(root.querySelectorAll(".pm-size-chk:checked")).map((el) => el.value);
    draft.sizes = checkedSizes.length ? checkedSizes : ["S", "M", "L", "XL"];

    const colorRows = Array.from(root.querySelectorAll(".color-row-item"));
    draft.colors = colorRows.map((row) => ({
      hex: row.querySelector(".pm-c-hex")?.value || "#d4af37",
      name: row.querySelector(".pm-c-name")?.value || "Classic",
      image: row.querySelector(".pm-c-img")?.value.trim() || undefined,
    }));
  }

  function refreshLivePricingMath() {
    const p = Number(document.getElementById("pm-price")?.value || 0);
    const cmp = Number(document.getElementById("pm-compare")?.value || 0);
    const c = Number(document.getElementById("pm-cost")?.value || 0);
    const profEl = document.getElementById("pe-profit-display");
    const margEl = document.getElementById("pe-margin-display");
    const saleBadge = document.getElementById("pe-sale-badge");
    if (profEl) profEl.value = c > 0 ? `Rs ${(p - c).toLocaleString("en-PK")}` : "--";
    if (margEl) margEl.value = c > 0 && p > 0 ? `${Math.round(((p - c) / p) * 100)}%` : "--";
    if (saleBadge) {
      if (cmp > p && p > 0) {
        saleBadge.style.display = "";
        saleBadge.textContent = `${Math.round(((cmp - p) / cmp) * 100)}% OFF`;
      } else {
        saleBadge.style.display = "none";
      }
    }
  }

  root.querySelectorAll("input, select, textarea").forEach((el) => {
    el.addEventListener("input", () => {
      markDirty();
      if (el.id === "pm-title") {
        const h = document.getElementById("pe-live-heading");
        if (h) h.textContent = el.value.trim() || "Add product";
      }
      if (el.id === "pm-price" || el.id === "pm-compare" || el.id === "pm-cost") {
        refreshLivePricingMath();
      }
    });
    el.addEventListener("change", markDirty);
  });

  document.getElementById("pm-status-select")?.addEventListener("change", (e) => {
    const pill = document.getElementById("pe-header-status-pill");
    const act = e.target.value === "active";
    if (pill) {
      pill.className = `sp-status-pill ${act ? "is-active" : "is-draft"}`;
      pill.textContent = act ? "Active" : "Draft";
    }
  });

  root.querySelectorAll("[data-rte]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ta = document.getElementById("pm-desc");
      if (!ta) return;
      const mode = btn.getAttribute("data-rte");
      const s = ta.selectionStart || 0;
      const end = ta.selectionEnd || 0;
      const sel = ta.value.slice(s, end) || "text";
      let rep = sel;
      if (mode === "bold") rep = `**${sel}**`;
      else if (mode === "italic") rep = `*${sel}*`;
      else if (mode === "bullet") rep = `\n• ${sel}`;
      else if (mode === "fabric") {
        rep = `\n• Fabric: Premium Breathable Lawn\n• Care: Gentle hand wash or dry clean\n• Dispatch: Fast COD across Karachi & Pakistan`;
      }
      ta.value = ta.value.slice(0, s) + rep + ta.value.slice(end);
      markDirty();
      ta.focus();
    });
  });

  document.getElementById("pm-image-url")?.addEventListener("input", (e) => {
    draft.image = e.target.value;
    const prev = document.getElementById("pm-img-preview");
    if (prev) prev.src = draft.image;
  });

  const handleMainUpload = async (file) => {
    if (!file) return;
    captureDraftFields();
    showToast("Uploading & optimizing product photo...");
    const uploadedUrl = await uploadProductImage(file);
    draft.image = uploadedUrl;
    if (!ui.storeImages.includes(uploadedUrl)) ui.storeImages.unshift(uploadedUrl);
    ui.prodEditorDirty = true;
    showToast("Main photo uploaded!");
    renderProductEditorTab(root);
  };

  document.getElementById("pm-file-input")?.addEventListener("change", (e) => {
    handleMainUpload(e.target.files?.[0]);
  });

  const dz = document.getElementById("pe-dropzone");
  if (dz) {
    dz.addEventListener("dragover", (e) => {
      e.preventDefault();
      dz.classList.add("is-dragover");
    });
    dz.addEventListener("dragleave", () => dz.classList.remove("is-dragover"));
    dz.addEventListener("drop", (e) => {
      e.preventDefault();
      dz.classList.remove("is-dragover");
      const file = e.dataTransfer?.files?.[0];
      if (file && file.type.startsWith("image/")) handleMainUpload(file);
    });
  }

  root.querySelectorAll("[data-upload-color-idx]").forEach((inp) => {
    inp.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const idx = Number(inp.getAttribute("data-upload-color-idx"));
      captureDraftFields();
      showToast("Uploading color variant photo...");
      const uploadedUrl = await uploadProductImage(file);
      if (draft.colors[idx]) draft.colors[idx].image = uploadedUrl;
      if (!ui.storeImages.includes(uploadedUrl)) ui.storeImages.unshift(uploadedUrl);
      ui.prodEditorDirty = true;
      showToast("Variant photo attached!");
      renderProductEditorTab(root);
    });
  });

  document.getElementById("pm-toggle-gallery")?.addEventListener("click", () => {
    const dr = document.getElementById("pm-gallery-drawer");
    if (dr) dr.style.display = dr.style.display === "none" ? "block" : "none";
  });

  root.querySelectorAll("[data-pick-img]").forEach((btn) => {
    btn.addEventListener("click", () => {
      captureDraftFields();
      draft.image = btn.getAttribute("data-pick-img");
      ui.prodEditorDirty = true;
      renderProductEditorTab(root);
    });
  });

  document.getElementById("pm-add-color-btn")?.addEventListener("click", () => {
    captureDraftFields();
    draft.colors.push({ name: "New Color", hex: "#1a1a1a", image: "" });
    ui.prodEditorDirty = true;
    renderProductEditorTab(root);
  });

  root.querySelectorAll("[data-rm-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      captureDraftFields();
      const idx = Number(btn.getAttribute("data-rm-color"));
      draft.colors.splice(idx, 1);
      ui.prodEditorDirty = true;
      renderProductEditorTab(root);
    });
  });

  document.getElementById("pe-toggle-seo")?.addEventListener("click", () => {
    captureDraftFields();
    ui.prodEditorSeoOpen = !ui.prodEditorSeoOpen;
    renderProductEditorTab(root);
  });

  const goBackToProducts = () => {
    ui.prodEditorDirty = false;
    switchTab("products");
  };

  document.getElementById("pe-back-btn")?.addEventListener("click", goBackToProducts);
  document.getElementById("pm-cancel-btn")?.addEventListener("click", goBackToProducts);
  document.getElementById("pe-discard-top")?.addEventListener("click", () => {
    if (isEditing) {
      const orig = allProducts.find((p) => p.id === ui.prodEditorOriginalId);
      if (orig) return openProductModal(orig);
    }
    goBackToProducts();
  });

  document.getElementById("pe-prev-prod")?.addEventListener("click", () => {
    if (prevProd) openProductModal(prevProd);
  });
  document.getElementById("pe-next-prod")?.addEventListener("click", () => {
    if (nextProd) openProductModal(nextProd);
  });

  document.getElementById("pe-dup-btn")?.addEventListener("click", () => {
    captureDraftFields();
    const copy = {
      ...JSON.parse(JSON.stringify(draft)),
      id: `${draft.id}-COPY`,
      title: `${draft.title} (Copy)`,
    };
    openProductModal(copy, true);
  });

  document.getElementById("pe-share-btn")?.addEventListener("click", async () => {
    const shareUrl = `https://azeemfashion.github.io/product.html?id=${encodeURIComponent(draft.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast("Product link copied to clipboard!");
    } catch (_) {
      showToast(shareUrl);
    }
  });

  document.getElementById("pe-delete-btn")?.addEventListener("click", async () => {
    if (!confirm(`Delete "${draft.title}" (${draft.id}) permanently?`)) return;
    await deleteProductById(draft.id);
    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    showToast(`Deleted "${draft.title}"`);
    switchTab("products");
  });

  document.getElementById("product-editor-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    captureDraftFields();
    await saveProduct(draft);
    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    ui.prodEditorIsEditing = true;
    ui.prodEditorOriginalId = draft.id;
    ui.prodEditorDirty = false;
    updateShellBadges();
    showToast("Product saved");
    renderProductEditorTab(root);
  });
}

// ==========================================================================
// SHOPIFY CONTENT > FILES MEDIA LIBRARY TAB
// ==========================================================================
async function renderFilesTab(root) {
  if (!ui.storeImages.length) {
    await fetchStoreImageLibrary();
  }
  const q = (ui.filesSearch || "").trim().toLowerCase();
  const list = ui.storeImages.filter((u) => !q || u.toLowerCase().includes(q));

  root.innerHTML = `
    <section class="sp-index-card">
      <div class="sp-filter-drawer" style="background:var(--s-surface);">
        <div class="sp-search-field">
          <svg width="15" height="15" viewBox="0 0 20 20" fill="none"><circle cx="9" cy="9" r="5.6" stroke="currentColor" stroke-width="1.7"/><path d="M13.2 13.2 17 17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
          <input type="search" id="files-search-inp" placeholder="Search ${ui.storeImages.length} storefront media files..." value="${esc(ui.filesSearch)}" />
        </div>
        <span style="font-size:0.76rem;color:var(--s-muted);font-weight:600;">${list.length} file${list.length === 1 ? "" : "s"}</span>
      </div>

      <div class="sp-files-grid">
        ${list
          .slice(0, 120)
          .map((imgUrl) => {
            const name = imgUrl.split("/").pop().split("?")[0];
            return `
              <div class="sp-file-card">
                <img src="${esc(imgUrl)}" loading="lazy" alt="${esc(name)}" />
                <div class="sp-file-meta">
                  <strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${esc(name)}">${esc(name)}</strong>
                  <div style="display:flex;gap:5px;">
                    <button type="button" class="s-btn-outline" style="flex:1;padding:4px 6px;font-size:0.7rem;" data-copy-file="${esc(imgUrl)}">Copy link</button>
                    <a href="${esc(imgUrl)}" target="_blank" class="s-btn-outline" style="padding:4px 7px;font-size:0.7rem;">↗</a>
                  </div>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    </section>
  `;

  document.getElementById("files-search-inp")?.addEventListener("input", (e) => {
    ui.filesSearch = e.target.value;
    renderFilesTab(root);
    const el = document.getElementById("files-search-inp");
    el?.focus();
  });

  root.querySelectorAll("[data-copy-file]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const u = btn.getAttribute("data-copy-file");
      try {
        await navigator.clipboard.writeText(u);
        showToast("Copied media path!");
      } catch (_) {
        showToast(u);
      }
    });
  });
}

// ==========================================================================
// SHOPIFY DISCOUNTS & BULK MARKDOWN MANAGER TAB
// ==========================================================================
function renderDiscountsTab(root) {
  const products = storeState.products || [];
  const collections = storeState.collections || [];
  const discounted = products.filter((p) => Number(p.comparePrice || 0) > Number(p.price || 0));

  root.innerHTML = `
    <div class="sp-card" style="margin-bottom:16px;">
      <div class="sp-card-head">
        <span class="sp-card-title">Automatic Collection Sale / Compare-at Markdown</span>
        <span class="sp-status-pill is-active">${discounted.length} active markdowns</span>
      </div>
      <p style="font-size:0.8rem;color:var(--s-muted);margin-bottom:12px;">
        Apply a percentage discount across all products or a specific collection (automatically sets Compare-at price and discounted retail PKR price).
      </p>
      <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;">
        <div class="s-field" style="margin-bottom:0;min-width:200px;">
          <label>Target collection</label>
          <select id="disc-col-sel" class="s-select">
            <option value="all" ${ui.discountCol === "all" ? "selected" : ""}>All ${collections.length} collections (${products.length} items)</option>
            ${collections
              .map((c) => `<option value="${esc(c.id)}" ${ui.discountCol === c.id ? "selected" : ""}>${esc(c.name)}</option>`)
              .join("")}
          </select>
        </div>
        <div class="s-field" style="margin-bottom:0;width:140px;">
          <label>Discount (%)</label>
          <input type="number" id="disc-pct-inp" class="s-input" min="1" max="80" value="${Number(ui.discountPct || 15)}" />
        </div>
        <button type="button" class="s-btn-gold" style="height:36px;" id="disc-apply-btn">Apply sale</button>
        <button type="button" class="s-btn-outline" style="height:36px;" id="disc-clear-btn">Restore compare-at prices</button>
      </div>
    </div>

    <section class="sp-index-card">
      <div class="sp-index-top" style="padding:10px 14px;">
        <strong style="font-size:0.84rem;">Discounted products (${discounted.length})</strong>
      </div>
      <div class="s-table-wrap">
        <table class="sp-index-table">
          <thead>
            <tr>
              <th style="width:48px;"></th>
              <th>Product</th>
              <th>Collection</th>
              <th>Sale price</th>
              <th>Compare-at</th>
              <th>Savings</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${discounted
              .map((p) => {
                const savePct = Math.round(((p.comparePrice - p.price) / p.comparePrice) * 100);
                return `
                  <tr>
                    <td><img src="${esc(p.image)}" class="sp-thumb-40" alt="" /></td>
                    <td><button type="button" class="sp-prod-link" data-disc-edit="${esc(p.id)}">${esc(p.title)}</button></td>
                    <td>${esc(p.collectionName)}</td>
                    <td style="font-weight:700;">Rs ${Number(p.price).toLocaleString("en-PK")}</td>
                    <td><del style="color:var(--s-muted);">Rs ${Number(p.comparePrice).toLocaleString("en-PK")}</del></td>
                    <td><span class="sp-status-pill is-active">${savePct}% OFF</span></td>
                    <td style="text-align:right;"><button type="button" class="s-btn-outline" style="padding:4px 9px;font-size:0.73rem;" data-disc-edit="${esc(p.id)}">Edit</button></td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;

  document.getElementById("disc-apply-btn")?.addEventListener("click", async () => {
    const colId = document.getElementById("disc-col-sel")?.value || "all";
    const pct = Math.min(80, Math.max(1, Number(document.getElementById("disc-pct-inp")?.value || 15)));
    ui.discountCol = colId;
    ui.discountPct = pct;
    const targets = products.filter((p) => colId === "all" || p.collectionId === colId);
    if (!confirm(`Apply ${pct}% OFF sale to ${targets.length} product(s)?`)) return;
    for (const p of targets) {
      const base = Number(p.comparePrice && p.comparePrice > p.price ? p.comparePrice : p.price);
      const nextPrice = Math.max(100, Math.round((base * (1 - pct / 100)) / 10) * 10);
      await saveProduct({ ...p, comparePrice: base, price: nextPrice });
    }
    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    showToast(`Applied ${pct}% OFF sale to ${targets.length} products!`);
    renderDiscountsTab(root);
  });

  document.getElementById("disc-clear-btn")?.addEventListener("click", async () => {
    const colId = document.getElementById("disc-col-sel")?.value || "all";
    const targets = discounted.filter((p) => colId === "all" || p.collectionId === colId);
    if (!targets.length) return showToast("No active markdowns in this selection.");
    if (!confirm(`Restore original compare-at prices on ${targets.length} product(s)?`)) return;
    for (const p of targets) {
      await saveProduct({ ...p, price: Number(p.comparePrice), comparePrice: null });
    }
    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    showToast(`Restored regular prices on ${targets.length} products!`);
    renderDiscountsTab(root);
  });

  root.querySelectorAll("[data-disc-edit]").forEach((b) => {
    b.addEventListener("click", () => {
      const p = products.find((x) => x.id === b.getAttribute("data-disc-edit"));
      if (p) openProductModal(p);
    });
  });
}

// ==========================================================================
// TAB 3: SHOPIFY ORDERS & WHATSAPP DISPATCH CENTER
// ==========================================================================
function renderOrdersTab(root) {
  const orders = storeState.orders || [];
  const statuses = ["all", "New", "Confirmed", "Packed", "Dispatched", "Delivered", "Cancelled"];
  const q = ui.orderSearch.trim().toLowerCase();

  const newCnt = orders.filter((o) => o.status === "New").length;
  const inProgCnt = orders.filter((o) => o.status === "Confirmed" || o.status === "Packed").length;
  const dispCnt = orders.filter((o) => o.status === "Dispatched").length;
  const delivCnt = orders.filter((o) => o.status === "Delivered").length;

  const filtered = orders.filter((o) => {
    if (ui.orderStatusFilter !== "all" && o.status !== ui.orderStatusFilter) return false;
    if (q) {
      const hay = `${o.orderId} ${o.customer?.name} ${o.customer?.phone} ${o.customer?.city} ${o.customer?.address}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  });

  root.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Total orders</div>
        <div class="kpi-value">${orders.length}</div>
        <div class="kpi-sub">WhatsApp &amp; store orders</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Unfulfilled (New)</div>
        <div class="kpi-value" style="color:${newCnt ? "var(--s-amber)" : "var(--s-text)"};">${newCnt}</div>
        <div class="kpi-sub">Needs WhatsApp confirmation</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Confirmed / Dispatched</div>
        <div class="kpi-value">${inProgCnt + dispCnt}</div>
        <div class="kpi-sub">${inProgCnt} packed · ${dispCnt} in transit</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Delivered</div>
        <div class="kpi-value" style="color:var(--s-green);">${delivCnt}</div>
        <div class="kpi-sub">Completed orders</div>
      </div>
    </div>

    <div class="s-panel no-pad" style="margin-bottom:14px;">
      <div class="sp-filter-tabs">
        ${statuses
          .map((st) => {
            const cnt =
              st === "all" ? orders.length : orders.filter((x) => x.status === st).length;
            return `
              <button
                type="button"
                class="sp-tab-pill ${ui.orderStatusFilter === st ? "active" : ""}"
                data-order-filter="${st}"
              >
                ${st === "all" ? "All" : st} (${cnt})
              </button>
            `;
          })
          .join("")}

        <div style="margin-left:auto;display:flex;gap:8px;">
          <button type="button" class="s-btn-outline" id="orders-export-csv-btn">⬇ Export CSV</button>
          <button type="button" class="s-btn-gold" id="orders-add-manual-btn">+ Create order</button>
        </div>
      </div>

      <div class="s-toolbar" style="border-bottom:none;">
        <input
          type="search"
          id="order-search-input"
          class="s-input"
          style="flex:1;min-width:240px;"
          placeholder="Search order #AF-..., customer name, phone or city..."
          value="${esc(ui.orderSearch)}"
        />
      </div>
    </div>

    ${
      filtered.length === 0
        ? `<div class="s-panel" style="text-align:center;padding:42px 16px;color:var(--s-muted);">
            No orders match this filter yet. Click <strong>+ Create order</strong> to log a WhatsApp or walk-in sale.
          </div>`
        : filtered
            .map(
              (o) => `
              <div class="order-card">
                <div class="order-card-top">
                  <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                    <strong style="font-size:1.05rem;">#${esc(o.orderId)}</strong>
                    <span class="status-pill status-${esc(o.status)}">${esc(o.status)}</span>
                    <span class="sp-badge draft">${esc(o.customer?.paymentMethod || "COD")}</span>
                    <span style="font-size:0.76rem;color:var(--s-muted);">📅 ${esc(
                      o.createdAtPKT || ""
                    )}</span>
                  </div>

                  <div style="display:flex;align-items:center;gap:8px;">
                    <label style="font-size:0.74rem;color:var(--s-muted);font-weight:600;">Status:</label>
                    <select class="s-select" data-order-status-sel="${esc(o.orderId)}">
                      ${["New", "Confirmed", "Packed", "Dispatched", "Delivered", "Cancelled"]
                        .map(
                          (st) =>
                            `<option value="${st}" ${o.status === st ? "selected" : ""}>${st}</option>`
                        )
                        .join("")}
                    </select>
                  </div>
                </div>

                <div class="order-card-grid">
                  <div style="font-size:0.82rem;">
                    <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;color:var(--s-muted);margin-bottom:6px;">
                      Customer &amp; Shipping
                    </div>
                    <div style="margin-bottom:3px;"><strong>${esc(o.customer?.name)}</strong></div>
                    <div style="margin-bottom:3px;">
                      📞 <a href="tel:${esc(o.customer?.phone)}" style="color:var(--s-blue);font-weight:600;">${esc(
                o.customer?.phone
              )}</a> · ${esc(o.customer?.city)}
                    </div>
                    <div style="margin-bottom:4px;color:var(--s-muted);">📍 ${esc(
                      o.customer?.address
                    )}</div>
                    ${
                      o.customer?.notes
                        ? `<div style="margin-top:6px;padding:6px 10px;border-radius:8px;background:var(--s-surface-2);border:1px solid var(--s-border);font-size:0.76rem;">📝 ${esc(
                            o.customer.notes
                          )}</div>`
                        : ""
                    }

                    <div style="display:flex;gap:6px;margin-top:10px;">
                      <input
                        type="text"
                        class="s-input"
                        style="flex:1;padding:6px 10px;font-size:0.77rem;"
                        placeholder="Rider / Leopard / TCS Tracking #..."
                        value="${esc(o.courierCn || o.trackingNote || "")}"
                        data-tracking-input="${esc(o.orderId)}"
                      />
                      <button type="button" class="s-btn-outline" style="padding:6px 11px;font-size:0.74rem;" data-save-tracking="${esc(
                        o.orderId
                      )}">
                        Save
                      </button>
                    </div>

                    <!-- 1-CLICK COURIER PARCEL BOOKING BOX -->
                    <div style="margin-top:10px;padding:10px;border-radius:10px;background:var(--s-surface-2);border:1px solid var(--s-border);">
                      ${
                        o.courierCn
                          ? `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                              <span style="font-size:0.78rem;font-weight:700;color:#10b981;">
                                🚚 ${esc(o.courierName || "Courier")} · CN: <code>${esc(o.courierCn)}</code>
                              </span>
                              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                                ${
                                  o.courierTrackingUrl
                                    ? `<a href="${esc(o.courierTrackingUrl)}" target="_blank" rel="noopener noreferrer" class="s-btn-outline" style="padding:4px 9px;font-size:0.72rem;">🔍 Track</a>`
                                    : ""
                                }
                                <button type="button" class="s-btn-outline" style="padding:4px 9px;font-size:0.72rem;" data-print-cod-label="${esc(
                                  o.orderId
                                )}">🖨️ 4×6 COD Label</button>
                                <a href="${esc(
                                  buildCustomerTrackingWaUrl(o, storeState.storeInfo)
                                )}" target="_blank" rel="noopener noreferrer" class="s-btn-wa" style="padding:4px 9px;font-size:0.72rem;">💬 Send CN</a>
                              </div>
                            </div>`
                          : `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                              <select class="s-select" style="flex:1;min-width:135px;padding:5px 8px;font-size:0.76rem;" data-order-courier-sel="${esc(
                                o.orderId
                              )}">
                                ${getSavedCouriers(storeState.storeInfo)
                                  .map(
                                    (c) =>
                                      `<option value="${esc(c.id)}" ${
                                        c.isDefault ? "selected" : ""
                                      }>${esc(c.logoEmoji || "🚚")} ${esc(c.name)}</option>`
                                  )
                                  .join("")}
                              </select>
                              <input
                                type="number"
                                step="0.1"
                                min="0.1"
                                value="${esc(o.parcelWeightKg || 0.5)}"
                                class="s-input"
                                style="width:68px;padding:5px 7px;font-size:0.76rem;"
                                title="Weight in KG"
                                data-order-weight-inp="${esc(o.orderId)}"
                              />
                              <button type="button" class="s-btn-gold" style="padding:6px 12px;font-size:0.75rem;" data-oneclick-book="${esc(
                                o.orderId
                              )}">
                                📦 1-Click Book Parcel
                              </button>
                            </div>`
                      }
                    </div>
                  </div>

                  <div>
                    <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;color:var(--s-muted);margin-bottom:6px;">
                      Items (${(o.items || []).reduce((s, x) => s + Number(x.qty || 1), 0)})
                    </div>
                    ${(o.items || [])
                      .map(
                        (it) => `
                        <div class="order-item-mini">
                          <img src="${esc(it.image || "./images/farshi-black-gold.jpg")}" alt="" />
                          <div style="flex:1;font-size:0.79rem;">
                            <div style="font-weight:600;color:var(--s-text);">${esc(it.title)}</div>
                            <div style="font-size:0.72rem;color:var(--s-muted);">
                              ${esc(it.id)} · Size: <strong>${esc(it.size)}</strong>${
                          it.color ? ` · ${esc(it.color)}` : ""
                        } × ${it.qty}
                            </div>
                          </div>
                          <strong style="font-size:0.82rem;">${formatPKR(it.price * it.qty)}</strong>
                        </div>
                      `
                      )
                      .join("")}

                    <div style="display:flex;justify-content:space-between;padding-top:6px;font-size:0.8rem;color:var(--s-muted);">
                      <span>Subtotal ${formatPKR(o.subtotal)} · Shipping ${
                o.deliveryFee === 0 ? "Free" : formatPKR(o.deliveryFee)
              }</span>
                      <strong style="font-size:0.98rem;color:var(--s-text);">Total: ${formatPKR(
                        o.total
                      )}</strong>
                    </div>
                  </div>
                </div>

                <div class="order-actions-bar">
                  <a
                    href="${buildCustomerReplyWhatsAppUrl(o, "confirm", storeState.storeInfo)}"
                    target="_blank"
                    rel="noopener"
                    class="s-btn-wa"
                  >
                    💬 Confirm on WhatsApp
                  </a>
                  <a
                    href="${buildCustomerReplyWhatsAppUrl(o, "dispatch", storeState.storeInfo)}"
                    target="_blank"
                    rel="noopener"
                    class="s-btn-outline"
                  >
                    🚚 Send Dispatch Update
                  </a>
                  <a
                    href="${buildSellerWhatsAppUrl(o, storeState.storeInfo)}"
                    target="_blank"
                    rel="noopener"
                    class="s-btn-outline"
                  >
                    📲 Forward to My WhatsApp
                  </a>
                  <button type="button" class="s-btn-outline" data-print-order="${esc(o.orderId)}">
                    🖨️ Print Slip
                  </button>
                  <button type="button" class="s-btn-danger" style="margin-left:auto;" data-del-order="${esc(
                    o.orderId
                  )}">
                    Delete
                  </button>
                </div>
              </div>
            `
            )
            .join("")
    }
  `;

  document
    .getElementById("orders-add-manual-btn")
    ?.addEventListener("click", () => openManualOrderModal());

  document.getElementById("orders-export-csv-btn")?.addEventListener("click", () => {
    downloadCsv(
      "azeem-fashion-orders.csv",
      ["OrderID", "Date", "Customer", "Phone", "City", "Address", "Status", "Total_PKR", "Items"],
      filtered.map((o) => [
        o.orderId,
        o.createdAtPKT || "",
        o.customer?.name || "",
        o.customer?.phone || "",
        o.customer?.city || "",
        o.customer?.address || "",
        o.status,
        o.total,
        (o.items || []).map((i) => `${i.qty}x ${i.id} (${i.size})`).join(" | "),
      ])
    );
  });

  root.querySelectorAll("[data-order-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.orderStatusFilter = btn.getAttribute("data-order-filter");
      renderOrdersTab(root);
    });
  });

  document.getElementById("order-search-input")?.addEventListener("input", (e) => {
    ui.orderSearch = e.target.value;
    const pos = e.target.selectionStart;
    renderOrdersTab(root);
    const inp = document.getElementById("order-search-input");
    if (inp) {
      inp.focus();
      inp.setSelectionRange(pos, pos);
    }
  });

  root.querySelectorAll("[data-order-status-sel]").forEach((sel) => {
    sel.addEventListener("change", async (e) => {
      const orderId = sel.getAttribute("data-order-status-sel");
      await updateOrderRecord(orderId, { status: e.target.value });
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      showToast(`Order #${orderId} updated to ${e.target.value}`);
      renderOrdersTab(root);
      updateShellBadges();
    });
  });

  root.querySelectorAll("[data-save-tracking]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const orderId = btn.getAttribute("data-save-tracking");
      const inp = root.querySelector(`[data-tracking-input="${CSS.escape(orderId)}"]`);
      if (!inp) return;
      await updateOrderRecord(orderId, { trackingNote: inp.value.trim() });
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      showToast(`Saved tracking note for #${orderId}`);
    });
  });

  root.querySelectorAll("[data-print-order]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const order = storeState.orders.find(
        (x) =>
          x.id === btn.getAttribute("data-print-order") ||
          x.orderId === btn.getAttribute("data-print-order")
      );
      if (order) printOrderInvoice(order);
    });
  });

  root.querySelectorAll("[data-print-cod-label]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const oid = btn.getAttribute("data-print-cod-label");
      const order = storeState.orders.find((x) => x.orderId === oid || x.id === oid);
      if (order) {
        const cour = getSavedCouriers(storeState.storeInfo).find((c) => c.id === order.courierId);
        openPrintableCodLabel(order, storeState.storeInfo, cour);
      }
    });
  });

  root.querySelectorAll("[data-oneclick-book]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const oid = btn.getAttribute("data-oneclick-book");
      const order = storeState.orders.find((x) => x.orderId === oid || x.id === oid);
      if (!order) return;
      const sel = root.querySelector(`[data-order-courier-sel="${CSS.escape(oid)}"]`);
      const wInp = root.querySelector(`[data-order-weight-inp="${CSS.escape(oid)}"]`);
      const couriers = getSavedCouriers(storeState.storeInfo);
      const courier = couriers.find((c) => c.id === sel?.value) || getDefaultCourier(storeState.storeInfo);
      const weightKg = Number(wInp?.value || courier?.defaultWeightKg || 0.5);

      btn.disabled = true;
      btn.textContent = "⏳ Booking...";
      try {
        const res = await bookParcelOneClick({ courier, order, weightKg });
        await updateOrderRecord(order.orderId, {
          status: "Dispatched",
          trackingNote: `${res.courierName}: ${res.cnNumber}`,
          courierId: res.courierId,
          courierName: res.courierName,
          courierCn: res.cnNumber,
          courierTrackingUrl: res.trackingUrl || "",
          parcelWeightKg: res.weightKg,
        });
        storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
        showToast(`✅ Booked! ${res.courierName} CN: ${res.cnNumber}`);
        renderOrdersTab(root);
        updateShellBadges();
      } catch (err) {
        btn.disabled = false;
        btn.textContent = "📦 1-Click Book Parcel";
        alert("Parcel Booking Error: " + (err.message || err));
      }
    });
  });

  root.querySelectorAll("[data-del-order]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const orderId = btn.getAttribute("data-del-order");
      if (!confirm(`Delete Order #${orderId}?`)) return;
      await deleteOrderRecord(orderId);
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      showToast(`Deleted Order #${orderId}`);
      renderOrdersTab(root);
      updateShellBadges();
    });
  });
}

function printOrderInvoice(order) {
  const win = window.open("", "_blank", "width=720,height=840");
  if (!win) return;
  const s = storeState.storeInfo || {};
  win.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Parcel Slip #${esc(order.orderId)} — Azeem Fashion</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 28px; color: #111; }
          .box { border: 2px solid #111; padding: 20px; border-radius: 8px; }
          h1 { margin: 0 0 4px; font-size: 22px; letter-spacing: 1px; }
          table { width: 100%; border-collapse: collapse; margin-top: 14px; }
          th, td { border: 1px solid #ccc; padding: 8px; text-align: left; font-size: 13px; }
          .cod { font-size: 20px; font-weight: bold; margin-top: 14px; text-align: right; }
        </style>
      </head>
      <body>
        <div class="box">
          <h1>AZEEM FASHION (${esc(s.domain || "azeemfashion.github.io")})</h1>
          <div style="font-size:12px;margin-bottom:14px;">
            ${esc(s.addressShort || "Basera Shopping Mall, Chowrangi Street, Block 17, Gulistan-e-Johar, Karachi")} · Tel: ${esc(
    s.phoneDisplay || "+92 331 2206617"
  )}
          </div>
          <hr/>
          <p><strong>Order ID:</strong> #${esc(order.orderId)} &nbsp;|&nbsp; <strong>Date:</strong> ${esc(
    order.createdAtPKT || ""
  )}</p>
          <p><strong>Customer:</strong> ${esc(order.customer?.name)} (${esc(order.customer?.phone)})</p>
          <p><strong>Deliver To:</strong> ${esc(order.customer?.address)}, ${esc(order.customer?.city)}</p>
          <p><strong>Payment Method:</strong> ${esc(order.customer?.paymentMethod)}</p>
          <table>
            <thead><tr><th>Item</th><th>Code</th><th>Size / Color</th><th>Qty</th><th>Total</th></tr></thead>
            <tbody>
              ${(order.items || [])
                .map(
                  (i) =>
                    `<tr><td>${esc(i.title)}</td><td>${esc(i.id)}</td><td>${esc(i.size)} ${esc(
                      i.color || ""
                    )}</td><td>${i.qty}</td><td>${formatPKR(i.price * i.qty)}</td></tr>`
                )
                .join("")}
            </tbody>
          </table>
          <div class="cod">TOTAL COLLECTABLE: ${formatPKR(order.total)}</div>
        </div>
        <script>window.print();<\/script>
      </body>
    </html>
  `);
  win.document.close();
}

function openManualOrderModal() {
  const products = storeState.products || [];
  const body = document.getElementById("manual-order-body");
  body.innerHTML = `
    <form id="manual-order-form">
      <div class="form-grid-2">
        <div class="s-field">
          <label>Customer full name *</label>
          <input type="text" id="mo-name" class="s-input" required placeholder="Customer Name" />
        </div>
        <div class="s-field">
          <label>Customer phone / WhatsApp *</label>
          <input type="tel" id="mo-phone" class="s-input" required placeholder="03XX-XXXXXXX" />
        </div>
      </div>
      <div class="form-grid-2">
        <div class="s-field">
          <label>City *</label>
          <input type="text" id="mo-city" class="s-input" value="Karachi" required />
        </div>
        <div class="s-field">
          <label>Payment method</label>
          <select id="mo-method" class="s-select">
            <option value="Cash on Delivery (COD)">Cash on Delivery (COD)</option>
            <option value="Store Walk-In — Basera Mall">Store Walk-In — Basera Mall</option>
            <option value="EasyPaisa / JazzCash / Bank Paid">EasyPaisa / JazzCash / Bank Paid</option>
          </select>
        </div>
      </div>
      <div class="s-field">
        <label>Delivery address *</label>
        <input type="text" id="mo-address" class="s-input" required placeholder="House/Flat, Area, City" />
      </div>
      <div class="form-grid-3">
        <div class="s-field">
          <label>Select product *</label>
          <select id="mo-prod" class="s-select">
            ${products
              .map(
                (p) =>
                  `<option value="${esc(p.id)}">${esc(p.title)} (${formatPKR(p.price)})</option>`
              )
              .join("")}
          </select>
        </div>
        <div class="s-field">
          <label>Size</label>
          <input type="text" id="mo-size" class="s-input" value="M" />
        </div>
        <div class="s-field">
          <label>Quantity</label>
          <input type="number" id="mo-qty" class="s-input" value="1" min="1" />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:12px;">
        <button type="button" class="s-btn-outline" id="mo-cancel">Cancel</button>
        <button type="submit" class="s-btn-gold">Create order</button>
      </div>
    </form>
  `;

  document.getElementById("mo-cancel")?.addEventListener("click", closeModals);
  document.getElementById("manual-order-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const prod =
      products.find((p) => p.id === document.getElementById("mo-prod").value) || products[0];
    const qty = Number(document.getElementById("mo-qty").value || 1);
    await createOrder({
      customer: {
        name: document.getElementById("mo-name").value.trim(),
        phone: document.getElementById("mo-phone").value.trim(),
        city: document.getElementById("mo-city").value.trim(),
        address: document.getElementById("mo-address").value.trim(),
        paymentMethod: document.getElementById("mo-method").value,
        notes: "Created in Seller Dashboard",
      },
      items: [
        {
          id: prod.id,
          title: prod.title,
          collectionName: prod.collectionName,
          craftLabel: prod.craftLabel || "",
          size: document.getElementById("mo-size").value.trim() || "M",
          color: prod.colors?.[0]?.name || "",
          qty,
          price: Number(prod.price),
          image: prod.image,
        },
      ],
    });
    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    closeModals();
    showToast("Order created!");
    switchTab("orders");
  });

  document.getElementById("s-backdrop")?.classList.add("open");
  document.getElementById("manual-order-modal")?.classList.add("open");
}

// ==========================================================================
// TAB 4: SHOPIFY COLLECTIONS (TABLE + VISUAL GRID TOGGLE)
// ==========================================================================
function renderCollectionsTab(root) {
  const collections = storeState.collections || [];
  const products = storeState.products || [];

  root.innerHTML = `
    <div class="s-panel no-pad">
      <div class="sp-filter-tabs">
        <button type="button" class="sp-tab-pill ${ui.colViewMode === "table" ? "active" : ""}" data-col-view="table">
          ☰ Table view (${collections.length})
        </button>
        <button type="button" class="sp-tab-pill ${ui.colViewMode === "grid" ? "active" : ""}" data-col-view="grid">
          ⊞ Cover cards
        </button>
        <div style="margin-left:auto;">
          <button type="button" class="s-btn-gold" id="add-col-btn">+ Create collection</button>
        </div>
      </div>

      ${
        ui.colViewMode === "table"
          ? `<div class="s-table-wrap">
              <table class="s-table">
                <thead>
                  <tr>
                    <th style="width:54px;"></th>
                    <th>Title</th>
                    <th>Products</th>
                    <th>Badge / Subtitle</th>
                    <th style="text-align:right;">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${collections
                    .map((c) => {
                      const cnt = products.filter((p) => p.collectionId === c.id).length;
                      return `
                        <tr>
                          <td>
                            <img src="${esc(c.cover)}" alt="${esc(c.name)}" class="prod-row-img" />
                          </td>
                          <td>
                            <button type="button" data-edit-col="${esc(
                              c.id
                            )}" style="background:none;border:none;padding:0;cursor:pointer;font-weight:700;color:var(--s-text);font-size:0.86rem;">
                              ${esc(c.name)}
                            </button>
                            <div style="font-size:0.73rem;color:var(--s-muted);">${esc(c.shortDesc || "")}</div>
                          </td>
                          <td><span class="sp-badge active">${cnt} products</span></td>
                          <td style="font-size:0.76rem;color:var(--s-muted);">
                            ${esc(c.badge || "Featured")} ${c.urduHint ? `· ${esc(c.urduHint)}` : ""}
                          </td>
                          <td style="text-align:right;white-space:nowrap;">
                            <div style="display:inline-flex;gap:6px;">
                              <button type="button" class="s-btn-outline" data-view-col-prods="${esc(c.id)}">Products</button>
                              <button type="button" class="s-btn-outline" data-edit-col="${esc(c.id)}">Edit</button>
                              <a href="./collection.html?id=${encodeURIComponent(
                                c.id
                              )}" target="_blank" class="s-btn-outline" title="Open on Storefront">↗</a>
                              ${
                                cnt === 0
                                  ? `<button type="button" class="s-btn-danger" data-del-col="${esc(c.id)}">🗑</button>`
                                  : ""
                              }
                            </div>
                          </td>
                        </tr>
                      `;
                    })
                    .join("")}
                </tbody>
              </table>
            </div>`
          : `<div style="padding:16px;" class="admin-col-grid">
              ${collections
                .map((c) => {
                  const cnt = products.filter((p) => p.collectionId === c.id).length;
                  return `
                    <div class="admin-col-card">
                      <img src="${esc(c.cover)}" alt="${esc(c.name)}" />
                      <div class="admin-col-body">
                        <div style="display:flex;justify-content:space-between;align-items:center;">
                          <span class="s-pill-count">${esc(c.badge || "Featured")}</span>
                          <span style="font-size:0.74rem;color:var(--s-muted);">${cnt} products</span>
                        </div>
                        <h4 style="font-size:1.02rem;font-weight:700;color:var(--s-text);">${esc(
                          c.name
                        )}</h4>
                        <p style="font-size:0.76rem;color:var(--s-muted);flex:1;">${esc(
                          c.shortDesc || ""
                        )}</p>
                        <div style="display:flex;gap:6px;margin-top:8px;">
                          <button type="button" class="s-btn-outline" style="flex:1;" data-edit-col="${esc(
                            c.id
                          )}">Edit</button>
                          <button type="button" class="s-btn-outline" data-view-col-prods="${esc(
                            c.id
                          )}">Products</button>
                          <a href="./collection.html?id=${encodeURIComponent(
                            c.id
                          )}" target="_blank" class="s-btn-outline">↗</a>
                        </div>
                      </div>
                    </div>
                  `;
                })
                .join("")}
            </div>`
      }
    </div>
  `;

  root.querySelectorAll("[data-col-view]").forEach((b) => {
    b.addEventListener("click", () => {
      ui.colViewMode = b.getAttribute("data-col-view");
      renderCollectionsTab(root);
    });
  });

  document.getElementById("add-col-btn")?.addEventListener("click", () => openCollectionModal(null));

  root.querySelectorAll("[data-edit-col]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const col = collections.find((x) => x.id === btn.getAttribute("data-edit-col"));
      if (col) openCollectionModal(col);
    });
  });

  root.querySelectorAll("[data-view-col-prods]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.prodColFilter = btn.getAttribute("data-view-col-prods");
      switchTab("products");
    });
  });

  root.querySelectorAll("[data-del-col]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-del-col");
      if (!confirm("Remove this empty collection?")) return;
      await deleteCollectionById(id);
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      showToast("Collection removed");
      renderCollectionsTab(root);
    });
  });
}

async function openCollectionModal(existingCol = null) {
  await fetchStoreImageLibrary();
  const isEditing = Boolean(existingCol);
  const draft = existingCol
    ? { ...existingCol }
    : {
        id: "",
        name: "",
        urduHint: "",
        shortDesc: "",
        cover: "./images/farshi-black-gold.jpg",
        badge: "New Collection",
        searchTerms: "",
      };

  document.getElementById("collection-modal-title").textContent = isEditing
    ? `Edit collection · ${draft.name}`
    : "Create collection";

  const body = document.getElementById("collection-modal-body");
  body.innerHTML = `
    <form id="collection-editor-form">
      <div class="s-field">
        <label>Collection image</label>
        <div class="img-upload-box">
          <img src="${esc(draft.cover)}" id="cm-preview" class="img-upload-preview" alt="" />
          <div>
            <label class="s-btn-gold" style="cursor:pointer;margin-bottom:8px;">
              📷 Upload cover image
              <input type="file" id="cm-file" accept="image/*" style="display:none;" />
            </label>
            <input type="text" id="cm-cover" class="s-input" style="width:100%;" value="${esc(
              draft.cover
            )}" />
          </div>
        </div>
      </div>

      <div class="form-grid-2">
        <div class="s-field">
          <label>Title *</label>
          <input type="text" id="cm-name" class="s-input" value="${esc(
            draft.name
          )}" required placeholder="e.g. Bridal Velvet Shawls" />
        </div>
        <div class="s-field">
          <label>Badge</label>
          <input type="text" id="cm-badge" class="s-input" value="${esc(
            draft.badge || "Featured"
          )}" />
        </div>
      </div>

      <div class="s-field">
        <label>Urdu / Subtitle hint</label>
        <input type="text" id="cm-urdu" class="s-input" value="${esc(
          draft.urduHint || ""
        )}" placeholder="e.g. برائیڈل کلیکشن" />
      </div>

      <div class="s-field">
        <label>Description</label>
        <input type="text" id="cm-desc" class="s-input" value="${esc(
          draft.shortDesc || ""
        )}" placeholder="Short collection description" />
      </div>

      <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:14px;">
        <button type="button" class="s-btn-outline" id="cm-cancel">Cancel</button>
        <button type="submit" class="s-btn-gold">Save collection</button>
      </div>
    </form>
  `;

  document.getElementById("cm-cover")?.addEventListener("input", (e) => {
    document.getElementById("cm-preview").src = e.target.value;
  });

  document.getElementById("cm-file")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    showToast("Uploading cover photo...");
    const url = await uploadProductImage(file);
    document.getElementById("cm-cover").value = url;
    document.getElementById("cm-preview").src = url;
    showToast("Cover uploaded!");
  });

  document.getElementById("cm-cancel")?.addEventListener("click", closeModals);

  document.getElementById("collection-editor-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("cm-name").value.trim();
    const id =
      draft.id ||
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
    await saveCollection({
      id,
      name,
      badge: document.getElementById("cm-badge").value.trim(),
      urduHint: document.getElementById("cm-urdu").value.trim(),
      shortDesc: document.getElementById("cm-desc").value.trim(),
      cover: document.getElementById("cm-cover").value.trim(),
      searchTerms: draft.searchTerms || name.toLowerCase(),
    });
    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    closeModals();
    showToast(`Collection "${name}" saved!`);
    renderActiveTab();
  });

  document.getElementById("s-backdrop")?.classList.add("open");
  document.getElementById("collection-modal")?.classList.add("open");
}

// ==========================================================================
// TAB 5A: SHOPIFY INVENTORY & BULK PRICE MATRIX
// ==========================================================================
function renderInventoryTab(root) {
  const products = storeState.products || [];
  const collections = storeState.collections || [];
  const q = ui.invSearch.trim().toLowerCase();
  const dirtyCount = Object.keys(ui.invEdits).length;

  const filtered = products.filter((p) => {
    if (ui.invColFilter !== "all" && p.collectionId !== ui.invColFilter) return false;
    if (q && !`${p.title} ${p.id} ${p.collectionName}`.toLowerCase().includes(q)) return false;
    return true;
  });

  root.innerHTML = `
    <div class="s-panel no-pad">
      <div class="s-toolbar" style="justify-content:space-between;">
        <div style="display:flex;flex-wrap:wrap;gap:8px;flex:1;">
          <input
            type="search"
            id="inv-search-input"
            class="s-input"
            style="min-width:230px;flex:1;max-width:380px;"
            placeholder="Search SKU or product title..."
            value="${esc(ui.invSearch)}"
          />
          <select id="inv-col-filter" class="s-select">
            <option value="all">All collections</option>
            ${collections
              .map(
                (c) =>
                  `<option value="${esc(c.id)}" ${ui.invColFilter === c.id ? "selected" : ""}>${esc(
                    c.name
                  )}</option>`
              )
              .join("")}
          </select>
        </div>

        <div style="display:flex;gap:8px;align-items:center;">
          ${
            dirtyCount > 0
              ? `<span class="sp-badge amber">${dirtyCount} unsaved edit${dirtyCount > 1 ? "s" : ""}</span>
                 <button type="button" class="s-btn-outline" id="inv-discard-btn">Discard</button>
                 <button type="button" class="s-btn-gold" id="inv-save-all-btn">Save ${dirtyCount} change${dirtyCount > 1 ? "s" : ""}</button>`
              : `<span style="font-size:0.76rem;color:var(--s-muted);">Edit any price or stock row below</span>`
          }
        </div>
      </div>

      <div class="s-table-wrap">
        <table class="s-table">
          <thead>
            <tr>
              <th style="width:50px;"></th>
              <th>Product &amp; SKU</th>
              <th>Collection</th>
              <th>Sale Price (PKR)</th>
              <th>Compare-at Price</th>
              <th>Available Qty</th>
              <th>In Stock</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map((p) => {
                const ed = ui.invEdits[p.id] || {};
                const curPrice = ed.price ?? p.price;
                const curCmp = ed.comparePrice !== undefined ? ed.comparePrice : p.comparePrice || "";
                const curQty = ed.stockQty ?? p.stockQty ?? 15;
                const curStock = ed.inStock !== undefined ? ed.inStock : p.inStock !== false;
                return `
                  <tr>
                    <td><img src="${esc(p.image)}" alt="" class="prod-row-img" loading="lazy" /></td>
                    <td>
                      <div style="font-weight:600;">${esc(p.title)}</div>
                      <div style="font-size:0.72rem;color:var(--s-muted);"><code>${esc(p.id)}</code></div>
                    </td>
                    <td><span class="s-pill-count">${esc(p.collectionName)}</span></td>
                    <td>
                      <input type="number" class="inline-price-input" data-inv-field="price" data-inv-id="${esc(
                        p.id
                      )}" value="${Number(curPrice)}" min="0" />
                    </td>
                    <td>
                      <input type="number" class="inline-price-input" data-inv-field="comparePrice" data-inv-id="${esc(
                        p.id
                      )}" value="${curCmp}" placeholder="—" min="0" />
                    </td>
                    <td>
                      <input type="number" class="inline-price-input" style="width:68px;" data-inv-field="stockQty" data-inv-id="${esc(
                        p.id
                      )}" value="${Number(curQty)}" min="0" />
                    </td>
                    <td>
                      <label class="s-switch">
                        <input type="checkbox" data-inv-stock="${esc(p.id)}" ${curStock ? "checked" : ""} />
                        <span>${curStock ? "Active" : "Out"}</span>
                      </label>
                    </td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("inv-search-input")?.addEventListener("input", (e) => {
    ui.invSearch = e.target.value;
    const pos = e.target.selectionStart;
    renderInventoryTab(root);
    const inp = document.getElementById("inv-search-input");
    if (inp) {
      inp.focus();
      inp.setSelectionRange(pos, pos);
    }
  });

  document.getElementById("inv-col-filter")?.addEventListener("change", (e) => {
    ui.invColFilter = e.target.value;
    renderInventoryTab(root);
  });

  root.querySelectorAll("[data-inv-field]").forEach((inp) => {
    inp.addEventListener("change", () => {
      const id = inp.getAttribute("data-inv-id");
      const field = inp.getAttribute("data-inv-field");
      if (!ui.invEdits[id]) ui.invEdits[id] = {};
      ui.invEdits[id][field] = inp.value === "" ? null : Number(inp.value);
      renderInventoryTab(root);
    });
  });

  root.querySelectorAll("[data-inv-stock]").forEach((chk) => {
    chk.addEventListener("change", () => {
      const id = chk.getAttribute("data-inv-stock");
      if (!ui.invEdits[id]) ui.invEdits[id] = {};
      ui.invEdits[id].inStock = chk.checked;
      renderInventoryTab(root);
    });
  });

  document.getElementById("inv-discard-btn")?.addEventListener("click", () => {
    ui.invEdits = {};
    renderInventoryTab(root);
  });

  document.getElementById("inv-save-all-btn")?.addEventListener("click", async () => {
    const ids = Object.keys(ui.invEdits);
    for (const id of ids) {
      const prod = storeState.products.find((x) => x.id === id);
      if (!prod) continue;
      await saveProduct({ ...prod, ...ui.invEdits[id] });
    }
    ui.invEdits = {};
    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    showToast(`Saved inventory & price updates for ${ids.length} product(s)!`);
    renderInventoryTab(root);
  });
}

// ==========================================================================
// TAB 5B: SHOPIFY CUSTOMERS DIRECTORY & VIP CLIENT MANAGER
// ==========================================================================
function renderCustomersTab(root) {
  const customers = getMergedCustomers();
  const q = ui.custSearch.trim().toLowerCase();
  const filtered = customers.filter(
    (c) => !q || `${c.name} ${c.phone} ${c.city} ${c.tag}`.toLowerCase().includes(q)
  );
  const totalCustomerSpend = customers.reduce((s, c) => s + Number(c.totalSpent || 0), 0);

  root.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Total customers</div>
        <div class="kpi-value">${customers.length}</div>
        <div class="kpi-sub">Online &amp; boutique clients</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Repeat / VIP buyers</div>
        <div class="kpi-value">${customers.filter((c) => c.ordersCount > 1 || c.tag.includes("VIP")).length}</div>
        <div class="kpi-sub">High-value clientele</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total customer spend</div>
        <div class="kpi-value">${formatPKR(totalCustomerSpend)}</div>
        <div class="kpi-sub">Recorded across orders</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Top city</div>
        <div class="kpi-value">Karachi</div>
        <div class="kpi-sub">Flagship boutique market</div>
      </div>
    </div>

    <div class="s-panel no-pad">
      <div class="s-toolbar" style="justify-content:space-between;">
        <input
          type="search"
          id="cust-search-input"
          class="s-input"
          style="flex:1;max-width:380px;"
          placeholder="Search customers by name, phone or city..."
          value="${esc(ui.custSearch)}"
        />
        <div style="display:flex;gap:8px;">
          <button type="button" class="s-btn-outline" id="cust-export-csv">⬇ Export CSV</button>
          <button type="button" class="s-btn-gold" id="cust-add-btn">+ Add customer</button>
        </div>
      </div>

      <div class="s-table-wrap">
        <table class="s-table">
          <thead>
            <tr>
              <th>Customer name</th>
              <th>Phone / WhatsApp</th>
              <th>Location</th>
              <th>Segment</th>
              <th>Orders</th>
              <th>Amount spent</th>
              <th style="text-align:right;">WhatsApp</th>
            </tr>
          </thead>
          <tbody>
            ${
              filtered.length === 0
                ? `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--s-muted);">No customers found.</td></tr>`
                : filtered
                    .map((c) => {
                      const cleanNum = String(c.phone || "").replace(/\D/g, "");
                      const waNum = cleanNum.startsWith("0")
                        ? "92" + cleanNum.slice(1)
                        : cleanNum || "923312206617";
                      const waHref = `https://wa.me/${waNum}?text=${encodeURIComponent(
                        `Assalam-o-Alaikum ${c.name}! ✨ Welcome to Azeem Fashion (https://azeemfashion.github.io/). Check out our newest luxury arrivals!`
                      )}`;
                      return `
                        <tr>
                          <td>
                            <div style="font-weight:700;">${esc(c.name)}</div>
                            ${c.notes ? `<div style="font-size:0.71rem;color:var(--s-muted);">${esc(c.notes)}</div>` : ""}
                          </td>
                          <td>${esc(c.phone)}</td>
                          <td>${esc(c.city)}</td>
                          <td><span class="sp-badge ${c.tag.includes("VIP") ? "active" : "blue"}">${esc(c.tag)}</span></td>
                          <td>${c.ordersCount} order${c.ordersCount === 1 ? "" : "s"}</td>
                          <td><strong>${formatPKR(c.totalSpent)}</strong></td>
                          <td style="text-align:right;">
                            <a href="${waHref}" target="_blank" rel="noopener" class="s-btn-wa" style="padding:5px 10px;font-size:0.74rem;">
                              💬 Message
                            </a>
                          </td>
                        </tr>
                      `;
                    })
                    .join("")
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("cust-search-input")?.addEventListener("input", (e) => {
    ui.custSearch = e.target.value;
    const pos = e.target.selectionStart;
    renderCustomersTab(root);
    const inp = document.getElementById("cust-search-input");
    if (inp) {
      inp.focus();
      inp.setSelectionRange(pos, pos);
    }
  });

  document.getElementById("cust-export-csv")?.addEventListener("click", () => {
    downloadCsv(
      "azeem-fashion-customers.csv",
      ["Name", "Phone", "City", "Segment", "OrdersCount", "TotalSpent_PKR"],
      filtered.map((c) => [c.name, c.phone, c.city, c.tag, c.ordersCount, c.totalSpent])
    );
  });

  document.getElementById("cust-add-btn")?.addEventListener("click", () => openCustomerModal());
}

function openCustomerModal() {
  const body = document.getElementById("customer-modal-body");
  if (!body) return;
  body.innerHTML = `
    <form id="add-customer-form">
      <div class="form-grid-2">
        <div class="s-field">
          <label>Full name *</label>
          <input type="text" id="vc-name" class="s-input" required placeholder="e.g. Ayesha Siddiqui" />
        </div>
        <div class="s-field">
          <label>WhatsApp / Phone *</label>
          <input type="tel" id="vc-phone" class="s-input" required placeholder="03XX-XXXXXXX" />
        </div>
      </div>
      <div class="form-grid-2">
        <div class="s-field">
          <label>City</label>
          <input type="text" id="vc-city" class="s-input" value="Karachi" />
        </div>
        <div class="s-field">
          <label>Customer tag</label>
          <select id="vc-tag" class="s-select">
            <option value="VIP Boutique">VIP Boutique</option>
            <option value="WhatsApp Inquiry">WhatsApp Inquiry</option>
            <option value="Repeat Buyer">Repeat Buyer</option>
          </select>
        </div>
      </div>
      <div class="s-field">
        <label>Preferred size / styling notes</label>
        <input type="text" id="vc-notes" class="s-input" placeholder="e.g. Prefers Size L Embroidered 3 Pcs Suits" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="s-btn-outline" id="vc-cancel">Cancel</button>
        <button type="submit" class="s-btn-gold">Save customer</button>
      </div>
    </form>
  `;

  document.getElementById("vc-cancel")?.addEventListener("click", closeModals);
  document.getElementById("add-customer-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const vips = Array.isArray(storeState.settings?.vipCustomers)
      ? [...storeState.settings.vipCustomers]
      : [];
    vips.unshift({
      id: `cust-${Date.now()}`,
      name: document.getElementById("vc-name").value.trim(),
      phone: document.getElementById("vc-phone").value.trim(),
      city: document.getElementById("vc-city").value.trim() || "Karachi",
      tag: document.getElementById("vc-tag").value,
      notes: document.getElementById("vc-notes").value.trim(),
    });
    await saveThemeAndStore({
      settings: { ...(storeState.settings || {}), vipCustomers: vips },
    });
    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    closeModals();
    showToast("Customer added to directory!");
    renderActiveTab();
  });

  document.getElementById("s-backdrop")?.classList.add("open");
  document.getElementById("customer-modal")?.classList.add("open");
}

// ==========================================================================
// TAB 5C: SHOPIFY ANALYTICS & STORE REPORTS
// ==========================================================================
function renderAnalyticsTab(root) {
  const products = storeState.products || [];
  const collections = storeState.collections || [];
  const orders = (storeState.orders || []).filter((o) => o.status !== "Cancelled");

  if (!ui.visitorReport && !ui.visitorLoading) {
    refreshVisitorAnalytics(false);
  }

  const fallbackDays = getRecentPKTDays(30).map((d) => ({ ...d, sessions: 0, pageviews: 0 }));
  const report = ui.visitorReport || {
    pktNow: getPKTParts(new Date()),
    liveVisitors: 0,
    allTimeSessions: 0,
    days: fallbackDays,
    todaySeries: [],
  };
  const days30 = report.days.length >= 30 ? report.days : [
    ...report.days,
    ...fallbackDays.slice(report.days.length),
  ];
  const { byDate: ordersByDate } = computeOrdersByDateMap(orders);

  const todaySessions = days30[0]?.sessions || 0;
  const last7Sessions = days30.slice(0, 7).reduce((s, d) => s + d.sessions, 0);
  const last30Sessions = days30.reduce((s, d) => s + d.sessions, 0);
  const maxDaySes = Math.max(1, ...days30.map((d) => d.sessions));

  const totalSales = orders.reduce((s, o) => s + Number(o.total || 0), 0);
  const aov = orders.length ? Math.round(totalSales / orders.length) : 0;
  const avgPrice = products.length
    ? Math.round(products.reduce((s, p) => s + Number(p.price || 0), 0) / products.length)
    : 0;

  const embCount = products.filter((p) => p.craft === "embroidered").length;
  const prtCount = products.filter((p) => p.craft === "printed").length;
  const wstCount = products.filter((p) => p.craft === "western").length;

  const tierBudget = products.filter((p) => Number(p.price) < 3000).length;
  const tierMid = products.filter((p) => Number(p.price) >= 3000 && Number(p.price) < 5000).length;
  const tierLuxury = products.filter((p) => Number(p.price) >= 5000).length;

  root.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
      <div>
        <h2 style="margin:0;font-size:1.14rem;font-weight:800;">📊 Storefront Visitors &amp; Sales Analytics (PKT)</h2>
        <div style="font-size:0.78rem;color:var(--s-muted);">Day-by-day customer sessions on ${esc(storeState.storeInfo?.domain || "azeemfashion.github.io")}</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="s-btn-outline" id="an-refresh-visitors">${ui.visitorLoading ? "Syncing…" : "↻ Sync Live Visitors"}</button>
        <button type="button" class="s-btn-outline" id="an-export-csv">📥 Export 30-Day Visitors CSV</button>
        <button type="button" class="s-btn-outline" id="an-back-home">← Back to Home</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">🟢 Live visitors now</div>
        <div class="kpi-value">${report.liveVisitors}</div>
        <div class="kpi-sub">Active in last 5 minutes</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Today's sessions</div>
        <div class="kpi-value">${todaySessions.toLocaleString("en-PK")}</div>
        <div class="kpi-sub">7d: ${last7Sessions.toLocaleString("en-PK")} · 30d: ${last30Sessions.toLocaleString("en-PK")}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Gross order sales</div>
        <div class="kpi-value">${formatPKR(totalSales)}</div>
        <div class="kpi-sub">Across ${orders.length} active orders (AOV ${formatPKR(aov)})</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">All-time store visits</div>
        <div class="kpi-value">${Math.max(report.allTimeSessions, last30Sessions).toLocaleString("en-PK")}</div>
        <div class="kpi-sub">Avg catalog suit: ${formatPKR(avgPrice)}</div>
      </div>
    </div>

    <div class="s-panel no-pad" style="margin-bottom:16px;">
      <div class="s-panel-header" style="padding:16px 18px 8px;">
        <h3 class="s-panel-title">📅 Full 30-Day Visitor Log — Kis Din Kitne Visitors Aaye</h3>
      </div>
      <div class="s-table-wrap">
        <table class="s-table">
          <thead>
            <tr>
              <th>Date (PKT)</th>
              <th>Visitors (Sessions)</th>
              <th>Traffic Volume</th>
              <th>Page Views</th>
              <th>Orders</th>
              <th>Sales (PKR)</th>
            </tr>
          </thead>
          <tbody>
            ${days30
              .map((d) => {
                const dayOrd = ordersByDate[d.dateKey]?.count || 0;
                const daySales = ordersByDate[d.dateKey]?.sales || 0;
                const pct = d.sessions > 0 ? Math.max(8, Math.round((d.sessions / maxDaySes) * 100)) : 0;
                return `
                  <tr>
                    <td>
                      <strong>${esc(d.fullDate)}</strong>
                      ${d.offsetDays === 0 ? ` <span class="sp-dv-today-pill">● Today</span>` : ""}
                    </td>
                    <td><strong>${d.sessions.toLocaleString("en-PK")}</strong></td>
                    <td>
                      <div class="sp-dv-bar-wrap">
                        <div class="sp-dv-bar-track"><div class="sp-dv-bar-fill" style="width:${pct}%;"></div></div>
                      </div>
                    </td>
                    <td>${d.pageviews.toLocaleString("en-PK")}</td>
                    <td>${dayOrd}</td>
                    <td>${formatPKR(daySales)}</td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </div>

    <div class="dash-two-col">
      <div class="s-panel no-pad">
        <div class="s-panel-header" style="padding:16px 18px 0;">
          <h3 class="s-panel-title">Catalog breakdown by collection</h3>
        </div>
        <div class="s-table-wrap" style="margin-top:10px;">
          <table class="s-table">
            <thead>
              <tr>
                <th>Collection</th>
                <th>Designs</th>
                <th>Avg Price</th>
                <th>Price Range</th>
              </tr>
            </thead>
            <tbody>
              ${collections
                .map((c) => {
                  const items = products.filter((p) => p.collectionId === c.id);
                  const prices = items.map((p) => Number(p.price || 0));
                  const minP = prices.length ? Math.min(...prices) : 0;
                  const maxP = prices.length ? Math.max(...prices) : 0;
                  const avgP = prices.length
                    ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length)
                    : 0;
                  return `
                    <tr>
                      <td><strong>${esc(c.name)}</strong></td>
                      <td>${items.length}</td>
                      <td>${formatPKR(avgP)}</td>
                      <td style="font-size:0.76rem;color:var(--s-muted);">${formatPKR(minP)} – ${formatPKR(maxP)}</td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <div class="s-panel">
          <h3 class="s-panel-title" style="margin-bottom:12px;">Catalog craft &amp; style mix</h3>
          <div class="col-stat-row">
            <span>Embroidered &amp; Zari</span>
            <div class="col-bar-track"><div class="col-bar-fill" style="width:${Math.round((embCount / Math.max(1, products.length)) * 100)}%;"></div></div>
            <strong style="text-align:right;">${embCount}</strong>
          </div>
          <div class="col-stat-row">
            <span>Printed &amp; Lawn</span>
            <div class="col-bar-track"><div class="col-bar-fill" style="width:${Math.round((prtCount / Math.max(1, products.length)) * 100)}%;background:#005bd3;"></div></div>
            <strong style="text-align:right;">${prtCount}</strong>
          </div>
          <div class="col-stat-row">
            <span>Western &amp; Denim</span>
            <div class="col-bar-track"><div class="col-bar-fill" style="width:${Math.round((wstCount / Math.max(1, products.length)) * 100)}%;background:#b98900;"></div></div>
            <strong style="text-align:right;">${wstCount}</strong>
          </div>
        </div>

        <div class="s-panel">
          <h3 class="s-panel-title" style="margin-bottom:12px;">Price tier distribution</h3>
          <div class="col-stat-row">
            <span>Under Rs. 3,000</span>
            <div class="col-bar-track"><div class="col-bar-fill" style="width:${Math.round((tierBudget / Math.max(1, products.length)) * 100)}%;"></div></div>
            <strong style="text-align:right;">${tierBudget}</strong>
          </div>
          <div class="col-stat-row">
            <span>Rs. 3,000 – 4,999</span>
            <div class="col-bar-track"><div class="col-bar-fill" style="width:${Math.round((tierMid / Math.max(1, products.length)) * 100)}%;"></div></div>
            <strong style="text-align:right;">${tierMid}</strong>
          </div>
          <div class="col-stat-row">
            <span>Rs. 5,000+ Luxury</span>
            <div class="col-bar-track"><div class="col-bar-fill" style="width:${Math.round((tierLuxury / Math.max(1, products.length)) * 100)}%;"></div></div>
            <strong style="text-align:right;">${tierLuxury}</strong>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById("an-refresh-visitors")?.addEventListener("click", async () => {
    await refreshVisitorAnalytics(true);
    showToast("✅ 30-day visitor report synced!");
  });

  document.getElementById("an-export-csv")?.addEventListener("click", () => {
    const csvRows = days30.map((d) => [
      d.dateKey,
      d.fullDate,
      d.sessions,
      d.pageviews,
      ordersByDate[d.dateKey]?.count || 0,
      ordersByDate[d.dateKey]?.sales || 0,
    ]);
    downloadCsv(
      `azeem-fashion-30d-visitors-${report.pktNow.dateKey}.csv`,
      ["Date_PKT", "Day", "Visitors_Sessions", "Page_Views", "Orders", "Sales_PKR"],
      csvRows
    );
    showToast("📥 Exported 30-day visitor report CSV!");
  });

  document.getElementById("an-back-home")?.addEventListener("click", () => {
    switchTab("dashboard");
  });
}

// ==========================================================================
// TAB 5D: WHATSAPP MARKETING, SHARE LINKS & PROMO BANNER CENTER
// ==========================================================================
function renderMarketingTab(root) {
  const s = storeState.storeInfo || {};
  const t = { ...DEFAULT_THEME, ...(storeState.theme || {}) };
  const collections = storeState.collections || [];
  const baseUrl = `https://${s.domain || "azeemfashion.github.io"}`;

  root.innerHTML = `
    <div class="dash-two-col">
      <div class="s-panel">
        <h3 class="s-panel-title" style="margin-bottom:6px;">WhatsApp Direct Checkout &amp; Promo Bar</h3>
        <p style="font-size:0.79rem;color:var(--s-muted);margin-bottom:14px;">
          Configure your live WhatsApp receiver number, Buy Now button text, and optional top sale announcement banner.
        </p>

        <div class="form-grid-2">
          <div class="s-field">
            <label>WhatsApp Order Number (92...)</label>
            <input type="text" id="mkt-wa-num" class="s-input" value="${esc(
              s.whatsappNumber || "923312206617"
            )}" />
          </div>
          <div class="s-field">
            <label>Display Phone</label>
            <input type="text" id="mkt-phone-disp" class="s-input" value="${esc(
              s.phoneDisplay || "+92 331 2206617"
            )}" />
          </div>
        </div>

        <div class="form-grid-3">
          <div class="s-field">
            <label>Buy Now Button Label</label>
            <input type="text" id="mkt-buy-lbl" class="s-input" value="${esc(
              t.buyNowLabel || "Buy Now"
            )}" />
          </div>
          <div class="s-field">
            <label>Delivery Fee (PKR)</label>
            <input type="number" id="mkt-deliv-fee" class="s-input" value="${Number(
              s.deliveryFeeKarachi ?? 250
            )}" />
          </div>
          <div class="s-field">
            <label>Free Delivery Above (PKR)</label>
            <input type="number" id="mkt-free-min" class="s-input" value="${Number(
              s.freeDeliveryThreshold ?? 8000
            )}" />
          </div>
        </div>

        <div style="padding:12px;border-radius:10px;background:var(--s-surface-2);border:1px solid var(--s-border);margin:10px 0 14px;">
          <label class="s-switch" style="margin-bottom:8px;">
            <input type="checkbox" id="mkt-ann-on" ${t.showAnnouncementBar ? "checked" : ""} />
            <strong>Show Top Promo / Sale Announcement Bar on Storefront</strong>
          </label>
          <input
            type="text"
            id="mkt-ann-txt"
            class="s-input"
            style="width:100%;"
            value="${esc(t.announcementText || "✦ Free Delivery Across Karachi on Orders Above Rs. 6,000 ✦")}"
            placeholder="e.g. ✦ Eid Luxury Collection Now Live — Order on WhatsApp! ✦"
          />
        </div>

        <div style="padding:13px;border-radius:10px;background:var(--s-surface-2);border:1px solid var(--s-border);margin:0 0 14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <strong style="font-size:0.86rem;">💬 Buy Now WhatsApp Message Text (Editable)</strong>
            <button type="button" class="s-btn-outline" id="mkt-wa-msg-reset" style="padding:3px 9px;font-size:0.72rem;">
              ↺ Reset Default Text
            </button>
          </div>
          <p style="font-size:0.75rem;color:var(--s-muted);margin-bottom:9px;line-height:1.45;">
            Edit the exact WhatsApp message customers send when clicking <strong>Buy Now</strong>. Selected dress's <strong>Full-Width Image Preview Card</strong> attaches automatically at the top. Tap any tag below to insert automatic product details:
          </p>

          <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:9px;">
            ${[
              ["{dress_name}", "Dress Name"],
              ["{collection}", "Collection"],
              ["{code}", "Code"],
              ["{color}", "Color"],
              ["{size}", "Size"],
              ["{qty}", "Quantity"],
              ["{price}", "Price"],
              ["{store_name}", "Store Name"],
            ]
              .map(
                ([tag, lbl]) =>
                  `<button type="button" class="s-btn-outline" data-insert-wa-tag="${tag}" title="Insert ${lbl}" style="padding:3px 8px;font-size:0.71rem;font-family:monospace;">+ ${tag}</button>`
              )
              .join("")}
          </div>

          <textarea
            id="mkt-wa-msg-tpl"
            class="s-input"
            rows="10"
            style="width:100%;resize:vertical;line-height:1.5;font-size:0.82rem;margin-bottom:10px;"
            placeholder="Write your custom Buy Now WhatsApp message..."
          >${esc(
            typeof s.buyNowMessageTemplate === "string" && s.buyNowMessageTemplate.trim()
              ? s.buyNowMessageTemplate
              : DEFAULT_BUY_NOW_WHATSAPP_TEMPLATE
          )}</textarea>

          <div style="border-radius:9px;background:#0b2c24;color:#e9edef;padding:10px 12px;border:1px solid rgba(37,211,102,0.28);">
            <div style="font-size:0.69rem;text-transform:uppercase;letter-spacing:0.06em;color:#7ee2a8;font-weight:700;margin-bottom:5px;">
              📱 Live WhatsApp Message Preview (Sample Order)
            </div>
            <div style="font-size:0.72rem;background:rgba(0,0,0,0.28);border-radius:7px;padding:6px 9px;margin-bottom:7px;color:#b8c7c0;">
              🖼️ <strong>[Full-Width Selected Dress Image Card — 1200×630]</strong><br/>
              <span style="opacity:0.85;">Shahi Crimson Maroon Zardozi Raw Silk 3 Pcs Suit • azeemfashion.github.io</span>
            </div>
            <div id="mkt-wa-msg-live-preview" style="white-space:pre-wrap;font-size:0.78rem;line-height:1.45;font-family:system-ui,-apple-system,sans-serif;"></div>
          </div>
        </div>

        <button type="button" class="s-btn-gold" id="mkt-save-btn">Save WhatsApp &amp; Promo Settings</button>
      </div>

      <div class="s-panel">
        <h3 class="s-panel-title" style="margin-bottom:6px;">Shareable Store &amp; Collection Links</h3>
        <p style="font-size:0.79rem;color:var(--s-muted);margin-bottom:12px;">
          Copy or post direct links to your WhatsApp Status, Instagram Bio, or customer chats.
        </p>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-radius:9px;background:var(--s-surface-2);border:1px solid var(--s-border);margin-bottom:10px;">
          <div style="min-width:0;">
            <strong style="font-size:0.82rem;">🏠 Full Online Storefront</strong>
            <div style="font-size:0.73rem;color:var(--s-muted);overflow:hidden;text-overflow:ellipsis;">${esc(baseUrl)}/</div>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="s-btn-outline" data-copy-link="${esc(baseUrl)}/">Copy</button>
            <a href="https://wa.me/?text=${encodeURIComponent(
              `✨ *Azeem Fashion — The Smart Choice* ✨\nExplore all 13 luxury collections online:\n${baseUrl}/`
            )}" target="_blank" rel="noopener" class="s-btn-wa">Share</a>
          </div>
        </div>

        <div style="max-height:290px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;">
          ${collections
            .map((c) => {
              const link = `${baseUrl}/collection.html?id=${encodeURIComponent(c.id)}`;
              return `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:8px;border:1px solid var(--s-border);">
                  <div style="min-width:0;">
                    <div style="font-weight:600;font-size:0.8rem;">${esc(c.name)}</div>
                    <div style="font-size:0.7rem;color:var(--s-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(link)}</div>
                  </div>
                  <div style="display:flex;gap:5px;flex-shrink:0;">
                    <button type="button" class="s-btn-outline" style="padding:4px 9px;font-size:0.72rem;" data-copy-link="${esc(
                      link
                    )}">Copy</button>
                    <a href="https://wa.me/?text=${encodeURIComponent(
                      `✨ *${c.name} — Azeem Fashion* ✨\nView all designs & prices:\n${link}`
                    )}" target="_blank" rel="noopener" class="s-btn-wa" style="padding:4px 9px;font-size:0.72rem;">WhatsApp</a>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    </div>
  `;

  const msgTplInput = document.getElementById("mkt-wa-msg-tpl");
  const msgLivePreview = document.getElementById("mkt-wa-msg-live-preview");
  const sampleProd =
    (storeState.products || []).find((p) => p.id === "AF-3P-05") ||
    (storeState.products || [])[0] || {
      id: "AF-3P-05",
      title: "Shahi Crimson Maroon Zardozi Raw Silk 3 Pcs Suit",
      collectionName: "3 Pcs Suit",
      price: 6850,
    };

  const refreshWaLivePreview = () => {
    if (!msgLivePreview || !msgTplInput) return;
    const raw = msgTplInput.value;
    const rendered = renderBuyNowWhatsAppBody(
      sampleProd,
      "M",
      "Shahi Maroon & Gold",
      storeState.storeInfo,
      { qty: 1 },
      raw
    );
    // Render WhatsApp *bold* cleanly in live preview
    msgLivePreview.innerHTML = esc(rendered).replace(/\*([^*\n]+)\*/g, "<strong>$1</strong>");
  };
  refreshWaLivePreview();
  msgTplInput?.addEventListener("input", refreshWaLivePreview);

  document.getElementById("mkt-wa-msg-reset")?.addEventListener("click", () => {
    if (!msgTplInput) return;
    msgTplInput.value = DEFAULT_BUY_NOW_WHATSAPP_TEMPLATE;
    refreshWaLivePreview();
    showToast("Reset to default Buy Now message — click Save to publish!");
  });

  root.querySelectorAll("[data-insert-wa-tag]").forEach((chip) => {
    chip.addEventListener("click", () => {
      if (!msgTplInput) return;
      const tag = chip.getAttribute("data-insert-wa-tag") || "";
      const start = msgTplInput.selectionStart ?? msgTplInput.value.length;
      const end = msgTplInput.selectionEnd ?? msgTplInput.value.length;
      msgTplInput.value =
        msgTplInput.value.slice(0, start) + tag + msgTplInput.value.slice(end);
      msgTplInput.focus();
      const nextPos = start + tag.length;
      msgTplInput.setSelectionRange(nextPos, nextPos);
      refreshWaLivePreview();
    });
  });

  document.getElementById("mkt-save-btn")?.addEventListener("click", async () => {
    const customMsgTpl = (document.getElementById("mkt-wa-msg-tpl")?.value || "").trim();
    const nextStore = {
      ...storeState.storeInfo,
      whatsappNumber: document.getElementById("mkt-wa-num").value.replace(/\D/g, ""),
      phoneDisplay: document.getElementById("mkt-phone-disp").value.trim(),
      deliveryFeeKarachi: Number(document.getElementById("mkt-deliv-fee").value || 0),
      freeDeliveryThreshold: Number(document.getElementById("mkt-free-min").value || 0),
      buyNowMessageTemplate: customMsgTpl || DEFAULT_BUY_NOW_WHATSAPP_TEMPLATE,
    };
    const nextTheme = {
      ...storeState.theme,
      buyNowLabel: document.getElementById("mkt-buy-lbl").value.trim() || "Buy Now",
      showAnnouncementBar: document.getElementById("mkt-ann-on").checked,
      announcementText: document.getElementById("mkt-ann-txt").value.trim(),
    };
    await saveThemeAndStore({ storeInfo: nextStore, theme: nextTheme });
    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    showToast("Saved WhatsApp & Buy Now message settings live!");
  });

  root.querySelectorAll("[data-copy-link]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const url = btn.getAttribute("data-copy-link");
      try {
        await navigator.clipboard.writeText(url);
        showToast("Link copied to clipboard!");
      } catch (_) {
        prompt("Copy link:", url);
      }
    });
  });
}


// ==========================================================================
// FACEBOOK (META) PIXEL CONNECT TAB
// ==========================================================================
function renderFacebookPixelTab(root) {
  const s = storeState.storeInfo || {};
  const fp = s.facebookPixel || {};
  const ev = fp.events || {};
  const pixelId = String(fp.pixelId || "").replace(/\D/g, "");
  const validId = /^\d{15,16}$/.test(pixelId);
  const connected = validId && fp.enabled !== false;
  const canPublish = isLiveApiConnected() || Boolean(getDecryptedGitHubToken());
  const siteUrl = `https://${s.domain || "azeemfashion.github.io"}`;
  const evOn = (k) => (ev[k] !== false ? "checked" : "");
  let connectedAt = "";
  try {
    if (fp.connectedAt)
      connectedAt = new Date(fp.connectedAt).toLocaleString("en-PK", { timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short" });
  } catch (_) {}

  const eventRows = [
    ["pageView", "PageView", "Har page visit (Home, Collection, Product)"],
    ["viewContent", "ViewContent", "Customer ne koi product page khola"],
    ["addToCart", "AddToCart", "Product Bag me add kiya"],
    ["initiateCheckout", "InitiateCheckout", "Gold Buy Now / WhatsApp order button click"],
    ["lead", "Lead", "Buy Now click = WhatsApp order lead (ads optimize ke liye best)"],
    ["contact", "Contact", "Floating WhatsApp / call button click"],
    ["search", "Search", "Homepage search box me design search kiya"],
  ];

  root.innerHTML = `
    <div class="fbp-wrap" style="display:grid;gap:14px;max-width:100%;min-width:0;">
      <div class="s-panel" style="min-width:0;">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <span style="flex:0 0 auto;width:38px;height:38px;border-radius:10px;background:#1877F2;display:inline-flex;align-items:center;justify-content:center;">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M13.4 21v-7.6h2.55l.38-2.96H13.4V8.55c0-.86.24-1.44 1.47-1.44h1.57V4.46a21 21 0 0 0-2.29-.12c-2.27 0-3.82 1.38-3.82 3.93v2.17H7.77v2.96h2.56V21h3.07Z"/></svg>
            </span>
            <div style="min-width:0;">
              <h3 class="s-panel-title" style="margin:0;">Facebook Pixel (Meta)</h3>
              <p style="font-size:0.76rem;color:var(--s-muted);margin:2px 0 0;">Facebook / Instagram ads ki website traffic track karein</p>
            </div>
          </div>
          <span class="sp-badge ${connected ? "active" : validId ? "amber" : "draft"}" id="fbp-status-badge">${
            connected ? "🟢 Connected" : validId ? "⏸ Paused" : "Not connected"
          }</span>
        </div>

        ${
          connected
            ? `<div style="padding:10px 12px;border-radius:10px;background:rgba(0,128,96,0.08);border:1px solid rgba(0,128,96,0.28);font-size:0.8rem;margin:8px 0 12px;overflow-wrap:anywhere;">
                ✅ Pixel <strong style="font-family:monospace;">${esc(pixelId)}</strong> aapki website <strong>${esc(siteUrl)}</strong> par live hai.${
                  connectedAt ? `<br><span style="color:var(--s-muted);font-size:0.74rem;">Connected: ${esc(connectedAt)}</span>` : ""
                }
              </div>`
            : `<div style="padding:10px 12px;border-radius:10px;background:var(--s-surface-2);border:1px solid var(--s-border);font-size:0.8rem;margin:8px 0 12px;">
                Abhi koi Pixel connect nahi hai. Neeche apni <strong>Pixel ID</strong> paste karein aur <strong>Connect Pixel</strong> dabayein.
              </div>`
        }

        <div class="form-grid-2">
          <div class="s-field" style="min-width:0;">
            <label for="fbp-id">Pixel ID / Dataset ID (15–16 digits)</label>
            <input type="text" id="fbp-id" class="s-input" inputmode="numeric" autocomplete="off" maxlength="20"
              placeholder="e.g. 123456789012345" value="${esc(pixelId)}" style="font-family:monospace;" />
            <small id="fbp-id-hint" style="display:block;font-size:0.72rem;color:var(--s-muted);margin-top:4px;">Sirf numbers — Meta Events Manager se copy karein.</small>
          </div>
          <div class="s-field" style="min-width:0;">
            <label for="fbp-test">Test Event Code (optional)</label>
            <input type="text" id="fbp-test" class="s-input" autocomplete="off" maxlength="40"
              placeholder="e.g. TEST12345" value="${esc(fp.testEventCode || "")}" style="font-family:monospace;" />
            <small style="display:block;font-size:0.72rem;color:var(--s-muted);margin-top:4px;">Sirf testing ke waqt. Test ke baad khali kar dein.</small>
          </div>
        </div>

        <label class="s-switch" style="margin:6px 0 4px;">
          <input type="checkbox" id="fbp-enabled" ${fp.enabled !== false ? "checked" : ""} />
          <strong>Pixel tracking ON rakhein (website par live)</strong>
        </label>

        ${
          canPublish
            ? ""
            : `<p style="font-size:0.75rem;color:#b26b00;margin:8px 0 0;">⚠️ Live website par publish ke liye pehle <strong>Settings / Security</strong> me GitHub token unlock karein.</p>`
        }

        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;">
          <button type="button" class="s-btn-gold" id="fbp-save-btn">${connected ? "Save Pixel Settings" : "Connect Pixel"}</button>
          ${
            validId
              ? `<button type="button" class="s-btn-outline" id="fbp-disconnect-btn">Disconnect</button>`
              : ""
          }
          <a class="s-btn-outline" href="https://business.facebook.com/events_manager2/" target="_blank" rel="noopener">Open Events Manager ↗</a>
        </div>
      </div>

      <div class="dash-two-col" style="min-width:0;">
        <div class="s-panel" style="min-width:0;">
          <h3 class="s-panel-title" style="margin-bottom:4px;">Tracked Events</h3>
          <p style="font-size:0.76rem;color:var(--s-muted);margin-bottom:10px;">Jo events Facebook ko bhejne hain unhein ON rakhein.</p>
          <div style="display:grid;gap:8px;">
            ${eventRows
              .map(
                ([key, name, desc]) => `
              <label class="s-switch" style="display:flex;align-items:flex-start;gap:9px;padding:9px 10px;border:1px solid var(--s-border);border-radius:9px;background:var(--s-surface-2);min-width:0;">
                <input type="checkbox" data-fbp-ev="${key}" ${evOn(key)} style="margin-top:2px;flex:0 0 auto;" />
                <span style="min-width:0;overflow-wrap:anywhere;">
                  <strong style="font-family:monospace;font-size:0.8rem;">${name}</strong><br>
                  <span style="font-size:0.74rem;color:var(--s-muted);font-weight:400;">${desc}</span>
                </span>
              </label>`
              )
              .join("")}
          </div>
        </div>

        <div class="s-panel" style="min-width:0;">
          <h3 class="s-panel-title" style="margin-bottom:8px;">Pixel ID kaise milegi?</h3>
          <ol style="font-size:0.8rem;line-height:1.6;padding-left:18px;margin:0 0 12px;overflow-wrap:anywhere;">
            <li><strong>business.facebook.com</strong> par login karein → <strong>Events Manager</strong> kholein.</li>
            <li><strong>Connect data sources</strong> → <strong>Web</strong> → Pixel/Dataset ka naam (e.g. "Azeem Fashion") likh kar create karein.</li>
            <li>Website URL me <strong>${esc(siteUrl)}</strong> dalein.</li>
            <li>Setup method me <strong>"Install code manually"</strong> skip karein — sirf upar likhi <strong>Pixel ID</strong> (15–16 digit number) copy karein.</li>
            <li>Yahan paste karke <strong>Connect Pixel</strong> dabayein. Code khud website ke har page par lag jayega.</li>
          </ol>
          <h3 class="s-panel-title" style="margin:14px 0 6px;font-size:0.9rem;">Test kaise karein?</h3>
          <ol style="font-size:0.8rem;line-height:1.6;padding-left:18px;margin:0;overflow-wrap:anywhere;">
            <li>Events Manager → apna Pixel → <strong>Test events</strong> tab se code copy karke "Test Event Code" me dalein &amp; Save.</li>
            <li>Apni website kholein, koi product dekhein aur Buy Now dabayein — events 1–2 minute me wahan nazar aayenge.</li>
            <li>Test ke baad Test Event Code khali karke dobara Save karein.</li>
          </ol>
          <p style="font-size:0.74rem;color:var(--s-muted);margin-top:12px;">Ads banate waqt <strong>Sales / Leads</strong> objective me yahi Pixel select karein aur conversion event <strong>Lead</strong> ya <strong>InitiateCheckout</strong> rakhein.</p>
        </div>
      </div>
    </div>
  `;

  const idInput = document.getElementById("fbp-id");
  const hint = document.getElementById("fbp-id-hint");
  idInput?.addEventListener("input", () => {
    const v = idInput.value.replace(/\D/g, "");
    if (idInput.value !== v) idInput.value = v;
    if (!v) {
      hint.textContent = "Sirf numbers — Meta Events Manager se copy karein.";
      hint.style.color = "";
    } else if (/^\d{15,16}$/.test(v)) {
      hint.textContent = "✓ Valid Pixel ID";
      hint.style.color = "#008060";
    } else {
      hint.textContent = `Pixel ID 15–16 digits ki hoti hai (abhi ${v.length})`;
      hint.style.color = "#d72c0d";
    }
  });

  const collectEvents = () => {
    const out = {};
    root.querySelectorAll("[data-fbp-ev]").forEach((el) => {
      out[el.getAttribute("data-fbp-ev")] = el.checked;
    });
    return out;
  };

  const persist = async (nextPixel, msg, btn) => {
    if (btn) {
      btn.disabled = true;
      btn.dataset.lbl = btn.textContent;
      btn.textContent = "Saving…";
    }
    try {
      await saveThemeAndStore({
        storeInfo: { ...storeState.storeInfo, facebookPixel: nextPixel },
        theme: storeState.theme,
      });
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      showToast(msg);
      renderFacebookPixelTab(root);
    } catch (err) {
      showToast(`Save nahi hua: ${err?.message || "error"}`);
      if (btn) {
        btn.disabled = false;
        btn.textContent = btn.dataset.lbl || "Save";
      }
    }
  };

  document.getElementById("fbp-save-btn")?.addEventListener("click", (e) => {
    const id = (idInput?.value || "").replace(/\D/g, "");
    if (!/^\d{15,16}$/.test(id)) {
      showToast("Sahi Pixel ID dalein (15–16 digits).");
      idInput?.focus();
      return;
    }
    const enabled = document.getElementById("fbp-enabled").checked;
    const testCode = (document.getElementById("fbp-test")?.value || "").trim().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
    const prev = storeState.storeInfo?.facebookPixel || {};
    persist(
      {
        pixelId: id,
        enabled,
        testEventCode: testCode,
        events: collectEvents(),
        connectedAt: prev.pixelId === id && prev.connectedAt ? prev.connectedAt : new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      enabled ? `Facebook Pixel ${id} connected & live ✅` : "Pixel settings saved (tracking OFF)",
      e.currentTarget
    );
  });

  document.getElementById("fbp-disconnect-btn")?.addEventListener("click", (e) => {
    if (!confirm("Facebook Pixel disconnect karna hai? Website par tracking band ho jayegi.")) return;
    persist(
      { pixelId: "", enabled: false, testEventCode: "", events: collectEvents(), updatedAt: new Date().toISOString() },
      "Facebook Pixel disconnected",
      e.currentTarget
    );
  });
}


// ==========================================================================
// TAB 5: SHOPIFY-STYLE ONLINE STORE -> THEMES HUB & LIVE VISUAL CUSTOMIZER
// ==========================================================================
const shState = {
  open: false,
  railTab: "sections", // "sections" | "settings"
  mobPane: "sections", // "sections" | "settings" | "preview"
  activeSection: null, // null = tree view, or section id
  openAccordion: "colors",
  previewPage: "./index.html",
  viewport: "desktop", // "desktop" | "mobile" | "fullscreen"
  dirty: false,
  draftTheme: null,
  draftStore: null,
  history: [],
  historyIndex: -1,
};

function cloneDeep(obj) {
  return JSON.parse(JSON.stringify(obj || {}));
}

function getNormalizedDraft() {
  const t = { ...cloneDeep(DEFAULT_THEME), ...cloneDeep(storeState.theme || {}) };
  if (!Array.isArray(t.homeSectionOrder) || !t.homeSectionOrder.length) {
    t.homeSectionOrder = ["hero", "collections", "catalog", "reviews", "boutique"];
  } else {
    t.homeSectionOrder = t.homeSectionOrder.filter((k) =>
      ["hero", "collections", "catalog", "reviews", "boutique"].includes(k)
    );
    ["hero", "collections", "catalog", "reviews", "boutique"].forEach((k) => {
      if (!t.homeSectionOrder.includes(k)) t.homeSectionOrder.push(k);
    });
  }
  if (!Array.isArray(t.heroBanners) || !t.heroBanners.length) {
    t.heroBanners = [...DEFAULT_THEME.heroBanners];
  }
  if (!Array.isArray(t.heroBannerLinks)) {
    t.heroBannerLinks = t.heroBanners.map(() => "#catalog");
  }
  const s = cloneDeep(storeState.storeInfo || {});
  if (!Array.isArray(s.storePhotos)) s.storePhotos = [];
  if (!Array.isArray(s.reviews)) s.reviews = [];
  return { theme: t, storeInfo: s };
}

function renderThemeTab(root) {
  const t = { ...DEFAULT_THEME, ...(storeState.theme || {}) };
  const s = storeState.storeInfo || {};
  const activePreset =
    THEME_PRESETS[t.presetId] || THEME_PRESETS["obsidian-gold"] || Object.values(THEME_PRESETS)[0];
  const lastSaved = storeState.updatedAt
    ? new Date(storeState.updatedAt).toLocaleString("en-PK", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Just now";

  root.innerHTML = `
    <div class="sh-hub-wrap">
      <!-- Top Shopify Online Store -> Themes Header -->
      <div class="sh-top-banner">
        <div>
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:4px;">
            <span style="font-size:0.74rem;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:var(--s-gold-champagne);">
              Online Store / Themes
            </span>
            <span class="sh-live-pill">Live on ${esc(s.domain || "azeemfashion.github.io")}</span>
          </div>
          <h2 style="font-family:var(--s-font-serif);font-size:1.55rem;color:var(--s-text);">
            Azeem Couture Theme Studio (Seller Dashboard)
          </h2>
          <p style="font-size:0.8rem;color:var(--s-muted);">
            Customize every section, banner slide, layout count, color scheme, font &amp; button with live mobile/desktop preview.
          </p>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:10px;">
          <a href="./index.html" target="_blank" class="s-btn-outline">👁️ View Store ↗</a>
          <button type="button" class="sh-btn-customize" id="sh-open-customizer-top">
            <span>🎨 Customize</span>
          </button>
        </div>
      </div>

      <!-- Current Live Theme Card (Exact Shopify Layout) -->
      <div class="sh-current-card">
        <div class="sh-device-mockups">
          <div class="sh-mock-desktop">
            <div class="sh-mock-desktop-bar">
              <span></span><span></span><span></span>
              <small style="font-size:0.58rem;color:rgba(255,255,255,0.45);margin-left:6px;">
                ${esc(s.domain || "azeemfashion.github.io")}
              </small>
            </div>
            <iframe src="./index.html?preview_mock=1" title="Desktop Theme Mockup" tabindex="-1"></iframe>
          </div>
          <div class="sh-mock-mobile">
            <iframe src="./index.html?preview_mock=2" title="Mobile Theme Mockup" tabindex="-1"></iframe>
          </div>
        </div>

        <div class="sh-current-info">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="sh-live-pill">Current theme</span>
            <span style="font-size:0.72rem;color:var(--s-gold-champagne);font-weight:700;">Version 2.4.0</span>
          </div>

          <h2>${esc(activePreset?.name || "Signature Obsidian & 24K Gold")}</h2>

          <div class="sh-meta-list">
            <span>🕒 Last saved: ${esc(lastSaved)}</span>
            <span>📑 ${t.homeSectionOrder?.length || 5} Active Homepage Sections</span>
            <span>👗 ${t.sectionProductsCount || 6} + ${t.sectionShowSpotlight !== false ? "1 Spotlight" : "0"} Layout</span>
          </div>

          <div class="sh-swatch-strip" style="margin-bottom:18px;">
            <span title="Background: ${esc(t.bgObsidian)}" style="background:${esc(t.bgObsidian)};"></span>
            <span title="Card Surface: ${esc(t.bgCard)}" style="background:${esc(t.bgCard)};"></span>
            <span title="Primary Gold: ${esc(t.goldPrimary)}" style="background:${esc(t.goldPrimary)};"></span>
            <span title="Gold Shimmer: ${esc(t.goldLight)}" style="background:${esc(t.goldLight)};"></span>
            <span title="Text: ${esc(t.textIvory)}" style="background:${esc(t.textIvory)};"></span>
          </div>

          <div class="sh-hub-actions">
            <button type="button" class="sh-btn-customize" id="sh-open-customizer-main">
              ✨ Customize
            </button>
            <button type="button" class="s-btn-outline" id="sh-export-theme-btn">
              ⬇ Export JSON
            </button>
            <label class="s-btn-outline" style="cursor:pointer;">
              ⬆ Import JSON
              <input type="file" id="sh-import-theme-input" accept=".json,application/json" style="display:none;" />
            </label>
            <button type="button" class="s-btn-outline" id="sh-reset-theme-btn" style="border-color:rgba(239,83,80,0.45);color:var(--s-red);">
              ↺ Reset Default
            </button>
          </div>
        </div>
      </div>

      <!-- Shopify Theme Library (Ready-to-Publish Color & Style Themes) -->
      <div class="s-panel">
        <div class="s-panel-header" style="margin-bottom:16px;">
          <div>
            <h3 class="s-panel-title">Theme Library · Ready-to-Publish Couture Styles</h3>
            <p style="font-size:0.78rem;color:var(--s-muted);">
              Publish any couture color theme in 1 click, then fine-tune sections, slides, fonts, and CSS inside <strong>Customize</strong>.
            </p>
          </div>
        </div>

        <div class="sh-library-grid">
          ${Object.values(THEME_PRESETS)
            .map((p) => {
              const isCurrent = t.presetId === p.id;
              return `
                <div class="sh-theme-card ${isCurrent ? "active" : ""}">
                  <div
                    class="sh-theme-preview-box"
                    style="background:linear-gradient(145deg, ${p.bgObsidian} 0%, ${p.bgCard} 100%);"
                  >
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <span style="font-family:var(--s-font-serif);font-weight:700;font-size:0.95rem;color:${p.goldLight};letter-spacing:0.06em;">
                        AZEEM FASHION
                      </span>
                      ${
                        isCurrent
                          ? `<span class="sh-live-pill" style="padding:2px 8px;font-size:0.64rem;">Live</span>`
                          : `<span style="font-size:0.65rem;color:${p.textMuted};">${
                              p.mode === "light" ? "Daylight" : "Dark Luxury"
                            }</span>`
                      }
                    </div>
                    <div style="display:flex;align-items:center;justify-content:space-between;">
                      <div class="sh-swatch-strip">
                        <span style="background:${p.bgObsidian};"></span>
                        <span style="background:${p.bgCard};"></span>
                        <span style="background:${p.goldPrimary};"></span>
                        <span style="background:${p.goldLight};"></span>
                      </div>
                      <span style="padding:4px 10px;border-radius:999px;background:${p.goldPrimary};color:#090804;font-size:0.64rem;font-weight:800;">
                        Rs. 4,950
                      </span>
                    </div>
                  </div>

                  <div>
                    <div style="font-weight:700;font-size:0.9rem;color:var(--s-text);">${esc(p.name)}</div>
                    <div style="font-size:0.73rem;color:var(--s-muted);margin-top:2px;">
                      ${
                        p.mode === "light"
                          ? "Bright ivory boutique palette with brushed 24K gold accents"
                          : "Rich luxury dark couture backdrop with metallic gold highlights"
                      }
                    </div>
                  </div>

                  <div style="display:flex;gap:8px;margin-top:auto;">
                    <button
                      type="button"
                      class="s-btn-outline"
                      style="flex:1;"
                      data-sh-customize-preset="${esc(p.id)}"
                    >
                      Customize
                    </button>
                    ${
                      isCurrent
                        ? `<button type="button" class="s-btn-gold" style="flex:1;opacity:0.75;" disabled>✓ Published</button>`
                        : `<button type="button" class="s-btn-gold" style="flex:1;" data-sh-publish-preset="${esc(
                            p.id
                          )}">Publish</button>`
                    }
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    </div>
  `;

  document
    .getElementById("sh-open-customizer-top")
    ?.addEventListener("click", () => openShopifyCustomizer());
  document
    .getElementById("sh-open-customizer-main")
    ?.addEventListener("click", () => openShopifyCustomizer());

  // Publish Preset in 1 Click
  root.querySelectorAll("[data-sh-publish-preset]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const pId = btn.getAttribute("data-sh-publish-preset");
      const preset = THEME_PRESETS[pId];
      if (!preset) return;
      await saveThemeAndStore({
        theme: {
          ...storeState.theme,
          presetId: preset.id,
          bgObsidian: preset.bgObsidian,
          bgCharcoal: preset.bgCharcoal,
          bgCard: preset.bgCard,
          goldPrimary: preset.goldPrimary,
          goldLight: preset.goldLight,
          goldChampagne: preset.goldChampagne,
          goldDeep: preset.goldDeep,
          textIvory: preset.textIvory,
          textCream: preset.textCream,
          textMuted: preset.textMuted,
        },
      });
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      showToast(`Published "${preset.name}" live! ✨`);
      renderThemeTab(root);
    });
  });

  // Customize starting from a specific preset
  root.querySelectorAll("[data-sh-customize-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pId = btn.getAttribute("data-sh-customize-preset");
      openShopifyCustomizer(pId);
    });
  });

  // Export Theme JSON
  document.getElementById("sh-export-theme-btn")?.addEventListener("click", () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        theme: { ...DEFAULT_THEME, ...(storeState.theme || {}) },
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `azeem-fashion-theme-${Date.now()}.json`;
    a.click();
    showToast("Exported Seller Dashboard theme JSON file!");
  });

  // Import Theme JSON
  document.getElementById("sh-import-theme-input")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt);
      const importedTheme = parsed.theme || parsed;
      await saveThemeAndStore({ theme: { ...DEFAULT_THEME, ...importedTheme } });
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      showToast("Theme JSON imported & published live! ✨");
      renderThemeTab(root);
    } catch (_) {
      showToast("Invalid Theme JSON file.");
    }
  });

  // Reset Theme to Factory Obsidian & 24K Gold Defaults
  document.getElementById("sh-reset-theme-btn")?.addEventListener("click", async () => {
    if (!confirm("Reset theme colors, sections & typography back to default Obsidian & 24K Gold?")) {
      return;
    }
    await saveThemeAndStore({ theme: { ...DEFAULT_THEME } });
    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    showToast("Theme reset to factory Obsidian & 24K Gold defaults! ✨");
    renderThemeTab(root);
  });
}

// ==========================================================================
// FULL-SCREEN SHOPIFY VISUAL THEME CUSTOMIZER ENGINE
// ==========================================================================
function ensureCustomizerShell() {
  let shell = document.getElementById("sh-customizer-shell");
  if (shell) return shell;

  shell = document.createElement("div");
  shell.id = "sh-customizer-shell";
  shell.className = "sh-customizer-shell";
  shell.hidden = true;
  shell.innerHTML = `
    <header class="sh-cust-topbar">
      <div class="sh-cust-left">
        <button type="button" class="sh-exit-btn" id="sh-cust-exit">← Exit</button>
        <span class="sh-live-pill" style="display:none;" id="sh-unsaved-badge">Unsaved</span>
      </div>

      <div class="sh-cust-center">
        <select id="sh-page-selector" class="sh-page-select" aria-label="Select Page Template">
          <option value="./index.html">🏠 Home page</option>
          <option value="./collection.html?id=lawn-2pcs">🗂️ Collection page</option>
          <option value="./product.html?id=AF-3P-05">👗 Product page</option>
        </select>

        <div class="sh-device-group" role="group" aria-label="Viewport Mode">
          <button type="button" class="sh-dev-btn active" data-sh-vp="desktop">🖥️ Desktop</button>
          <button type="button" class="sh-dev-btn" data-sh-vp="mobile">📱 Mobile</button>
          <button type="button" class="sh-dev-btn" data-sh-vp="fullscreen">⛶ Full</button>
        </div>
      </div>

      <div class="sh-cust-right">
        <button type="button" class="sh-icon-tool-btn" id="sh-undo-btn" title="Undo" disabled>↩</button>
        <button type="button" class="sh-icon-tool-btn" id="sh-redo-btn" title="Redo" disabled>↪</button>
        <button type="button" class="sh-save-btn" id="sh-save-btn">Save</button>
      </div>
    </header>

    <!-- Mobile 3-Tab Switcher (Sections | Settings | Live Preview) -->
    <div class="sh-mob-mode-bar">
      <button type="button" class="sh-mob-mode-btn active" data-sh-mob="sections">📑 Sections</button>
      <button type="button" class="sh-mob-mode-btn" data-sh-mob="settings">⚙️ Settings</button>
      <button type="button" class="sh-mob-mode-btn" data-sh-mob="preview">👁️ Live Preview</button>
    </div>

    <div class="sh-cust-body" id="sh-cust-body" data-mob-pane="sections">
      <aside class="sh-left-rail">
        <button type="button" class="sh-rail-btn active" data-sh-rail="sections">
          <span>📑</span>
          <span>Sections</span>
        </button>
        <button type="button" class="sh-rail-btn" data-sh-rail="settings">
          <span>⚙️</span>
          <span>Settings</span>
        </button>
      </aside>

      <aside class="sh-inspector-pane" id="sh-inspector-pane"></aside>

      <section class="sh-preview-stage">
        <div class="sh-preview-frame-wrap" id="sh-preview-frame-wrap">
          <iframe id="sh-preview-iframe" class="sh-preview-iframe" src="about:blank" title="Live Storefront Preview"></iframe>
        </div>
      </section>
    </div>
  `;
  document.body.appendChild(shell);

  // Bind persistent topbar & rail events once
  shell.querySelector("#sh-cust-exit").addEventListener("click", () => {
    if (shState.dirty && !confirm("You have unsaved theme changes. Exit without saving?")) {
      return;
    }
    closeShopifyCustomizer();
  });

  shell.querySelector("#sh-page-selector").addEventListener("change", (e) => {
    shState.previewPage = e.target.value;
    const iframe = document.getElementById("sh-preview-iframe");
    if (iframe) iframe.src = shState.previewPage;
  });

  shell.querySelectorAll("[data-sh-vp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      shState.viewport = btn.getAttribute("data-sh-vp");
      updateCustomizerChrome();
    });
  });

  shell.querySelectorAll("[data-sh-rail]").forEach((btn) => {
    btn.addEventListener("click", () => {
      shState.railTab = btn.getAttribute("data-sh-rail");
      shState.mobPane = shState.railTab;
      if (shState.railTab === "settings") shState.activeSection = null;
      updateCustomizerChrome();
      renderCustomizerInspector();
    });
  });

  shell.querySelectorAll("[data-sh-mob]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = btn.getAttribute("data-sh-mob");
      shState.mobPane = m;
      if (m === "sections" || m === "settings") {
        shState.railTab = m;
        if (m === "settings") shState.activeSection = null;
        renderCustomizerInspector();
      } else {
        pushPreviewToIframe();
      }
      updateCustomizerChrome();
    });
  });

  shell.querySelector("#sh-undo-btn").addEventListener("click", () => {
    if (shState.historyIndex > 0) {
      shState.historyIndex -= 1;
      const snap = cloneDeep(shState.history[shState.historyIndex]);
      shState.draftTheme = snap.theme;
      shState.draftStore = snap.storeInfo;
      shState.dirty = shState.historyIndex > 0;
      updateCustomizerChrome();
      renderCustomizerInspector();
      pushPreviewToIframe();
    }
  });

  shell.querySelector("#sh-redo-btn").addEventListener("click", () => {
    if (shState.historyIndex < shState.history.length - 1) {
      shState.historyIndex += 1;
      const snap = cloneDeep(shState.history[shState.historyIndex]);
      shState.draftTheme = snap.theme;
      shState.draftStore = snap.storeInfo;
      shState.dirty = true;
      updateCustomizerChrome();
      renderCustomizerInspector();
      pushPreviewToIframe();
    }
  });

  shell.querySelector("#sh-save-btn").addEventListener("click", async () => {
    const saveBtn = shell.querySelector("#sh-save-btn");
    saveBtn.disabled = true;
    saveBtn.textContent = "Saving...";
    try {
      await saveThemeAndStore({
        theme: shState.draftTheme,
        storeInfo: shState.draftStore,
      });
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      shState.dirty = false;
      updateCustomizerChrome();
      showToast("Theme & Sections saved live to azeemfashion.github.io! ✨");
    } catch (err) {
      showToast("Saved locally! Check GitHub connection in Settings if needed.");
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "Save";
    }
  });

  shell.querySelector("#sh-preview-iframe").addEventListener("load", () => {
    setTimeout(() => pushPreviewToIframe(), 120);
  });

  return shell;
}

function recordDraftSnapshot() {
  const snap = cloneDeep({ theme: shState.draftTheme, storeInfo: shState.draftStore });
  shState.history = shState.history.slice(0, shState.historyIndex + 1);
  shState.history.push(snap);
  if (shState.history.length > 35) shState.history.shift();
  shState.historyIndex = shState.history.length - 1;
  shState.dirty = shState.historyIndex > 0;
  updateCustomizerChrome();
}

function pushPreviewToIframe() {
  const iframe = document.getElementById("sh-preview-iframe");
  if (!iframe?.contentWindow || !shState.draftTheme) return;
  try {
    iframe.contentWindow.postMessage(
      {
        type: "AF_LIVE_THEME_PREVIEW",
        state: {
          ...storeState,
          theme: shState.draftTheme,
          storeInfo: shState.draftStore,
        },
      },
      "*"
    );
  } catch (_) {}
}

function openShopifyCustomizer(optionalPresetId = null) {
  const shell = ensureCustomizerShell();
  const init = getNormalizedDraft();
  if (optionalPresetId && THEME_PRESETS[optionalPresetId]) {
    const p = THEME_PRESETS[optionalPresetId];
    Object.assign(init.theme, {
      presetId: p.id,
      bgObsidian: p.bgObsidian,
      bgCharcoal: p.bgCharcoal,
      bgCard: p.bgCard,
      goldPrimary: p.goldPrimary,
      goldLight: p.goldLight,
      goldChampagne: p.goldChampagne,
      goldDeep: p.goldDeep,
      textIvory: p.textIvory,
      textCream: p.textCream,
      textMuted: p.textMuted,
    });
  }

  shState.open = true;
  shState.railTab = "sections";
  shState.mobPane = "sections";
  shState.activeSection = null;
  shState.draftTheme = init.theme;
  shState.draftStore = init.storeInfo;
  shState.history = [cloneDeep(init)];
  shState.historyIndex = 0;
  shState.dirty = Boolean(optionalPresetId && optionalPresetId !== storeState?.theme?.presetId);

  shell.hidden = false;
  document.body.style.overflow = "hidden";

  const iframe = document.getElementById("sh-preview-iframe");
  if (iframe && (!iframe.src || iframe.src === "about:blank")) {
    iframe.src = shState.previewPage;
  } else {
    pushPreviewToIframe();
  }

  updateCustomizerChrome();
  renderCustomizerInspector();
}

function closeShopifyCustomizer() {
  const shell = document.getElementById("sh-customizer-shell");
  if (shell) shell.hidden = true;
  document.body.style.overflow = "";
  shState.open = false;
  if (ui.activeTab === "theme") {
    const root = document.getElementById("seller-view-root");
    if (root) renderThemeTab(root);
  }
}

function updateCustomizerChrome() {
  const shell = document.getElementById("sh-customizer-shell");
  if (!shell) return;

  const body = shell.querySelector("#sh-cust-body");
  const frameWrap = shell.querySelector("#sh-preview-frame-wrap");
  if (body) {
    body.setAttribute("data-mob-pane", shState.mobPane);
    body.classList.toggle("preview-fullscreen", shState.viewport === "fullscreen");
  }
  if (frameWrap) {
    frameWrap.classList.toggle("is-mobile", shState.viewport === "mobile");
  }

  shell.querySelectorAll("[data-sh-vp]").forEach((b) => {
    b.classList.toggle("active", b.getAttribute("data-sh-vp") === shState.viewport);
  });
  shell.querySelectorAll("[data-sh-rail]").forEach((b) => {
    b.classList.toggle("active", b.getAttribute("data-sh-rail") === shState.railTab);
  });
  shell.querySelectorAll("[data-sh-mob]").forEach((b) => {
    b.classList.toggle("active", b.getAttribute("data-sh-mob") === shState.mobPane);
  });

  const undoBtn = shell.querySelector("#sh-undo-btn");
  const redoBtn = shell.querySelector("#sh-redo-btn");
  const saveBtn = shell.querySelector("#sh-save-btn");
  const badge = shell.querySelector("#sh-unsaved-badge");

  if (undoBtn) undoBtn.disabled = shState.historyIndex <= 0;
  if (redoBtn) redoBtn.disabled = shState.historyIndex >= shState.history.length - 1;
  if (saveBtn) saveBtn.classList.toggle("dirty", shState.dirty);
  if (badge) badge.style.display = shState.dirty ? "inline-flex" : "none";
}

const SECTION_META = {
  hero: {
    icon: "🖼️",
    title: "Hero Banner Slideshow",
    visKey: "showHeroSection",
  },
  collections: {
    icon: "🎠",
    title: "Collections Carousel",
    visKey: "showCollectionsSection",
  },
  catalog: {
    icon: "👗",
    title: "Category Product Sections",
    visKey: "showCatalogSection",
  },
  reviews: {
    icon: "⭐",
    title: "Customer Reviews Carousel",
    visKey: "showReviewsSection",
  },
  boutique: {
    icon: "📍",
    title: "Visit Boutique & Google Map",
    visKey: "showBoutiqueSection",
  },
};

function renderCustomizerInspector() {
  const pane = document.getElementById("sh-inspector-pane");
  if (!pane || !shState.draftTheme) return;

  if (shState.railTab === "settings") {
    renderGlobalSettingsPane(pane);
    return;
  }

  if (shState.activeSection) {
    renderSectionDetailPane(pane, shState.activeSection);
    return;
  }

  renderSectionTreePane(pane);
}

function renderSectionTreePane(pane) {
  const t = shState.draftTheme;
  const order = t.homeSectionOrder || ["hero", "collections", "catalog", "reviews", "boutique"];

  pane.innerHTML = `
    <div class="sh-pane-header">
      <h3>Home page · Sections</h3>
      <span style="font-size:0.7rem;color:var(--s-muted);">Click to edit</span>
    </div>

    <!-- HEADER GROUP -->
    <div class="sh-tree-group">
      <div class="sh-tree-group-label">Header</div>

      <div class="sh-tree-item ${t.showAnnouncementBar ? "" : "is-hidden"}" data-open-sec="announcement">
        <div class="sh-tree-item-left">
          <span>📢</span>
          <span class="sh-tree-title">Announcement bar</span>
        </div>
        <div class="sh-tree-actions">
          <button type="button" class="sh-mini-icon-btn" data-toggle-vis="showAnnouncementBar" title="Show / Hide">
            ${t.showAnnouncementBar ? "👁️" : "🚫"}
          </button>
        </div>
      </div>

      <div class="sh-tree-item" data-open-sec="header">
        <div class="sh-tree-item-left">
          <span>👑</span>
          <span class="sh-tree-title">Header &amp; Royal Logo</span>
        </div>
        <div class="sh-tree-actions">
          <span style="font-size:0.7rem;color:var(--s-gold-champagne);">›</span>
        </div>
      </div>
    </div>

    <!-- TEMPLATE SECTIONS GROUP (REORDERABLE + EYE TOGGLES) -->
    <div class="sh-tree-group">
      <div class="sh-tree-group-label">Template Sections (Drag / Reorder)</div>
      ${order
        .map((key, idx) => {
          const meta = SECTION_META[key];
          if (!meta) return "";
          const visible = t[meta.visKey] !== false;
          return `
            <div class="sh-tree-item ${visible ? "" : "is-hidden"}" data-open-sec="${key}">
              <div class="sh-tree-item-left">
                <span>${meta.icon}</span>
                <span class="sh-tree-title">${esc(meta.title)}</span>
              </div>
              <div class="sh-tree-actions">
                <button
                  type="button"
                  class="sh-mini-icon-btn"
                  data-move-sec="${key}"
                  data-dir="-1"
                  title="Move Up"
                  ${idx === 0 ? "disabled" : ""}
                >↑</button>
                <button
                  type="button"
                  class="sh-mini-icon-btn"
                  data-move-sec="${key}"
                  data-dir="1"
                  title="Move Down"
                  ${idx === order.length - 1 ? "disabled" : ""}
                >↓</button>
                <button
                  type="button"
                  class="sh-mini-icon-btn"
                  data-toggle-vis="${meta.visKey}"
                  title="Toggle Visibility"
                >${visible ? "👁️" : "🚫"}</button>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>

    <!-- FOOTER GROUP -->
    <div class="sh-tree-group">
      <div class="sh-tree-group-label">Footer &amp; Floating Actions</div>

      <div class="sh-tree-item" data-open-sec="footer">
        <div class="sh-tree-item-left">
          <span>🏛️</span>
          <span class="sh-tree-title">Footer &amp; Copyright</span>
        </div>
        <div class="sh-tree-actions">
          <span style="font-size:0.7rem;color:var(--s-gold-champagne);">›</span>
        </div>
      </div>

      <div class="sh-tree-item ${t.showFloatingWhatsApp !== false ? "" : "is-hidden"}" data-open-sec="whatsapp">
        <div class="sh-tree-item-left">
          <span>💬</span>
          <span class="sh-tree-title">Floating WhatsApp Button</span>
        </div>
        <div class="sh-tree-actions">
          <button type="button" class="sh-mini-icon-btn" data-toggle-vis="showFloatingWhatsApp" title="Show / Hide">
            ${t.showFloatingWhatsApp !== false ? "👁️" : "🚫"}
          </button>
        </div>
      </div>
    </div>
  `;

  // Bind eye toggles & move up/down without triggering section open
  pane.querySelectorAll("[data-toggle-vis]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const prop = btn.getAttribute("data-toggle-vis");
      if (prop === "showAnnouncementBar") {
        t.showAnnouncementBar = !Boolean(t.showAnnouncementBar);
      } else {
        t[prop] = t[prop] === false ? true : false;
      }
      recordDraftSnapshot();
      renderSectionTreePane(pane);
      pushPreviewToIframe();
    });
  });

  pane.querySelectorAll("[data-move-sec]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const key = btn.getAttribute("data-move-sec");
      const dir = Number(btn.getAttribute("data-dir"));
      const idx = t.homeSectionOrder.indexOf(key);
      const next = idx + dir;
      if (idx >= 0 && next >= 0 && next < t.homeSectionOrder.length) {
        const copy = [...t.homeSectionOrder];
        [copy[idx], copy[next]] = [copy[next], copy[idx]];
        t.homeSectionOrder = copy;
        recordDraftSnapshot();
        renderSectionTreePane(pane);
        pushPreviewToIframe();
      }
    });
  });

  pane.querySelectorAll("[data-open-sec]").forEach((row) => {
    row.addEventListener("click", () => {
      shState.activeSection = row.getAttribute("data-open-sec");
      renderCustomizerInspector();
    });
  });
}

function renderSectionDetailPane(pane, secId) {
  const t = shState.draftTheme;
  const s = shState.draftStore;

  let title = "Section Settings";
  let bodyHtml = "";

  if (secId === "announcement") {
    title = "📢 Announcement bar";
    bodyHtml = `
      <label class="sh-toggle-row">
        <span>Show Announcement Bar</span>
        <input type="checkbox" data-th-bool="showAnnouncementBar" ${t.showAnnouncementBar ? "checked" : ""} />
      </label>
      <div class="sh-field">
        <label>Announcement Messages (1 per line)</label>
        <textarea class="s-textarea" rows="4" id="sh-ann-lines">${esc(
          (t.announcementItems || []).join("\n")
        )}</textarea>
      </div>
      <div class="sh-field">
        <label>Bar Background Color</label>
        <div class="color-picker-row">
          <input type="color" data-th-str="announcementBg" value="${esc(t.announcementBg || "#12100b")}" />
          <input type="text" class="s-input" data-th-str="announcementBg" value="${esc(
            t.announcementBg || "#12100b"
          )}" style="flex:1;" />
        </div>
      </div>
      <div class="sh-field">
        <label>Bar Text Color</label>
        <div class="color-picker-row">
          <input type="color" data-th-str="announcementText" value="${esc(t.announcementText || "#f5df98")}" />
          <input type="text" class="s-input" data-th-str="announcementText" value="${esc(
            t.announcementText || "#f5df98"
          )}" style="flex:1;" />
        </div>
      </div>
    `;
  } else if (secId === "header") {
    title = "👑 Header & Royal Logo";
    bodyHtml = `
      <div class="sh-field">
        <label>Brand Wordmark (Gold Text)</label>
        <input type="text" class="s-input" data-th-str="brandTitleText" value="${esc(
          t.brandTitleText || "AZEEM FASHION"
        )}" />
      </div>
      <div class="sh-field">
        <label>Brand Tagline</label>
        <input type="text" class="s-input" data-st-str="tagline" value="${esc(
          s.tagline || "The Smart Choice"
        )}" />
      </div>
      <div class="sh-field">
        <label>Logo Crest Style</label>
        <select class="s-select" data-th-rerender="logoStyle">
          <option value="crown" ${t.logoStyle === "crown" ? "selected" : ""}>24K Gold Royal Crown Crest (No Letters)</option>
          <option value="diamond" ${t.logoStyle === "diamond" ? "selected" : ""}>Faceted Couture Diamond Crest</option>
          <option value="image" ${t.logoStyle === "image" ? "selected" : ""}>Custom Uploaded Logo Image</option>
          <option value="none" ${t.logoStyle === "none" ? "selected" : ""}>Wordmark Only (Hide Crest)</option>
        </select>
      </div>
      ${
        t.logoStyle === "image"
          ? `<div class="sh-field">
              <label>Custom Logo Image</label>
              <div style="display:flex;gap:8px;">
                <input type="text" class="s-input" data-th-str="customLogoUrl" value="${esc(
                  t.customLogoUrl || ""
                )}" placeholder="./images/my-logo.png" style="flex:1;" />
                <label class="s-btn-outline" style="cursor:pointer;">
                  📷 Upload
                  <input type="file" id="sh-upload-custom-logo" accept="image/*" style="display:none;" />
                </label>
              </div>
            </div>`
          : ""
      }
      <div class="sh-field">
        <label><span>Logo Crest Size</span> <strong id="lbl-logo-sz">${Number(t.logoSize || 34)}px</strong></label>
        <input type="range" min="24" max="56" value="${Number(
          t.logoSize || 34
        )}" data-th-num="logoSize" data-lbl="lbl-logo-sz" data-unit="px" style="accent-color:var(--s-gold);" />
      </div>
      <div class="sh-field">
        <label>Desktop Header Alignment</label>
        <select class="s-select" data-th-str="headerLayout">
          <option value="centered" ${t.headerLayout !== "left" ? "selected" : ""}>Centered Brand Logo (Luxury Default)</option>
          <option value="left" ${t.headerLayout === "left" ? "selected" : ""}>Left-Aligned Brand Logo</option>
        </select>
      </div>
      <label class="sh-toggle-row">
        <span>Sticky Header on Scroll</span>
        <input type="checkbox" data-th-bool="stickyHeader" ${t.stickyHeader !== false ? "checked" : ""} />
      </label>
      <label class="sh-toggle-row">
        <span>Show Saved Wishlist Heart Icon</span>
        <input type="checkbox" data-th-bool="showHeaderWishlist" ${t.showHeaderWishlist !== false ? "checked" : ""} />
      </label>
      <label class="sh-toggle-row">
        <span>Show Selected Suits Bag Icon</span>
        <input type="checkbox" data-th-bool="showHeaderBag" ${t.showHeaderBag !== false ? "checked" : ""} />
      </label>
    `;
  } else if (secId === "hero") {
    title = "🖼️ Hero Banner Slideshow";
    const slides = Array.isArray(t.heroBanners) ? t.heroBanners : [];
    const links = Array.isArray(t.heroBannerLinks) ? t.heroBannerLinks : [];
    bodyHtml = `
      <label class="sh-toggle-row">
        <span>Show Hero Slideshow</span>
        <input type="checkbox" data-th-bool="showHeroSection" ${t.showHeroSection !== false ? "checked" : ""} />
      </label>
      <label class="sh-toggle-row">
        <span>Auto-Rotate Slides</span>
        <input type="checkbox" data-th-bool="heroAutoplay" ${t.heroAutoplay !== false ? "checked" : ""} />
      </label>
      <div class="sh-field">
        <label><span>Change Slides Every</span> <strong id="lbl-hero-spd">${Number(t.heroSpeedSec || 3)}s</strong></label>
        <input type="range" min="2" max="8" step="0.5" value="${Number(
          t.heroSpeedSec || 3
        )}" data-th-num="heroSpeedSec" data-lbl="lbl-hero-spd" data-unit="s" style="accent-color:var(--s-gold);" />
      </div>
      <div class="sh-field">
        <label>Slideshow Height Ratio</label>
        <select class="s-select" data-th-str="heroHeightPreset">
          <option value="tall" ${t.heroHeightPreset === "tall" || !t.heroHeightPreset ? "selected" : ""}>Tall Editorial (Default)</option>
          <option value="cinema" ${t.heroHeightPreset === "cinema" ? "selected" : ""}>Cinema Extra-Tall</option>
          <option value="medium" ${t.heroHeightPreset === "medium" ? "selected" : ""}>Medium Standard</option>
          <option value="compact" ${t.heroHeightPreset === "compact" ? "selected" : ""}>Compact Slim</option>
        </select>
      </div>

      <div style="border-top:1px solid var(--s-border);padding-top:12px;margin-top:4px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <strong style="font-size:0.8rem;color:var(--s-gold-light);">Slides (${slides.length})</strong>
          <button type="button" class="s-btn-outline" style="padding:5px 10px;font-size:0.72rem;" id="sh-add-hero-slide">
            + Add Slide
          </button>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${slides
            .map((raw, idx) => {
              const src = typeof raw === "string" ? raw : raw?.image || "";
              const lnk = links[idx] || "#catalog";
              return `
                <div class="sh-block-card">
                  <div class="sh-block-thumb-row">
                    <img src="${esc(src)}" alt="Slide ${idx + 1}" />
                    <div style="flex:1;min-width:0;">
                      <div style="font-size:0.76rem;font-weight:700;margin-bottom:4px;">Slide ${idx + 1}</div>
                      <div style="display:flex;gap:5px;flex-wrap:wrap;">
                        <label class="s-btn-outline" style="padding:4px 8px;font-size:0.68rem;cursor:pointer;">
                          📷 Replace
                          <input type="file" accept="image/*" data-hero-upload="${idx}" style="display:none;" />
                        </label>
                        ${
                          slides.length > 1
                            ? `<button type="button" class="s-btn-outline" style="padding:4px 8px;font-size:0.68rem;color:var(--s-red);" data-hero-del="${idx}">🗑️</button>`
                            : ""
                        }
                      </div>
                    </div>
                  </div>
                  <input type="text" class="s-input" style="font-size:0.74rem;padding:6px 8px;" value="${esc(
                    src
                  )}" data-hero-src="${idx}" placeholder="Image URL" />
                  <input type="text" class="s-input" style="font-size:0.74rem;padding:6px 8px;" value="${esc(
                    lnk
                  )}" data-hero-lnk="${idx}" placeholder="Click Link (e.g. #catalog or ./collection.html?id=lawn-2pcs)" />
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `;
  } else if (secId === "collections") {
    title = "🎠 Collections Carousel";
    bodyHtml = `
      <label class="sh-toggle-row">
        <span>Show Collections Carousel</span>
        <input type="checkbox" data-th-bool="showCollectionsSection" ${
          t.showCollectionsSection !== false ? "checked" : ""
        } />
      </label>
      <div class="sh-field">
        <label>Small Eyebrow Label</label>
        <input type="text" class="s-input" data-th-str="collectionsEyebrow" value="${esc(
          t.collectionsEyebrow ?? "The Smart Choice"
        )}" />
      </div>
      <div class="sh-field">
        <label>Section Heading (&lt;span class="gold-text"&gt; allowed)</label>
        <input type="text" class="s-input" data-th-str="collectionsHeading" value="${esc(
          t.collectionsHeading || 'Our <span class="gold-text">Collections</span>'
        )}" />
      </div>
      <label class="sh-toggle-row">
        <span>Auto-Swipe Carousel</span>
        <input type="checkbox" data-th-bool="collectionsAutoplay" ${
          t.collectionsAutoplay !== false ? "checked" : ""
        } />
      </label>
      <div class="sh-field">
        <label><span>Auto-Swipe Speed</span> <strong id="lbl-col-spd">${Number(
          t.collectionsSpeedSec || 2.8
        )}s</strong></label>
        <input type="range" min="1.2" max="6" step="0.2" value="${Number(
          t.collectionsSpeedSec || 2.8
        )}" data-th-num="collectionsSpeedSec" data-lbl="lbl-col-spd" data-unit="s" style="accent-color:var(--s-gold);" />
      </div>
    `;
  } else if (secId === "catalog") {
    title = "👗 Category Product Sections";
    bodyHtml = `
      <label class="sh-toggle-row">
        <span>Show All Category Sections</span>
        <input type="checkbox" data-th-bool="showCatalogSection" ${
          t.showCatalogSection !== false ? "checked" : ""
        } />
      </label>
      <div class="sh-field">
        <label>Paired Products Per Section (Before Big Single)</label>
        <select class="s-select" data-th-num="sectionProductsCount">
          <option value="2" ${Number(t.sectionProductsCount) === 2 ? "selected" : ""}>2 Products (1 row of 2)</option>
          <option value="4" ${Number(t.sectionProductsCount) === 4 ? "selected" : ""}>4 Products (2 rows of 2)</option>
          <option value="6" ${Number(t.sectionProductsCount || 6) === 6 ? "selected" : ""}>6 Products (3 rows of 2 — Default)</option>
          <option value="8" ${Number(t.sectionProductsCount) === 8 ? "selected" : ""}>8 Products (4 rows of 2)</option>
        </select>
      </div>
      <label class="sh-toggle-row">
        <span>+1 Big Full-Width Spotlight Product Below</span>
        <input type="checkbox" data-th-bool="sectionShowSpotlight" ${
          t.sectionShowSpotlight !== false ? "checked" : ""
        } />
      </label>
      <label class="sh-toggle-row">
        <span>Show Compact "View All" Button</span>
        <input type="checkbox" data-th-bool="sectionShowViewAll" ${
          t.sectionShowViewAll !== false ? "checked" : ""
        } />
      </label>
      <div class="sh-field">
        <label>"View All" Button Text</label>
        <input type="text" class="s-input" data-th-str="sectionViewAllLabel" value="${esc(
          t.sectionViewAllLabel || "View All"
        )}" />
      </div>
      <label class="sh-toggle-row">
        <span>Show Compare-at Strikethrough Price</span>
        <input type="checkbox" data-th-bool="showComparePrice" ${
          t.showComparePrice !== false ? "checked" : ""
        } />
      </label>
      <div class="sh-field">
        <label>Product Card Image Aspect Ratio</label>
        <select class="s-select" data-th-str="cardImageRatio">
          <option value="3 / 3.9" ${(t.cardImageRatio || "3 / 3.9") === "3 / 3.9" ? "selected" : ""}>Portrait 3:4 (Default Couture)</option>
          <option value="4 / 5" ${t.cardImageRatio === "4 / 5" ? "selected" : ""}>Classic 4:5</option>
          <option value="2 / 3" ${t.cardImageRatio === "2 / 3" ? "selected" : ""}>Tall Full-Length 2:3</option>
          <option value="1 / 1" ${t.cardImageRatio === "1 / 1" ? "selected" : ""}>Square 1:1</option>
        </select>
      </div>
    `;
  } else if (secId === "reviews") {
    title = "⭐ Customer Reviews Carousel";
    const revs = Array.isArray(s.reviews) ? s.reviews : [];
    bodyHtml = `
      <label class="sh-toggle-row">
        <span>Show Customer Reviews</span>
        <input type="checkbox" data-th-bool="showReviewsSection" ${
          t.showReviewsSection !== false ? "checked" : ""
        } />
      </label>
      <div class="sh-field">
        <label>Eyebrow Label</label>
        <input type="text" class="s-input" data-th-str="reviewsEyebrow" value="${esc(
          t.reviewsEyebrow ?? "4.6 ★ Google Maps Rated"
        )}" />
      </div>
      <div class="sh-field">
        <label>Section Heading</label>
        <input type="text" class="s-input" data-th-str="reviewsHeading" value="${esc(
          t.reviewsHeading || 'Happy <span class="gold-text">Shoppers</span>'
        )}" />
      </div>
      <label class="sh-toggle-row">
        <span>Auto-Swipe Reviews</span>
        <input type="checkbox" data-th-bool="reviewsAutoplay" ${
          t.reviewsAutoplay !== false ? "checked" : ""
        } />
      </label>
      <div class="sh-field">
        <label><span>Auto-Swipe Interval</span> <strong id="lbl-rev-spd">${Number(
          t.reviewsSpeedSec || 1
        )}s</strong></label>
        <input type="range" min="1" max="5" step="0.5" value="${Number(
          t.reviewsSpeedSec || 1
        )}" data-th-num="reviewsSpeedSec" data-lbl="lbl-rev-spd" data-unit="s" style="accent-color:var(--s-gold);" />
      </div>

      <div style="border-top:1px solid var(--s-border);padding-top:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <strong style="font-size:0.8rem;color:var(--s-gold-light);">Review Blocks (${revs.length})</strong>
          <button type="button" class="s-btn-outline" style="padding:5px 10px;font-size:0.72rem;" id="sh-add-review">
            + Add Review
          </button>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${revs
            .map(
              (r, idx) => `
              <div class="sh-block-card">
                <div style="display:flex;justify-content:space-between;gap:6px;">
                  <input type="text" class="s-input" style="padding:6px 8px;font-size:0.75rem;flex:1;" value="${esc(
                    r.author
                  )}" data-rev-author="${idx}" placeholder="Customer Name" />
                  <button type="button" class="s-btn-outline" style="padding:4px 8px;font-size:0.7rem;color:var(--s-red);" data-rev-del="${idx}">🗑️</button>
                </div>
                <textarea class="s-textarea" rows="2" style="padding:6px 8px;font-size:0.75rem;" data-rev-text="${idx}" placeholder="Review quote">${esc(
                r.text
              )}</textarea>
              </div>
            `
            )
            .join("")}
        </div>
      </div>
    `;
  } else if (secId === "boutique") {
    title = "📍 Visit Boutique & Google Map";
    const photos = (s.storePhotos || []).filter(
      (ph) =>
        ph &&
        ph.src &&
        !ph.src.includes("storefront-main.jpg") &&
        !ph.src.includes("gmap-lawnmaxi-crimson.jpg")
    );
    s.storePhotos = photos;
    bodyHtml = `
      <label class="sh-toggle-row">
        <span>Show Boutique Section</span>
        <input type="checkbox" data-th-bool="showBoutiqueSection" ${
          t.showBoutiqueSection !== false ? "checked" : ""
        } />
      </label>
      <div class="sh-field">
        <label>Eyebrow Label</label>
        <input type="text" class="s-input" data-th-str="boutiqueEyebrow" value="${esc(
          t.boutiqueEyebrow ?? "Flagship Boutique"
        )}" />
      </div>
      <div class="sh-field">
        <label>Section Heading</label>
        <input type="text" class="s-input" data-th-str="boutiqueHeading" value="${esc(
          t.boutiqueHeading || 'Visit <span class="gold-text">Azeem Fashion</span>'
        )}" />
      </div>
      <label class="sh-toggle-row">
        <span>Show Boutique Salon Photos</span>
        <input type="checkbox" data-th-bool="showBoutiqueGallery" ${
          t.showBoutiqueGallery !== false ? "checked" : ""
        } />
      </label>
      <label class="sh-toggle-row">
        <span>Show Compact Google Map</span>
        <input type="checkbox" data-th-bool="showGoogleMap" ${
          t.showGoogleMap !== false ? "checked" : ""
        } />
      </label>
      <div class="sh-field">
        <label>Boutique Location Heading</label>
        <input type="text" class="s-input" data-st-str="addressShort" value="${esc(
          s.addressShort || "Basera Shopping Mall, Chowrangi Street, Block 17, Gulistan-e-Johar, Karachi"
        )}" />
      </div>

      <div style="border-top:1px solid var(--s-border);padding-top:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <strong style="font-size:0.8rem;color:var(--s-gold-light);">Salon Photos (${photos.length})</strong>
          <button type="button" class="s-btn-outline" style="padding:5px 10px;font-size:0.72rem;" id="sh-add-boutique-photo">
            + Add Photo
          </button>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${photos
            .map(
              (ph, idx) => `
              <div class="sh-block-card">
                <div class="sh-block-thumb-row">
                  <img src="${esc(ph.src)}" alt="${esc(ph.title)}" />
                  <div style="flex:1;">
                    <label class="s-btn-outline" style="padding:4px 8px;font-size:0.68rem;cursor:pointer;">
                      📷 Replace
                      <input type="file" accept="image/*" data-bph-upload="${idx}" style="display:none;" />
                    </label>
                    <button type="button" class="s-btn-outline" style="padding:4px 8px;font-size:0.68rem;color:var(--s-red);" data-bph-del="${idx}">🗑️</button>
                  </div>
                </div>
                <input type="text" class="s-input" style="font-size:0.74rem;padding:6px 8px;" value="${esc(
                  ph.title
                )}" data-bph-title="${idx}" placeholder="Photo Title" />
                <input type="text" class="s-input" style="font-size:0.74rem;padding:6px 8px;" value="${esc(
                  ph.caption
                )}" data-bph-cap="${idx}" placeholder="Caption" />
              </div>
            `
            )
            .join("")}
        </div>
      </div>
    `;
  } else if (secId === "footer") {
    title = "🏛️ Footer & Copyright";
    bodyHtml = `
      <div class="sh-field">
        <label>Copyright Line</label>
        <input type="text" class="s-input" data-th-str="footerCopyright" value="${esc(
          t.footerCopyright || "© 2026 Azeem Fashion — The Smart Choice."
        )}" />
      </div>
      <label class="sh-toggle-row">
        <span>Show Seller Dashboard Link in Footer</span>
        <input type="checkbox" data-th-bool="showSellerFooterLink" ${
          t.showSellerFooterLink !== false ? "checked" : ""
        } />
      </label>
      <div class="sh-field">
        <label>Instagram Profile URL</label>
        <input type="url" class="s-input" data-th-str="socialInstagram" value="${esc(
          t.socialInstagram || ""
        )}" placeholder="https://instagram.com/..." />
      </div>
      <div class="sh-field">
        <label>Facebook Page URL</label>
        <input type="url" class="s-input" data-th-str="socialFacebook" value="${esc(
          t.socialFacebook || ""
        )}" placeholder="https://facebook.com/..." />
      </div>
      <div class="sh-field">
        <label>TikTok URL</label>
        <input type="url" class="s-input" data-th-str="socialTiktok" value="${esc(
          t.socialTiktok || ""
        )}" placeholder="https://tiktok.com/@..." />
      </div>
    `;
  } else if (secId === "whatsapp") {
    title = "💬 Floating WhatsApp Button";
    bodyHtml = `
      <label class="sh-toggle-row">
        <span>Show Floating WhatsApp Concierge</span>
        <input type="checkbox" data-th-bool="showFloatingWhatsApp" ${
          t.showFloatingWhatsApp !== false ? "checked" : ""
        } />
      </label>
      <div class="sh-field">
        <label>Button Corner Position</label>
        <select class="s-select" data-th-str="floatingWaPosition">
          <option value="right" ${t.floatingWaPosition !== "left" ? "selected" : ""}>Bottom Right (Default)</option>
          <option value="left" ${t.floatingWaPosition === "left" ? "selected" : ""}>Bottom Left</option>
        </select>
      </div>
      <div class="sh-field">
        <label>WhatsApp Order Receiver Number (92...)</label>
        <input type="text" class="s-input" data-st-str="whatsappNumber" value="${esc(
          s.whatsappNumber || "923312206617"
        )}" />
      </div>
    `;
  }

  pane.innerHTML = `
    <div class="sh-pane-header">
      <button type="button" class="sh-back-tree-btn" id="sh-back-to-sections">← All sections</button>
      <span style="font-size:0.75rem;color:var(--s-muted);">${esc(title)}</span>
    </div>
    <div class="sh-inspector-body">
      <h4 style="font-family:var(--s-font-serif);font-size:1.25rem;color:var(--s-gold-light);margin-bottom:2px;">
        ${esc(title)}
      </h4>
      ${bodyHtml}
    </div>
  `;

  pane.querySelector("#sh-back-to-sections")?.addEventListener("click", () => {
    shState.activeSection = null;
    renderCustomizerInspector();
  });

  bindDraftInputs(pane);

  // Special handlers inside section inspectors
  pane.querySelector("#sh-ann-lines")?.addEventListener("input", (e) => {
    t.announcementItems = e.target.value
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
    recordDraftSnapshot();
    pushPreviewToIframe();
  });

  pane.querySelector("#sh-upload-custom-logo")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    showToast("Uploading custom logo...");
    const url = await uploadProductImage(file);
    t.customLogoUrl = url;
    recordDraftSnapshot();
    renderSectionDetailPane(pane, secId);
    pushPreviewToIframe();
  });

  // Hero slides actions
  pane.querySelector("#sh-add-hero-slide")?.addEventListener("click", () => {
    t.heroBanners.push("./images/hero-banner-1.jpg");
    t.heroBannerLinks.push("#catalog");
    recordDraftSnapshot();
    renderSectionDetailPane(pane, secId);
    pushPreviewToIframe();
  });
  pane.querySelectorAll("[data-hero-del]").forEach((b) => {
    b.addEventListener("click", () => {
      const i = Number(b.getAttribute("data-hero-del"));
      t.heroBanners.splice(i, 1);
      t.heroBannerLinks.splice(i, 1);
      recordDraftSnapshot();
      renderSectionDetailPane(pane, secId);
      pushPreviewToIframe();
    });
  });
  pane.querySelectorAll("[data-hero-src]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const i = Number(inp.getAttribute("data-hero-src"));
      t.heroBanners[i] = inp.value.trim();
      recordDraftSnapshot();
      pushPreviewToIframe();
    });
  });
  pane.querySelectorAll("[data-hero-lnk]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const i = Number(inp.getAttribute("data-hero-lnk"));
      t.heroBannerLinks[i] = inp.value.trim();
      recordDraftSnapshot();
      pushPreviewToIframe();
    });
  });
  pane.querySelectorAll("[data-hero-upload]").forEach((inp) => {
    inp.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const i = Number(inp.getAttribute("data-hero-upload"));
      showToast(`Uploading Slide ${i + 1}...`);
      const url = await uploadProductImage(file);
      t.heroBanners[i] = url;
      recordDraftSnapshot();
      renderSectionDetailPane(pane, secId);
      pushPreviewToIframe();
    });
  });

  // Review blocks actions
  pane.querySelector("#sh-add-review")?.addEventListener("click", () => {
    s.reviews.unshift({
      author: "Verified Shopper",
      rating: 5,
      date: "Karachi Buyer",
      text: "Zabardast fabric aur stitching, bilkul luxury boutique collection!",
    });
    recordDraftSnapshot();
    renderSectionDetailPane(pane, secId);
    pushPreviewToIframe();
  });
  pane.querySelectorAll("[data-rev-del]").forEach((b) => {
    b.addEventListener("click", () => {
      s.reviews.splice(Number(b.getAttribute("data-rev-del")), 1);
      recordDraftSnapshot();
      renderSectionDetailPane(pane, secId);
      pushPreviewToIframe();
    });
  });
  pane.querySelectorAll("[data-rev-author]").forEach((inp) => {
    inp.addEventListener("input", () => {
      s.reviews[Number(inp.getAttribute("data-rev-author"))].author = inp.value;
      recordDraftSnapshot();
      pushPreviewToIframe();
    });
  });
  pane.querySelectorAll("[data-rev-text]").forEach((inp) => {
    inp.addEventListener("input", () => {
      s.reviews[Number(inp.getAttribute("data-rev-text"))].text = inp.value;
      recordDraftSnapshot();
      pushPreviewToIframe();
    });
  });

  // Boutique gallery photo blocks
  pane.querySelector("#sh-add-boutique-photo")?.addEventListener("click", () => {
    s.storePhotos.push({
      src: "./images/premium-boutique-racks.jpg",
      title: "Azeem Fashion Salon Showcase",
      caption: "Basera Shopping Mall, Chowrangi Street, Block 17, Gulistan-e-Johar, Karachi",
    });
    recordDraftSnapshot();
    renderSectionDetailPane(pane, secId);
    pushPreviewToIframe();
  });
  pane.querySelectorAll("[data-bph-del]").forEach((b) => {
    b.addEventListener("click", () => {
      s.storePhotos.splice(Number(b.getAttribute("data-bph-del")), 1);
      recordDraftSnapshot();
      renderSectionDetailPane(pane, secId);
      pushPreviewToIframe();
    });
  });
  pane.querySelectorAll("[data-bph-title]").forEach((inp) => {
    inp.addEventListener("input", () => {
      s.storePhotos[Number(inp.getAttribute("data-bph-title"))].title = inp.value;
      recordDraftSnapshot();
      pushPreviewToIframe();
    });
  });
  pane.querySelectorAll("[data-bph-cap]").forEach((inp) => {
    inp.addEventListener("input", () => {
      s.storePhotos[Number(inp.getAttribute("data-bph-cap"))].caption = inp.value;
      recordDraftSnapshot();
      pushPreviewToIframe();
    });
  });
  pane.querySelectorAll("[data-bph-upload]").forEach((inp) => {
    inp.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const i = Number(inp.getAttribute("data-bph-upload"));
      showToast("Uploading boutique photo...");
      const url = await uploadProductImage(file);
      s.storePhotos[i].src = url;
      recordDraftSnapshot();
      renderSectionDetailPane(pane, secId);
      pushPreviewToIframe();
    });
  });
}

function renderGlobalSettingsPane(pane) {
  const t = shState.draftTheme;
  const s = shState.draftStore;
  const openAcc = shState.openAccordion || "colors";

  const colorField = (label, key) => `
    <div class="sh-field">
      <label>${label}</label>
      <div class="color-picker-row">
        <input type="color" data-th-color="${key}" value="${esc(t[key] || "#000000")}" />
        <input type="text" class="s-input" data-th-color-txt="${key}" value="${esc(
    t[key] || "#000000"
  )}" style="flex:1;padding:7px 9px;font-size:0.78rem;" />
      </div>
    </div>
  `;

  const acc = (id, title, inner) => `
    <div class="sh-setting-group">
      <button type="button" class="sh-acc-header" data-sh-acc="${id}">
        <span>${title}</span>
        <span style="color:var(--s-gold-champagne);">${openAcc === id ? "▾" : "▸"}</span>
      </button>
      ${openAcc === id ? `<div class="sh-acc-body">${inner}</div>` : ""}
    </div>
  `;

  pane.innerHTML = `
    <div class="sh-pane-header">
      <h3>⚙️ Theme settings</h3>
      <span style="font-size:0.7rem;color:var(--s-muted);">Global styles</span>
    </div>

    <div class="sh-inspector-body">
      ${acc(
        "colors",
        "🎨 Colors & Color Schemes",
        `
          <div class="sh-field">
            <label>1-Click Color Scheme Preset</label>
            <div style="display:grid;grid-template-columns:1fr;gap:6px;">
              ${Object.values(THEME_PRESETS)
                .map(
                  (p) => `
                  <button
                    type="button"
                    class="s-btn-outline"
                    style="justify-content:space-between;padding:8px 10px;${
                      t.presetId === p.id ? "border-color:var(--s-gold);background:rgba(212,175,55,0.14);" : ""
                    }"
                    data-sh-scheme="${esc(p.id)}"
                  >
                    <span style="font-size:0.76rem;">${esc(p.name)}</span>
                    <span style="display:inline-flex;gap:4px;">
                      <i style="width:12px;height:12px;border-radius:50%;background:${p.bgObsidian};border:1px solid #fff3;"></i>
                      <i style="width:12px;height:12px;border-radius:50%;background:${p.goldPrimary};"></i>
                      <i style="width:12px;height:12px;border-radius:50%;background:${p.goldLight};"></i>
                    </span>
                  </button>
                `
                )
                .join("")}
            </div>
          </div>
          ${colorField("Primary Gold / Accent", "goldPrimary")}
          ${colorField("Highlight Gold Shimmer", "goldLight")}
          ${colorField("Deep Metallic Gold", "goldDeep")}
          ${colorField("Page Background", "bgObsidian")}
          ${colorField("Secondary Section Surface", "bgCharcoal")}
          ${colorField("Product Card Surface", "bgCard")}
          ${colorField("Primary Heading Text", "textIvory")}
          ${colorField("Muted Subtitle Text", "textMuted")}
        `
      )}

      ${acc(
        "typography",
        "🔤 Typography & Fonts",
        `
          <div class="sh-field">
            <label>Heading Font</label>
            <select class="s-select" data-th-str="headingFont">
              <option value="'Cormorant Garamond', Georgia, serif" ${
                t.headingFont?.includes("Cormorant") ? "selected" : ""
              }>Cormorant Garamond (Couture Serif)</option>
              <option value="'Playfair Display', Georgia, serif" ${
                t.headingFont?.includes("Playfair") ? "selected" : ""
              }>Playfair Display (Vogue Editorial)</option>
              <option value="'Cinzel', Georgia, serif" ${
                t.headingFont?.includes("Cinzel") ? "selected" : ""
              }>Cinzel (Regal Roman Luxury)</option>
              <option value="'Libre Baskerville', Georgia, serif" ${
                t.headingFont?.includes("Baskerville") ? "selected" : ""
              }>Libre Baskerville (Classic Heritage)</option>
              <option value="'Plus Jakarta Sans', sans-serif" ${
                t.headingFont?.includes("Jakarta") ? "selected" : ""
              }>Plus Jakarta Sans (Modern Minimal)</option>
            </select>
          </div>
          <div class="sh-field">
            <label>Body Font</label>
            <select class="s-select" data-th-str="bodyFont">
              <option value="'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif" ${
                (t.bodyFont || "").includes("Jakarta") ? "selected" : ""
              }>Plus Jakarta Sans (Clean Default)</option>
              <option value="'Inter', sans-serif" ${
                (t.bodyFont || "").includes("Inter") ? "selected" : ""
              }>Inter (Crisp UI)</option>
              <option value="'DM Sans', sans-serif" ${
                (t.bodyFont || "").includes("DM Sans") ? "selected" : ""
              }>DM Sans (Soft Geometric)</option>
              <option value="'Montserrat', sans-serif" ${
                (t.bodyFont || "").includes("Montserrat") ? "selected" : ""
              }>Montserrat (Boutique Sans)</option>
            </select>
          </div>
          <div class="sh-field">
            <label><span>Heading Font Scale</span> <strong id="lbl-h-scale">${Number(
              t.headingScale || 100
            )}%</strong></label>
            <input type="range" min="85" max="125" value="${Number(
              t.headingScale || 100
            )}" data-th-num="headingScale" data-lbl="lbl-h-scale" data-unit="%" style="accent-color:var(--s-gold);" />
          </div>
          <div class="sh-field">
            <label><span>Body Font Scale</span> <strong id="lbl-b-scale">${Number(
              t.bodyScale || 100
            )}%</strong></label>
            <input type="range" min="90" max="115" value="${Number(
              t.bodyScale || 100
            )}" data-th-num="bodyScale" data-lbl="lbl-b-scale" data-unit="%" style="accent-color:var(--s-gold);" />
          </div>
        `
      )}

      ${acc(
        "layout",
        "📐 Layout, Cards & Buttons",
        `
          <div class="sh-field">
            <label><span>Page Max Width</span> <strong id="lbl-c-width">${Number(
              t.containerWidth || 1280
            )}px</strong></label>
            <input type="range" min="1120" max="1440" step="20" value="${Number(
              t.containerWidth || 1280
            )}" data-th-num="containerWidth" data-lbl="lbl-c-width" data-unit="px" style="accent-color:var(--s-gold);" />
          </div>
          <div class="sh-field">
            <label><span>Card Corner Radius</span> <strong id="lbl-c-rad">${Number(
              t.cardRadius ?? 14
            )}px</strong></label>
            <input type="range" min="0" max="26" value="${Number(
              t.cardRadius ?? 14
            )}" data-th-num="cardRadius" data-lbl="lbl-c-rad" data-unit="px" style="accent-color:var(--s-gold);" />
          </div>
          <div class="sh-field">
            <label>Card Gold Border Intensity</label>
            <select class="s-select" data-th-str="cardBorderStyle">
              <option value="subtle" ${(t.cardBorderStyle || "subtle") === "subtle" ? "selected" : ""}>Subtle Hairline (Default)</option>
              <option value="medium" ${t.cardBorderStyle === "medium" ? "selected" : ""}>Medium Gold Frame</option>
              <option value="strong" ${t.cardBorderStyle === "strong" ? "selected" : ""}>Bold Royal Gold Glow</option>
            </select>
          </div>
          <div class="sh-field">
            <label>Button Corner Style</label>
            <select class="s-select" data-th-str="buttonStyle">
              <option value="rounded" ${(t.buttonStyle || "rounded") === "rounded" ? "selected" : ""}>Rounded Couture (Default)</option>
              <option value="pill" ${t.buttonStyle === "pill" ? "selected" : ""}>Full Pill Capsule</option>
              <option value="sharp" ${t.buttonStyle === "sharp" ? "selected" : ""}>Sharp Square Couture</option>
            </select>
          </div>
        `
      )}

      ${acc(
        "checkout",
        "🛍️ Product Page & WhatsApp",
        `
          <div class="sh-field">
            <label>Product Page "Buy Now" Button Label</label>
            <input type="text" class="s-input" data-th-str="buyNowLabel" value="${esc(
              t.buyNowLabel || "Buy Now"
            )}" />
          </div>
          <div class="sh-field">
            <label>WhatsApp Order Number (With 92)</label>
            <input type="text" class="s-input" data-st-str="whatsappNumber" value="${esc(
              s.whatsappNumber || "923312206617"
            )}" />
          </div>
          <div class="sh-field">
            <label>Display Phone Number</label>
            <input type="text" class="s-input" data-st-str="phoneDisplay" value="${esc(
              s.phoneDisplay || "+92 331 2206617"
            )}" />
          </div>
          <div class="sh-field">
            <label>Karachi Delivery Charge (PKR)</label>
            <input type="number" class="s-input" data-st-num="deliveryKarachi" value="${Number(
              s.deliveryKarachi ?? 250
            )}" />
          </div>
          <div class="sh-field">
            <label>Nationwide Delivery Charge (PKR)</label>
            <input type="number" class="s-input" data-st-num="deliveryNationwide" value="${Number(
              s.deliveryNationwide ?? 350
            )}" />
          </div>
          <div class="sh-field">
            <label>Free Delivery Minimum (PKR, 0 = Off)</label>
            <input type="number" class="s-input" data-st-num="freeDeliveryThreshold" value="${Number(
              s.freeDeliveryThreshold ?? 8000
            )}" />
          </div>
        `
      )}

      ${acc(
        "seo",
        "🔍 Store Metadata & SEO",
        `
          <div class="sh-field">
            <label>Homepage Browser Title</label>
            <input type="text" class="s-input" data-th-str="seoTitle" value="${esc(
              t.seoTitle || "Azeem Fashion | Women's Clothing Boutique in Karachi"
            )}" />
          </div>
          <div class="sh-field">
            <label>Meta Description</label>
            <textarea class="s-textarea" rows="3" data-th-str="seoDescription">${esc(
              t.seoDescription || ""
            )}</textarea>
          </div>
        `
      )}

      ${acc(
        "css",
        "💻 Custom CSS",
        `
          <div class="sh-field">
            <label>Add Custom CSS (Applies to entire store live)</label>
            <textarea
              class="s-textarea"
              rows="6"
              style="font-family:monospace;font-size:0.76rem;"
              placeholder="/* Example: .cat-showcase-title { letter-spacing: 0.12em; } */"
              data-th-str="customCss"
            >${esc(t.customCss || "")}</textarea>
          </div>
        `
      )}
    </div>
  `;

  pane.querySelectorAll("[data-sh-acc]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-sh-acc");
      shState.openAccordion = shState.openAccordion === id ? "" : id;
      renderGlobalSettingsPane(pane);
    });
  });

  pane.querySelectorAll("[data-sh-scheme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = THEME_PRESETS[btn.getAttribute("data-sh-scheme")];
      if (!p) return;
      Object.assign(t, {
        presetId: p.id,
        bgObsidian: p.bgObsidian,
        bgCharcoal: p.bgCharcoal,
        bgCard: p.bgCard,
        goldPrimary: p.goldPrimary,
        goldLight: p.goldLight,
        goldChampagne: p.goldChampagne,
        goldDeep: p.goldDeep,
        textIvory: p.textIvory,
        textCream: p.textCream,
        textMuted: p.textMuted,
      });
      recordDraftSnapshot();
      renderGlobalSettingsPane(pane);
      pushPreviewToIframe();
    });
  });

  pane.querySelectorAll("[data-th-color]").forEach((cInp) => {
    const key = cInp.getAttribute("data-th-color");
    const tInp = pane.querySelector(`[data-th-color-txt="${key}"]`);
    cInp.addEventListener("input", () => {
      t[key] = cInp.value;
      if (tInp) tInp.value = cInp.value;
      recordDraftSnapshot();
      pushPreviewToIframe();
    });
    tInp?.addEventListener("input", () => {
      const v = tInp.value.trim();
      if (/^#[0-9a-fA-F]{6}$/.test(v)) {
        t[key] = v;
        cInp.value = v;
        recordDraftSnapshot();
        pushPreviewToIframe();
      }
    });
  });

  bindDraftInputs(pane);
}

function bindDraftInputs(container) {
  const t = shState.draftTheme;
  const s = shState.draftStore;

  container.querySelectorAll("[data-th-str]").forEach((el) => {
    const key = el.getAttribute("data-th-str");
    const evt = el.tagName === "SELECT" ? "change" : "input";
    el.addEventListener(evt, () => {
      t[key] = el.value;
      recordDraftSnapshot();
      pushPreviewToIframe();
    });
  });

  container.querySelectorAll("[data-th-rerender]").forEach((el) => {
    const key = el.getAttribute("data-th-rerender");
    el.addEventListener("change", () => {
      t[key] = el.value;
      recordDraftSnapshot();
      renderCustomizerInspector();
      pushPreviewToIframe();
    });
  });

  container.querySelectorAll("[data-th-num]").forEach((el) => {
    const key = el.getAttribute("data-th-num");
    const lblId = el.getAttribute("data-lbl");
    const unit = el.getAttribute("data-unit") || "";
    const evt = el.tagName === "SELECT" ? "change" : "input";
    el.addEventListener(evt, () => {
      t[key] = Number(el.value);
      if (lblId) {
        const lbl = container.querySelector(`#${lblId}`);
        if (lbl) lbl.textContent = `${el.value}${unit}`;
      }
      recordDraftSnapshot();
      pushPreviewToIframe();
    });
  });

  container.querySelectorAll("[data-th-bool]").forEach((el) => {
    const key = el.getAttribute("data-th-bool");
    el.addEventListener("change", () => {
      t[key] = el.checked;
      recordDraftSnapshot();
      pushPreviewToIframe();
    });
  });

  container.querySelectorAll("[data-st-str]").forEach((el) => {
    const key = el.getAttribute("data-st-str");
    el.addEventListener("input", () => {
      s[key] = key === "whatsappNumber" ? el.value.replace(/\D/g, "") : el.value;
      recordDraftSnapshot();
      pushPreviewToIframe();
    });
  });

  container.querySelectorAll("[data-st-num]").forEach((el) => {
    const key = el.getAttribute("data-st-num");
    el.addEventListener("input", () => {
      s[key] = Number(el.value || 0);
      recordDraftSnapshot();
      pushPreviewToIframe();
    });
  });
}



// ==========================================================================
// TAB 5E: ONLINE STORE -> BOUTIQUE INFO, REVIEWS & GOOGLE SEO PAGES
// ==========================================================================
function renderPagesTab(root) {
  const s = storeState.storeInfo || {};
  const t = { ...DEFAULT_THEME, ...(storeState.theme || {}) };
  const photos = (s.storePhotos || []).filter(
    (ph) =>
      ph?.src &&
      !ph.src.includes("storefront-main.jpg") &&
      !ph.src.includes("gmap-lawnmaxi-crimson.jpg")
  );
  const reviews = s.reviews || [];

  root.innerHTML = `
    <div class="dash-two-col">
      <!-- Boutique Storefront Details & SEO -->
      <div class="s-panel">
        <h3 class="s-panel-title" style="margin-bottom:12px;">Boutique Identity, Location &amp; Google SEO</h3>
        <div class="form-grid-2">
          <div class="s-field">
            <label>Store Name</label>
            <input type="text" id="pg-name" class="s-input" value="${esc(s.name || "Azeem Fashion")}" />
          </div>
          <div class="s-field">
            <label>Tagline</label>
            <input type="text" id="pg-tag" class="s-input" value="${esc(s.tagline || "The Smart Choice")}" />
          </div>
        </div>

        <div class="s-field">
          <label>Boutique Full Address</label>
          <input type="text" id="pg-addr" class="s-input" value="${esc(s.addressFull || "")}" />
        </div>

        <div class="form-grid-2">
          <div class="s-field">
            <label>Store Timings</label>
            <input type="text" id="pg-hours" class="s-input" value="${esc(s.hours || "")}" />
          </div>
          <div class="s-field">
            <label>Google Maps Link</label>
            <input type="text" id="pg-map" class="s-input" value="${esc(s.mapShareUrl || "")}" />
          </div>
        </div>

        <hr style="border:none;border-top:1px solid var(--s-border);margin:14px 0;" />

        <div class="s-field">
          <label>Google Search Title (SEO)</label>
          <input type="text" id="pg-seo-title" class="s-input" value="${esc(t.seoTitle || "")}" />
        </div>
        <div class="s-field">
          <label>Google Meta Description (SEO)</label>
          <textarea id="pg-seo-desc" class="s-textarea" rows="2">${esc(t.seoDescription || "")}</textarea>
        </div>

        <div style="display:flex;gap:8px;margin-top:10px;">
          <button type="button" class="s-btn-gold" id="pg-save-btn">Save Boutique &amp; SEO Info</button>
          <button type="button" class="s-btn-outline" id="pg-open-cust">🎨 Visual Section Editor</button>
        </div>
      </div>

      <!-- Boutique Interior Photos & Customer Reviews Quick View -->
      <div>
        <div class="s-panel">
          <div class="s-panel-header">
            <h3 class="s-panel-title">Flagship Salon Photos (${photos.length})</h3>
            <label class="s-btn-outline" style="cursor:pointer;">
              + Upload Photo
              <input type="file" id="pg-add-photo" accept="image/*" style="display:none;" />
            </label>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;">
            ${photos
              .map(
                (ph, idx) => `
                <div style="border:1px solid var(--s-border);border-radius:9px;overflow:hidden;background:var(--s-surface-2);">
                  <img src="${esc(ph.src)}" alt="" style="width:100%;height:96px;object-fit:cover;" />
                  <div style="padding:6px 8px;display:flex;justify-content:space-between;align-items:center;font-size:0.72rem;">
                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(ph.caption || "Salon")}</span>
                    <button type="button" style="border:none;background:none;color:var(--s-red);cursor:pointer;" data-rm-bphoto="${idx}">✕</button>
                  </div>
                </div>
              `
              )
              .join("")}
          </div>
        </div>

        <div class="s-panel">
          <div class="s-panel-header">
            <h3 class="s-panel-title">Customer Reviews (${reviews.length})</h3>
            <button type="button" class="s-btn-outline" id="pg-edit-revs-cust">Edit in Customizer</button>
          </div>
          <div style="max-height:200px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;">
            ${reviews
              .map(
                (r) => `
                <div style="padding:9px 11px;border-radius:8px;background:var(--s-surface-2);border:1px solid var(--s-border);font-size:0.78rem;">
                  <div style="display:flex;justify-content:space-between;">
                    <strong>${esc(r.author)}</strong>
                    <span style="color:#b98900;">${"★".repeat(Number(r.stars || 5))}</span>
                  </div>
                  <div style="color:var(--s-muted);margin-top:3px;">"${esc(r.text)}"</div>
                </div>
              `
              )
              .join("")}
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById("pg-save-btn")?.addEventListener("click", async () => {
    const nextStore = {
      ...storeState.storeInfo,
      name: document.getElementById("pg-name").value.trim() || "Azeem Fashion",
      tagline: document.getElementById("pg-tag").value.trim() || "The Smart Choice",
      addressFull: document.getElementById("pg-addr").value.trim(),
      hours: document.getElementById("pg-hours").value.trim(),
      mapShareUrl: document.getElementById("pg-map").value.trim(),
    };
    const nextTheme = {
      ...storeState.theme,
      seoTitle: document.getElementById("pg-seo-title").value.trim(),
      seoDescription: document.getElementById("pg-seo-desc").value.trim(),
    };
    await saveThemeAndStore({ storeInfo: nextStore, theme: nextTheme });
    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    showToast("Saved boutique details & Google SEO!");
  });

  document.getElementById("pg-open-cust")?.addEventListener("click", () => {
    switchTab("theme");
    openShopifyCustomizer();
  });

  document.getElementById("pg-edit-revs-cust")?.addEventListener("click", () => {
    switchTab("theme");
    openShopifyCustomizer();
    shState.activeSection = "reviews";
    renderCustomizerInspector();
  });

  document.getElementById("pg-add-photo")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    showToast("Uploading salon photo...");
    const url = await uploadProductImage(file);
    const nextPhotos = [...photos, { src: url, caption: "Azeem Fashion Boutique Interior" }];
    await saveThemeAndStore({
      storeInfo: { ...storeState.storeInfo, storePhotos: nextPhotos },
    });
    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    showToast("Boutique photo added!");
    renderPagesTab(root);
  });

  root.querySelectorAll("[data-rm-bphoto]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const idx = Number(btn.getAttribute("data-rm-bphoto"));
      const nextPhotos = photos.filter((_, i) => i !== idx);
      await saveThemeAndStore({
        storeInfo: { ...storeState.storeInfo, storePhotos: nextPhotos },
      });
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      showToast("Removed boutique photo");
      renderPagesTab(root);
    });
  });
}

// ==========================================================================
// MOBILE SHOPIFY APP "STORE" HUB SCREEN
// ==========================================================================
function renderStoreHubTab(root) {
  const prodCount = (storeState.products || []).length;
  const colCount = (storeState.collections || []).length;
  const custCount = getMergedCustomers().length;

  const tiles = [
    { ico: "🏷️", title: `Products (${prodCount})`, sub: "Full-page Seller Dashboard Product Editor & bulk tools", tab: "products" },
    { ico: "🗂️", title: `Collections (${colCount})`, sub: `Manage all ${colCount} signature collections`, tab: "collections" },
    { ico: "📊", title: `Inventory (${prodCount})`, sub: "Bulk edit prices, compare-at & stock", tab: "inventory" },
    { ico: "％", title: "Discounts & Sales", sub: "Collection-wide % sale & compare-at markdowns", tab: "discounts" },
    { ico: "🖼️", title: "Content · Files", sub: "Upload & manage all storefront media files", tab: "files" },
    { ico: "🚚", title: "Shipping & Couriers", sub: "1-Click COD Parcel Booking & 4×6 Labels", tab: "couriers" },
    { ico: "👥", title: `Customers (${custCount})`, sub: "VIP boutique clients & order spend", tab: "customers" },
    { ico: "📈", title: "Analytics", sub: "Live visitors, sales & catalog mix", tab: "analytics" },
    { ico: "📣", title: "Marketing", sub: "WhatsApp Status links & announcement promos", tab: "marketing" },
    { ico: "📘", title: "Facebook Pixel", sub: "Meta Pixel connect karein · FB ads traffic tracking", tab: "facebook-pixel" },
    { ico: "🎨", title: "Online Store · Themes", sub: "Live Customize Studio & Couture Themes", tab: "theme" },
    { ico: "📍", title: "Online Store · Pages", sub: "Boutique address, hours & customer reviews", tab: "pages" },
    { ico: "🔒", title: "Security Vault", sub: "Password lock & encrypted GitHub token", tab: "security" },
    { ico: "⚙️", title: "Settings", sub: "azeemfashion.github.io & cloud sync", tab: "settings" },
  ];

  root.innerHTML = `
    <div class="sp-hub-grid">
      ${tiles
        .map(
          (t) => `
          <button type="button" class="sp-hub-tile" data-hub-tab="${t.tab}">
            <span class="sp-hub-ico">${t.ico}</span>
            <div>
              <div style="font-weight:700;font-size:0.88rem;">${t.title}</div>
              <div style="font-size:0.74rem;color:var(--s-muted);margin-top:2px;">${t.sub}</div>
            </div>
          </button>
        `
        )
        .join("")}
    </div>
  `;

  root.querySelectorAll("[data-hub-tab]").forEach((b) => {
    b.addEventListener("click", () => switchTab(b.getAttribute("data-hub-tab")));
  });
}

// ==========================================================================
// COURIER CONNECT TAB — UNIVERSAL PAKISTAN + CUSTOM COURIER 1-CLICK BOOKING
// ==========================================================================
let editingCourierId = "";
let selectedCourierPresetId = "postex";
let lastQuickBookedOrder = null;

function renderCouriersTab(root) {
  const sInfo = storeState.storeInfo || {};
  const couriers = getSavedCouriers(sInfo);
  const defaultCourier = getDefaultCourier(sInfo);
  const allOrders = storeState.orders || [];
  const unbookedOrders = allOrders.filter(
    (o) => !o.courierCn && o.status !== "Cancelled" && o.status !== "Delivered"
  );
  const bookedOrders = allOrders.filter((o) => Boolean(o.courierCn));
  const shipmentsHistory = getShipmentsHistory();

  const editingCourier = editingCourierId
    ? couriers.find((c) => c.id === editingCourierId) || null
    : null;
  const activePreset =
    COURIER_PRESETS.find(
      (p) => p.presetId === (editingCourier?.presetId || selectedCourierPresetId)
    ) || COURIER_PRESETS[0];

  const formVals = editingCourier
    ? { ...editingCourier }
    : {
        presetId: activePreset.presetId,
        name: activePreset.presetId === "custom" ? "" : activePreset.name,
        logoEmoji: activePreset.logoEmoji || "🚚",
        mode: activePreset.presetId === "custom" ? "cod-slip" : "live-api",
        apiEndpoint: activePreset.apiEndpoint || "",
        httpMethod: activePreset.httpMethod || "POST",
        authType: activePreset.authType || "header-bearer",
        authHeaderName: activePreset.authHeaderName || "Authorization",
        apiKey: "",
        apiSecret: "",
        accountCode: "",
        originCity: "Karachi",
        defaultWeightKg: 0.5,
        trackingUrlTemplate: activePreset.trackingUrlTemplate || "",
        customJsonTemplate: DEFAULT_CUSTOM_JSON_TEMPLATE,
      };

  root.innerHTML = `
    <!-- TOP KPI SUMMARY -->
    <div class="sp-metrics-card" style="margin-bottom:16px;">
      <div class="sp-metrics-tabs" style="border-bottom:none;">
        <div class="sp-metric-tab" style="cursor:default;">
          <span class="sp-metric-label">Connected Couriers</span>
          <div class="sp-metric-val">${couriers.length}</div>
          <div class="sp-metric-sub">AES-256-GCM encrypted vault</div>
        </div>
        <div class="sp-metric-tab" style="cursor:default;">
          <span class="sp-metric-label">Default Active Courier</span>
          <div class="sp-metric-val" style="font-size:1rem;">${esc(
            `${defaultCourier?.logoEmoji || "🚚"} ${defaultCourier?.name || "None"}`
          )}</div>
          <div class="sp-metric-sub">${
            defaultCourier?.mode === "live-api" && defaultCourier?.apiKey
              ? "🟢 Live REST API Ready"
              : "🖨️ Instant COD Slip Mode"
          }</div>
        </div>
        <div class="sp-metric-tab" style="cursor:default;">
          <span class="sp-metric-label">Orders Ready to Book</span>
          <div class="sp-metric-val">${unbookedOrders.length}</div>
          <div class="sp-metric-sub">1-click CN dispatch queue</div>
        </div>
        <div class="sp-metric-tab" style="cursor:default;">
          <span class="sp-metric-label">Booked Parcels</span>
          <div class="sp-metric-val">${Math.max(bookedOrders.length, shipmentsHistory.length)}</div>
          <div class="sp-metric-sub">4×6 barcode labels ready</div>
        </div>
      </div>
    </div>

    <div class="dash-two-col" style="align-items:start;">
      <!-- LEFT: ADD / CONNECT ANY COURIER (PRESETS + UNIVERSAL CUSTOM API) -->
      <div class="s-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
          <h3 class="s-panel-title">
            ${editingCourier ? `✏️ Edit Courier: ${esc(editingCourier.name)}` : "1. Connect Any Courier (API or COD Slip)"}
          </h3>
          <span class="sp-badge active">🔒 AES-256 Vault</span>
        </div>
        <p style="font-size:0.79rem;color:var(--s-muted);margin-bottom:12px;">
          Select any Pakistani courier below or click <strong>➕ Custom Courier</strong> to connect <em>any</em> courier company in Pakistan. API keys are encrypted with your Seller Password.
        </p>

        <!-- 10 ONE-CLICK PRESET CHIPS -->
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
          ${COURIER_PRESETS.map(
            (p) => `
              <button
                type="button"
                class="${
                  p.presetId === formVals.presetId ? "s-btn-gold" : "s-btn-outline"
                }"
                style="padding:5px 10px;font-size:0.74rem;"
                data-courier-preset="${esc(p.presetId)}"
              >
                ${esc(p.logoEmoji)} ${esc(p.name)}
              </button>
            `
          ).join("")}
        </div>

        <div style="padding:9px 11px;border-radius:8px;background:var(--s-surface-2);border:1px solid var(--s-border);font-size:0.75rem;color:var(--s-muted);margin-bottom:12px;">
          💡 <strong>${esc(activePreset.name)}:</strong> ${esc(activePreset.helpHint)}
        </div>

        <form id="courier-config-form" autocomplete="off">
          <div class="form-grid-2">
            <div class="s-field">
              <label>Courier Company Name *</label>
              <input type="text" id="cf-name" class="s-input" required placeholder="e.g. PostEx / Leopards / Swyft" value="${esc(
                formVals.name
              )}" />
            </div>
            <div class="s-field">
              <label>Booking Connection Mode</label>
              <select id="cf-mode" class="s-select">
                <option value="live-api" ${
                  formVals.mode === "live-api" ? "selected" : ""
                }>🌐 Live Courier API (Auto CN Number)</option>
                <option value="cod-slip" ${
                  formVals.mode === "cod-slip" ? "selected" : ""
                }>🖨️ Instant COD Barcode Slip + CSV (No API Key)</option>
              </select>
            </div>
          </div>

          <div id="cf-api-fields-wrap" style="${
            formVals.mode === "cod-slip" ? "display:none;" : ""
          }">
            <div class="s-field">
              <label>Courier Booking API Endpoint URL</label>
              <input type="url" id="cf-endpoint" class="s-input" placeholder="https://api.postex.pk/services/integration/api/order/v3/create-order" value="${esc(
                formVals.apiEndpoint
              )}" />
            </div>

            <div class="form-grid-2">
              <div class="s-field">
                <label>${esc(activePreset.keyLabel || "API Key / Token")}</label>
                <div class="pw-input-wrap">
                  <input type="password" id="cf-apikey" class="s-input" style="padding-right:36px;" placeholder="Paste Courier API Token / Key" value="${esc(
                    formVals.apiKey || ""
                  )}" autocomplete="new-password" />
                  <button type="button" class="pw-eye-btn" data-pw-toggle="cf-apikey">👁️</button>
                </div>
              </div>
              <div class="s-field">
                <label>${esc(activePreset.secretLabel || "API Password / Pickup Code")}</label>
                <div class="pw-input-wrap">
                  <input type="password" id="cf-apisecret" class="s-input" style="padding-right:36px;" placeholder="Optional secret or pickup code" value="${esc(
                    formVals.apiSecret || ""
                  )}" autocomplete="new-password" />
                  <button type="button" class="pw-eye-btn" data-pw-toggle="cf-apisecret">👁️</button>
                </div>
              </div>
            </div>

            <div class="form-grid-2">
              <div class="s-field">
                <label>${esc(activePreset.accountLabel || "Account / Cost Center Code")}</label>
                <input type="text" id="cf-account" class="s-input" placeholder="e.g. 789 or Account #" value="${esc(
                  formVals.accountCode || ""
                )}" />
              </div>
              <div class="s-field">
                <label>Auth Header Format</label>
                <select id="cf-authtype" class="s-select">
                  <option value="header-token" ${
                    formVals.authType === "header-token" ? "selected" : ""
                  }>Header: token</option>
                  <option value="header-bearer" ${
                    formVals.authType === "header-bearer" ? "selected" : ""
                  }>Header: Authorization Bearer</option>
                  <option value="header-auth" ${
                    formVals.authType === "header-auth" ? "selected" : ""
                  }>Header: Authorization (Raw Key)</option>
                  <option value="header-custom" ${
                    formVals.authType === "header-custom" ? "selected" : ""
                  }>Header: X-IBM-Client-Id / X-API-Key</option>
                  <option value="body-keys" ${
                    formVals.authType === "body-keys" ? "selected" : ""
                  }>JSON Body Credentials (Leopards/M&amp;P)</option>
                </select>
              </div>
            </div>

            ${
              formVals.presetId === "custom"
                ? `<details style="margin-bottom:10px;padding:10px;border-radius:8px;background:var(--s-surface-2);border:1px solid var(--s-border);">
                    <summary style="cursor:pointer;font-size:0.76rem;font-weight:700;">⚙️ Custom API JSON Payload Template (Advanced)</summary>
                    <textarea id="cf-json-tpl" class="s-textarea" rows="6" style="margin-top:8px;font-family:monospace;font-size:0.73rem;">${esc(
                      formVals.customJsonTemplate || DEFAULT_CUSTOM_JSON_TEMPLATE
                    )}</textarea>
                  </details>`
                : ""
            }
          </div>

          <div class="form-grid-3">
            <div class="s-field">
              <label>Origin City</label>
              <input type="text" id="cf-origin" class="s-input" value="${esc(
                formVals.originCity || "Karachi"
              )}" />
            </div>
            <div class="s-field">
              <label>Default Weight (KG)</label>
              <input type="number" step="0.1" min="0.1" id="cf-weight" class="s-input" value="${esc(
                formVals.defaultWeightKg || 0.5
              )}" />
            </div>
            <div class="s-field">
              <label>Tracking URL (<code>{{cn}}</code>)</label>
              <input type="text" id="cf-trackurl" class="s-input" placeholder="https://postex.pk/tracking?cn={{cn}}" value="${esc(
                formVals.trackingUrlTemplate || ""
              )}" />
            </div>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
            <button type="submit" class="s-btn-gold">
              🔒 ${editingCourier ? "Update Courier" : "Save & Connect Courier"}
            </button>
            ${
              editingCourier
                ? `<button type="button" class="s-btn-outline" id="cf-cancel-edit-btn">Cancel Edit</button>`
                : ""
            }
          </div>
        </form>

        <!-- SAVED COURIERS LIST -->
        <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--s-border);">
          <div style="font-size:0.76rem;font-weight:700;text-transform:uppercase;color:var(--s-muted);margin-bottom:8px;">
            Saved Couriers (${couriers.length})
          </div>
          ${couriers
            .map(
              (c) => `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:9px 11px;border-radius:9px;background:var(--s-surface-2);border:1px solid var(--s-border);margin-bottom:7px;">
                <div>
                  <div style="font-weight:700;font-size:0.83rem;">
                    ${esc(c.logoEmoji || "🚚")} ${esc(c.name)}
                    ${
                      c.isDefault
                        ? `<span class="sp-badge active" style="margin-left:6px;">⭐ Default</span>`
                        : ""
                    }
                  </div>
                  <div style="font-size:0.72rem;color:var(--s-muted);margin-top:2px;">
                    ${
                      c.mode === "live-api" && c.apiKey
                        ? `🟢 Live API (${esc(c.originCity || "Karachi")} · ${esc(
                            c.defaultWeightKg || 0.5
                          )} KG)`
                        : `🖨️ Instant COD Barcode Slip (${esc(c.originCity || "Karachi")})`
                    }
                  </div>
                </div>
                <div style="display:flex;gap:5px;flex-wrap:wrap;">
                  ${
                    !c.isDefault
                      ? `<button type="button" class="s-btn-outline" style="padding:4px 8px;font-size:0.72rem;" data-courier-setdefault="${esc(
                          c.id
                        )}">Set Default</button>`
                      : ""
                  }
                  <button type="button" class="s-btn-outline" style="padding:4px 8px;font-size:0.72rem;" data-courier-edit="${esc(
                    c.id
                  )}">✏️ Edit</button>
                  ${
                    couriers.length > 1
                      ? `<button type="button" class="s-btn-danger" style="padding:4px 8px;font-size:0.72rem;" data-courier-del="${esc(
                          c.id
                        )}">🗑️</button>`
                      : ""
                  }
                </div>
              </div>
            `
            )
            .join("")}
        </div>
      </div>

      <!-- RIGHT: INSTANT 1-CLICK PARCEL BOOKER (WHATSAPP / WALK-IN / DIRECT ORDERS) -->
      <div class="s-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
          <h3 class="s-panel-title">2. Instant 1-Click Parcel Booking (WhatsApp Orders)</h3>
          <span class="sp-badge active">⚡ 1-Click Dispatch</span>
        </div>
        <p style="font-size:0.79rem;color:var(--s-muted);margin-bottom:12px;">
          Jab WhatsApp par customer naam, phone aur address bheje, yahan daal kar <strong>1-Click Book Parcel</strong> dabayein — Order bhi save ho jayega, CN Tracking # bhi ban jayega aur 4×6 COD Slip bhi print ho jayegi!
        </p>

        <datalist id="pk-cities-list">
          <option value="Karachi"></option>
          <option value="Lahore"></option>
          <option value="Islamabad"></option>
          <option value="Rawalpindi"></option>
          <option value="Faisalabad"></option>
          <option value="Multan"></option>
          <option value="Peshawar"></option>
          <option value="Hyderabad"></option>
          <option value="Quetta"></option>
          <option value="Sialkot"></option>
          <option value="Gujranwala"></option>
          <option value="Bahawalpur"></option>
          <option value="Sargodha"></option>
          <option value="Sukkur"></option>
          <option value="Abbottabad"></option>
        </datalist>

        <form id="quick-parcel-book-form" autocomplete="off">
          <div class="form-grid-2">
            <div class="s-field">
              <label>Customer Name *</label>
              <input type="text" id="qb-name" class="s-input" required placeholder="e.g. Ayesha Khan" />
            </div>
            <div class="s-field">
              <label>Mobile Number *</label>
              <input type="tel" id="qb-phone" class="s-input" required placeholder="03xx-xxxxxxx" />
            </div>
          </div>

          <div class="form-grid-2">
            <div class="s-field">
              <label>Destination City *</label>
              <input type="text" id="qb-city" list="pk-cities-list" class="s-input" required value="Karachi" placeholder="Karachi / Lahore / Islamabad" />
            </div>
            <div class="s-field">
              <label>COD Amount to Collect (PKR) *</label>
              <input type="number" id="qb-cod" class="s-input" required min="0" placeholder="e.g. 4250" />
            </div>
          </div>

          <div class="s-field">
            <label>Complete Delivery Address *</label>
            <input type="text" id="qb-address" class="s-input" required placeholder="House / Flat #, Block, Area, Nearby Landmark" />
          </div>

          <div class="form-grid-3">
            <div class="s-field" style="grid-column: span 2;">
              <label>Suit / Parcel Description</label>
              <input type="text" id="qb-item" class="s-input" placeholder="e.g. 1x Farshi Shalwar Suit (Size M)" value="1x Azeem Fashion Stitched Suit" />
            </div>
            <div class="s-field">
              <label>Weight (KG)</label>
              <input type="number" step="0.1" min="0.1" id="qb-weight" class="s-input" value="${esc(
                defaultCourier?.defaultWeightKg || 0.5
              )}" />
            </div>
          </div>

          <div class="s-field">
            <label>Select Courier to Book With</label>
            <select id="qb-courier" class="s-select">
              ${couriers
                .map(
                  (c) =>
                    `<option value="${esc(c.id)}" ${c.isDefault ? "selected" : ""}>${esc(
                      c.logoEmoji || "🚚"
                    )} ${esc(c.name)} (${
                      c.mode === "live-api" && c.apiKey ? "Live API" : "Instant COD Slip"
                    })</option>`
                )
                .join("")}
            </select>
          </div>

          <button type="submit" id="qb-submit-btn" class="s-btn-gold" style="width:100%;padding:11px;font-size:0.88rem;margin-top:4px;">
            🚀 1-Click Book Parcel &amp; Generate CN
          </button>
        </form>

        ${
          lastQuickBookedOrder
            ? `<div style="margin-top:14px;padding:12px;border-radius:10px;background:var(--s-accent-emerald-bg);border:1px solid rgba(16,185,129,0.35);">
                <div style="font-weight:800;font-size:0.86rem;color:var(--s-accent-emerald-ink);margin-bottom:4px;">
                  ✅ Parcel Booked! ${esc(lastQuickBookedOrder.courierName)} · CN: <code>${esc(
                lastQuickBookedOrder.courierCn
              )}</code>
                </div>
                <div style="font-size:0.76rem;color:var(--s-muted);margin-bottom:8px;">
                  ${esc(lastQuickBookedOrder.customer?.name)} (${esc(
                lastQuickBookedOrder.customer?.city
              )}) · COD ${formatPKR(lastQuickBookedOrder.total)}
                  ${
                    lastQuickBookedOrder.warning
                      ? `<div style="margin-top:4px;color:#d68910;">ℹ️ ${esc(
                          lastQuickBookedOrder.warning
                        )}</div>`
                      : ""
                  }
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="button" class="s-btn-gold" id="qb-print-last-btn" style="padding:6px 12px;font-size:0.76rem;">
                    🖨️ Print 4×6 COD Label
                  </button>
                  <a href="${esc(
                    buildCustomerTrackingWaUrl(lastQuickBookedOrder, sInfo)
                  )}" target="_blank" rel="noopener noreferrer" class="s-btn-wa" style="padding:6px 12px;font-size:0.76rem;">
                    💬 Send Tracking on WhatsApp
                  </a>
                </div>
              </div>`
            : ""
        }
      </div>
    </div>

    <!-- BOTTOM PANEL: PENDING STORE ORDERS QUEUE + BULK BOOKING + CSV EXPORT -->
    <div class="s-panel" style="margin-top:16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
        <div>
          <h3 class="s-panel-title">3. Store Orders Dispatch Queue &amp; Booked Manifest</h3>
          <p style="font-size:0.78rem;color:var(--s-muted);">
            Book website orders individually in 1 click, bulk-book all pending orders at once, or download a Courier Bulk Upload CSV sheet.
          </p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${
            unbookedOrders.length > 0
              ? `<button type="button" class="s-btn-gold" id="bulk-book-all-btn">
                  📦 1-Click Book All (${unbookedOrders.length}) Pending Orders
                </button>`
              : ""
          }
          <button type="button" class="s-btn-outline" id="export-courier-csv-btn">
            ⬇ Download Courier Portal CSV
          </button>
        </div>
      </div>

      ${
        allOrders.length === 0 && shipmentsHistory.length === 0
          ? `<div style="padding:22px;text-align:center;color:var(--s-muted);font-size:0.84rem;background:var(--s-surface-2);border-radius:10px;">
              No store orders yet — use Box 2 above to book any WhatsApp parcel in 1 click, or incoming website orders will appear here automatically!
            </div>`
          : `<div style="overflow-x:auto;">
              <table class="s-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer &amp; City</th>
                    <th>COD Amount</th>
                    <th>Courier &amp; CN Status</th>
                    <th>1-Click Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${allOrders
                    .slice(0, 30)
                    .map(
                      (o) => `
                      <tr>
                        <td><strong>#${esc(o.orderId)}</strong><div style="font-size:0.7rem;color:var(--s-muted);">${esc(
                        o.status
                      )}</div></td>
                        <td>
                          <strong>${esc(o.customer?.name || "-")}</strong>
                          <div style="font-size:0.72rem;color:var(--s-muted);">${esc(
                            o.customer?.phone || ""
                          )} · ${esc(o.customer?.city || "")}</div>
                        </td>
                        <td><strong>${formatPKR(o.total)}</strong></td>
                        <td>
                          ${
                            o.courierCn
                              ? `<span class="sp-badge active">🚚 ${esc(
                                  o.courierName || "Booked"
                                )} · ${esc(o.courierCn)}</span>`
                              : `<span class="sp-badge amber">⏳ Unbooked</span>`
                          }
                        </td>
                        <td>
                          ${
                            o.courierCn
                              ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">
                                  <button type="button" class="s-btn-outline" style="padding:4px 9px;font-size:0.72rem;" data-manifest-print="${esc(
                                    o.orderId
                                  )}">🖨️ Label</button>
                                  <a href="${esc(
                                    buildCustomerTrackingWaUrl(o, sInfo)
                                  )}" target="_blank" rel="noopener noreferrer" class="s-btn-wa" style="padding:4px 9px;font-size:0.72rem;">💬 WhatsApp CN</a>
                                </div>`
                              : `<button type="button" class="s-btn-gold" style="padding:5px 11px;font-size:0.74rem;" data-queue-book="${esc(
                                  o.orderId
                                )}">📦 1-Click Book (${esc(defaultCourier?.name || "Courier")})</button>`
                          }
                        </td>
                      </tr>
                    `
                    )
                    .join("")}
                </tbody>
              </table>
            </div>`
      }
    </div>
  `;

  // Preset selector chips
  root.querySelectorAll("[data-courier-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      editingCourierId = "";
      selectedCourierPresetId = btn.getAttribute("data-courier-preset") || "postex";
      renderCouriersTab(root);
    });
  });

  // Toggle API fields visibility based on mode
  document.getElementById("cf-mode")?.addEventListener("change", (e) => {
    const wrap = document.getElementById("cf-api-fields-wrap");
    if (wrap) wrap.style.display = e.target.value === "cod-slip" ? "none" : "";
  });

  // Password eye toggles inside Courier Connect
  root.querySelectorAll("[data-pw-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const inp = document.getElementById(btn.getAttribute("data-pw-toggle"));
      if (inp) inp.type = inp.type === "password" ? "text" : "password";
    });
  });

  document.getElementById("cf-cancel-edit-btn")?.addEventListener("click", () => {
    editingCourierId = "";
    renderCouriersTab(root);
  });

  // Save / Update Courier in AES-256-GCM Vault
  document.getElementById("courier-config-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("cf-name")?.value.trim();
    if (!name) return;
    const mode = document.getElementById("cf-mode")?.value || "live-api";
    const apiEndpoint = document.getElementById("cf-endpoint")?.value.trim() || "";
    const apiKey = document.getElementById("cf-apikey")?.value.trim() || "";
    const apiSecret = document.getElementById("cf-apisecret")?.value.trim() || "";
    const accountCode = document.getElementById("cf-account")?.value.trim() || "";
    const authType = document.getElementById("cf-authtype")?.value || "header-bearer";
    const originCity = document.getElementById("cf-origin")?.value.trim() || "Karachi";
    const defaultWeightKg = Math.max(
      0.1,
      Number(document.getElementById("cf-weight")?.value || 0.5)
    );
    const trackingUrlTemplate = document.getElementById("cf-trackurl")?.value.trim() || "";
    const customJsonTemplate =
      document.getElementById("cf-json-tpl")?.value || DEFAULT_CUSTOM_JSON_TEMPLATE;

    const currentList = getSavedCouriers(sInfo);
    const newEntry = {
      id: editingCourier ? editingCourier.id : `cour-${Date.now()}`,
      presetId: activePreset.presetId,
      name,
      logoEmoji: activePreset.logoEmoji || "🚚",
      mode,
      isDefault: editingCourier ? Boolean(editingCourier.isDefault) : true,
      enabled: true,
      apiEndpoint,
      httpMethod: "POST",
      authType,
      authHeaderName: activePreset.authHeaderName || "Authorization",
      apiKey,
      apiSecret,
      accountCode,
      originCity,
      shipperName: sInfo.name || "Azeem Fashion",
      shipperPhone: sInfo.phoneLocal || "0331-2206617",
      shipperAddress:
        sInfo.addressLine || "Basera Shopping Mall, Chowrangi Street, Block 17, Gulistan-e-Johar, Karachi",
      defaultWeightKg,
      trackingUrlTemplate,
      customJsonTemplate,
      updatedAt: Date.now(),
    };

    let updatedList;
    if (editingCourier) {
      updatedList = currentList.map((c) => (c.id === editingCourier.id ? newEntry : c));
    } else {
      updatedList = currentList.map((c) => ({ ...c, isDefault: false }));
      updatedList.unshift(newEntry);
    }

    await saveCouriersList(updatedList);
    editingCourierId = "";
    updateShellBadges();
    showToast(`✅ ${name} encrypted & saved in Courier Connect!`);
    renderCouriersTab(root);
  });

  // Saved Courier Actions: Set Default / Edit / Delete
  root.querySelectorAll("[data-courier-setdefault]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const cid = btn.getAttribute("data-courier-setdefault");
      const next = getSavedCouriers(sInfo).map((c) => ({ ...c, isDefault: c.id === cid }));
      await saveCouriersList(next);
      showToast("⭐ Default Courier updated!");
      renderCouriersTab(root);
    });
  });

  root.querySelectorAll("[data-courier-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      editingCourierId = btn.getAttribute("data-courier-edit") || "";
      renderCouriersTab(root);
    });
  });

  root.querySelectorAll("[data-courier-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const cid = btn.getAttribute("data-courier-del");
      if (!confirm("Remove this courier profile?")) return;
      const next = getSavedCouriers(sInfo).filter((c) => c.id !== cid);
      await saveCouriersList(next);
      editingCourierId = "";
      updateShellBadges();
      showToast("Removed courier profile");
      renderCouriersTab(root);
    });
  });

  // Box 2: Instant 1-Click Parcel Booker (WhatsApp / Walk-in)
  document.getElementById("quick-parcel-book-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("qb-name")?.value.trim();
    const phone = document.getElementById("qb-phone")?.value.trim();
    const city = document.getElementById("qb-city")?.value.trim() || "Karachi";
    const cod = Math.max(0, Math.round(Number(document.getElementById("qb-cod")?.value || 0)));
    const address = document.getElementById("qb-address")?.value.trim();
    const itemDesc =
      document.getElementById("qb-item")?.value.trim() || "1x Azeem Fashion Stitched Suit";
    const weightKg = Math.max(0.1, Number(document.getElementById("qb-weight")?.value || 0.5));
    const courierId = document.getElementById("qb-courier")?.value;
    const courier = couriers.find((c) => c.id === courierId) || defaultCourier;

    const btn = document.getElementById("qb-submit-btn");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "⏳ Booking Parcel...";
    }

    try {
      const created = await createOrder({
        customer: { name, phone, city, address, notes: "Booked via 1-Click Courier Connect" },
        items: [
          {
            id: "AF-PARCEL",
            title: itemDesc,
            size: "Standard",
            qty: 1,
            price: cod,
            image: "./images/farshi-black-gold.jpg",
          },
        ],
        subtotal: cod,
        deliveryFee: 0,
        total: cod,
        paymentMethod: "Cash on Delivery (COD)",
      });
      const orderObj = created?.order || {
        orderId: `AF-${Date.now().toString().slice(-6)}`,
        customer: { name, phone, city, address },
        items: [{ id: "AF-PARCEL", title: itemDesc, size: "Standard", qty: 1, price: cod }],
        subtotal: cod,
        deliveryFee: 0,
        total: cod,
      };

      const booked = await bookParcelOneClick({ courier, order: orderObj, weightKg });
      await updateOrderRecord(orderObj.orderId, {
        status: "Dispatched",
        trackingNote: `${booked.courierName}: ${booked.cnNumber}`,
        courierId: booked.courierId,
        courierName: booked.courierName,
        courierCn: booked.cnNumber,
        courierTrackingUrl: booked.trackingUrl || "",
        parcelWeightKg: booked.weightKg,
      });

      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      lastQuickBookedOrder = {
        ...orderObj,
        courierId: booked.courierId,
        courierName: booked.courierName,
        courierCn: booked.cnNumber,
        courierTrackingUrl: booked.trackingUrl || "",
        parcelWeightKg: booked.weightKg,
        warning: booked.warning || "",
      };
      showToast(`✅ Parcel Booked! CN: ${booked.cnNumber}`);
      updateShellBadges();
      renderCouriersTab(root);
    } catch (err) {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "🚀 1-Click Book Parcel & Generate CN";
      }
      alert("Parcel Booking Error: " + (err.message || err));
    }
  });

  document.getElementById("qb-print-last-btn")?.addEventListener("click", () => {
    if (lastQuickBookedOrder) {
      const cour = couriers.find((c) => c.id === lastQuickBookedOrder.courierId);
      openPrintableCodLabel(lastQuickBookedOrder, sInfo, cour);
    }
  });

  // Box 3: Single Order 1-Click Book from Queue
  root.querySelectorAll("[data-queue-book]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const oid = btn.getAttribute("data-queue-book");
      const order = allOrders.find((o) => o.orderId === oid);
      if (!order) return;
      btn.disabled = true;
      btn.textContent = "⏳ Booking...";
      try {
        const res = await bookParcelOneClick({
          courier: defaultCourier,
          order,
          weightKg: defaultCourier?.defaultWeightKg || 0.5,
        });
        await updateOrderRecord(order.orderId, {
          status: "Dispatched",
          trackingNote: `${res.courierName}: ${res.cnNumber}`,
          courierId: res.courierId,
          courierName: res.courierName,
          courierCn: res.cnNumber,
          courierTrackingUrl: res.trackingUrl || "",
          parcelWeightKg: res.weightKg,
        });
        storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
        showToast(`✅ Booked #${order.orderId} → CN: ${res.cnNumber}`);
        updateShellBadges();
        renderCouriersTab(root);
      } catch (err) {
        btn.disabled = false;
        btn.textContent = "📦 1-Click Book";
        alert("Booking Error: " + (err.message || err));
      }
    });
  });

  // Bulk 1-Click Book ALL Pending Orders
  document.getElementById("bulk-book-all-btn")?.addEventListener("click", async () => {
    if (!unbookedOrders.length) return;
    const btn = document.getElementById("bulk-book-all-btn");
    if (btn) {
      btn.disabled = true;
      btn.textContent = `⏳ Booking ${unbookedOrders.length} Parcels...`;
    }
    let okCount = 0;
    for (const order of unbookedOrders) {
      try {
        const res = await bookParcelOneClick({
          courier: defaultCourier,
          order,
          weightKg: defaultCourier?.defaultWeightKg || 0.5,
        });
        await updateOrderRecord(order.orderId, {
          status: "Dispatched",
          trackingNote: `${res.courierName}: ${res.cnNumber}`,
          courierId: res.courierId,
          courierName: res.courierName,
          courierCn: res.cnNumber,
          courierTrackingUrl: res.trackingUrl || "",
          parcelWeightKg: res.weightKg,
        });
        okCount++;
      } catch (_) {}
    }
    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    showToast(`✅ Bulk Booked ${okCount} parcel(s) with ${defaultCourier?.name}!`);
    updateShellBadges();
    renderCouriersTab(root);
  });

  // Print 4x6 label from Manifest
  root.querySelectorAll("[data-manifest-print]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const oid = btn.getAttribute("data-manifest-print");
      const order = allOrders.find((o) => o.orderId === oid);
      if (order) {
        const cour = couriers.find((c) => c.id === order.courierId);
        openPrintableCodLabel(order, sInfo, cour);
      }
    });
  });

  // Export Universal Courier Portal Bulk Upload CSV
  document.getElementById("export-courier-csv-btn")?.addEventListener("click", () => {
    const rowsSource = allOrders.length ? allOrders : shipmentsHistory;
    downloadCsv(
      `azeem-fashion-courier-sheet-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "OrderRef",
        "ConsigneeName",
        "ConsigneePhone",
        "DestinationCity",
        "DeliveryAddress",
        "COD_Amount_PKR",
        "Weight_KG",
        "Pieces",
        "ProductDetails",
        "Courier",
        "Tracking_CN",
      ],
      rowsSource.map((o) => [
        o.orderId || "",
        o.customer?.name || o.customerName || "",
        o.customer?.phone || o.phone || "",
        o.customer?.city || o.city || "Karachi",
        o.customer?.address || o.address || "",
        Math.round(Number(o.total ?? o.codAmount ?? 0)),
        o.parcelWeightKg || o.weightKg || 0.5,
        (o.items || []).reduce((s, x) => s + Number(x.qty || 1), 0) || o.pieces || 1,
        o.itemsSummary ||
          (o.items || []).map((i) => `${i.qty || 1}x ${i.title} (${i.size || "Std"})`).join(" | "),
        o.courierName || defaultCourier?.name || "",
        o.courierCn || o.cnNumber || "",
      ])
    );
  });
}

// ==========================================================================
// SECURITY TAB — ENTERPRISE ZERO-TRUST SECURITY CENTER (PBKDF2-210K + 2FA + AES-256)
// ==========================================================================
async function syncVaultRecordEverywhere(vaultRecord) {
  const tok = getApiSessionToken();
  if (tok && isLiveApiConnected()) {
    await fetch("./api/auth/sync-vault", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tok}`,
      },
      body: JSON.stringify({ vaultRecord }),
    }).catch(() => {});
  }
}

function renderSecurityTab(root) {
  const hasGhVault = hasEncryptedGitHubToken();
  const twoFaActive = isTwoFactorEnabled(storeState?.adminSecurity);
  const usingDefaultPw = isUsingDefaultPassword(storeState?.adminSecurity);
  const idleMins = getIdleTimeoutMinutes();
  const auditLogs = getAuditLog();

  root.innerHTML = `
    ${
      usingDefaultPw
        ? `<div class="s-panel" style="border:1.5px solid #f59e0b;background:rgba(245,158,11,0.08);margin-bottom:14px;">
            <div style="display:flex;align-items:flex-start;gap:10px;">
              <span style="font-size:1.3rem;">⚠️</span>
              <div>
                <strong style="font-size:0.88rem;display:block;margin-bottom:3px;">Security Recommendation: Change Default Password</strong>
                <p style="font-size:0.79rem;color:var(--s-muted);margin:0;">
                  Your dashboard is protected by <strong>PBKDF2-SHA256 (${PBKDF2_ITERATIONS.toLocaleString()} iterations)</strong>, but you are still using the default factory code. Set your own strong secret password and enable <strong>2-Step Security PIN</strong> below so nobody can ever guess it.
                </p>
              </div>
            </div>
          </div>`
        : ""
    }

    <div class="dash-two-col">
      <!-- 1. Primary Seller Password (PBKDF2-SHA256 210k) -->
      <div class="s-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
          <h3 class="s-panel-title">🔐 1. Seller Master Password</h3>
          <span class="sp-badge active">PBKDF2-256 · 210k Rounds</span>
        </div>
        <p style="font-size:0.79rem;color:var(--s-muted);margin-bottom:14px;">
          Protected with 210,000-round salted PBKDF2-HMAC-SHA256. Changing your password also automatically re-encrypts your AES-256-GCM Cloud Vault.
        </p>

        <form id="change-seller-pw-form" autocomplete="off">
          <div class="s-field">
            <label for="sec-current-pw">Current Password</label>
            <div class="pw-input-wrap">
              <input
                type="password"
                id="sec-current-pw"
                class="s-input"
                placeholder="Enter current password"
                required
              />
              <button type="button" class="pw-eye-btn" data-toggle-pw="sec-current-pw" aria-label="Show or Hide">👁️</button>
            </div>
          </div>

          <div class="s-field">
            <label for="sec-new-pw">New Master Password (min 6 chars)</label>
            <div class="pw-input-wrap">
              <input
                type="password"
                id="sec-new-pw"
                class="s-input"
                placeholder="Use letters, numbers & symbols"
                required
              />
              <button type="button" class="pw-eye-btn" data-toggle-pw="sec-new-pw" aria-label="Show or Hide">👁️</button>
            </div>
            <div style="margin-top:6px;">
              <div style="height:5px;border-radius:999px;background:var(--s-surface-2);overflow:hidden;">
                <div id="sec-pw-strength-bar" style="height:100%;width:0%;transition:width 0.2s ease, background 0.2s ease;"></div>
              </div>
              <div id="sec-pw-strength-label" style="font-size:0.72rem;color:var(--s-muted);margin-top:3px;">Enter new password to check strength</div>
            </div>
          </div>

          <div class="s-field">
            <label for="sec-confirm-pw">Confirm New Password</label>
            <div class="pw-input-wrap">
              <input
                type="password"
                id="sec-confirm-pw"
                class="s-input"
                placeholder="Re-enter new password"
                required
              />
              <button type="button" class="pw-eye-btn" data-toggle-pw="sec-confirm-pw" aria-label="Show or Hide">👁️</button>
            </div>
          </div>

          <div id="sec-pw-feedback" style="display:none;"></div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;">
            <button type="submit" class="s-btn-gold" id="sec-save-pw-btn">
              🔐 Update Master Password
            </button>
            <button type="button" class="s-btn-outline" id="sec-lock-now-btn" title="Shortcut: Ctrl + Shift + L">
              🔒 Lock Now (Ctrl+Shift+L)
            </button>
          </div>
        </form>
      </div>

      <!-- 2. Two-Step Verification (2FA Secondary Secret PIN) -->
      <div class="s-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
          <h3 class="s-panel-title">🔑 2. Two-Step Verification (2FA PIN)</h3>
          <span class="sp-badge ${twoFaActive ? "active" : "amber"}">${
    twoFaActive ? "🟢 2FA Active" : "Optional · Recommended"
  }</span>
        </div>
        <p style="font-size:0.79rem;color:var(--s-muted);margin-bottom:14px;">
          Adds a second secret PIN required alongside your master password on every login. Even if someone knows your password, they cannot enter without your 2FA PIN.
        </p>

        <form id="sec-2fa-form" autocomplete="off">
          <div class="s-field">
            <label for="sec-2fa-cur-pw">Confirm Master Password</label>
            <div class="pw-input-wrap">
              <input
                type="password"
                id="sec-2fa-cur-pw"
                class="s-input"
                placeholder="Enter current master password"
                required
              />
              <button type="button" class="pw-eye-btn" data-toggle-pw="sec-2fa-cur-pw" aria-label="Show or Hide">👁️</button>
            </div>
          </div>

          <div class="s-field">
            <label for="sec-2fa-pin">Secret 2-Step PIN (4+ digits/chars, different from password)</label>
            <div class="pw-input-wrap">
              <input
                type="password"
                id="sec-2fa-pin"
                class="s-input"
                placeholder="${twoFaActive ? "Enter new 2FA PIN to update" : "e.g. 739184"}"
              />
              <button type="button" class="pw-eye-btn" data-toggle-pw="sec-2fa-pin" aria-label="Show or Hide">🔑</button>
            </div>
          </div>

          <div id="sec-2fa-feedback" style="display:none;"></div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;">
            <button type="submit" class="s-btn-gold" id="sec-enable-2fa-btn">
              ${twoFaActive ? "🔄 Update 2-Step PIN" : "🛡️ Enable 2-Step Verification"}
            </button>
            ${
              twoFaActive
                ? `<button type="button" class="s-btn-danger" id="sec-disable-2fa-btn">Disable 2FA</button>`
                : ""
            }
          </div>
        </form>
      </div>
    </div>

    <div class="dash-two-col" style="margin-top:14px;">
      <!-- 3. Active 7-Layer Shield & Auto-Lock Idle Watchdog -->
      <div class="s-panel">
        <h3 class="s-panel-title" style="margin-bottom:8px;">🛡️ 3. Active Zero-Trust Defense Layers</h3>
        <p style="font-size:0.79rem;color:var(--s-muted);margin-bottom:12px;">
          All 7 enterprise protection layers are active across your Storefront, Cloud Sync, and Seller Dashboard.
        </p>

        <div style="display:grid;gap:8px;font-size:0.79rem;margin-bottom:14px;">
          <div style="padding:9px 12px;border-radius:9px;background:var(--s-surface-2);border:1px solid var(--s-border);display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span>Zero-DOM Pre-Auth Gate (DevTools F12 Proof)</span>
            <span class="sp-badge active">Active</span>
          </div>
          <div style="padding:9px 12px;border-radius:9px;background:var(--s-surface-2);border:1px solid var(--s-border);display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span>Key Derivation &amp; Salt</span>
            <span class="sp-badge blue">PBKDF2-SHA256 (210k)</span>
          </div>
          <div style="padding:9px 12px;border-radius:9px;background:var(--s-surface-2);border:1px solid var(--s-border);display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span>GitHub Cloud Token Encryption</span>
            <span class="sp-badge ${hasGhVault ? "active" : "blue"}">${
    hasGhVault ? "AES-256-GCM Locked" : "AES-256-GCM Ready"
  }</span>
          </div>
          <div style="padding:9px 12px;border-radius:9px;background:var(--s-surface-2);border:1px solid var(--s-border);display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span>Brute-Force Progressive Lockout</span>
            <span class="sp-badge active">5 Tries → Auto-Block</span>
          </div>
          <div style="padding:9px 12px;border-radius:9px;background:var(--s-surface-2);border:1px solid var(--s-border);display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span>Content-Security-Policy (CSP) &amp; XSS Shield</span>
            <span class="sp-badge active">Enforced</span>
          </div>
        </div>

        <div class="s-field" style="margin-bottom:0;">
          <label for="sec-idle-select">⏱️ Auto-Lock Dashboard After Inactivity</label>
          <select id="sec-idle-select" class="s-select">
            <option value="5" ${idleMins === 5 ? "selected" : ""}>After 5 minutes idle (Maximum Security)</option>
            <option value="15" ${idleMins === 15 ? "selected" : ""}>After 15 minutes idle (Recommended)</option>
            <option value="30" ${idleMins === 30 ? "selected" : ""}>After 30 minutes idle</option>
            <option value="60" ${idleMins === 60 ? "selected" : ""}>After 60 minutes idle</option>
          </select>
        </div>
      </div>

      <!-- 4. Live Security Audit Log -->
      <div class="s-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <h3 class="s-panel-title">📋 4. Security Activity &amp; Intrusion Log</h3>
          <button type="button" class="s-btn-outline" id="sec-clear-audit-btn" style="padding:4px 10px;font-size:0.72rem;">
            Clear Log
          </button>
        </div>
        <p style="font-size:0.78rem;color:var(--s-muted);margin-bottom:10px;">
          Tracks every successful login, wrong password attempt, brute-force block, and credential update on this browser.
        </p>

        <div style="max-height:270px;overflow-y:auto;border:1px solid var(--s-border);border-radius:10px;">
          ${
            auditLogs.length
              ? `<table class="s-table" style="font-size:0.74rem;">
                  <thead><tr><th>Time (PKT)</th><th>Security Event</th></tr></thead>
                  <tbody>
                    ${auditLogs
                      .slice(0, 20)
                      .map((item) => {
                        const badgeCls =
                          item.level === "danger"
                            ? "amber"
                            : item.level === "warn"
                            ? "amber"
                            : item.level === "success"
                            ? "active"
                            : "blue";
                        return `<tr>
                          <td style="white-space:nowrap;color:var(--s-muted);">${esc(item.pkt || item.ts)}</td>
                          <td>
                            <span class="sp-badge ${badgeCls}" style="margin-right:5px;">${esc(item.event)}</span>
                            ${item.detail ? `<span style="color:var(--s-muted);">${esc(item.detail)}</span>` : ""}
                          </td>
                        </tr>`;
                      })
                      .join("")}
                  </tbody>
                </table>`
              : `<div style="padding:16px;text-align:center;font-size:0.78rem;color:var(--s-muted);">No security events logged yet.</div>`
          }
        </div>
      </div>
    </div>
  `;

  root.querySelectorAll("[data-toggle-pw]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const inp = document.getElementById(btn.getAttribute("data-toggle-pw"));
      if (!inp) return;
      inp.type = inp.type === "password" ? "text" : "password";
    });
  });

  document.getElementById("sec-new-pw")?.addEventListener("input", (e) => {
    const res = evaluatePasswordStrength(e.target.value);
    const bar = document.getElementById("sec-pw-strength-bar");
    const lbl = document.getElementById("sec-pw-strength-label");
    if (bar) {
      bar.style.width = `${Math.max(12, (res.score + 1) * 20)}%`;
      bar.style.background = res.color;
    }
    if (lbl) {
      lbl.textContent = `Strength: ${res.label}`;
      lbl.style.color = res.color;
    }
  });

  document.getElementById("sec-idle-select")?.addEventListener("change", (e) => {
    setIdleTimeoutMinutes(Number(e.target.value));
    showToast(`⏱️ Auto-Lock set to ${e.target.value} minutes`);
    renderSecurityTab(root);
  });

  document.getElementById("sec-clear-audit-btn")?.addEventListener("click", () => {
    clearAuditLog();
    renderSecurityTab(root);
    showToast("Cleared Security Audit Log");
  });

  document.getElementById("sec-lock-now-btn")?.addEventListener("click", () => {
    lockSellerDashboard("Manual Lock Button");
    showToast("🔒 Seller Dashboard Locked");
  });

  document.getElementById("change-seller-pw-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const curVal = document.getElementById("sec-current-pw").value.trim();
    const newVal = document.getElementById("sec-new-pw").value.trim();
    const confVal = document.getElementById("sec-confirm-pw").value.trim();
    const fb = document.getElementById("sec-pw-feedback");
    const saveBtn = document.getElementById("sec-save-pw-btn");

    const showFb = (msg, ok = false) => {
      if (!fb) return;
      fb.style.display = "block";
      fb.className = ok ? "pw-success-msg" : "pw-error-msg";
      fb.textContent = msg;
    };

    if (getPasswordWeakness(newVal)) {
      showFb(getPasswordWeakness(newVal), false);
      return;
    }
    if (newVal !== confVal) {
      showFb("New password and Confirm password do not match.", false);
      return;
    }

    try {
      if (saveBtn) saveBtn.textContent = "Encrypting (PBKDF2-210k)...";
      const updatedRec = await updateVaultPassword({
        currentPassword: curVal,
        newPassword: newVal,
        cloudSecurityMeta: storeState?.adminSecurity,
      });
      if (storeState) storeState.adminSecurity = updatedRec;
      await syncVaultRecordEverywhere(updatedRec);
      await saveThemeAndStore({
        settings: { ...storeState.settings, pinEnabled: true },
      });
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      renderSecurityTab(root);
      showToast("🔐 Master Password & AES-256 Vault Updated!");
    } catch (err) {
      if (saveBtn) saveBtn.textContent = "🔐 Update Master Password";
      showFb(err.message || "Failed to update password.", false);
    }
  });

  document.getElementById("sec-2fa-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const curPw = document.getElementById("sec-2fa-cur-pw").value.trim();
    const pinVal = document.getElementById("sec-2fa-pin").value.trim();
    const fb = document.getElementById("sec-2fa-feedback");
    const showFb = (msg, ok = false) => {
      if (!fb) return;
      fb.style.display = "block";
      fb.className = ok ? "pw-success-msg" : "pw-error-msg";
      fb.textContent = msg;
    };

    try {
      const updatedRec = await configureTwoFactorPin({
        currentPassword: curPw,
        pin: pinVal,
        enabled: true,
        cloudSecurityMeta: storeState?.adminSecurity,
      });
      ui.serverTwoFactorHint = true;
      if (storeState) storeState.adminSecurity = updatedRec;
      await syncVaultRecordEverywhere(updatedRec);
      renderSecurityTab(root);
      showToast("🔑 2-Step Verification PIN Enabled!");
    } catch (err) {
      showFb(err.message || "Could not enable 2-Step PIN.", false);
    }
  });

  document.getElementById("sec-disable-2fa-btn")?.addEventListener("click", async () => {
    const curPw = document.getElementById("sec-2fa-cur-pw")?.value.trim();
    const fb = document.getElementById("sec-2fa-feedback");
    if (!curPw) {
      if (fb) {
        fb.style.display = "block";
        fb.className = "pw-error-msg";
        fb.textContent = "Enter your current Master Password above first to disable 2FA.";
      }
      return;
    }
    try {
      const updatedRec = await configureTwoFactorPin({
        currentPassword: curPw,
        pin: "",
        enabled: false,
        cloudSecurityMeta: storeState?.adminSecurity,
      });
      ui.serverTwoFactorHint = false;
      if (storeState) storeState.adminSecurity = updatedRec;
      await syncVaultRecordEverywhere(updatedRec);
      renderSecurityTab(root);
      showToast("2-Step Verification Disabled");
    } catch (err) {
      if (fb) {
        fb.style.display = "block";
        fb.className = "pw-error-msg";
        fb.textContent = err.message || "Incorrect password.";
      }
    }
  });
}

// ==========================================================================
// TAB 6: SETTINGS, FREE DOMAIN, PIN SECURITY & GITHUB CLOUD SYNC
// ==========================================================================
function renderSettingsTab(root) {
  const s = storeState.storeInfo || {};
  const settings = storeState.settings || {};
  const ghToken = getDecryptedGitHubToken();
  const hasVaultToken = hasEncryptedGitHubToken();

  root.innerHTML = `
    <div class="dash-two-col">
      <!-- Free Domain & Custom Domain 1-Click Connector -->
      <div class="s-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
          <h3 class="s-panel-title">1. Domains &amp; Free Lifetime Hosting</h3>
          <span class="sp-badge active">🟢 Free SSL + Rs. 0/mo Hosting</span>
        </div>
        <p style="font-size:0.8rem;color:var(--s-muted);margin-bottom:14px;">
          Use your free <code>azeemfashion.github.io</code> address forever, or connect your own <code>.com</code> / <code>.pk</code> domain in 1 click (hosting &amp; HTTPS SSL remain 100% free).
        </p>

        <div class="s-field">
          <label>Primary Custom Domain (e.g. <code>azeemfashion.com</code> or <code>azeemfashion.pk</code>)</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input type="text" id="dom-input" class="s-input" style="flex:1;min-width:200px;" placeholder="azeemfashion.com" value="${esc(
              s.domain || "azeemfashion.github.io"
            )}" />
            <button type="button" class="s-btn-gold" id="save-dom-btn">🌐 Connect Domain Live</button>
          </div>
        </div>

        <div id="dom-connect-feedback" style="display:none;margin-top:10px;padding:10px 12px;border-radius:9px;font-size:0.79rem;"></div>

        <details style="margin-top:12px;padding:11px 13px;border-radius:10px;background:var(--s-surface-2);border:1px solid var(--s-border);font-size:0.77rem;">
          <summary style="cursor:pointer;font-weight:700;color:var(--s-ink);">
            📋 Step-by-Step DNS Records (Copy into GoDaddy / Namecheap / Hostinger / HosterPK)
          </summary>
          <div style="margin-top:10px;line-height:1.55;color:var(--s-muted);">
            Jab aap apna domain khareedein, us website ke <strong>DNS Settings</strong> mein yeh 5 records add karein aur upar <strong>Connect Domain Live</strong> daba dein:
            <table class="s-table" style="font-size:0.74rem;margin-top:8px;">
              <thead><tr><th>Type</th><th>Host / Name</th><th>Value / Points To</th></tr></thead>
              <tbody>
                <tr><td><code>A</code></td><td><code>@</code></td><td><code>185.199.108.153</code></td></tr>
                <tr><td><code>A</code></td><td><code>@</code></td><td><code>185.199.109.153</code></td></tr>
                <tr><td><code>A</code></td><td><code>@</code></td><td><code>185.199.110.153</code></td></tr>
                <tr><td><code>A</code></td><td><code>@</code></td><td><code>185.199.111.153</code></td></tr>
                <tr><td><code>CNAME</code></td><td><code>www</code></td><td><code>azeemfashion.github.io</code></td></tr>
              </tbody>
            </table>
          </div>
        </details>

        <div style="margin-top:12px;padding:12px;border-radius:10px;background:var(--s-surface-2);border:1px solid var(--s-border);font-size:0.78rem;">
          <strong style="display:block;margin-bottom:8px;">Connected Storefront URLs</strong>
          <table class="s-table" style="font-size:0.76rem;">
            <thead><tr><th>Channel</th><th>Live URL</th></tr></thead>
            <tbody>
              <tr><td>Online Store</td><td><code>https://${esc(s.domain || "azeemfashion.github.io")}/</code></td></tr>
              <tr><td>Seller Dashboard</td><td><code>https://${esc(s.domain || "azeemfashion.github.io")}/seller.html</code></td></tr>
              <tr><td>GitHub Repo</td><td><code>azeemfashion/azeemfashion.github.io</code></td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Admin Security & UI Mode -->
      <div class="s-panel">
        <h3 class="s-panel-title" style="margin-bottom:6px;">2. Admin Security &amp; Appearance</h3>
        <p style="font-size:0.8rem;color:var(--s-muted);margin-bottom:14px;">
          <code>/seller.html</code> is protected by a Zero-DOM Pre-Auth Gate, PBKDF2-SHA256 (210k), and AES-256-GCM encryption. Manage passwords &amp; 2FA in <strong>Security</strong>.
        </p>

        <div style="padding:12px;border-radius:10px;background:var(--s-surface-2);border:1px solid var(--s-border);margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <span style="font-size:0.82rem;font-weight:600;">🛡️ Zero-Trust Vault Protection</span>
          <span class="sp-badge active">🟢 Active (PBKDF2 + AES-256)</span>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
          <button type="button" class="s-btn-gold" id="open-security-tab-btn">🔒 Security &amp; 2FA Center</button>
          <button type="button" class="s-btn-outline" id="settings-toggle-dark">
            ${ui.adminDark ? "☀️ Switch to Seller Dashboard Light UI" : "🌙 Switch to Couture Dark UI"}
          </button>
        </div>
      </div>
    </div>

    <!-- GitHub Pages 1-Click Cloud Sync + JSON Backup -->
    <div class="s-panel">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px;">
        <h3 class="s-panel-title">3. GitHub Pages Direct Cloud Sync (AES-256-GCM Encrypted Vault)</h3>
        <span class="sp-badge ${ghToken || hasVaultToken ? "active" : "amber"}">${
    ghToken ? "🟢 AES-256 Token Unlocked" : hasVaultToken ? "🔒 Vault Saved" : "Connect Token Below"
  }</span>
      </div>
      <p style="font-size:0.8rem;color:var(--s-muted);margin-bottom:14px;">
        Your GitHub token is encrypted with <strong>AES-256-GCM</strong> using your Seller password — never stored in plaintext. Edits push live to <strong>https://${esc(
          s.domain || "azeemfashion.github.io"
        )}</strong>.
      </p>

      <div class="form-grid-3">
        <div class="s-field">
          <label>GitHub Repository</label>
          <input type="text" id="gh-repo" class="s-input" value="${esc(
            settings.githubRepo || "azeemfashion/azeemfashion.github.io"
          )}" />
        </div>
        <div class="s-field">
          <label>Branch</label>
          <input type="text" id="gh-branch" class="s-input" value="${esc(
            settings.githubBranch || "main"
          )}" />
        </div>
        <div class="s-field">
          <label>GitHub Personal Access Token (AES-256 Encrypted)</label>
          <input type="password" id="gh-token" class="s-input" value="${esc(
            ghToken
          )}" placeholder="ghp_xxxxxxxxxxxx" autocomplete="off" />
        </div>
      </div>

      <div id="gh-deploy-result" style="display:none;margin:10px 0;padding:12px 14px;border-radius:10px;background:var(--s-accent-emerald-bg);color:var(--s-accent-emerald-ink);font-size:0.82rem;"></div>

      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
        <button type="button" class="s-btn-gold" id="gh-publish-btn">
          🚀 Encrypt &amp; Publish Live to azeemfashion.github.io
        </button>
        <button type="button" class="s-btn-outline" id="export-backup-btn">
          ⬇ Export Store Backup (.json)
        </button>
        <label class="s-btn-outline" style="cursor:pointer;">
          ⬆ Import Backup (.json)
          <input type="file" id="import-backup-file" accept=".json,application/json" style="display:none;" />
        </label>
        <button type="button" class="s-btn-danger" id="factory-reset-btn" style="margin-left:auto;">
          Reset Factory Defaults
        </button>
      </div>
    </div>
  `;

  document.getElementById("save-dom-btn")?.addEventListener("click", async () => {
    const rawVal = document.getElementById("dom-input")?.value || "";
    const domain = rawVal
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "");
    const fb = document.getElementById("dom-connect-feedback");

    if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
      if (fb) {
        fb.style.display = "block";
        fb.style.background = "rgba(231,76,60,0.12)";
        fb.style.color = "#e74c3c";
        fb.textContent = "❌ Please enter a valid domain like azeemfashion.com or azeemfashion.pk";
      }
      return;
    }

    const btn = document.getElementById("save-dom-btn");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "⏳ Connecting...";
    }

    await saveThemeAndStore({ storeInfo: { ...storeState.storeInfo, domain } });

    const token =
      document.getElementById("gh-token")?.value.trim() || getDecryptedGitHubToken();
    const repo =
      document.getElementById("gh-repo")?.value.trim() ||
      storeState.settings?.githubRepo ||
      "azeemfashion/azeemfashion.github.io";
    const branch =
      document.getElementById("gh-branch")?.value.trim() ||
      storeState.settings?.githubBranch ||
      "main";

    let ghConnected = false;
    let ghErr = "";

    if (token && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
      try {
        const cnameUrl = `https://api.github.com/repos/${repo}/contents/CNAME`;
        const existingRes = await fetch(`${cnameUrl}?ref=${encodeURIComponent(branch)}`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
        });
        const existingSha = existingRes.ok ? (await existingRes.json()).sha : undefined;

        if (domain === "azeemfashion.github.io" || domain.endsWith(".github.io")) {
          if (existingSha) {
            await fetch(cnameUrl, {
              method: "DELETE",
              headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/vnd.github+json",
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                message: "Reset custom domain CNAME to default GitHub Pages",
                sha: existingSha,
                branch,
              }),
            });
          }
          await fetch(`https://api.github.com/repos/${repo}/pages`, {
            method: "PUT",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/vnd.github+json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ cname: null }),
          }).catch(() => {});
        } else {
          const putBody = {
            message: `Connect custom domain ${domain} via Seller Dashboard`,
            content: btoa(domain + "\n"),
            branch,
          };
          if (existingSha) putBody.sha = existingSha;

          const putRes = await fetch(cnameUrl, {
            method: "PUT",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/vnd.github+json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify(putBody),
          });
          if (!putRes.ok) {
            const errData = await putRes.json().catch(() => ({}));
            throw new Error(errData.message || `GitHub API error (${putRes.status})`);
          }

          await fetch(`https://api.github.com/repos/${repo}/pages`, {
            method: "PUT",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/vnd.github+json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ cname: domain, https_enforced: true }),
          }).catch(() => {});
        }
        ghConnected = true;
      } catch (err) {
        ghErr = err.message || "Could not write CNAME to GitHub.";
      }
    }

    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    renderSettingsTab(root);
    updateShellBadges();

    const fbAfter = document.getElementById("dom-connect-feedback");
    if (fbAfter) {
      fbAfter.style.display = "block";
      if (ghConnected) {
        fbAfter.style.background = "var(--s-accent-emerald-bg)";
        fbAfter.style.color = "var(--s-accent-emerald-ink)";
        fbAfter.innerHTML = `✅ <strong>${esc(
          domain
        )}</strong> connected to GitHub Pages (CNAME + Free SSL requested)! Make sure the 5 DNS records below are added in your domain registrar.`;
      } else if (ghErr) {
        fbAfter.style.background = "rgba(245,176,65,0.16)";
        fbAfter.style.color = "#d68910";
        fbAfter.textContent = `⚠️ Saved locally, but GitHub CNAME failed: ${ghErr}`;
      } else {
        fbAfter.style.background = "rgba(245,176,65,0.16)";
        fbAfter.style.color = "#d68910";
        fbAfter.textContent =
          "ℹ️ Domain saved in dashboard! Paste your GitHub Token in Box 3 below and click 'Connect Domain Live' again to auto-link CNAME + Free SSL on GitHub.";
      }
    }
    showToast(`Domain updated to ${domain}`);
  });

  document.getElementById("open-security-tab-btn")?.addEventListener("click", () => {
    switchTab("security");
  });

  document.getElementById("settings-toggle-dark")?.addEventListener("click", () => {
    ui.adminDark = !ui.adminDark;
    localStorage.setItem("af_admin_theme", ui.adminDark ? "dark" : "light");
    applyAdminAppearance();
    renderSettingsTab(root);
  });

  document.getElementById("gh-publish-btn")?.addEventListener("click", async () => {
    const repo = document.getElementById("gh-repo").value.trim();
    const branch = document.getElementById("gh-branch").value.trim() || "main";
    const token = document.getElementById("gh-token").value.trim();
    const resBox = document.getElementById("gh-deploy-result");

    await storeEncryptedGitHubToken(token);
    setRuntimeAdminSession({ ghToken: token, apiToken: getApiSessionToken() });
    localStorage.setItem("af_gh_repo", repo);
    updateShellBadges();

    await saveThemeAndStore({
      settings: { ...storeState.settings, githubRepo: repo, githubBranch: branch },
    });

    if (!token || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
      showToast("Paste a valid GitHub Token (ghp_...) and owner/repo first!");
      return;
    }

    try {
      showToast("Publishing catalog & theme to " + repo + "...");
      if (isLiveApiConnected()) {
        const reqHeaders = { "Content-Type": "application/json" };
        if (getApiSessionToken()) {
          reqHeaders.Authorization = `Bearer ${getApiSessionToken()}`;
        }
        const fullPush = await fetch("./api/deploy-github", {
          method: "POST",
          headers: reqHeaders,
          body: JSON.stringify({ repo, branch, token }),
        });
        const data = await fullPush.json();
        if (!fullPush.ok) throw new Error(data.error || "GitHub push failed");
        if (resBox) {
          resBox.style.display = "block";
          resBox.innerHTML = `✅ <strong>Published Live!</strong> Customer Store: <a href="${esc(
            data.liveUrl
          )}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;font-weight:700;">${esc(
            data.liveUrl
          )}</a>`;
        }
        showToast("Published live to " + data.liveUrl);
        return;
      }

      const cleanStoreInfo = { ...(storeState.storeInfo || {}) };
      delete cleanStoreInfo.adminPasswordHash;
      delete cleanStoreInfo.adminPasswordUpdatedAt;

      const publicPayload = {
        version: 2,
        updatedAt: new Date().toISOString(),
        storeInfo: cleanStoreInfo,
        theme: storeState.theme,
        collections: storeState.collections,
        trouserVariants: storeState.trouserVariants,
        products: storeState.products,
      };
      const contentBase64 = btoa(
        unescape(encodeURIComponent(JSON.stringify(publicPayload, null, 2)))
      );
      const apiUrl = `https://api.github.com/repos/${repo}/contents/data/public-catalog.json`;

      let sha = undefined;
      const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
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
          message: "Update Azeem Fashion products & theme from Seller Dashboard",
          content: contentBase64,
          branch,
          ...(sha ? { sha } : {}),
        }),
      });

      if (!putRes.ok) {
        const errTxt = await putRes.text();
        throw new Error(errTxt);
      }
      if (resBox) {
        resBox.style.display = "block";
        resBox.innerHTML = `✅ <strong>Synced live to https://${esc(
          s.domain || "azeemfashion.github.io"
        )}/</strong>`;
      }
      showToast("Published live to GitHub Pages!");
    } catch (err) {
      alert("GitHub Publish Error: " + err.message);
    }
  });

  document.getElementById("export-backup-btn")?.addEventListener("click", () => {
    const safeExport = { ...(storeState || {}) };
    delete safeExport.adminSecurity;
    const blob = new Blob([JSON.stringify(safeExport, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `azeem-fashion-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    showToast("Downloaded store backup JSON");
  });

  document.getElementById("import-backup-file")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt);
      await importFullState(parsed);
      storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
      showToast("Backup restored live!");
      renderActiveTab();
    } catch (err) {
      alert("Invalid backup JSON file: " + err.message);
    }
  });

  document.getElementById("factory-reset-btn")?.addEventListener("click", async () => {
    if (
      !confirm(
        "Reset all products, collections, and theme back to Azeem Fashion factory defaults?"
      )
    ) {
      return;
    }
    storeState = await resetStoreToDefaults();
    showToast("Restored factory defaults!");
    renderActiveTab();
  });
}

// ==========================================================================
// MODAL CLOSERS & GLOBAL ZERO-TRUST ADMIN INIT
// ==========================================================================
function closeModals() {
  document.getElementById("s-backdrop")?.classList.remove("open");
  document.getElementById("product-modal")?.classList.remove("open");
  document.getElementById("collection-modal")?.classList.remove("open");
  document.getElementById("manual-order-modal")?.classList.remove("open");
  document.getElementById("customer-modal")?.classList.remove("open");
  document.getElementById("cmd-search-modal")?.classList.remove("open");
}

let pendingHashToken = "";
function capturePendingHashToken() {
  if (window.location.hash && window.location.hash.startsWith("#connect=")) {
    pendingHashToken = decodeURIComponent(window.location.hash.slice("#connect=".length)).trim();
    history.replaceState(null, "", window.location.pathname + window.location.search);
    if (ui.unlocked && isVaultUnlocked() && pendingHashToken) {
      const tok = pendingHashToken;
      pendingHashToken = "";
      storeEncryptedGitHubToken(tok).then(() => {
        localStorage.setItem("af_gh_repo", "azeemfashion/azeemfashion.github.io");
        setRuntimeAdminSession({ ghToken: tok, apiToken: getApiSessionToken() });
        updateShellBadges();
        if (ui.activeTab === "settings" || ui.activeTab === "dashboard") renderActiveTab();
        showToast("✅ GitHub Token Encrypted (AES-256-GCM) & Connected!");
      });
    }
  }
}

window.addEventListener("hashchange", capturePendingHashToken);

document.addEventListener("DOMContentLoaded", async () => {
  applyAdminAppearance();
  capturePendingHashToken();

  // Probe server 2FA hint if running on live Node backend (never exposes data before auth!)
  if (!/\.github\.io$/i.test(window.location.hostname || "")) {
    try {
      const metaRes = await fetch("./api/auth/meta", { cache: "no-store" });
      if (metaRes.ok) {
        const meta = await metaRes.json();
        ui.serverTwoFactorHint = Boolean(meta.twoFactorEnabled);
      }
    } catch (_) {}
  }

  // Enforce Zero-DOM Pre-Auth Gate before any state or view is mounted
  checkPinLock();

  // Start Idle Auto-Lock Watchdog (default 15m inactivity)
  startIdleWatchdog(() => {
    lockSellerDashboard("Idle Auto-Lock");
    showToast("🔒 Auto-locked Seller Dashboard due to inactivity");
  });

  // Tab navigation buttons (gated by switchTab -> isVaultUnlocked)
  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
  });

  // Mobile slide-out sidebar drawer
  document.getElementById("mob-sidebar-toggle")?.addEventListener("click", () => {
    if (!ui.unlocked || !isVaultUnlocked()) return;
    const sb = document.getElementById("seller-sidebar");
    const bd = document.getElementById("mob-drawer-backdrop");
    const open = !sb?.classList.contains("mob-open");
    sb?.classList.toggle("mob-open", open);
    bd?.classList.toggle("open", open);
  });
  document.getElementById("mob-drawer-backdrop")?.addEventListener("click", closeMobileSidebar);

  // Light / Dark Shopify Admin Mode toggle
  document.getElementById("toggle-admin-theme-btn")?.addEventListener("click", () => {
    if (!ui.unlocked || !isVaultUnlocked()) return;
    ui.adminDark = !ui.adminDark;
    localStorage.setItem("af_admin_theme", ui.adminDark ? "dark" : "light");
    applyAdminAppearance();
    if (ui.activeTab === "settings") renderActiveTab();
  });

  // Sync status badge -> jump to Settings
  document.getElementById("sync-status-badge")?.addEventListener("click", () => {
    switchTab("settings");
  });

  // Notifications bell popover
  document.getElementById("sgb-notif-btn")?.addEventListener("click", (e) => {
    if (!ui.unlocked || !isVaultUnlocked()) return;
    e.stopPropagation();
    const pop = document.getElementById("sgb-notif-popover");
    if (!pop) return;
    const nextOpen = !pop.classList.contains("open");
    if (nextOpen) renderNotifPopover();
    pop.classList.toggle("open", nextOpen);
  });

  document.addEventListener("click", (e) => {
    const pop = document.getElementById("sgb-notif-popover");
    if (pop?.classList.contains("open") && !e.target.closest(".sgb-notif-wrap")) {
      pop.classList.remove("open");
    }
  });

  // Global Command Search (Click + Ctrl/Cmd+K)
  document.getElementById("open-cmd-search-btn")?.addEventListener("click", openCommandSearch);
  document.getElementById("close-cmd-modal")?.addEventListener("click", closeModals);
  document.getElementById("cmd-search-input")?.addEventListener("input", (e) => {
    if (!ui.unlocked || !isVaultUnlocked()) return;
    renderCommandResults(e.target.value);
  });

  document.getElementById("top-add-product-btn")?.addEventListener("click", () => {
    if (!ui.unlocked || !isVaultUnlocked()) return;
    openProductModal(null);
  });
  document.getElementById("close-product-modal")?.addEventListener("click", closeModals);
  document.getElementById("close-collection-modal")?.addEventListener("click", closeModals);
  document.getElementById("close-manual-order-modal")?.addEventListener("click", closeModals);
  document.getElementById("close-customer-modal")?.addEventListener("click", closeModals);
  document.getElementById("s-backdrop")?.addEventListener("click", closeModals);

  document.getElementById("top-lock-admin-btn")?.addEventListener("click", () => {
    lockSellerDashboard("Top Lock Button");
    showToast("🔒 Seller Dashboard Locked");
  });

  document.getElementById("pin-unlock-eye")?.addEventListener("click", () => {
    const inp = document.getElementById("pin-unlock-input");
    if (!inp) return;
    inp.type = inp.type === "password" ? "text" : "password";
    inp.focus();
  });

  document.getElementById("pin-2fa-eye")?.addEventListener("click", () => {
    const inp = document.getElementById("pin-2fa-input");
    if (!inp) return;
    inp.type = inp.type === "password" ? "text" : "password";
    inp.focus();
  });

  document.getElementById("pin-unlock-input")?.addEventListener("input", () => {
    const errEl = document.getElementById("pin-unlock-error");
    if (errEl && !getLockoutStatus().locked) errEl.style.display = "none";
  });

  document.getElementById("pin-2fa-input")?.addEventListener("input", () => {
    const errEl = document.getElementById("pin-unlock-error");
    if (errEl && !getLockoutStatus().locked) errEl.style.display = "none";
  });

  document.getElementById("pin-unlock-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const inp = document.getElementById("pin-unlock-input");
    const pinInp = document.getElementById("pin-2fa-input");
    const twoFaWrap = document.getElementById("pin-2fa-wrap");
    const errEl = document.getElementById("pin-unlock-error");
    const submitBtn = document.getElementById("pin-unlock-submit-btn");

    const entered = (inp?.value || "").trim();
    const enteredPin = (pinInp?.value || "").trim();

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "🔐 Verifying Vault...";
    }

    let serverSessionToken = "";
    let serverAdminSecurity = null;

    // 1. If connected to live Node API server, authenticate with server first
    if (!/\.github\.io$/i.test(window.location.hostname || "")) {
      try {
        const authRes = await fetch("./api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ password: entered, twoFactorPin: enteredPin }),
        });
        if (authRes.status === 401 || authRes.status === 429) {
          const authErr = await authRes.json().catch(() => ({}));
          if (authErr.needsTwoFactor) {
            ui.serverTwoFactorHint = true;
            if (twoFaWrap) twoFaWrap.style.display = "block";
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.textContent = "🔒 Verify & Unlock Dashboard";
            }
            if (errEl) {
              errEl.style.display = "block";
              errEl.textContent = "🔑 Enter your 2-Step Security PIN below.";
            }
            pinInp?.focus();
            return;
          }
        } else if (authRes.ok) {
          const authData = await authRes.json();
          serverSessionToken = authData.sessionToken || "";
          serverAdminSecurity = authData.adminSecurity || null;
        }
      } catch (_) {
        // Static server fallback
      }
    }

    // 2. Cryptographic PBKDF2-SHA256 (210k) + AES-256-GCM Vault Verification
    const result = await verifyAndUnlockVault({
      password: entered,
      twoFactorPin: enteredPin,
      cloudSecurityMeta: serverAdminSecurity,
    });

    if (!result.ok) {
      if (submitBtn) {
        submitBtn.disabled = Boolean(result.locked);
        submitBtn.textContent = "🔒 Verify & Unlock Dashboard";
      }
      if (result.needsTwoFactor && twoFaWrap) {
        twoFaWrap.style.display = "block";
        pinInp?.focus();
      } else {
        inp?.select();
      }
      if (errEl) {
        errEl.style.display = "block";
        errEl.textContent = result.error || "Incorrect email or password.";
      }
      if (result.locked) updateLockoutBannerUI();
      showToast(result.error || "Incorrect email or password.");
      return;
    }

    // 3. Authenticated! Mount Admin State & Decrypt Cloud Session in RAM
    setApiSessionToken(serverSessionToken);
    if (pendingHashToken) {
      const tok = pendingHashToken;
      pendingHashToken = "";
      await storeEncryptedGitHubToken(tok);
      localStorage.setItem("af_gh_repo", "azeemfashion/azeemfashion.github.io");
    }

    setRuntimeAdminSession({
      ghToken: getDecryptedGitHubToken(),
      apiToken: serverSessionToken,
    });

    if (serverSessionToken && result.vaultRecord) {
      await syncVaultRecordEverywhere(result.vaultRecord);
    }

    ui.unlocked = true;
    if (inp) inp.value = "";
    if (pinInp) pinInp.value = "";
    if (errEl) errEl.style.display = "none";
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "🔒 Verify & Unlock Dashboard";
    }

    storeState = await loadStoreState({ includeOrders: true, forceRefresh: true });
    if (result.vaultRecord && storeState) {
      storeState.adminSecurity = result.vaultRecord;
    }
    checkPinLock();
    renderActiveTab();
    refreshVisitorAnalytics(true);
    startVisitorLiveRefreshLoop();

    // v109: the factory default password must be replaced before the dashboard can be used
    if (isUsingDefaultPassword(result.vaultRecord)) {
      showForcedPasswordChange(entered);
    }

    if (typeof liveSubUnsubscribe === "function") liveSubUnsubscribe();
    liveSubUnsubscribe = subscribeToLiveUpdates(
      (freshState) => {
        if (!ui.unlocked || !isVaultUnlocked()) return;
        const prevOrdersLen = (storeState?.orders || []).length;
        storeState = freshState;
        updateShellBadges();
        if ((freshState.orders || []).length > prevOrdersLen) {
          showToast("🛍️ New customer order just arrived!");
          if (ui.activeTab === "dashboard" || ui.activeTab === "orders") {
            renderActiveTab();
          }
        }
      },
      { includeOrders: true }
    );

    showToast("🔓 Vault Decrypted — Seller Dashboard Unlocked!");
  });

  document.addEventListener("keydown", (e) => {
    if (!ui.unlocked || !isVaultUnlocked()) return;
    // Instant Panic Lock: Ctrl + Shift + L (or Cmd + Shift + L)
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      lockSellerDashboard("Keyboard Shortcut Ctrl+Shift+L");
      showToast("🔒 Instant Panic Lock Activated!");
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openCommandSearch();
    } else if (e.key === "Escape") {
      closeModals();
      document.getElementById("sgb-notif-popover")?.classList.remove("open");
    }
  });
});
