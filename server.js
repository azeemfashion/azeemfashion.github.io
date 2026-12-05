// Azeem Fashion — Full-Stack Storefront, Seller Dashboard API & Live Sync Server
// Binds to 0.0.0.0:3000 (accepts all preview hosts/origins & iframe embedding)

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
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
            collectionName: "Farshi Shalwar Vala Suit",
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
    settings: {
      pinEnabled: false,
      sellerPin: "1234",
      orderCounter: 1002,
      githubRepo: "azeemfashion/azeemfashion.github.io",
      githubBranch: "main",
    },
  };
}

let db = null;

function persistDb() {
  db.updatedAt = new Date().toISOString();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
  // Also write public snapshot (without private customer addresses) for GitHub Pages static sync
  const publicSnapshot = {
    version: db.version,
    updatedAt: db.updatedAt,
    storeInfo: db.storeInfo,
    theme: db.theme,
    collections: db.collections,
    trouserVariants: db.trouserVariants,
    products: db.products,
  };
  fs.writeFileSync(PUBLIC_SNAPSHOT_FILE, JSON.stringify(publicSnapshot, null, 2), "utf8");
}

function loadDb() {
  if (fs.existsSync(DB_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
      const defaults = buildInitialDb();
      db = {
        ...defaults,
        ...parsed,
        storeInfo: { ...defaults.storeInfo, ...(parsed.storeInfo || {}), domain: parsed.storeInfo?.domain || "azeemfashions.com" },
        theme: { ...defaults.theme, ...(parsed.theme || {}) },
        settings: { ...defaults.settings, ...(parsed.settings || {}) },
      };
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

// SSE Connected Clients for Instant Real-Time Sync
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
    storeInfo: db.storeInfo,
    theme: db.theme,
    collections: db.collections,
    trouserVariants: db.trouserVariants,
    products: db.products,
  };
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 15 * 1024 * 1024) {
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
      } catch (err) {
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
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Accept",
      });
      res.end();
      return;
    }

    const urlObj = new URL(req.url || "/", "http://localhost");
    const pathname = decodeURIComponent(urlObj.pathname);

    // ========================================================================
    // SSE LIVE STREAM
    // ========================================================================
    if (pathname === "/api/events" && req.method === "GET") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "Access-Control-Allow-Origin": "*",
      });
      res.write(`event: connected\ndata: {"ok":true}\n\n`);
      sseClients.add(res);
      req.on("close", () => sseClients.delete(res));
      return;
    }

    // ========================================================================
    // REST API ENDPOINTS
    // ========================================================================
    if (pathname === "/api/state" && req.method === "GET") {
      sendJson(res, 200, getPublicState());
      return;
    }

    if (pathname === "/api/admin/state" && req.method === "GET") {
      sendJson(res, 200, db);
      return;
    }

    if (pathname === "/api/images" && req.method === "GET") {
      sendJson(res, 200, { images: listAllStoreImages() });
      return;
    }

    // Add Product
    if (pathname === "/api/products" && req.method === "POST") {
      const body = await readJsonBody(req);
      let id = String(body.id || "").trim();
      if (!id) {
        id = `AF-NEW-${Date.now().toString().slice(-4)}`;
      }
      const col = db.collections.find((c) => c.id === body.collectionId);
      const newProduct = {
        id,
        collectionId: body.collectionId || db.collections[0]?.id || "ladies-kurti",
        collectionName: col ? col.name : body.collectionName || "Ladies Kurti",
        title: String(body.title || "New Designer Outfit").trim(),
        price: Number(body.price) || 0,
        comparePrice: body.comparePrice ? Number(body.comparePrice) : null,
        craft: body.craft || "embroidered",
        craftLabel: body.craftLabel || "Luxury Stitch & Finish",
        fabric: body.fabric || "Premium Fabric",
        image: body.image || "./images/kurti-ivory-gold.jpg",
        sizes: Array.isArray(body.sizes) && body.sizes.length ? body.sizes : ["S", "M", "L", "XL"],
        colors:
          Array.isArray(body.colors) && body.colors.length
            ? body.colors
            : [{ name: "Signature Gold", hex: "#D4AF37" }],
        isStorePhoto: Boolean(body.isStorePhoto),
        featured: Boolean(body.featured),
        inStock: body.inStock !== false,
        stockQty: Number(body.stockQty ?? 15),
        badge: body.badge || "New Arrival",
        description: body.description || "Available at Azeem Fashion, Basera Shopping Mall Karachi & online.",
      };

      const existingIdx = db.products.findIndex((p) => p.id === newProduct.id);
      if (existingIdx >= 0) {
        db.products[existingIdx] = newProduct;
      } else {
        db.products.unshift(newProduct);
      }
      persistDb();
      broadcastUpdate("product-created");
      sendJson(res, 200, { ok: true, product: newProduct, state: db });
      return;
    }

    // Update / Delete Product
    if (pathname.startsWith("/api/products/")) {
      const prodId = pathname.slice("/api/products/".length);
      if (req.method === "PUT") {
        const body = await readJsonBody(req);
        const idx = db.products.findIndex((p) => p.id === prodId);
        const col = db.collections.find((c) => c.id === body.collectionId);
        const updated = {
          ...(idx >= 0 ? db.products[idx] : {}),
          ...body,
          id: prodId,
          collectionName: col ? col.name : body.collectionName || db.products[idx]?.collectionName,
          price: Number(body.price ?? db.products[idx]?.price ?? 0),
          comparePrice:
            body.comparePrice === "" || body.comparePrice === null
              ? null
              : Number(body.comparePrice ?? db.products[idx]?.comparePrice ?? 0) || null,
        };
        if (idx >= 0) {
          db.products[idx] = updated;
        } else {
          db.products.unshift(updated);
        }
        // Sync trouser studio variant price/image if matching trouser product edited
        db.trouserVariants.forEach((tv) => {
          if (tv.productId === prodId) {
            tv.price = updated.price;
            if (updated.image) tv.image = updated.image;
          }
        });
        persistDb();
        broadcastUpdate("product-updated");
        sendJson(res, 200, { ok: true, product: updated, state: db });
        return;
      }

      if (req.method === "DELETE") {
        db.products = db.products.filter((p) => p.id !== prodId);
        persistDb();
        broadcastUpdate("product-deleted");
        sendJson(res, 200, { ok: true, state: db });
        return;
      }
    }

    // Collections CRUD
    if (pathname === "/api/collections" && req.method === "POST") {
      const body = await readJsonBody(req);
      const id =
        body.id ||
        String(body.name || "collection")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "");
      const colObj = {
        id,
        name: body.name || "New Collection",
        urduHint: body.urduHint || "نئی کلیکشن",
        shortDesc: body.shortDesc || "Curated luxury designs by Azeem Fashion",
        cover: body.cover || "./images/farshi-black-gold.jpg",
        badge: body.badge || "Featured",
        searchTerms: body.searchTerms || body.name || "",
      };
      db.collections.push(colObj);
      persistDb();
      broadcastUpdate("collection-added");
      sendJson(res, 200, { ok: true, collection: colObj, state: db });
      return;
    }

    if (pathname.startsWith("/api/collections/")) {
      const colId = pathname.slice("/api/collections/".length);
      if (req.method === "PUT") {
        const body = await readJsonBody(req);
        const idx = db.collections.findIndex((c) => c.id === colId);
        const updatedCol = { ...(idx >= 0 ? db.collections[idx] : { id: colId }), ...body, id: colId };
        if (idx >= 0) db.collections[idx] = updatedCol;
        else db.collections.push(updatedCol);
        db.products.forEach((p) => {
          if (p.collectionId === colId) p.collectionName = updatedCol.name;
        });
        persistDb();
        broadcastUpdate("collection-updated");
        sendJson(res, 200, { ok: true, collection: updatedCol, state: db });
        return;
      }

      if (req.method === "DELETE") {
        db.collections = db.collections.filter((c) => c.id !== colId);
        persistDb();
        broadcastUpdate("collection-deleted");
        sendJson(res, 200, { ok: true, state: db });
        return;
      }
    }

    // Theme, Store Info & Settings Update
    if (pathname === "/api/theme" && req.method === "PUT") {
      const body = await readJsonBody(req);
      if (body.theme) {
        db.theme = { ...db.theme, ...body.theme };
      }
      if (body.storeInfo) {
        db.storeInfo = { ...db.storeInfo, ...body.storeInfo };
      }
      if (body.settings) {
        db.settings = { ...db.settings, ...body.settings };
      }
      persistDb();
      broadcastUpdate("theme-updated");
      sendJson(res, 200, { ok: true, state: db });
      return;
    }

    // Image Upload
    if (pathname === "/api/upload" && req.method === "POST") {
      const body = await readJsonBody(req);
      const dataUrl = String(body.dataUrl || "");
      const match = dataUrl.match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/i);
      if (!match) {
        sendJson(res, 400, { error: "Invalid image data URL" });
        return;
      }
      const ext = match[1].toLowerCase() === "png" ? "png" : match[1].toLowerCase() === "webp" ? "webp" : "jpg";
      const safeBase = String(body.filename || "outfit")
        .replace(/\.[^.]+$/, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 32);
      const finalName = `${safeBase || "item"}-${Date.now()}.${ext}`;
      const filePath = path.join(UPLOADS_DIR, finalName);
      fs.writeFileSync(filePath, Buffer.from(match[2], "base64"));
      sendJson(res, 200, { ok: true, url: `./images/uploads/${finalName}` });
      return;
    }

    // Create Order (Customer Storefront OR Seller Manual Order)
    if (pathname === "/api/orders" && req.method === "POST") {
      const body = await readJsonBody(req);
      const nextNum = Number(db.settings?.orderCounter || 1002) + 1;
      db.settings.orderCounter = nextNum;
      const orderObj = {
        orderId: `AF-${nextNum}`,
        createdAt: new Date().toISOString(),
        createdAtPKT:
          body.createdAtPKT ||
          new Date().toLocaleString("en-GB", {
            timeZone: "Asia/Karachi",
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
          }),
        status: body.status || "New",
        source: body.source || `Website (${db.storeInfo.domain || "azeemfashions.com"})`,
        customer: {
          name: body.customer?.name || "Customer",
          phone: body.customer?.phone || "",
          city: body.customer?.city || "Karachi",
          address: body.customer?.address || "",
          paymentMethod: body.customer?.paymentMethod || "Cash on Delivery (COD)",
          notes: body.customer?.notes || "",
        },
        items: Array.isArray(body.items) ? body.items : [],
        subtotal: Number(body.subtotal || 0),
        deliveryFee: Number(body.deliveryFee || 0),
        total: Number(body.total || 0),
        trackingNote: body.trackingNote || "",
      };

      db.orders.unshift(orderObj);
      persistDb();
      broadcastUpdate("new-order");
      sendJson(res, 200, { ok: true, order: orderObj, state: db });
      return;
    }

    // Update / Delete Order
    if (pathname.startsWith("/api/orders/")) {
      const orderId = pathname.slice("/api/orders/".length);
      if (req.method === "PUT") {
        const body = await readJsonBody(req);
        const idx = db.orders.findIndex((o) => o.orderId === orderId);
        if (idx < 0) {
          sendJson(res, 404, { error: "Order not found" });
          return;
        }
        db.orders[idx] = {
          ...db.orders[idx],
          ...body,
          customer: { ...db.orders[idx].customer, ...(body.customer || {}) },
        };
        persistDb();
        broadcastUpdate("order-updated");
        sendJson(res, 200, { ok: true, order: db.orders[idx], state: db });
        return;
      }

      if (req.method === "DELETE") {
        db.orders = db.orders.filter((o) => o.orderId !== orderId);
        persistDb();
        broadcastUpdate("order-deleted");
        sendJson(res, 200, { ok: true, state: db });
        return;
      }
    }

    // 1-Click Full Website Push to User's GitHub Repo (Never persists token to disk)
    if (pathname === "/api/deploy-github" && req.method === "POST") {
      const body = await readJsonBody(req);
      const repo = String(body.repo || "azeemfashion/azeemfashion.github.io").trim();
      const branch = String(body.branch || "main").trim();
      const token = String(body.token || "").trim();

      if (!token || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
        sendJson(res, 400, { error: "Valid GitHub repository (owner/repo) and token required." });
        return;
      }

      persistDb();
      // Commit latest changes (excluding sensitive/local files)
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
          "robots.txt",
          "sitemap.xml",
          "image-sitemap.xml",
          "google-shopping-feed.xml",
          "llms.txt",
          "af88e4c2d9104b73a519e602f4c81b9a.txt",
          ".nojekyll",
          "vercel.json",
        ],
        {
          cwd: __dirname,
        }
      ).catch(() => {});
      await execFileAsync(
        "git",
        ["-c", "user.name=Azeem Fashion", "-c", "user.email=owner@azeemfashion.github.io", "commit", "-m", "Publish Azeem Fashion live website & catalog"],
        { cwd: __dirname }
      ).catch(() => {});

      const remoteUrl = `https://x-access-token:${encodeURIComponent(token)}@github.com/${repo}.git`;
      await execFileAsync("git", ["push", "--force", remoteUrl, `HEAD:refs/heads/${branch}`], {
        cwd: __dirname,
        timeout: 60000,
      });

      // Automatically enable GitHub Pages on main branch / root if not enabled yet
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

      sendJson(res, 200, {
        ok: true,
        liveUrl,
        sellerUrl: `${liveUrl}seller.html`,
      });
      return;
    }

    // Reset Factory Defaults
    if (pathname === "/api/reset" && req.method === "POST") {
      db = buildInitialDb();
      persistDb();
      broadcastUpdate("reset");
      sendJson(res, 200, { ok: true, state: db });
      return;
    }

    // Import Full Backup State
    if (pathname === "/api/import" && req.method === "POST") {
      const body = await readJsonBody(req);
      const defaults = buildInitialDb();
      db = {
        ...defaults,
        ...body,
        storeInfo: { ...defaults.storeInfo, ...(body.storeInfo || {}) },
        theme: { ...defaults.theme, ...(body.theme || {}) },
        settings: { ...defaults.settings, ...(body.settings || {}) },
      };
      persistDb();
      broadcastUpdate("imported");
      sendJson(res, 200, { ok: true, state: db });
      return;
    }

    // ========================================================================
    // CLEAN STATIC & ROUTE SERVING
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

    const safeTarget = path.normalize(path.join(__dirname, relFile));
    if (!safeTarget.startsWith(__dirname)) {
      res.writeHead(403);
      res.end("Forbidden");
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
        "Content-Type": mime,
        "Cache-Control": ext === ".html" || ext === ".json" ? "no-cache" : "public, max-age=3600",
      });
      fs.createReadStream(resolvedTarget).pipe(res);
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("404 Not Found");
  } catch (err) {
    console.error("Server request error:", err);
    sendJson(res, 500, { error: err.message || "Internal Server Error" });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Azeem Fashion Storefront & Seller API listening on http://0.0.0.0:${PORT}`);
  console.log(` -> Storefront:       http://0.0.0.0:${PORT}/`);
  console.log(` -> Seller Dashboard: http://0.0.0.0:${PORT}/seller`);
});
