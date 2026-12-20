// Azeem Fashion — Real-Time & Day-by-Day Storefront Visitor Analytics Engine (PKT · Asia/Karachi)
// Works seamlessly on static GitHub Pages (https://azeemfashion.github.io) AND Node server.js
// Zero render-blocking impact: storefront beacons fire strictly after page settle.

const CLOUD_COUNTER_BASE = "https://abacus.jasoncameron.dev";
const CLOUD_NAMESPACE = "azeemfashion-pk-v1";
const LOCAL_ANALYTICS_KEY = "af_visitor_analytics_v1";
const BOT_UA_REGEX = /bot|spider|crawl|slurp|mediapartners|facebookexternalhit|whatsapp|telegrambot|twitterbot|linkedinbot|embedly|quora|pinterest|slackbot|discordbot|applebot|bingpreview|headless/i;

let cachedReport = null;
let cachedReportTs = 0;
let liveHeartbeatTimer = null;

/**
 * Format any Date into exact Asia/Karachi (PKT, UTC+5) calendar & clock parts.
 */
export function getPKTParts(inputDate = new Date()) {
  const d = inputDate instanceof Date ? inputDate : new Date(inputDate);
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
  // Asia/Karachi is fixed UTC+05:00 year-round (no DST)
  const pktMs = safeDate.getTime() + 5 * 3600 * 1000;
  const pkt = new Date(pktMs);

  const year = pkt.getUTCFullYear();
  const monthNum = pkt.getUTCMonth() + 1;
  const dayNum = pkt.getUTCDate();
  const hourNum = pkt.getUTCHours();
  const weekdayIdx = pkt.getUTCDay();

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const mm = String(monthNum).padStart(2, "0");
  const dd = String(dayNum).padStart(2, "0");
  const hh2 = String(Math.floor(hourNum / 2) * 2).padStart(2, "0");
  const dateKey = `${year}-${mm}-${dd}`;

  return {
    dateKey,
    year,
    month: mm,
    day: dd,
    hour: hourNum,
    bucket2h: hh2,
    monthShort: months[monthNum - 1],
    weekdayShort: weekdays[weekdayIdx],
    shortDate: `${dayNum} ${months[monthNum - 1]}`,
    fullDate: `${weekdays[weekdayIdx]}, ${dayNum} ${months[monthNum - 1]} ${year}`,
  };
}

/**
 * Return an array of PKT day descriptors going back `count` days from Today (index 0 = Today).
 */
export function getRecentPKTDays(count = 14) {
  const now = Date.now();
  const out = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(now - i * 86400 * 1000);
    const parts = getPKTParts(d);
    let relativeLabel = parts.fullDate;
    if (i === 0) relativeLabel = `Today · ${parts.weekdayShort}, ${parts.shortDate}`;
    else if (i === 1) relativeLabel = `Yesterday · ${parts.weekdayShort}, ${parts.shortDate}`;
    out.push({
      offsetDays: i,
      ...parts,
      relativeLabel,
    });
  }
  return out;
}

function readLocalAnalytics() {
  try {
    const raw = localStorage.getItem(LOCAL_ANALYTICS_KEY);
    if (!raw) return { days: {}, pageviews: {}, hours2: {}, allTime: 0 };
    const parsed = JSON.parse(raw);
    return {
      days: parsed?.days && typeof parsed.days === "object" ? parsed.days : {},
      pageviews: parsed?.pageviews && typeof parsed.pageviews === "object" ? parsed.pageviews : {},
      hours2: parsed?.hours2 && typeof parsed.hours2 === "object" ? parsed.hours2 : {},
      allTime: Number(parsed?.allTime || 0),
    };
  } catch (_) {
    return { days: {}, pageviews: {}, hours2: {}, allTime: 0 };
  }
}

function writeLocalAnalytics(data) {
  try {
    localStorage.setItem(LOCAL_ANALYTICS_KEY, JSON.stringify(data));
  } catch (_) {
    // Ignore storage quota errors in private browsing
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4200) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: ctrl.signal,
      cache: "no-store",
      credentials: "omit",
      mode: "cors",
    });
    clearTimeout(timer);
    return res;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

async function cloudHit(key) {
  try {
    const res = await fetchWithTimeout(`${CLOUD_COUNTER_BASE}/hit/${CLOUD_NAMESPACE}/${encodeURIComponent(key)}`);
    if (!res.ok) return null;
    const json = await res.json();
    return typeof json?.value === "number" ? json.value : null;
  } catch (_) {
    return null;
  }
}

async function cloudGet(key) {
  try {
    const res = await fetchWithTimeout(`${CLOUD_COUNTER_BASE}/get/${CLOUD_NAMESPACE}/${encodeURIComponent(key)}`);
    if (res.status === 404) return 0;
    if (!res.ok) return null;
    const json = await res.json();
    return typeof json?.value === "number" ? json.value : 0;
  } catch (_) {
    return null;
  }
}

function current5MinSlot() {
  return Math.floor(Date.now() / 300000);
}

async function pingLiveSlot() {
  try {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    const slot = current5MinSlot();
    const ssKey = `af_vis_live_${slot}`;
    if (sessionStorage.getItem(ssKey)) return;
    sessionStorage.setItem(ssKey, "1");
    await cloudHit(`live-${slot}`);
  } catch (_) {
    // Silent non-blocking beacon
  }
}

/**
 * Fire storefront visitor tracking strictly after page settle.
 * Never blocks LCP/FCP/TBT, skips crawlers, and never counts Seller Dashboard visits.
 */
export function scheduleStorefrontVisitorTracking(pageType = "storefront") {
  if (typeof window === "undefined" || typeof navigator === "undefined") return;
  const path = String(window.location?.pathname || "");
  if (/seller\.html/i.test(path)) return;

  const ua = String(navigator.userAgent || "");
  // Skip search crawlers & social link-preview scrapers (allow real browsers)
  if (BOT_UA_REGEX.test(ua) && !window.__AF_ALLOW_HEADLESS_ANALYTICS) return;

  const fire = async () => {
    try {
      const pkt = getPKTParts(new Date());
      const local = readLocalAnalytics();

      const sessionFlagKey = `af_vis_session_${pkt.dateKey}`;
      const isNewDailySession = !sessionStorage.getItem(sessionFlagKey);

      const pvThrottleKey = `af_vis_pv_${pkt.dateKey}_${path}`;
      const lastPvTs = Number(sessionStorage.getItem(pvThrottleKey) || 0);
      const shouldCountPv = Date.now() - lastPvTs > 45000;

      if (isNewDailySession) {
        sessionStorage.setItem(sessionFlagKey, "1");
        local.days[pkt.dateKey] = Number(local.days[pkt.dateKey] || 0) + 1;
        const hrKey = `${pkt.dateKey}-${pkt.bucket2h}`;
        local.hours2[hrKey] = Number(local.hours2[hrKey] || 0) + 1;
        local.allTime = Number(local.allTime || 0) + 1;
      }

      if (shouldCountPv) {
        sessionStorage.setItem(pvThrottleKey, String(Date.now()));
        local.pageviews[pkt.dateKey] = Number(local.pageviews[pkt.dateKey] || 0) + 1;
      }

      writeLocalAnalytics(local);

      // 1. Cloud Cross-Device Counters (GitHub Pages compatible)
      const tasks = [pingLiveSlot()];
      if (isNewDailySession) {
        tasks.push(cloudHit(`day-${pkt.dateKey}`));
        tasks.push(cloudHit(`h2-${pkt.dateKey}-${pkt.bucket2h}`));
        tasks.push(cloudHit("all-time-sessions"));
      }
      if (shouldCountPv) {
        tasks.push(cloudHit(`pv-${pkt.dateKey}`));
      }

      // 2. Optional First-Party Node Backend (/api/analytics/visit) when running on server.js
      if (window.location.protocol.startsWith("http") && !/\.github\.io$/i.test(window.location.hostname)) {
        tasks.push(
          fetchWithTimeout(
            "/api/analytics/visit",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                dateKey: pkt.dateKey,
                bucket2h: pkt.bucket2h,
                isNewSession: isNewDailySession,
                countPageview: shouldCountPv,
                pageType: String(pageType || "storefront").slice(0, 24),
                path: path.slice(0, 120),
              }),
            },
            2500
          ).catch(() => null)
        );
      }

      await Promise.allSettled(tasks);

      // Keep 5-minute live visitor indicator fresh while shopper keeps browsing
      if (!liveHeartbeatTimer) {
        liveHeartbeatTimer = setInterval(() => {
          pingLiveSlot();
        }, 120000);
      }
    } catch (_) {
      // Never surface analytics errors to shoppers
    }
  };

  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => setTimeout(fire, 900), { timeout: 3000 });
  } else {
    setTimeout(fire, 1800);
  }
}

/**
 * Parse an order's timestamp or PKT string into a YYYY-MM-DD PKT dateKey + 2-hour bucket.
 */
export function extractOrderPKTParts(order) {
  if (order?.createdAt) {
    const d = new Date(order.createdAt);
    if (!Number.isNaN(d.getTime())) return getPKTParts(d);
  }
  return null;
}

const BUCKET_2H_LIST = ["00", "02", "04", "06", "08", "10", "12", "14", "16", "18", "20", "22"];
const BUCKET_2H_LABELS = [
  "12:00 AM",
  "2:00 AM",
  "4:00 AM",
  "6:00 AM",
  "8:00 AM",
  "10:00 AM",
  "12:00 PM",
  "2:00 PM",
  "4:00 PM",
  "6:00 PM",
  "8:00 PM",
  "10:00 PM",
];

/**
 * Load full Seller Dashboard Visitor Report (Live visitors, Today/Yesterday 2h series, and 30-day daily breakdown).
 */
export async function loadVisitorAnalyticsReport({ daysCount = 14, forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cachedReport && now - cachedReportTs < 45000 && cachedReport.days.length >= daysCount) {
    return cachedReport;
  }

  const totalDaysToFetch = Math.max(14, Math.min(30, daysCount));
  const recentDays = getRecentPKTDays(totalDaysToFetch);
  const todayParts = recentDays[0];
  const yesterdayParts = recentDays[1];
  const local = readLocalAnalytics();

  // Optional first-party server summary
  let serverSummary = null;
  if (typeof window !== "undefined" && !/\.github\.io$/i.test(window.location.hostname || "")) {
    try {
      const res = await fetchWithTimeout("/api/analytics/summary", {}, 2200);
      if (res.ok) serverSummary = await res.json();
    } catch (_) {
      serverSummary = null;
    }
  }

  const slot = current5MinSlot();
  const [
    cloudLiveNow,
    cloudAllTime,
    dailySessionsCloud,
    dailyPvCloud,
    today2hCloud,
    yesterday2hCloud,
  ] = await Promise.all([
    cloudGet(`live-${slot}`),
    cloudGet("all-time-sessions"),
    Promise.all(recentDays.map((d) => cloudGet(`day-${d.dateKey}`))),
    Promise.all(recentDays.slice(0, 14).map((d) => cloudGet(`pv-${d.dateKey}`))),
    Promise.all(BUCKET_2H_LIST.map((b) => cloudGet(`h2-${todayParts.dateKey}-${b}`))),
    Promise.all(BUCKET_2H_LIST.map((b) => cloudGet(`h2-${yesterdayParts.dateKey}-${b}`))),
  ]);

  const cloudConnected =
    cloudLiveNow !== null ||
    cloudAllTime !== null ||
    dailySessionsCloud.some((v) => v !== null);

  const days = recentDays.map((d, idx) => {
    const cVal = Number(dailySessionsCloud[idx] ?? 0);
    const sVal = Number(serverSummary?.days?.[d.dateKey] ?? 0);
    const lVal = Number(local.days?.[d.dateKey] ?? 0);
    const sessions = Math.max(cVal, sVal, lVal);

    const cPv = idx < 14 ? Number(dailyPvCloud[idx] ?? 0) : 0;
    const sPv = Number(serverSummary?.pageviews?.[d.dateKey] ?? 0);
    const lPv = Number(local.pageviews?.[d.dateKey] ?? 0);
    const pageviews = Math.max(sessions, cPv, sPv, lPv);

    return {
      ...d,
      sessions,
      pageviews,
    };
  });

  const todaySeries = BUCKET_2H_LIST.map((b, idx) => {
    const hrKey = `${todayParts.dateKey}-${b}`;
    const val = Math.max(
      Number(today2hCloud[idx] ?? 0),
      Number(serverSummary?.hours2?.[hrKey] ?? 0),
      Number(local.hours2?.[hrKey] ?? 0)
    );
    return { bucket: b, label: BUCKET_2H_LABELS[idx], value: val };
  });

  // Ensure Today's hourly sum matches Today's total sessions if any session arrived before hourly bucket synced
  const todayHourlySum = todaySeries.reduce((s, x) => s + x.value, 0);
  if (days[0].sessions > todayHourlySum) {
    const curBucketIdx = Math.max(0, BUCKET_2H_LIST.indexOf(todayParts.bucket2h));
    todaySeries[curBucketIdx].value += days[0].sessions - todayHourlySum;
  }

  const yesterdaySeries = BUCKET_2H_LIST.map((b, idx) => {
    const hrKey = `${yesterdayParts.dateKey}-${b}`;
    const val = Math.max(
      Number(yesterday2hCloud[idx] ?? 0),
      Number(serverSummary?.hours2?.[hrKey] ?? 0),
      Number(local.hours2?.[hrKey] ?? 0)
    );
    return { bucket: b, label: BUCKET_2H_LABELS[idx], value: val };
  });

  const yestHourlySum = yesterdaySeries.reduce((s, x) => s + x.value, 0);
  if (days[1] && days[1].sessions > yestHourlySum) {
    yesterdaySeries[6].value += days[1].sessions - yestHourlySum;
  }

  const sumDaysSessions = days.reduce((s, d) => s + d.sessions, 0);
  const allTimeSessions = Math.max(
    Number(cloudAllTime ?? 0),
    Number(serverSummary?.allTime ?? 0),
    Number(local.allTime ?? 0),
    sumDaysSessions
  );

  const liveVisitors = Math.max(
    Number(cloudLiveNow ?? 0),
    Number(serverSummary?.liveVisitors ?? 0)
  );

  cachedReport = {
    fetchedAt: new Date().toISOString(),
    pktNow: todayParts,
    cloudConnected,
    liveVisitors,
    allTimeSessions,
    days,
    todaySeries,
    yesterdaySeries,
  };
  cachedReportTs = now;
  return cachedReport;
}
