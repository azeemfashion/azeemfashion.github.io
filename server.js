// Azeem Fashion — Hardened Zero-Trust Storefront, Seller Dashboard API & Live Sync Server
// Binds to 0.0.0.0:3000 (accepts preview hosts/origins & iframe embedding safely)

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);
import {
  STORE_INFO,
  COLLECTIONS,
  TROUSER_COLOR_VARIANTS,
  PRODUCTS,
  DEFAULT_THEME,
} from "./js/catalog.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "store-db.json");
const PUBLIC_SNAPSHOT_FILE = path.join(DATA_DIR, "public-catalog.json");
const UPLOADS_DIR = path.join(__dirname, "images", "uploads");

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// ============================================================================
// CRYPTOGRAPHIC AUTH (MEMORY-HARD SCRYPT / PBKDF2-600K + OIDC JWT) & RATE LIMITER
// ============================================================================
const PBKDF2_ITERATIONS = 600000;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, maxmem: 32 * 1024 * 1024 };
const DEFAULT_SALT_HEX = "a94f71c83e12d05b98e47a11c3609f2d";
const DEFAULT_HASH_HEX = "f75b4e4e6db7e230835c553f9934bfdfdeb4a08af33651f844f6e30a598a7fa9";

const adminSessions = new Map(); // token -> { createdAt, lastSeenAt, ip }
const loginAttemptsByIp = new Map(); // ip -> { fails, lockedUntil }
const orderRateByIp = new Map(); // ip -> number[]
const apiBurstByIp = new Map(); // ip -> number[]
const courierRateByIp = new Map(); // ip -> number[]

// Optional Clerk / Firebase Auth / Auth0 OIDC RS256 JWT Verification (env-configured)
const OIDC_ISSUER = String(process.env.AUTH_ISSUER || "").trim().replace(/\/+$/, "");
const OIDC_AUDIENCE = String(process.env.AUTH_AUDIENCE || "").trim();
const OIDC_JWKS_URL = String(
  process.env.AUTH_JWKS_URL ||
    (OIDC_ISSUER ? `${OIDC_ISSUER}/.well-known/jwks.json` : "")
).trim();
const oidcJwkCache = { fetchedAt: 0, keysByKid: new Map() };

const ALLOWED_PAYMENT_METHODS = new Set([
  "Cash on Delivery (COD)",
  "WhatsApp Direct Order",
  "Bank Transfer / JazzCash / EasyPaisa",
  "Store Pickup (Basera Mall)",
]);

const SESSION_IDLE_MS = 30 * 60 * 1000; // 30 min idle
const SESSION_MAX_MS = 8 * 60 * 60 * 1000; // 8 hours max

const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://connect.facebook.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https:",
  "frame-src 'self' https://www.google.com https://maps.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://wa.me https://api.whatsapp.com",
].join("; ");

const BASE_SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  "Content-Security-Policy": CSP_HEADER,
};

function getClientIp(req) {
  const xff = String(req.headers["x-forwarded-for"] || "")
    .split(",")[0]
    .trim();
  return xff || req.socket?.remoteAddress || "unknown";
}

function timingSafeHexEqual(hexA, hexB) {
  try {
    const a = Buffer.from(String(hexA || ""), "hex");
    const b = Buffer.from(String(hexB || ""), "hex");
    if (a.length === 0 || a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch (_) {
    return false;
  }
}

function derivePbkdf2HexNode(secret, saltHex, iterations = PBKDF2_ITERATIONS) {
  return crypto
    .pbkdf2Sync(String(secret || ""), Buffer.from(saltHex, "hex"), iterations, 32, "sha256")
    .toString("hex");
}

// Memory-hard scrypt KDF (RFC 7914 — GPU/ASIC-resistant class alongside Argon2id & Bcrypt)
function hashSecretScrypt(secret, saltHex = crypto.randomBytes(16).toString("hex")) {
  const key = crypto.scryptSync(
    String(secret || ""),
    Buffer.from(saltHex, "hex"),
    64,
    SCRYPT_PARAMS
  );
  return {
    saltHex,
    scryptHash: `scrypt$${SCRYPT_PARAMS.N}$${SCRYPT_PARAMS.r}$${SCRYPT_PARAMS.p}$${saltHex}$${key.toString("hex")}`,
  };
}

function verifyServerSecret(secret, storedHash, fallbackSaltHex = "", fallbackIter = 210000) {
  const raw = String(storedHash || "");
  if (raw.startsWith("scrypt$")) {
    const parts = raw.split("$");
    if (parts.length === 6) {
      const [, nStr, rStr, pStr, sHex, expectedHex] = parts;
      const derived = crypto
        .scryptSync(String(secret || ""), Buffer.from(sHex, "hex"), 64, {
          N: Number(nStr) || 16384,
          r: Number(rStr) || 8,
          p: Number(pStr) || 1,
          maxmem: 64 * 1024 * 1024,
        })
        .toString("hex");
      return { ok: timingSafeHexEqual(derived, expectedHex), needsUpgrade: false };
    }
    return { ok: false, needsUpgrade: false };
  }
  const candidate = derivePbkdf2HexNode(secret, fallbackSaltHex, Number(fallbackIter) || 210000);
  const ok = timingSafeHexEqual(candidate, raw);
  return { ok, needsUpgrade: ok };
}

function isSafeAssetUrl(val) {
  const s = String(val || "").trim();
  if (!s) return true;
  if (/^(javascript|vbscript|file):/i.test(s)) return false;
  if (/^data:/i.test(s) && !/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(s)) return false;
  return s.length <= 500;
}

function checkWindowRateLimit(map, key, limit, windowMs) {
  const now = Date.now();
  if (map.size > 4000) {
    for (const [k, arr] of map.entries()) {
      const active = arr.filter((t) => now - t < windowMs);
      if (active.length) map.set(k, active);
      else map.delete(k);
    }
  }
  const recent = (map.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    const retrySec = Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
    return { allowed: false, retrySec };
  }
  recent.push(now);
  map.set(key, recent);
  return { allowed: true, retrySec: 0 };
}

async function ensureOidcJwksLoaded() {
  if (!OIDC_JWKS_URL) return;
  const now = Date.now();
  if (oidcJwkCache.keysByKid.size > 0 && now - oidcJwkCache.fetchedAt < 60 * 60 * 1000) return;
  try {
    const res = await fetch(OIDC_JWKS_URL, { headers: { Accept: "application/json" } });
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data?.keys)) {
      const next = new Map();
      for (const jwk of data.keys) {
        if (jwk.kid && jwk.kty === "RSA") {
          next.set(jwk.kid, crypto.createPublicKey({ key: jwk, format: "jwk" }));
        }
      }
      oidcJwkCache.keysByKid = next;
      oidcJwkCache.fetchedAt = now;
    }
  } catch (_) {}
}

function verifyExternalOidcJwtSync(jwtToken) {
  if (!OIDC_ISSUER || oidcJwkCache.keysByKid.size === 0) return false;
  const parts = String(jwtToken || "").split(".");
  if (parts.length !== 3) return false;
  try {
    const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (header.alg !== "RS256" || !header.kid) return false;
    const pubKey = oidcJwkCache.keysByKid.get(header.kid);
    if (!pubKey) return false;
    const sigOk = crypto.verify(
      "RSA-SHA256",
      Buffer.from(`${parts[0]}.${parts[1]}`),
      pubKey,
      Buffer.from(parts[2], "base64url")
    );
    if (!sigOk) return false;
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.exp && Number(payload.exp) < nowSec) return false;
    if (String(payload.iss || "").replace(/\/+$/, "") !== OIDC_ISSUER) return false;
    if (OIDC_AUDIENCE) {
      const audList = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
      if (!audList.includes(OIDC_AUDIENCE)) return false;
    }
    return true;
  } catch (_) {
    return false;
  }
}

function sanitizeText(val, maxLen = 400) {
  return String(val ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F<>]/g, "")
    .trim()
    .slice(0, maxLen);
}

function stripPublicStoreInfo(storeInfo) {
  const clean = { ...(storeInfo || {}) };
  delete clean.adminPasswordHash;
  delete clean.adminPasswordUpdatedAt;
  return clean;
}

function hasValidImageMagicBytes(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "png";
  }
  // WebP: RIFF....WEBP
  if (
    buf.slice(0, 4).toString("ascii") === "RIFF" &&
    buf.slice(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

function isAdminAuthenticated(req) {
  const auth = String(req.headers.authorization || "");
  if (!auth.startsWith("Bearer ")) return false;
  const token = auth.slice(7).trim();
  if (!token) return false;
  if (token.split(".").length === 3 && verifyExternalOidcJwtSync(token)) {
    return true;
  }
  if (token.length < 48) return false;
  const sess = adminSessions.get(token);
  if (!sess) return false;
  const now = Date.now();
  if (now - sess.lastSeenAt > SESSION_IDLE_MS || now - sess.createdAt > SESSION_MAX_MS) {
    adminSessions.delete(token);
    return false;
  }
  sess.lastSeenAt = now;
  return true;
}

function buildCorsHeaders(req, allowAuth = false) {
  const origin = String(req.headers.origin || "");
  const host = String(req.headers.host || "");
  let allowedOrigin = "";
  if (origin) {
    try {
      const u = new URL(origin);
      if (
        u.host === host ||
        u.hostname === "localhost" ||
        u.hostname === "127.0.0.1" ||
        u.hostname === "azeemfashion.github.io" ||
        u.hostname.endsWith(".e2b.app")
      ) {
        allowedOrigin = origin;
      }
    } catch (_) {}
  }
  const headers = { ...BASE_SECURITY_HEADERS };
  if (allowedOrigin) {
    headers["Access-Control-Allow-Origin"] = allowedOrigin;
    headers["Vary"] = "Origin";
    headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS";
    headers["Access-Control-Allow-Headers"] = allowAuth
      ? "Content-Type, Accept, Authorization"
      : "Content-Type, Accept";
  }
  return headers;
}

function buildInitialDb() {
  return {
    version: 2,
    updatedAt: new Date().toISOString(),
    storeInfo: structuredClone(STORE_INFO),
    theme: structuredClone(DEFAULT_THEME),
    collections: structuredClone(COLLECTIONS),
    trouserVariants: structuredClone(TROUSER_COLOR_VARIANTS),
    products: PRODUCTS.map((p) => ({
      inStock: true,
      stockQty: 15,
      ...structuredClone(p),
    })),
    orders: [
      {
        orderId: "AF-1001",
        createdAt: "2026-12-05T11:20:00.000Z",
        createdAtPKT: "05 Dec 2026, 04:20 PM",
        status: "Confirmed",
        source: "Website (azeemfashions.com)",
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
        source: "Website (azeemfashions.com)",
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
    adminSecurity: {
      v: 2,
      alg: "PBKDF2-SHA256",
      iter: PBKDF2_ITERATIONS,
      pwSalt: DEFAULT_SALT_HEX,
      pwHash: DEFAULT_HASH_HEX,
      twoFactorEnabled: false,
      pinSalt: "",
      pinHash: "",
      updatedAt: 0,
    },
    settings: {
      pinEnabled: true,
      orderCounter: 1002,
      githubRepo: "azeemfashion/azeemfashion.github.io",
      githubBranch: "main",
    },
  };
}

let db = null;

function persistDb() {
  const prevTs = Date.parse(db.updatedAt || "") || 0;
  db.updatedAt = new Date(Math.max(Date.now(), prevTs + 1000)).toISOString();
  db.version = Math.max(Number(db.version || 0), 83);
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), { encoding: "utf8", mode: 0o600 });
  const publicSnapshot = {
    version: db.version,
    updatedAt: db.updatedAt,
    storeInfo: stripPublicStoreInfo(db.storeInfo),
    theme: db.theme,
    collections: db.collections,
    trouserVariants: db.trouserVariants,
    products: db.products,
  };
  fs.writeFileSync(PUBLIC_SNAPSHOT_FILE, JSON.stringify(publicSnapshot, null, 2), "utf8");
}

function loadDb() {
  const retiredIdRe = /^(af-jm-0[1-8]|af-3p-0[2-8]|af-l2-0[1-8]|af-cs-0[1-8]|af-lm-0[1-8]|af-tp-0[1-8]|af-l3-0[1-8]|af-kr-0[1-9]|af-fs-0[1-8]|af-kp-0[1-8]|af-ke-0[1-8])$/i;
  const retiredCols = new Set(["top", "lawn-3pcs", "kaftaan-embroided-3pcs"]);
  if (fs.existsSync(DB_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
      if (Array.isArray(parsed.collections)) {
        parsed.collections = parsed.collections.filter((c) => !retiredCols.has(String(c?.id || "").toLowerCase()));
      }
      if (Array.isArray(parsed.products)) {
        parsed.products = parsed.products.filter(
          (p) => !retiredIdRe.test(String(p?.id || "")) && !retiredCols.has(String(p?.collectionId || "").toLowerCase())
        );
      }
      const defaults = buildInitialDb();
      db = {
        ...defaults,
        ...parsed,
        storeInfo: stripPublicStoreInfo({
          ...defaults.storeInfo,
          ...(parsed.storeInfo || {}),
          domain: parsed.storeInfo?.domain || "azeemfashions.com",
        }),
        theme: { ...defaults.theme, ...(parsed.theme || {}) },
        adminSecurity: { ...defaults.adminSecurity, ...(parsed.adminSecurity || {}) },
        settings: { ...defaults.settings, ...(parsed.settings || {}) },
      };
      delete db.settings.sellerPin;
      persistDb();
      return;
    } catch (err) {
      console.error("Reinitializing DB after read error:", err);
    }
  }
  db = buildInitialDb();
  persistDb();
}

loadDb();

const sseClients = new Set();

function broadcastUpdate(reason = "updated") {
  const payload = `event: update\ndata: ${JSON.stringify({ reason, updatedAt: db.updatedAt })}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch (_) {
      sseClients.delete(res);
    }
  }
}

function getPublicState() {
  return {
    version: db.version,
    updatedAt: db.updatedAt,
    storeInfo: stripPublicStoreInfo(db.storeInfo),
    theme: db.theme,
    collections: db.collections,
    trouserVariants: db.trouserVariants,
    products: db.products,
  };
}

function getSanitizedAdminState() {
  return {
    ...db,
    storeInfo: stripPublicStoreInfo(db.storeInfo),
  };
}

function sendJson(req, res, status, data, allowAuth = true) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    ...buildCorsHeaders(req, allowAuth),
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function requireAdminAuth(req, res) {
  if (!isAdminAuthenticated(req)) {
    sendJson(req, res, 401, { error: "Unauthorized — valid Seller session required." });
    return false;
  }
  return true;
}

function readJsonBody(req, maxBytes = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch (_) {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

// Block direct HTTP access to server internals, private DB, scripts & dotfiles
function isBlockedStaticPath(relPath) {
  const norm = relPath.replace(/\\/g, "/").toLowerCase();
  if (norm.split("/").some((seg) => seg.startsWith(".") && seg !== ".nojekyll")) return true;
  if (
    norm === "/server.js" ||
    norm === "/seller-gateway.js" ||
    norm === "/package.json" ||
    norm === "/package-lock.json" ||
    norm === "/vercel.json" ||
    norm.startsWith("/scripts/") ||
    (norm.startsWith("/data/") && norm !== "/data/public-catalog.json")
  ) {
    return true;
  }
  return false;
}

function listAllStoreImages() {
  const results = [];
  const mainImgDir = path.join(__dirname, "images");
  if (fs.existsSync(mainImgDir)) {
    for (const f of fs.readdirSync(mainImgDir)) {
      if (/\.(jpe?g|png|webp)$/i.test(f)) {
        results.push(`./images/${f}`);
      }
    }
  }
  if (fs.existsSync(UPLOADS_DIR)) {
    for (const f of fs.readdirSync(UPLOADS_DIR)) {
      if (/\.(jpe?g|png|webp)$/i.test(f)) {
        results.unshift(`./images/uploads/${f}`);
      }
    }
  }
  return results;
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "OPTIONS") {
      res.writeHead(204, buildCorsHeaders(req, true));
      res.end();
      return;
    }

    const urlObj = new URL(req.url || "/", "http://localhost");
    const pathname = decodeURIComponent(urlObj.pathname);

    if (pathname.startsWith("/api/") && pathname !== "/api/events") {
      const ip = getClientIp(req);
      const burst = checkWindowRateLimit(apiBurstByIp, ip, 120, 60 * 1000);
      if (!burst.allowed) {
        res.writeHead(429, {
          ...buildCorsHeaders(req, true),
          "Content-Type": "application/json; charset=utf-8",
          "Retry-After": String(burst.retrySec),
        });
        res.end(JSON.stringify({ error: "Too many requests. Please try again shortly." }));
        return;
      }
      const authHdr = String(req.headers.authorization || "");
      if (OIDC_JWKS_URL && authHdr.startsWith("Bearer ") && authHdr.slice(7).trim().split(".").length === 3) {
        await ensureOidcJwksLoaded();
      }
    }

    // ========================================================================
    // ADMIN AUTHENTICATION ENDPOINTS (MEMORY-HARD SCRYPT + LOCKOUT + GENERIC ERRORS)
    // ========================================================================
    if (pathname === "/api/auth/meta" && req.method === "GET") {
      sendJson(req, res, 200, {
        twoFactorEnabled: Boolean(db.adminSecurity?.twoFactorEnabled),
      });
      return;
    }

    if (pathname === "/api/auth/login" && req.method === "POST") {
      const ip = getClientIp(req);
      const now = Date.now();
      const guard = loginAttemptsByIp.get(ip) || { fails: 0, lockedUntil: 0 };
      if (guard.lockedUntil > now) {
        const waitSec = Math.ceil((guard.lockedUntil - now) / 1000);
        sendJson(req, res, 429, {
          error: `Too many failed attempts. Locked for ${waitSec}s.`,
          remainingSec: waitSec,
        });
        return;
      }

      const body = await readJsonBody(req, 16 * 1024);
      const pw = String(body.password || "").trim();
      const pin = String(body.twoFactorPin || "").trim();
      const sec = db.adminSecurity || buildInitialDb().adminSecurity;
      const require2Fa = Boolean(sec.twoFactorEnabled && (sec.pinScrypt || (sec.pinSalt && sec.pinHash)));

      // Ask for 2FA BEFORE revealing whether primary password matched (prevents stage enumeration!)
      if (require2Fa && !pin) {
        sendJson(req, res, 401, { needsTwoFactor: true, error: "Enter your 2-Step Security PIN." });
        return;
      }

      const pwCheck = verifyServerSecret(
        pw,
        sec.pwScrypt || sec.pwHash,
        sec.pwSalt,
        Number(sec.iter) || 210000
      );

      let pinOk = true;
      let pinNeedsUpgrade = false;
      if (require2Fa) {
        const pinCheck = verifyServerSecret(
          pin,
          sec.pinScrypt || sec.pinHash,
          sec.pinSalt,
          Number(sec.iter) || 210000
        );
        pinOk = pinCheck.ok;
        pinNeedsUpgrade = pinCheck.needsUpgrade;
      }

      if (!pwCheck.ok || !pinOk) {
        guard.fails += 1;
        if (guard.fails >= 10) guard.lockedUntil = now + 15 * 60 * 1000;
        else if (guard.fails >= 8) guard.lockedUntil = now + 5 * 60 * 1000;
        else if (guard.fails >= 5) guard.lockedUntil = now + 60 * 1000;
        loginAttemptsByIp.set(ip, guard);
        // Generic anti-enumeration response — never reveal which credential field failed!
        sendJson(req, res, 401, { error: "Incorrect email or password." });
        return;
      }

      // Transparent auto-upgrade of server verifier to memory-hard scrypt on successful login
      let upgradedDb = false;
      if (pwCheck.needsUpgrade && pw) {
        const up = hashSecretScrypt(pw);
        sec.pwScrypt = up.scryptHash;
        sec.kdf = "scrypt";
        upgradedDb = true;
      }
      if (pinNeedsUpgrade && pin) {
        const upPin = hashSecretScrypt(pin);
        sec.pinScrypt = upPin.scryptHash;
        upgradedDb = true;
      }
      if (upgradedDb) {
        db.adminSecurity = sec;
        persistDb();
      }

      loginAttemptsByIp.delete(ip);
      const sessionToken = crypto.randomBytes(32).toString("hex");
      adminSessions.set(sessionToken, { createdAt: now, lastSeenAt: now, ip });
      sendJson(req, res, 200, {
        ok: true,
        sessionToken,
        adminSecurity: {
          v: sec.v,
          alg: sec.alg,
          iter: sec.iter,
          pwSalt: sec.pwSalt,
          pwHash: sec.pwHash,
          twoFactorEnabled: Boolean(sec.twoFactorEnabled),
          pinSalt: sec.pinSalt || "",
          pinHash: sec.pinHash || "",
          updatedAt: sec.updatedAt || 0,
        },
      });
      return;
    }

    if (pathname === "/api/auth/logout" && req.method === "POST") {
      const auth = String(req.headers.authorization || "");
      if (auth.startsWith("Bearer ")) {
        adminSessions.delete(auth.slice(7).trim());
      }
      sendJson(req, res, 200, { ok: true });
      return;
    }

    if (pathname === "/api/auth/sync-vault" && req.method === "POST") {
      if (!requireAdminAuth(req, res)) return;
      const body = await readJsonBody(req, 32 * 1024);
      if (body.vaultRecord && body.vaultRecord.pwSalt && body.vaultRecord.pwHash) {
        db.adminSecurity = {
          v: 2,
          alg: "PBKDF2-SHA256",
          iter: Number(body.vaultRecord.iter) || PBKDF2_ITERATIONS,
          pwSalt: sanitizeText(body.vaultRecord.pwSalt, 128),
          pwHash: sanitizeText(body.vaultRecord.pwHash, 128),
          twoFactorEnabled: Boolean(body.vaultRecord.twoFactorEnabled),
          pinSalt: sanitizeText(body.vaultRecord.pinSalt || "", 128),
          pinHash: sanitizeText(body.vaultRecord.pinHash || "", 128),
          updatedAt: Number(body.vaultRecord.updatedAt) || Date.now(),
        };
        persistDb();
      }
      sendJson(req, res, 200, { ok: true });
      return;
    }

    // ========================================================================
    // SSE LIVE STREAM (Public event ping only — contains zero sensitive data)
    // ========================================================================
    if (pathname === "/api/events" && req.method === "GET") {
      res.writeHead(200, {
        ...buildCorsHeaders(req, false),
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      });
      res.write(`event: connected\ndata: {"ok":true}\n\n`);
      sseClients.add(res);
      req.on("close", () => sseClients.delete(res));
      return;
    }

    // ========================================================================
    // PUBLIC READ / CUSTOMER ORDER ENDPOINTS
    // ========================================================================
    if (pathname === "/api/state" && req.method === "GET") {
      sendJson(req, res, 200, getPublicState(), false);
      return;
    }

    // Create Order (Strict Server-Side Validation Gate + Generic Payment/Order Error Responses)
    if (pathname === "/api/orders" && req.method === "POST") {
      const isAdmin = isAdminAuthenticated(req);
      if (!isAdmin) {
        const ip = getClientIp(req);
        const lim = checkWindowRateLimit(orderRateByIp, ip, 12, 10 * 60 * 1000);
        if (!lim.allowed) {
          sendJson(req, res, 429, { error: "Too many requests. Please try again shortly." }, false);
          return;
        }
      }

      const body = await readJsonBody(req, 128 * 1024);
      const rawItems = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
      if (rawItems.length === 0) {
        sendJson(req, res, 400, { error: "Unable to process order. Please review your details and try again." }, isAdmin);
        return;
      }

      const custName = sanitizeText(body.customer?.name || "", 120);
      const custPhone = sanitizeText(body.customer?.phone || "", 40);
      const phoneDigits = custPhone.replace(/\D/g, "");
      const cityClean = sanitizeText(body.customer?.city || "Karachi", 80);
      const custAddress = sanitizeText(body.customer?.address || "", 400);
      const rawPay = sanitizeText(body.customer?.paymentMethod || "Cash on Delivery (COD)", 80);
      const payClean = ALLOWED_PAYMENT_METHODS.has(rawPay) ? rawPay : "Cash on Delivery (COD)";
      const isPickup = payClean.toLowerCase().includes("pickup");

      // Strict Server-Side Customer & Payment Validation Gate for public storefront orders
      if (!isAdmin) {
        if (
          custName.length < 2 ||
          phoneDigits.length < 10 ||
          phoneDigits.length > 15 ||
          (!isPickup && custAddress.length < 4)
        ) {
          sendJson(
            req,
            res,
            400,
            { error: "Unable to process order or payment details. Please check your information and try again." },
            false
          );
          return;
        }
      }

      const sanitizedItems = [];
      for (const it of rawItems) {
        const prodId = sanitizeText(it?.id, 64);
        const catalogMatch = db.products.find((p) => p.id === prodId);
        // Never allow fake product IDs, out-of-stock items, or client-supplied prices from public callers!
        if (!isAdmin && (!catalogMatch || catalogMatch.inStock === false)) {
          sendJson(
            req,
            res,
            400,
            { error: "Unable to process order or payment details. Please refresh and try again." },
            false
          );
          return;
        }
        const unitPrice = !isAdmin
          ? Math.max(1, Number(catalogMatch.price) || 0)
          : Math.min(500000, Math.max(0, Number(it?.price ?? catalogMatch?.price) || 0));
        const qty = Math.min(50, Math.max(1, Math.floor(Number(it?.qty) || 1)));
        sanitizedItems.push({
          id: prodId || "CUSTOM-ITEM",
          title: sanitizeText(catalogMatch?.title || it?.title || "Item", 180),
          collectionName: sanitizeText(catalogMatch?.collectionName || it?.collectionName || "", 120),
          craftLabel: sanitizeText(it?.craftLabel || catalogMatch?.craftLabel || "", 120),
          size: sanitizeText(it?.size || "M", 16),
          color: sanitizeText(it?.color || "", 60),
          qty,
          price: unitPrice,
          image: isSafeAssetUrl(catalogMatch?.image || it?.image)
            ? sanitizeText(catalogMatch?.image || it?.image || "", 260)
            : "",
        });
      }

      const computedSubtotal = sanitizedItems.reduce((s, it) => s + it.price * it.qty, 0);
      const freeMin = Number(db.storeInfo?.freeDeliveryThreshold ?? 8000);
      const computedDelivery =
        isPickup || (freeMin > 0 && computedSubtotal >= freeMin)
          ? 0
          : cityClean.toLowerCase() === "karachi"
          ? Number(db.storeInfo?.deliveryKarachi ?? 250)
          : Number(db.storeInfo?.deliveryNationwide ?? 350);

      const nextNum = Number(db.settings?.orderCounter || 1002) + 1;
      db.settings.orderCounter = nextNum;
      const orderObj = {
        orderId: `AF-${nextNum}`,
        createdAt: new Date().toISOString(),
        createdAtPKT:
          sanitizeText(body.createdAtPKT, 60) ||
          new Date().toLocaleString("en-GB", {
            timeZone: "Asia/Karachi",
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
          }),
        status: isAdmin ? sanitizeText(body.status || "New", 40) : "New",
        source: sanitizeText(body.source || `Website (${db.storeInfo.domain || "azeemfashions.com"})`, 120),
        customer: {
          name: custName || "Customer",
          phone: custPhone,
          city: cityClean,
          address: custAddress,
          paymentMethod: payClean,
          notes: sanitizeText(body.customer?.notes || "", 400),
        },
        items: sanitizedItems,
        subtotal: computedSubtotal,
        deliveryFee: computedDelivery,
        total: computedSubtotal + computedDelivery,
        trackingNote: isAdmin ? sanitizeText(body.trackingNote || "", 200) : "",
      };

      db.orders.unshift(orderObj);
      persistDb();
      broadcastUpdate("new-order");
      // Never return all private orders to unauthenticated public callers!
      sendJson(
        req,
        res,
        200,
        isAdmin ? { ok: true, order: orderObj, state: getSanitizedAdminState() } : { ok: true, order: orderObj },
        isAdmin
      );
      return;
    }

    // ========================================================================
    // STOREFRONT VISITOR ANALYTICS (PKT DAILY, 2H BUCKETS & LIVE HEARTBEAT)
    // ========================================================================
    if (pathname === "/api/analytics/visit" && req.method === "POST") {
      const body = await readJsonBody(req);
      const dateKey = String(body.dateKey || "").trim();
      const bucket2h = String(body.bucket2h || "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !/^(00|02|04|06|08|10|12|14|16|18|20|22)$/.test(bucket2h)) {
        sendJson(req, res, 400, { error: "Invalid analytics bucket" }, false);
        return;
      }
      if (!db.analytics || typeof db.analytics !== "object") {
        db.analytics = { days: {}, pageviews: {}, hours2: {}, allTime: 0, liveSlots: {} };
      }
      db.analytics.days = db.analytics.days || {};
      db.analytics.pageviews = db.analytics.pageviews || {};
      db.analytics.hours2 = db.analytics.hours2 || {};
      db.analytics.liveSlots = db.analytics.liveSlots || {};

      if (body.isNewSession) {
        db.analytics.days[dateKey] = Number(db.analytics.days[dateKey] || 0) + 1;
        const hrKey = `${dateKey}-${bucket2h}`;
        db.analytics.hours2[hrKey] = Number(db.analytics.hours2[hrKey] || 0) + 1;
        db.analytics.allTime = Number(db.analytics.allTime || 0) + 1;
      }
      if (body.countPageview !== false) {
        db.analytics.pageviews[dateKey] = Number(db.analytics.pageviews[dateKey] || 0) + 1;
      }

      const clientFp = crypto
        .createHash("sha256")
        .update(`${getClientIp(req)}|${String(req.headers["user-agent"] || "").slice(0, 80)}`)
        .digest("hex")
        .slice(0, 16);
      const nowMs = Date.now();
      db.analytics.liveSlots[clientFp] = nowMs;
      for (const [k, ts] of Object.entries(db.analytics.liveSlots)) {
        if (nowMs - Number(ts || 0) > 5 * 60 * 1000) delete db.analytics.liveSlots[k];
      }

      persistDb();
      broadcastUpdate("visitor-activity");
      sendJson(req, res, 200, { ok: true }, false);
      return;
    }

    if (pathname === "/api/analytics/summary" && req.method === "GET") {
      const analytics = db.analytics || { days: {}, pageviews: {}, hours2: {}, allTime: 0, liveSlots: {} };
      const nowMs = Date.now();
      let liveVisitors = 0;
      for (const [k, ts] of Object.entries(analytics.liveSlots || {})) {
        if (nowMs - Number(ts || 0) <= 5 * 60 * 1000) liveVisitors += 1;
        else delete analytics.liveSlots[k];
      }
      sendJson(
        req,
        res,
        200,
        {
          days: analytics.days || {},
          pageviews: analytics.pageviews || {},
          hours2: analytics.hours2 || {},
          allTime: Number(analytics.allTime || 0),
          liveVisitors,
        },
        false
      );
      return;
    }

    // ========================================================================
    // PROTECTED ADMIN REST API ENDPOINTS (REQUIRE VALID BEARER SESSION)
    // ========================================================================
    if (pathname === "/api/admin/state" && req.method === "GET") {
      if (!requireAdminAuth(req, res)) return;
      sendJson(req, res, 200, getSanitizedAdminState());
      return;
    }

    if (pathname === "/api/images" && req.method === "GET") {
      if (!requireAdminAuth(req, res)) return;
      sendJson(req, res, 200, { images: listAllStoreImages() });
      return;
    }

    if (pathname === "/api/products" && req.method === "POST") {
      if (!requireAdminAuth(req, res)) return;
      const body = await readJsonBody(req);
      let id = sanitizeText(body.id || "", 64);
      if (!id) id = `AF-NEW-${Date.now().toString().slice(-4)}`;
      const col = db.collections.find((c) => c.id === body.collectionId);
      const newProduct = {
        id,
        collectionId: sanitizeText(body.collectionId || db.collections[0]?.id || "ladies-kurti", 64),
        collectionName: col ? col.name : sanitizeText(body.collectionName || "Ladies Kurti", 120),
        title: sanitizeText(body.title || "New Designer Outfit", 200),
        price: Math.max(0, Number(body.price) || 0),
        comparePrice: body.comparePrice ? Math.max(0, Number(body.comparePrice)) : null,
        craft: sanitizeText(body.craft || "embroidered", 60),
        craftLabel: sanitizeText(body.craftLabel || "Luxury Stitch & Finish", 140),
        fabric: sanitizeText(body.fabric || "Premium Fabric", 140),
        image: sanitizeText(body.image || "./images/kurti-ivory-gold.jpg", 300),
        sizes: Array.isArray(body.sizes) && body.sizes.length ? body.sizes.slice(0, 10).map((s) => sanitizeText(s, 16)) : ["S", "M", "L", "XL"],
        colors:
          Array.isArray(body.colors) && body.colors.length
            ? body.colors.slice(0, 12).map((c) => ({
                name: sanitizeText(c?.name || "Classic", 48),
                hex: /^#[0-9a-fA-F]{3,8}$/.test(String(c?.hex || "")) ? c.hex : "#D4AF37",
                ...(c?.image ? { image: sanitizeText(c.image, 300) } : {}),
              }))
            : [{ name: "Signature Gold", hex: "#D4AF37" }],
        isStorePhoto: Boolean(body.isStorePhoto),
        featured: Boolean(body.featured),
        inStock: body.inStock !== false,
        stockQty: Math.max(0, Math.floor(Number(body.stockQty ?? 15))),
        badge: sanitizeText(body.badge || "New Arrival", 48),
        description: sanitizeText(
          body.description || "Available at Azeem Fashion, Basera Shopping Mall Karachi & online.",
          1200
        ),
      };

      const existingIdx = db.products.findIndex((p) => p.id === newProduct.id);
      if (existingIdx >= 0) db.products[existingIdx] = newProduct;
      else db.products.unshift(newProduct);
      persistDb();
      broadcastUpdate("product-created");
      sendJson(req, res, 200, { ok: true, product: newProduct, state: getSanitizedAdminState() });
      return;
    }

    if (pathname.startsWith("/api/products/")) {
      if (!requireAdminAuth(req, res)) return;
      const prodId = sanitizeText(pathname.slice("/api/products/".length), 64);
      if (req.method === "PUT") {
        const body = await readJsonBody(req);
        const idx = db.products.findIndex((p) => p.id === prodId);
        const col = db.collections.find((c) => c.id === body.collectionId);
        const updated = {
          ...(idx >= 0 ? db.products[idx] : {}),
          ...body,
          id: prodId,
          title: sanitizeText(body.title ?? db.products[idx]?.title ?? "Outfit", 200),
          collectionName: col ? col.name : sanitizeText(body.collectionName || db.products[idx]?.collectionName || "", 120),
          price: Math.max(0, Number(body.price ?? db.products[idx]?.price ?? 0)),
          comparePrice:
            body.comparePrice === "" || body.comparePrice === null
              ? null
              : Math.max(0, Number(body.comparePrice ?? db.products[idx]?.comparePrice ?? 0)) || null,
        };
        if (idx >= 0) db.products[idx] = updated;
        else db.products.unshift(updated);
        db.trouserVariants.forEach((tv) => {
          if (tv.productId === prodId) {
            tv.price = updated.price;
            if (updated.image) tv.image = updated.image;
          }
        });
        persistDb();
        broadcastUpdate("product-updated");
        sendJson(req, res, 200, { ok: true, product: updated, state: getSanitizedAdminState() });
        return;
      }

      if (req.method === "DELETE") {
        db.products = db.products.filter((p) => p.id !== prodId);
        persistDb();
        broadcastUpdate("product-deleted");
        sendJson(req, res, 200, { ok: true, state: getSanitizedAdminState() });
        return;
      }
    }

    if (pathname === "/api/collections" && req.method === "POST") {
      if (!requireAdminAuth(req, res)) return;
      const body = await readJsonBody(req);
      const id =
        sanitizeText(body.id || "", 64)
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "") ||
        String(body.name || "collection")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "");
      const colObj = {
        id,
        name: sanitizeText(body.name || "New Collection", 120),
        urduHint: sanitizeText(body.urduHint || "نئی کلیکشن", 120),
        shortDesc: sanitizeText(body.shortDesc || "Curated luxury designs by Azeem Fashion", 240),
        cover: sanitizeText(body.cover || "./images/farshi-black-gold.jpg", 300),
        badge: sanitizeText(body.badge || "Featured", 48),
        searchTerms: sanitizeText(body.searchTerms || body.name || "", 240),
      };
      db.collections.push(colObj);
      persistDb();
      broadcastUpdate("collection-added");
      sendJson(req, res, 200, { ok: true, collection: colObj, state: getSanitizedAdminState() });
      return;
    }

    if (pathname.startsWith("/api/collections/")) {
      if (!requireAdminAuth(req, res)) return;
      const colId = sanitizeText(pathname.slice("/api/collections/".length), 64);
      if (req.method === "PUT") {
        const body = await readJsonBody(req);
        const idx = db.collections.findIndex((c) => c.id === colId);
        const updatedCol = {
          ...(idx >= 0 ? db.collections[idx] : { id: colId }),
          ...body,
          id: colId,
          name: sanitizeText(body.name ?? db.collections[idx]?.name ?? "Collection", 120),
        };
        if (idx >= 0) db.collections[idx] = updatedCol;
        else db.collections.push(updatedCol);
        db.products.forEach((p) => {
          if (p.collectionId === colId) p.collectionName = updatedCol.name;
        });
        persistDb();
        broadcastUpdate("collection-updated");
        sendJson(req, res, 200, { ok: true, collection: updatedCol, state: getSanitizedAdminState() });
        return;
      }

      if (req.method === "DELETE") {
        db.collections = db.collections.filter((c) => c.id !== colId);
        persistDb();
        broadcastUpdate("collection-deleted");
        sendJson(req, res, 200, { ok: true, state: getSanitizedAdminState() });
        return;
      }
    }

    if (pathname === "/api/theme" && req.method === "PUT") {
      if (!requireAdminAuth(req, res)) return;
      const body = await readJsonBody(req);
      if (body.theme && typeof body.theme === "object") {
        db.theme = { ...db.theme, ...body.theme };
      }
      if (body.storeInfo && typeof body.storeInfo === "object") {
        db.storeInfo = stripPublicStoreInfo({ ...db.storeInfo, ...body.storeInfo });
      }
      if (body.settings && typeof body.settings === "object") {
        const nextSettings = { ...db.settings, ...body.settings };
        delete nextSettings.sellerPin;
        db.settings = nextSettings;
      }
      persistDb();
      broadcastUpdate("theme-updated");
      sendJson(req, res, 200, { ok: true, state: getSanitizedAdminState() });
      return;
    }

    // Binary Magic-Byte Verified Image Upload
    if (pathname === "/api/upload" && req.method === "POST") {
      if (!requireAdminAuth(req, res)) return;
      const body = await readJsonBody(req);
      const dataUrl = String(body.dataUrl || "");
      const match = dataUrl.match(/^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/i);
      if (!match) {
        sendJson(req, res, 400, { error: "Invalid image data URL" });
        return;
      }
      const rawBuf = Buffer.from(match[2], "base64");
      const verifiedExt = hasValidImageMagicBytes(rawBuf);
      if (!verifiedExt) {
        sendJson(req, res, 400, { error: "Rejected: file header is not a valid JPEG, PNG, or WebP image." });
        return;
      }
      const safeBase = String(body.filename || "outfit")
        .replace(/\.[^.]+$/, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 32);
      const finalName = `${safeBase || "item"}-${Date.now()}.${verifiedExt}`;
      const filePath = path.join(UPLOADS_DIR, finalName);
      fs.writeFileSync(filePath, rawBuf);
      sendJson(req, res, 200, { ok: true, url: `./images/uploads/${finalName}` });
      return;
    }

    if (pathname.startsWith("/api/orders/")) {
      if (!requireAdminAuth(req, res)) return;
      const orderId = sanitizeText(pathname.slice("/api/orders/".length), 48);
      if (req.method === "PUT") {
        const body = await readJsonBody(req);
        const idx = db.orders.findIndex((o) => o.orderId === orderId);
        if (idx < 0) {
          sendJson(req, res, 404, { error: "Order not found" });
          return;
        }
        db.orders[idx] = {
          ...db.orders[idx],
          ...body,
          orderId,
          customer: { ...db.orders[idx].customer, ...(body.customer || {}) },
        };
        persistDb();
        broadcastUpdate("order-updated");
        sendJson(req, res, 200, { ok: true, order: db.orders[idx], state: getSanitizedAdminState() });
        return;
      }

      if (req.method === "DELETE") {
        db.orders = db.orders.filter((o) => o.orderId !== orderId);
        persistDb();
        broadcastUpdate("order-deleted");
        sendJson(req, res, 200, { ok: true, state: getSanitizedAdminState() });
        return;
      }
    }

    if (pathname === "/api/courier/book" && req.method === "POST") {
      if (!requireAdminAuth(req, res)) return;
      const ip = getClientIp(req);
      const cLim = checkWindowRateLimit(courierRateByIp, ip, 25, 5 * 60 * 1000);
      if (!cLim.allowed) {
        sendJson(req, res, 429, { error: "Courier booking rate limit reached. Please wait briefly." });
        return;
      }
      const body = await readJsonBody(req, 64 * 1024);
      const endpoint = String(body.endpoint || "").trim();
      const method = String(body.method || "POST").toUpperCase() === "GET" ? "GET" : "POST";
      const fwdHeaders = typeof body.headers === "object" && body.headers ? body.headers : {};
      const payload = body.payload || {};

      let parsedUrl = null;
      try {
        parsedUrl = new URL(endpoint);
      } catch (_) {
        sendJson(req, res, 400, { error: "Invalid courier API endpoint URL." });
        return;
      }
      if (!["https:", "http:"].includes(parsedUrl.protocol)) {
        sendJson(req, res, 400, { error: "Only HTTP/HTTPS courier endpoints are permitted." });
        return;
      }
      const hn = parsedUrl.hostname.toLowerCase();
      if (
        hn === "localhost" ||
        hn === "0.0.0.0" ||
        hn === "::1" ||
        hn === "[::1]" ||
        /^127\./.test(hn) ||
        /^10\./.test(hn) ||
        /^192\.168\./.test(hn) ||
        /^169\.254\./.test(hn) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(hn)
      ) {
        sendJson(req, res, 400, { error: "Private or local network addresses are blocked." });
        return;
      }

      const safeHeaders = {};
      for (const [k, v] of Object.entries(fwdHeaders)) {
        if (/^[A-Za-z0-9_-]{1,64}$/.test(k) && typeof v === "string" && v.length <= 2048) {
          safeHeaders[k] = v;
        }
      }
      if (!safeHeaders["Content-Type"] && method === "POST") {
        safeHeaders["Content-Type"] = "application/json";
      }

      const upRes = await fetch(parsedUrl.toString(), {
        method,
        headers: safeHeaders,
        body: method === "GET" ? undefined : JSON.stringify(payload),
      });
      const upstreamText = await upRes.text();
      let upstreamJson = null;
      try {
        upstreamJson = JSON.parse(upstreamText);
      } catch (_) {}

      sendJson(req, res, 200, {
        ok: true,
        upstreamStatus: upRes.status,
        upstreamJson,
        upstreamText: upstreamText.slice(0, 8000),
      });
      return;
    }

    if (pathname === "/api/deploy-github" && req.method === "POST") {
      if (!requireAdminAuth(req, res)) return;
      const body = await readJsonBody(req, 32 * 1024);
      const repo = String(body.repo || "azeemfashion/azeemfashion.github.io").trim();
      const branch = String(body.branch || "main").trim();
      const token = String(body.token || "").trim();

      if (
        !token ||
        !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) ||
        !/^[A-Za-z0-9._/-]+$/.test(branch) ||
        branch.startsWith("-")
      ) {
        sendJson(req, res, 400, { error: "Valid GitHub repository (owner/repo), branch, and token required." });
        return;
      }

      persistDb();
      await execFileAsync(
        "git",
        [
          "add",
          "index.html",
          "collection.html",
          "product.html",
          "seller.html",
          "collections",
          "products",
          "p",
          "d",
          "css",
          "js",
          "images",
          "data/public-catalog.json",
          "favicon.ico",
          "favicon.svg",
          "favicon-48x48.png",
          "favicon-96x96.png",
          "favicon-192x192.png",
          "apple-touch-icon.png",
          "robots.txt",
          "sitemap.xml",
          "image-sitemap.xml",
          "google-shopping-feed.xml",
          "llms.txt",
          "af88e4c2d9104b73a519e602f4c81b9a.txt",
          ".nojekyll",
        ],
        { cwd: __dirname }
      ).catch(() => {});
      await execFileAsync(
        "git",
        [
          "-c",
          "user.name=Azeem Fashion",
          "-c",
          "user.email=owner@azeemfashion.github.io",
          "commit",
          "-m",
          "Publish Azeem Fashion live website & catalog",
        ],
        { cwd: __dirname }
      ).catch(() => {});

      const remoteUrl = `https://x-access-token:${encodeURIComponent(token)}@github.com/${repo}.git`;
      await execFileAsync("git", ["push", "--force", remoteUrl, `HEAD:refs/heads/${branch}`], {
        cwd: __dirname,
        timeout: 60000,
      });

      await fetch(`https://api.github.com/repos/${repo}/pages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
          "User-Agent": "AzeemFashionDeployer",
        },
        body: JSON.stringify({ source: { branch, path: "/" } }),
      }).catch(() => {});

      const ownerName = repo.split("/")[0];
      const liveUrl = repo.toLowerCase().endsWith(".github.io")
        ? `https://${repo.split("/")[1]}/`
        : `https://${ownerName}.github.io/${repo.split("/")[1]}/`;

      sendJson(req, res, 200, {
        ok: true,
        liveUrl,
        sellerUrl: `${liveUrl}seller.html`,
      });
      return;
    }

    if (pathname === "/api/reset" && req.method === "POST") {
      if (!requireAdminAuth(req, res)) return;
      const preservedSecurity = db.adminSecurity;
      db = buildInitialDb();
      if (preservedSecurity) db.adminSecurity = preservedSecurity;
      persistDb();
      broadcastUpdate("reset");
      sendJson(req, res, 200, { ok: true, state: getSanitizedAdminState() });
      return;
    }

    if (pathname === "/api/import" && req.method === "POST") {
      if (!requireAdminAuth(req, res)) return;
      const body = await readJsonBody(req);
      const defaults = buildInitialDb();
      const preservedSecurity = db.adminSecurity;
      db = {
        ...defaults,
        ...body,
        storeInfo: stripPublicStoreInfo({ ...defaults.storeInfo, ...(body.storeInfo || {}) }),
        theme: { ...defaults.theme, ...(body.theme || {}) },
        adminSecurity: preservedSecurity || defaults.adminSecurity,
        settings: { ...defaults.settings, ...(body.settings || {}) },
      };
      delete db.settings.sellerPin;
      persistDb();
      broadcastUpdate("imported");
      sendJson(req, res, 200, { ok: true, state: getSanitizedAdminState() });
      return;
    }

    // ========================================================================
    // HARDENED STATIC & ROUTE SERVING
    // ========================================================================
    let relFile = pathname;
    if (pathname === "/" || pathname === "/index.html" || pathname === "/store") {
      relFile = "/index.html";
    } else if (
      pathname === "/seller" ||
      pathname === "/seller/" ||
      pathname === "/seller.html" ||
      pathname === "/admin" ||
      pathname === "/dashboard"
    ) {
      relFile = "/seller.html";
    }

    if (isBlockedStaticPath(relFile)) {
      res.writeHead(403, { ...BASE_SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
      res.end("403 Forbidden");
      return;
    }

    const safeTarget = path.normalize(path.join(__dirname, relFile));
    if (!safeTarget.startsWith(__dirname + path.sep) && safeTarget !== __dirname) {
      res.writeHead(403, { ...BASE_SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
      res.end("403 Forbidden");
      return;
    }

    let resolvedTarget = safeTarget;
    if (fs.existsSync(resolvedTarget) && fs.statSync(resolvedTarget).isDirectory()) {
      resolvedTarget = path.join(resolvedTarget, "index.html");
    }

    if (fs.existsSync(resolvedTarget) && fs.statSync(resolvedTarget).isFile()) {
      const ext = path.extname(resolvedTarget).toLowerCase();
      const mime = MIME_TYPES[ext] || "application/octet-stream";
      res.writeHead(200, {
        ...BASE_SECURITY_HEADERS,
        "Content-Type": mime,
        "Cache-Control": ext === ".html" || ext === ".json" ? "no-cache" : "public, max-age=3600",
      });
      fs.createReadStream(resolvedTarget).pipe(res);
      return;
    }

    res.writeHead(404, { ...BASE_SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
    res.end("404 Not Found");
  } catch (err) {
    console.error("Server request error:", err);
    sendJson(req, res, 500, { error: "Internal Server Error" });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Azeem Fashion Hardened Storefront & Seller API listening on http://0.0.0.0:${PORT}`);
  console.log(` -> Storefront:       http://0.0.0.0:${PORT}/`);
  console.log(` -> Seller Dashboard: http://0.0.0.0:${PORT}/seller`);
});
