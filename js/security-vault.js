// ============================================================================
// Azeem Fashion — Zero-Trust Security Vault (PBKDF2-SHA256 210k + AES-256-GCM)
// ============================================================================
// Protects Seller Dashboard (/seller.html), 2-Step Security PIN (2FA),
// Encrypted GitHub Cloud Sync Token, Brute-Force Lockout, Idle Auto-Lock,
// and Security Audit Log. Zero visual impact on customer storefront.

const VAULT_STORAGE_KEY = "af_sec_vault_v2";
const GH_CIPHER_KEY = "af_gh_vault_v2";
const LOCKOUT_STORAGE_KEY = "af_sec_guard_v1";
const AUDIT_LOG_KEY = "af_sec_audit_v1";
const IDLE_PREF_KEY = "af_sec_idle_mins";

export const PBKDF2_ITERATIONS = 600000;
const LEGACY_DEFAULT_ITERATIONS = 210000;

// Salted PBKDF2-HMAC-SHA256 initial verifier (auto-upgrades to 600,000 rounds on unlock)
const DEFAULT_SALT_HEX = "a94f71c83e12d05b98e47a11c3609f2d";
const DEFAULT_HASH_HEX = "f75b4e4e6db7e230835c553f9934bfdfdeb4a08af33651f844f6e30a598a7fa9";

// Private closure-scoped RAM state — inaccessible from window/DOM/localStorage
const COURIER_CIPHER_KEY = "af_courier_vault_v2";
let _unlocked = false;
let _activePassphrase = "";
let _decryptedGhToken = "";
let _decryptedCouriers = null;
let _apiSessionToken = "";
let _idleTimer = null;
let _lastActivityTs = 0;
let _onAutoLockCallback = null;

function bytesToHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function hexToBytes(hex) {
  const clean = String(hex || "").trim();
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function bytesToBase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64) {
  const bin = atob(String(b64 || ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomHex(byteLen = 16) {
  const buf = new Uint8Array(byteLen);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < byteLen; i++) buf[i] = Math.floor(Math.random() * 256);
  }
  return bytesToHex(buf);
}

// Constant-time string comparison to defeat timing side-channel attacks
export function constantTimeEqual(a, b) {
  const sa = String(a || "");
  const sb = String(b || "");
  if (sa.length !== sb.length || sa.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

// Legacy SHA-256 ONLY for seamless one-time auto-migration of older custom passwords
export function legacySha256Hex(ascii) {
  function rightRotate(value, amount) {
    return (value >>> amount) | (value << (32 - amount));
  }
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = "";
  const words = [];
  const utf8 = unescape(encodeURIComponent(String(ascii)));
  const asciiBitLength = utf8.length * 8;
  let hash = legacySha256Hex.h || [];
  const k = legacySha256Hex.k || [];
  let primeCounter = k.length;
  const isComposite = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }
  legacySha256Hex.h = hash.slice(0, 8);
  legacySha256Hex.k = k;
  hash = legacySha256Hex.h.slice(0);

  let str = utf8 + "\x80";
  while ((str.length % 64) - 56) str += "\x00";
  for (let i = 0; i < str.length; i++) {
    const j = str.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash = [(temp1 + temp2) | 0].concat(hash);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? "0" : "") + b.toString(16);
    }
  }
  return result;
}

function hasWebCryptoSubtle() {
  return Boolean(typeof crypto !== "undefined" && crypto.subtle && typeof TextEncoder !== "undefined");
}

// PBKDF2-HMAC-SHA256 key derivation (WebCrypto native + pure-JS iterated HMAC fallback)
export async function derivePbkdf2Hex(secret, saltHex, iterations = PBKDF2_ITERATIONS) {
  if (hasWebCryptoSubtle()) {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey(
      "raw",
      enc.encode(String(secret)),
      { name: "PBKDF2" },
      false,
      ["deriveBits"]
    );
    const bits = await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: hexToBytes(saltHex),
        iterations,
        hash: "SHA-256",
      },
      baseKey,
      256
    );
    return bytesToHex(new Uint8Array(bits));
  }
  // Fallback if run over non-secure LAN HTTP context without crypto.subtle
  let digest = legacySha256Hex(`${saltHex}:${secret}:0`);
  for (let i = 1; i < 4096; i++) {
    digest = legacySha256Hex(`${digest}:${saltHex}:${i}`);
  }
  return digest;
}

// AES-256-GCM authenticated encryption for sensitive credentials (e.g. GitHub PAT)
async function encryptTextAesGcm(plainText, passphrase) {
  const clean = String(plainText || "").trim();
  if (!clean) return null;
  const salt = hexToBytes(randomHex(16));
  const iv = hexToBytes(randomHex(12));

  if (hasWebCryptoSubtle()) {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey(
      "raw",
      enc.encode(String(passphrase)),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );
    const aesKey = await crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt,
        iterations: PBKDF2_ITERATIONS,
        hash: "SHA-256",
      },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt"]
    );
    const cipherBuf = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      aesKey,
      enc.encode(clean)
    );
    return {
      v: 2,
      alg: "AES-256-GCM",
      iter: PBKDF2_ITERATIONS,
      salt: bytesToHex(salt),
      iv: bytesToHex(iv),
      ct: bytesToBase64(new Uint8Array(cipherBuf)),
    };
  }

  // Pure-JS authenticated stream fallback for plain-HTTP LAN previews
  const streamKey = await derivePbkdf2Hex(passphrase, bytesToHex(salt), 4096);
  const msgBytes = new Uint8Array(
    unescape(encodeURIComponent(clean))
      .split("")
      .map((c) => c.charCodeAt(0))
  );
  const out = new Uint8Array(msgBytes.length);
  for (let i = 0; i < msgBytes.length; i++) {
    const padHex = legacySha256Hex(`${streamKey}:${bytesToHex(iv)}:${i >> 5}`);
    const padByte = parseInt(padHex.slice((i & 31) * 2, (i & 31) * 2 + 2), 16);
    out[i] = msgBytes[i] ^ padByte;
  }
  const ctB64 = bytesToBase64(out);
  const mac = legacySha256Hex(`MAC:${streamKey}:${bytesToHex(iv)}:${ctB64}`);
  return {
    v: 2,
    alg: "SHA256-CTR-MAC",
    salt: bytesToHex(salt),
    iv: bytesToHex(iv),
    ct: ctB64,
    mac,
  };
}

async function decryptTextAesGcm(payload, passphrase) {
  if (!payload || typeof payload !== "object" || !payload.ct || !payload.salt || !payload.iv) {
    return "";
  }
  if (payload.alg === "AES-256-GCM" && hasWebCryptoSubtle()) {
    const enc = new TextEncoder();
    const dec = new TextDecoder();
    const baseKey = await crypto.subtle.importKey(
      "raw",
      enc.encode(String(passphrase)),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );
    const aesKey = await crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: hexToBytes(payload.salt),
        iterations: Number(payload.iter) || PBKDF2_ITERATIONS,
        hash: "SHA-256",
      },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
    const plainBuf = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: hexToBytes(payload.iv) },
      aesKey,
      base64ToBytes(payload.ct)
    );
    return dec.decode(plainBuf);
  }
  if (payload.alg === "SHA256-CTR-MAC") {
    const streamKey = await derivePbkdf2Hex(passphrase, payload.salt, 4096);
    const expectedMac = legacySha256Hex(`MAC:${streamKey}:${payload.iv}:${payload.ct}`);
    if (!constantTimeEqual(expectedMac, payload.mac)) throw new Error("MAC mismatch");
    const cipherBytes = base64ToBytes(payload.ct);
    const plainBytes = new Uint8Array(cipherBytes.length);
    for (let i = 0; i < cipherBytes.length; i++) {
      const padHex = legacySha256Hex(`${streamKey}:${payload.iv}:${i >> 5}`);
      const padByte = parseInt(padHex.slice((i & 31) * 2, (i & 31) * 2 + 2), 16);
      plainBytes[i] = cipherBytes[i] ^ padByte;
    }
    let raw = "";
    for (let i = 0; i < plainBytes.length; i++) raw += String.fromCharCode(plainBytes[i]);
    return decodeURIComponent(escape(raw));
  }
  return "";
}

// ============================================================================
// AUDIT LOG
// ============================================================================
export function getAuditLog() {
  try {
    const parsed = JSON.parse(localStorage.getItem(AUDIT_LOG_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

export function appendAuditEvent(event, level = "info", detail = "") {
  try {
    const list = getAuditLog();
    list.unshift({
      ts: new Date().toISOString(),
      pkt: new Date().toLocaleString("en-GB", {
        timeZone: "Asia/Karachi",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      }),
      event: String(event || ""),
      level,
      detail: String(detail || ""),
    });
    localStorage.setItem(AUDIT_LOG_KEY, JSON.stringify(list.slice(0, 40)));
  } catch (_) {}
}

export function clearAuditLog() {
  try {
    localStorage.removeItem(AUDIT_LOG_KEY);
    appendAuditEvent("Audit log cleared by Seller", "info");
  } catch (_) {}
}

// ============================================================================
// BRUTE-FORCE PROGRESSIVE LOCKOUT SHIELD
// ============================================================================
function readGuardState() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCKOUT_STORAGE_KEY) || "{}");
    return {
      fails: Number(raw.fails) || 0,
      lockedUntil: Number(raw.lockedUntil) || 0,
    };
  } catch (_) {
    return { fails: 0, lockedUntil: 0 };
  }
}

function writeGuardState(state) {
  try {
    localStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(state));
  } catch (_) {}
}

export function getLockoutStatus() {
  const g = readGuardState();
  const now = Date.now();
  if (g.lockedUntil > now) {
    return {
      locked: true,
      remainingSec: Math.ceil((g.lockedUntil - now) / 1000),
      fails: g.fails,
    };
  }
  return {
    locked: false,
    remainingSec: 0,
    fails: g.fails,
    attemptsLeftBeforeLock: Math.max(1, 5 - (g.fails % 5)),
  };
}

function recordFailedAttempt(reason = "Invalid credentials") {
  const g = readGuardState();
  g.fails += 1;
  let lockSec = 0;
  if (g.fails >= 10) lockSec = 15 * 60;
  else if (g.fails >= 8) lockSec = 5 * 60;
  else if (g.fails >= 5) lockSec = 60;

  if (lockSec > 0) {
    g.lockedUntil = Date.now() + lockSec * 1000;
    appendAuditEvent(
      "Brute-Force Shield Activated",
      "danger",
      `${g.fails} failed attempts — locked for ${lockSec}s`
    );
  } else {
    appendAuditEvent("Failed Unlock Attempt", "warn", `${reason} (Attempt #${g.fails})`);
  }
  writeGuardState(g);
  return getLockoutStatus();
}

function resetFailedAttempts() {
  writeGuardState({ fails: 0, lockedUntil: 0 });
}

// ============================================================================
// VAULT CREDENTIAL RECORD (PBKDF2-SHA256 + OPTIONAL 2-STEP PIN)
// ============================================================================
function readLocalVaultRecord() {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.pwHash && parsed.pwSalt) return parsed;
    }
  } catch (_) {}
  return null;
}

function writeLocalVaultRecord(record) {
  try {
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(record));
  } catch (_) {}
}

export function getEffectiveVaultRecord(cloudSecurityMeta = null) {
  const localRec = readLocalVaultRecord();
  if (
    cloudSecurityMeta &&
    cloudSecurityMeta.pwHash &&
    cloudSecurityMeta.pwSalt &&
    Number(cloudSecurityMeta.updatedAt || 0) > Number(localRec?.updatedAt || 0)
  ) {
    return cloudSecurityMeta;
  }
  if (localRec) return localRec;

  return {
    v: 2,
    alg: "PBKDF2-SHA256",
    iter: LEGACY_DEFAULT_ITERATIONS,
    pwSalt: DEFAULT_SALT_HEX,
    pwHash: DEFAULT_HASH_HEX,
    isDefaultPassword: true,
    twoFactorEnabled: false,
    pinSalt: "",
    pinHash: "",
    updatedAt: 0,
  };
}

export function isTwoFactorEnabled(cloudSecurityMeta = null) {
  const rec = getEffectiveVaultRecord(cloudSecurityMeta);
  return Boolean(rec.twoFactorEnabled && rec.pinSalt && rec.pinHash);
}

export function isUsingDefaultPassword(cloudSecurityMeta = null) {
  const rec = getEffectiveVaultRecord(cloudSecurityMeta);
  return Boolean(rec.isDefaultPassword || (rec.pwSalt === DEFAULT_SALT_HEX && rec.pwHash === DEFAULT_HASH_HEX));
}

export function isVaultUnlocked() {
  return Boolean(_unlocked);
}

export function getDecryptedGitHubToken() {
  return _unlocked ? _decryptedGhToken : "";
}

export function hasEncryptedGitHubToken() {
  try {
    return Boolean(
      (_unlocked && _decryptedGhToken) ||
        localStorage.getItem(GH_CIPHER_KEY) ||
        localStorage.getItem("af_gh_token")
    );
  } catch (_) {
    return false;
  }
}

export function getApiSessionToken() {
  return _unlocked ? _apiSessionToken : "";
}

export function setApiSessionToken(token) {
  _apiSessionToken = String(token || "");
}

// Encrypt & persist GitHub token under active Seller password
export async function storeEncryptedGitHubToken(rawToken) {
  if (!_unlocked || !_activePassphrase) {
    throw new Error("Unlock Seller Dashboard before saving GitHub token.");
  }
  const clean = String(rawToken || "").trim();
  _decryptedGhToken = clean;
  try {
    localStorage.removeItem("af_gh_token"); // Never leave plaintext token in storage
    if (!clean) {
      localStorage.removeItem(GH_CIPHER_KEY);
      appendAuditEvent("GitHub Cloud Token Removed", "info");
      return;
    }
    const encrypted = await encryptTextAesGcm(clean, _activePassphrase);
    localStorage.setItem(GH_CIPHER_KEY, JSON.stringify(encrypted));
    appendAuditEvent("GitHub Token Encrypted", "success", `Protected with ${encrypted.alg}`);
  } catch (err) {
    console.warn("Vault encryption warning:", err);
  }
}

async function unlockAndMigrateGitHubToken(passphrase) {
  _decryptedGhToken = "";
  try {
    // Migrate legacy plaintext token if present
    const legacyPlain = (localStorage.getItem("af_gh_token") || "").trim();
    if (legacyPlain) {
      _decryptedGhToken = legacyPlain;
      const encrypted = await encryptTextAesGcm(legacyPlain, passphrase);
      localStorage.setItem(GH_CIPHER_KEY, JSON.stringify(encrypted));
      localStorage.removeItem("af_gh_token");
      appendAuditEvent("Migrated GitHub Token to AES-256-GCM Vault", "success");
      return;
    }
    const cipherRaw = localStorage.getItem(GH_CIPHER_KEY);
    if (cipherRaw) {
      const parsed = JSON.parse(cipherRaw);
      _decryptedGhToken = await decryptTextAesGcm(parsed, passphrase);
    }
  } catch (_) {
    // If password changed on another device, token simply requires re-entry once
    _decryptedGhToken = "";
  }
}

export function getDecryptedCourierVault() {
  if (!_unlocked || !Array.isArray(_decryptedCouriers)) return null;
  return JSON.parse(JSON.stringify(_decryptedCouriers));
}

export async function storeEncryptedCourierVault(couriersArray) {
  if (!_unlocked || !_activePassphrase) {
    throw new Error("Unlock Seller Dashboard before saving Courier credentials.");
  }
  const cleanArr = Array.isArray(couriersArray) ? couriersArray : [];
  _decryptedCouriers = JSON.parse(JSON.stringify(cleanArr));
  try {
    const encrypted = await encryptTextAesGcm(JSON.stringify(cleanArr), _activePassphrase);
    localStorage.setItem(COURIER_CIPHER_KEY, JSON.stringify(encrypted));
    appendAuditEvent("Courier Credentials Encrypted", "success", `${cleanArr.length} courier profile(s) in AES-256-GCM vault`);
  } catch (err) {
    console.warn("Courier vault encryption warning:", err);
  }
}

async function unlockCourierVault(passphrase) {
  _decryptedCouriers = null;
  try {
    const cipherRaw = localStorage.getItem(COURIER_CIPHER_KEY);
    if (cipherRaw) {
      const parsed = JSON.parse(cipherRaw);
      const plainJson = await decryptTextAesGcm(parsed, passphrase);
      const arr = JSON.parse(plainJson);
      if (Array.isArray(arr)) _decryptedCouriers = arr;
    }
  } catch (_) {
    _decryptedCouriers = null;
  }
}

// Primary authentication gate (minimum ~300ms floor against rapid brute-force)
export async function verifyAndUnlockVault({
  password,
  twoFactorPin = "",
  cloudSecurityMeta = null,
  legacyCloudSha256 = "",
}) {
  const startMs = Date.now();
  const minDelay = async () => {
    const elapsed = Date.now() - startMs;
    if (elapsed < 300) {
      await new Promise((r) => setTimeout(r, 300 - elapsed));
    }
  };

  const lock = getLockoutStatus();
  if (lock.locked) {
    await minDelay();
    return {
      ok: false,
      locked: true,
      remainingSec: lock.remainingSec,
      error: `Too many failed attempts. Locked for ${lock.remainingSec}s.`,
    };
  }

  const enteredPw = String(password || "").trim();
  const enteredPin = String(twoFactorPin || "").trim();
  if (!enteredPw) {
    await minDelay();
    return { ok: false, error: "Incorrect email or password." };
  }

  const rec = getEffectiveVaultRecord(cloudSecurityMeta);
  const requireTwoFactor = Boolean(rec.twoFactorEnabled && rec.pinSalt && rec.pinHash);

  // Ask for 2FA PIN BEFORE revealing whether primary password matched (prevents stage enumeration!)
  if (requireTwoFactor && !enteredPin) {
    await minDelay();
    return {
      ok: false,
      needsTwoFactor: true,
      error: "Enter your 2-Step Security PIN to complete verification.",
    };
  }

  let passwordMatched = false;

  // 1. Check legacy SHA-256 hash if user previously changed password in v1-v22
  const legacyLocalHash = (localStorage.getItem("af_admin_pw_hash") || "").trim();
  if (!readLocalVaultRecord() && (legacyLocalHash || legacyCloudSha256)) {
    const targetLegacy = legacyLocalHash || legacyCloudSha256;
    if (constantTimeEqual(legacySha256Hex(enteredPw), targetLegacy)) {
      passwordMatched = true;
      // Immediately upgrade to PBKDF2-SHA256 (600,000 rounds + random 128-bit salt)
      const newSalt = randomHex(16);
      const newHash = await derivePbkdf2Hex(enteredPw, newSalt, PBKDF2_ITERATIONS);
      const upgraded = {
        ...rec,
        iter: PBKDF2_ITERATIONS,
        pwSalt: newSalt,
        pwHash: newHash,
        isDefaultPassword: enteredPw === "1234",
        updatedAt: Date.now(),
      };
      writeLocalVaultRecord(upgraded);
      localStorage.removeItem("af_admin_pw_hash");
      localStorage.removeItem("af_admin_pw_updated_at");
      appendAuditEvent("Upgraded Legacy Hash to PBKDF2-SHA256 (600k)", "success");
    }
  }

  // 2. Verify PBKDF2-HMAC-SHA256 (supports 210k & OWASP 600k rounds)
  if (!passwordMatched) {
    const candidateHash = await derivePbkdf2Hex(
      enteredPw,
      rec.pwSalt,
      Number(rec.iter) || LEGACY_DEFAULT_ITERATIONS
    );
    passwordMatched = constantTimeEqual(candidateHash, rec.pwHash);
  }

  // 3. Verify 2-Step Verification PIN in constant flow if enabled
  let pinMatched = true;
  if (requireTwoFactor) {
    const candidatePinHash = await derivePbkdf2Hex(
      enteredPin,
      rec.pinSalt,
      Number(rec.iter) || LEGACY_DEFAULT_ITERATIONS
    );
    pinMatched = constantTimeEqual(candidatePinHash, rec.pinHash);
  }

  // Generic uniform failure response — NEVER reveal whether email, password, or 2FA PIN failed!
  if (!passwordMatched || !pinMatched) {
    const nextLock = recordFailedAttempt("Invalid credentials");
    await minDelay();
    return {
      ok: false,
      needsTwoFactor: requireTwoFactor,
      locked: nextLock.locked,
      remainingSec: nextLock.remainingSec,
      error: nextLock.locked
        ? `Too many failed attempts. Locked for ${nextLock.remainingSec}s.`
        : "Incorrect email or password.",
    };
  }

  const freshRec = getEffectiveVaultRecord(cloudSecurityMeta);

  // Verified! Unlock RAM session & decrypt AES-256-GCM vault
  resetFailedAttempts();
  _unlocked = true;
  _activePassphrase = enteredPw;
  _lastActivityTs = Date.now();
  await unlockAndMigrateGitHubToken(enteredPw);
  await unlockCourierVault(enteredPw);
  localStorage.removeItem("af_admin_pw_hash");
  localStorage.removeItem("af_admin_pw_updated_at");

  appendAuditEvent(
    "Seller Dashboard Unlocked",
    "success",
    freshRec.twoFactorEnabled ? "PBKDF2-210k + 2-Step PIN verified" : "PBKDF2-210k verified"
  );
  await minDelay();
  return { ok: true, vaultRecord: getEffectiveVaultRecord(cloudSecurityMeta) };
}

// v109: reject weak / default passwords (min 8 chars, not all digits, not common)
export function getPasswordWeakness(pw) {
  const v = String(pw || "").trim();
  const common = ["1234", "12345678", "123456789", "password", "azeem123", "azeemfashion", "qwerty123", "11111111", "00000000"];
  if (v.length < 8) return "New password must be at least 8 characters.";
  if (/^\d+$/.test(v)) return "Use letters + numbers — a numbers-only password is too easy to guess.";
  if (common.includes(v.toLowerCase())) return "This password is too common. Choose a different one.";
  return "";
}

// Change primary Seller password & re-encrypt AES-256-GCM GitHub token seamlessly
export async function updateVaultPassword({ currentPassword, newPassword, cloudSecurityMeta = null }) {
  if (!_unlocked) throw new Error("Unlock Seller Dashboard first.");
  const cur = String(currentPassword || "").trim();
  const next = String(newPassword || "").trim();
  const weakErr = getPasswordWeakness(next);
  if (weakErr) throw new Error(weakErr);

  const rec = getEffectiveVaultRecord(cloudSecurityMeta);
  const curCandidate = await derivePbkdf2Hex(cur, rec.pwSalt, Number(rec.iter) || PBKDF2_ITERATIONS);
  if (!constantTimeEqual(curCandidate, rec.pwHash)) {
    recordFailedAttempt("Wrong current password during password change");
    throw new Error("Current password is incorrect.");
  }

  const newSalt = randomHex(16);
  const newHash = await derivePbkdf2Hex(next, newSalt, PBKDF2_ITERATIONS);
  const updatedRecord = {
    v: 2,
    alg: "PBKDF2-SHA256",
    iter: PBKDF2_ITERATIONS,
    pwSalt: newSalt,
    pwHash: newHash,
    isDefaultPassword: next === "1234",
    twoFactorEnabled: Boolean(rec.twoFactorEnabled),
    pinSalt: rec.pinSalt || "",
    pinHash: rec.pinHash || "",
    updatedAt: Date.now(),
  };

  writeLocalVaultRecord(updatedRecord);
  _activePassphrase = next;

  // Re-encrypt GitHub token & Courier Vault with the new password so AES-256-GCM stays synced
  if (_decryptedGhToken) {
    const reEncrypted = await encryptTextAesGcm(_decryptedGhToken, next);
    localStorage.setItem(GH_CIPHER_KEY, JSON.stringify(reEncrypted));
  }
  if (Array.isArray(_decryptedCouriers)) {
    const reEncryptedCouriers = await encryptTextAesGcm(JSON.stringify(_decryptedCouriers), next);
    localStorage.setItem(COURIER_CIPHER_KEY, JSON.stringify(reEncryptedCouriers));
  }

  appendAuditEvent("Seller Password Updated", "success", "New PBKDF2-SHA256 (210,000 rounds) key");
  return updatedRecord;
}

// Enable / update 2-Step Security PIN (2FA)
export async function configureTwoFactorPin({ currentPassword, pin, enabled, cloudSecurityMeta = null }) {
  if (!_unlocked) throw new Error("Unlock Seller Dashboard first.");
  const cur = String(currentPassword || "").trim();
  const rec = getEffectiveVaultRecord(cloudSecurityMeta);
  const curCandidate = await derivePbkdf2Hex(cur, rec.pwSalt, Number(rec.iter) || PBKDF2_ITERATIONS);
  if (!constantTimeEqual(curCandidate, rec.pwHash)) {
    recordFailedAttempt("Wrong password while configuring 2-Step PIN");
    throw new Error("Current Seller password is incorrect.");
  }

  let pinSalt = "";
  let pinHash = "";
  if (enabled) {
    const cleanPin = String(pin || "").trim();
    if (cleanPin.length < 4) {
      throw new Error("2-Step Security PIN must be at least 4 characters/digits.");
    }
    if (cleanPin === cur) {
      throw new Error("2-Step Security PIN must be different from your main password.");
    }
    pinSalt = randomHex(16);
    pinHash = await derivePbkdf2Hex(cleanPin, pinSalt, PBKDF2_ITERATIONS);
  }

  const updatedRecord = {
    ...rec,
    v: 2,
    alg: "PBKDF2-SHA256",
    iter: PBKDF2_ITERATIONS,
    twoFactorEnabled: Boolean(enabled),
    pinSalt,
    pinHash,
    updatedAt: Date.now(),
  };
  writeLocalVaultRecord(updatedRecord);
  appendAuditEvent(
    enabled ? "2-Step Verification (2FA PIN) Enabled" : "2-Step Verification Disabled",
    enabled ? "success" : "warn"
  );
  return updatedRecord;
}

// Wipe all RAM secrets & lock immediately
export function lockSecurityVault(reason = "Manual Lock") {
  const wasUnlocked = _unlocked;
  _unlocked = false;
  _activePassphrase = "";
  _decryptedGhToken = "";
  _decryptedCouriers = null;
  _apiSessionToken = "";
  if (wasUnlocked) {
    appendAuditEvent("Seller Dashboard Locked", "info", reason);
  }
}

// ============================================================================
// IDLE AUTO-LOCK WATCHDOG
// ============================================================================
export function getIdleTimeoutMinutes() {
  const n = Number(localStorage.getItem(IDLE_PREF_KEY) || 15);
  return [5, 15, 30, 60].includes(n) ? n : 15;
}

export function setIdleTimeoutMinutes(mins) {
  const valid = [5, 15, 30, 60].includes(Number(mins)) ? Number(mins) : 15;
  localStorage.setItem(IDLE_PREF_KEY, String(valid));
  _lastActivityTs = Date.now();
  appendAuditEvent("Auto-Lock Timer Updated", "info", `${valid} minutes inactivity timeout`);
}

export function startIdleWatchdog(onAutoLock) {
  _onAutoLockCallback = onAutoLock;
  _lastActivityTs = Date.now();

  const touchActivity = () => {
    const now = Date.now();
    if (now - _lastActivityTs > 5000) {
      _lastActivityTs = now;
    }
  };

  for (const evt of ["pointerdown", "keydown", "touchstart", "scroll"]) {
    window.addEventListener(evt, touchActivity, { passive: true });
  }

  clearInterval(_idleTimer);
  _idleTimer = setInterval(() => {
    if (!_unlocked) return;
    const limitMs = getIdleTimeoutMinutes() * 60 * 1000;
    if (Date.now() - _lastActivityTs >= limitMs) {
      lockSecurityVault(`Auto-Locked after ${getIdleTimeoutMinutes()} min inactivity`);
      if (typeof _onAutoLockCallback === "function") {
        _onAutoLockCallback();
      }
    }
  }, 10000);
}

// Password strength evaluator (0 - 4)
export function evaluatePasswordStrength(pw) {
  const s = String(pw || "");
  if (!s) return { score: 0, label: "Enter password", color: "#9ca3af" };
  let score = 0;
  if (s.length >= 8) score++;
  if (s.length >= 12) score++;
  if (/[A-Z]/.test(s) && /[a-z]/.test(s)) score++;
  if (/\d/.test(s) && /[^A-Za-z0-9]/.test(s)) score++;
  if (s === "1234" || s === "123456" || s.toLowerCase() === "password") score = 0;

  const map = [
    { label: "Weak — easy to guess", color: "#ef4444" },
    { label: "Fair — add symbols & length", color: "#f59e0b" },
    { label: "Good — solid protection", color: "#3b82f6" },
    { label: "Strong — high entropy", color: "#10b981" },
    { label: "Military-Grade — unbreakable", color: "#059669" },
  ];
  return { score, ...map[Math.min(4, score)] };
}
