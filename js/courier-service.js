// ============================================================================
// AZEEM FASHION — UNIVERSAL 1-CLICK COURIER CONNECT & PARCEL DISPATCH ENGINE
// Supports:
//  - Built-in Pakistan COD Presets: PostEx, Leopards, Trax (Sonic), TCS,
//    M&P, CallCourier, BlueEx, Rider, Daewoo FastEx
//  - Universal Custom Courier Connector (ANY Courier REST API + Custom JSON
//    Template + Custom Auth Header/Body + Custom Tracking Link)
//  - Instant COD Airway Bill / Thermal 4x6 Label Printer (Vector Code-39
//    SVG Barcode) + Courier Portal Bulk Upload CSV + 1-Click WhatsApp CN Alert
//  - AES-256-GCM Encrypted API Credentials via security-vault.js
// ============================================================================

import {
  getDecryptedCourierVault,
  storeEncryptedCourierVault,
  getApiSessionToken,
} from "./security-vault.js?v=110";
import { isLiveApiConnected } from "./store-service.js?v=110";

const SHIPMENTS_HISTORY_KEY = "af_courier_shipments_v1";

export const COURIER_PRESETS = [
  {
    presetId: "postex",
    name: "PostEx",
    badge: "Popular REST API",
    logoEmoji: "🟠",
    apiEndpoint: "https://api.postex.pk/services/integration/api/order/v3/create-order",
    httpMethod: "POST",
    authType: "header-token", // header 'token': apiKey
    authHeaderName: "token",
    weightUnit: "kg",
    trackingUrlTemplate: "https://postex.pk/tracking?cn={{cn}}",
    keyLabel: "PostEx API Token",
    secretLabel: "Pickup Address Code (Optional)",
    accountLabel: "Store / Merchant Code (Optional)",
    helpHint: "PostEx Merchant Portal → Settings / Developer API → Copy API Token & Pickup Code.",
  },
  {
    presetId: "leopards",
    name: "Leopards Courier",
    badge: "COD JSON API",
    logoEmoji: "🐆",
    apiEndpoint: "https://merchantapi.leopardscourier.com/api/bookPacket/format/json/",
    httpMethod: "POST",
    authType: "body-keys", // api_key + api_password in JSON body
    authHeaderName: "",
    weightUnit: "grams",
    trackingUrlTemplate: "https://www.leopardscourier.com/leopards-tracking?cn={{cn}}",
    keyLabel: "Leopards API Key",
    secretLabel: "Leopards API Password",
    accountLabel: "Origin City ID (789 = Karachi)",
    helpHint: "Leopards COD Portal → Developer / API Credentials → Copy API Key & API Password.",
  },
  {
    presetId: "trax",
    name: "Trax (Sonic)",
    badge: "Sonic REST API",
    logoEmoji: "🟢",
    apiEndpoint: "https://sonic.pk/api/shipment/book",
    httpMethod: "POST",
    authType: "header-auth", // header 'Authorization': apiKey
    authHeaderName: "Authorization",
    weightUnit: "kg",
    trackingUrlTemplate: "https://sonic.pk/tracking?tracking_number={{cn}}",
    keyLabel: "Sonic / Trax API Key",
    secretLabel: "Pickup Address ID",
    accountLabel: "Service Type ID (1 = Regular)",
    helpHint: "Sonic.pk Portal → Settings → API Key & Pickup Address ID.",
  },
  {
    presetId: "tcs",
    name: "TCS Courier",
    badge: "TCS E-Com COD",
    logoEmoji: "🔴",
    apiEndpoint: "https://apis.tcscourier.com/production/v1/cod/create-order",
    httpMethod: "POST",
    authType: "header-custom",
    authHeaderName: "X-IBM-Client-Id",
    weightUnit: "kg",
    trackingUrlTemplate: "https://www.tcsexpress.com/track/{{cn}}",
    keyLabel: "TCS Client ID / API Token",
    secretLabel: "TCS API Password",
    accountLabel: "Cost Center / Username",
    helpHint: "TCS Enviro / E-Com Corporate Desk → Client ID, Username, Password & Cost Center Code.",
  },
  {
    presetId: "mnp",
    name: "M&P Courier",
    badge: "MyCOD API",
    logoEmoji: "🔵",
    apiEndpoint: "https://mnpcourier.com/mycodapi/api/Booking/InsertBookingData",
    httpMethod: "POST",
    authType: "body-keys",
    authHeaderName: "",
    weightUnit: "kg",
    trackingUrlTemplate: "https://www.mulphilog.com/track-shipment/?cn={{cn}}",
    keyLabel: "M&P API Username",
    secretLabel: "M&P API Password",
    accountLabel: "M&P Account No",
    helpHint: "M&P MyCOD Portal → API Username, Password & Account Number.",
  },
  {
    presetId: "callcourier",
    name: "CallCourier",
    badge: "COD Booking API",
    logoEmoji: "🟣",
    apiEndpoint: "https://cod.callcourier.com.pk/api/CallCourier/SaveBooking",
    httpMethod: "POST",
    authType: "body-keys",
    authHeaderName: "",
    weightUnit: "kg",
    trackingUrlTemplate: "https://callcourier.com.pk/tracking/?tc={{cn}}",
    keyLabel: "CallCourier Login ID / API Key",
    secretLabel: "Service Type ID (7 =MYBOX)",
    accountLabel: "Origin City (Karachi)",
    helpHint: "CallCourier COD Portal → Copy your Login ID from Account Settings.",
  },
  {
    presetId: "blueex",
    name: "BlueEx",
    badge: "COD API",
    logoEmoji: "🔷",
    apiEndpoint: "https://bigazure.com/api/json_v3/shipment/create_shipment.php",
    httpMethod: "POST",
    authType: "header-bearer",
    authHeaderName: "Authorization",
    weightUnit: "kg",
    trackingUrlTemplate: "https://www.blue-ex.com/tracking?cn={{cn}}",
    keyLabel: "BlueEx API Key / Token",
    secretLabel: "Customer Code",
    accountLabel: "Origin City Code (KHI)",
    helpHint: "BlueEx Portal → Developer API → Copy API Token & Customer Code (KHI).",
  },
  {
    presetId: "rider",
    name: "Rider (WithRider)",
    badge: "Modern REST API",
    logoEmoji: "⚡",
    apiEndpoint: "https://api.withrider.com/v1/shipments",
    httpMethod: "POST",
    authType: "header-bearer",
    authHeaderName: "Authorization",
    weightUnit: "kg",
    trackingUrlTemplate: "https://track.withrider.com/{{cn}}",
    keyLabel: "Rider API Key",
    secretLabel: "Origin Warehouse ID",
    accountLabel: "Merchant ID",
    helpHint: "Rider Merchant Portal → Integrations / API Key.",
  },
  {
    presetId: "fastex",
    name: "Daewoo FastEx",
    badge: "Nationwide COD",
    logoEmoji: "🚍",
    apiEndpoint: "https://fastex.pk/api/v1/bookings",
    httpMethod: "POST",
    authType: "header-bearer",
    authHeaderName: "Authorization",
    weightUnit: "kg",
    trackingUrlTemplate: "https://fastex.pk/tracking?cn={{cn}}",
    keyLabel: "FastEx API Token",
    secretLabel: "Account / Pickup Code",
    accountLabel: "Origin Terminal (Karachi)",
    helpHint: "Daewoo FastEx COD Portal → Copy API Token & Pickup Code.",
  },
  {
    presetId: "custom",
    name: "Custom Courier / Local Rider",
    badge: "Universal Any-Courier",
    logoEmoji: "➕",
    apiEndpoint: "",
    httpMethod: "POST",
    authType: "header-bearer",
    authHeaderName: "Authorization",
    weightUnit: "kg",
    trackingUrlTemplate: "",
    keyLabel: "API Key / Bearer Token (Leave blank for Instant COD Slip Mode)",
    secretLabel: "API Secret / Password (Optional)",
    accountLabel: "Account / Pickup Code (Optional)",
    helpHint:
      "Connect ANY courier company in Pakistan or worldwide! Paste their Booking API URL & JSON template, OR leave API URL blank to use Instant COD Barcode Slip + Bulk CSV Mode.",
  },
];

// Major Pakistan cities -> Leopards numeric City ID map
const LEOPARDS_CITY_IDS = {
  karachi: 789,
  lahore: 952,
  islamabad: 592,
  rawalpindi: 1237,
  faisalabad: 406,
  multan: 1042,
  peshawar: 1145,
  hyderabad: 569,
  quetta: 1205,
  sialkot: 1364,
  gujranwala: 475,
  bahawalpur: 126,
  sargodha: 1311,
  sukkur: 1396,
  abbottabad: 7,
  mardan: 995,
  sahiwal: 1284,
  rahimyarkhan: 1217,
  "rahim yar khan": 1217,
  gujrat: 482,
  jhelum: 643,
  larkana: 958,
  mirpur: 1024,
};

export const DEFAULT_CUSTOM_JSON_TEMPLATE = `{
  "order_id": "{{orderId}}",
  "consignee_name": "{{customerName}}",
  "consignee_phone": "{{phone}}",
  "destination_city": "{{city}}",
  "consignee_address": "{{address}}",
  "cod_amount": {{codAmount}},
  "pieces": {{pieces}},
  "weight_kg": {{weightKg}},
  "origin_city": "{{originCity}}",
  "item_description": "{{itemsSummary}}",
  "remarks": "{{notes}}"
}`;

function getDefaultStarterCourier(storeInfo = {}) {
  return {
    id: "courier-default-cod",
    presetId: "custom",
    name: "Karachi Rider / Express COD Slip",
    logoEmoji: "🚚",
    mode: "cod-slip", // "live-api" | "cod-slip"
    isDefault: true,
    enabled: true,
    apiEndpoint: "",
    httpMethod: "POST",
    authType: "header-bearer",
    authHeaderName: "Authorization",
    apiKey: "",
    apiSecret: "",
    accountCode: "",
    originCity: "Karachi",
    shipperName: storeInfo.name || "Azeem Fashion",
    shipperPhone: storeInfo.phoneLocal || "0331-2206617",
    shipperAddress:
      storeInfo.addressLine ||
      "Basera Shopping Mall, Chowrangi Street, Block 17, Gulistan-e-Johar, Karachi",
    defaultWeightKg: 0.5,
    trackingUrlTemplate: "",
    customJsonTemplate: DEFAULT_CUSTOM_JSON_TEMPLATE,
    createdAt: Date.now(),
  };
}

export function getSavedCouriers(storeInfo = {}) {
  const decrypted = getDecryptedCourierVault();
  if (Array.isArray(decrypted) && decrypted.length > 0) {
    return decrypted;
  }
  return [getDefaultStarterCourier(storeInfo)];
}

export async function saveCouriersList(couriersList) {
  const list = Array.isArray(couriersList) ? couriersList : [];
  if (list.length > 0 && !list.some((c) => c.isDefault)) {
    list[0].isDefault = true;
  }
  await storeEncryptedCourierVault(list);
  return list;
}

export function getDefaultCourier(storeInfo = {}) {
  const list = getSavedCouriers(storeInfo);
  return list.find((c) => c.isDefault) || list[0];
}

export function normalizePkLocalPhone(phone) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("0092")) digits = "0" + digits.slice(4);
  else if (digits.startsWith("92") && digits.length >= 11) digits = "0" + digits.slice(2);
  else if (digits.startsWith("3") && digits.length === 10) digits = "0" + digits;
  return digits || "03000000000";
}

export function normalizeCityName(city) {
  const clean = String(city || "Karachi").trim();
  if (!clean) return "Karachi";
  return clean
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function buildItemsSummary(order) {
  const items = Array.isArray(order?.items) ? order.items : [];
  if (!items.length) return order?.itemSummary || "1x Luxury Stitched Suit";
  return items
    .map(
      (i) =>
        `${Number(i.qty || 1)}x ${i.title || i.id || "Suit"}${
          i.size ? ` (${i.size})` : ""
        }${i.color ? ` [${i.color}]` : ""}`
    )
    .join(", ")
    .slice(0, 220);
}

function buildPresetRequest(courier, order, weightKg) {
  const preset = courier.presetId || "custom";
  const customerName = String(order.customer?.name || "Valued Customer").trim();
  const phone = normalizePkLocalPhone(order.customer?.phone || "");
  const city = normalizeCityName(order.customer?.city || "Karachi");
  const address = String(order.customer?.address || city).trim();
  const notes = String(order.customer?.notes || "Handle luxury suit with care").trim();
  const codAmount = Math.max(0, Math.round(Number(order.total || 0)));
  const pieces = Math.max(
    1,
    (order.items || []).reduce((sum, x) => sum + Number(x.qty || 1), 0) || 1
  );
  const wKg = Math.max(0.1, Number(weightKg || courier.defaultWeightKg || 0.5));
  const wGrams = Math.round(wKg * 1000);
  const itemsSummary = buildItemsSummary(order);
  const originCity = normalizeCityName(courier.originCity || "Karachi");
  const orderId = String(order.orderId || `AF-${Date.now().toString().slice(-6)}`);

  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  if (courier.authType === "header-token" && courier.apiKey) {
    headers[courier.authHeaderName || "token"] = courier.apiKey;
  } else if (courier.authType === "header-auth" && courier.apiKey) {
    headers[courier.authHeaderName || "Authorization"] = courier.apiKey;
  } else if (courier.authType === "header-bearer" && courier.apiKey) {
    headers[courier.authHeaderName || "Authorization"] = courier.apiKey.startsWith("Bearer ")
      ? courier.apiKey
      : `Bearer ${courier.apiKey}`;
  } else if (courier.authType === "header-custom" && courier.apiKey) {
    headers[courier.authHeaderName || "X-API-Key"] = courier.apiKey;
  }

  let bodyObj = {};

  if (preset === "postex") {
    bodyObj = {
      cityName: city,
      customerName,
      customerPhone: phone,
      deliveryAddress: address,
      invoiceDivision: 1,
      invoicePayment: codAmount,
      items: pieces,
      orderDetail: itemsSummary,
      orderRefNumber: orderId,
      orderType: "Normal",
      transactionNotes: notes,
      ...(courier.apiSecret ? { pickupAddressCode: courier.apiSecret } : {}),
    };
  } else if (preset === "leopards") {
    const destId = LEOPARDS_CITY_IDS[city.toLowerCase()] || city;
    const origId = Number(courier.accountCode) || LEOPARDS_CITY_IDS[originCity.toLowerCase()] || 789;
    bodyObj = {
      api_key: courier.apiKey,
      api_password: courier.apiSecret,
      booked_packet_weight: wGrams,
      booked_packet_vol_weight_w: 10,
      booked_packet_vol_weight_h: 10,
      booked_packet_vol_weight_l: 10,
      booked_packet_no_piece: pieces,
      booked_packet_collect_amount: codAmount,
      booked_packet_order_id: orderId,
      origin_city: origId,
      destination_city: destId,
      shipment_name_eng: courier.shipperName || "Azeem Fashion",
      shipment_email: "orders@azeemfashion.github.io",
      shipment_phone: normalizePkLocalPhone(courier.shipperPhone || "03312206617"),
      shipment_address: courier.shipperAddress || "Basera Shopping Mall, Karachi",
      consignment_name_eng: customerName,
      consignment_phone: phone,
      consignment_address: address,
      special_instructions: `${itemsSummary} | ${notes}`.slice(0, 200),
    };
  } else if (preset === "trax") {
    bodyObj = {
      service_type_id: Number(courier.accountCode) || 1,
      pickup_address_id: Number(courier.apiSecret) || 1,
      information_display: 1,
      consignee_city_id: city,
      consignee_name: customerName,
      consignee_address: address,
      consignee_phone_number_1: phone,
      consignee_email_address: "customer@azeemfashion.github.io",
      order_id: orderId,
      item_product_type_id: 1, // Apparel
      item_description: itemsSummary,
      item_quantity: pieces,
      item_insurance: 0,
      item_price: codAmount,
      pickup_date: new Date().toISOString().slice(0, 10),
      special_instructions: notes,
      estimated_weight: wKg,
      shipping_mode_id: 1,
      amount: codAmount,
      payment_mode_id: 1, // COD
    };
  } else if (preset === "tcs") {
    bodyObj = {
      userName: courier.accountCode || "",
      password: courier.apiSecret || "",
      costCenterCode: courier.accountCode || "",
      consigneeName: customerName,
      consigneeAddress: address,
      consigneeMobNo: phone,
      consigneeEmail: "customer@azeemfashion.github.io",
      originCityName: originCity.toUpperCase(),
      destinationCityName: city.toUpperCase(),
      weight: Number(wKg.toFixed(1)),
      pieces,
      codAmount: String(codAmount),
      customerReferenceNo: orderId,
      services: "O",
      productDetails: itemsSummary,
      fragile: "No",
      remarks: notes,
    };
  } else if (preset === "mnp") {
    bodyObj = {
      username: courier.apiKey,
      password: courier.apiSecret,
      AccountNo: courier.accountCode,
      consignee: customerName,
      consigneeMob: phone,
      address,
      originCity,
      destinationCity: city,
      weight: wKg,
      pieces,
      codAmount,
      custRefNo: orderId,
      productDetails: itemsSummary,
      service: "Overnight",
      remarks: notes,
    };
  } else if (preset === "callcourier") {
    bodyObj = {
      loginId: courier.apiKey,
      ConsigneeName: customerName,
      ConsigneeRefNo: orderId,
      ConsigneeCellNo: phone,
      Address: address,
      Origin: courier.accountCode || originCity,
      DestCityId: city,
      ServiceTypeId: Number(courier.apiSecret) || 7,
      Pcs: pieces,
      Weight: wKg,
      Description: itemsSummary,
      CodAmount: codAmount,
      SpecialHandling: "false",
      Remarks: notes,
    };
  } else {
    // Universal Custom Template substitution
    const rawTpl = (courier.customJsonTemplate || DEFAULT_CUSTOM_JSON_TEMPLATE).trim();
    const escJsonStr = (v) =>
      String(v ?? "")
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/\n/g, " ");
    const rendered = rawTpl
      .replace(/\{\{orderId\}\}/g, escJsonStr(orderId))
      .replace(/\{\{customerName\}\}/g, escJsonStr(customerName))
      .replace(/\{\{phone\}\}/g, escJsonStr(phone))
      .replace(/\{\{city\}\}/g, escJsonStr(city))
      .replace(/\{\{address\}\}/g, escJsonStr(address))
      .replace(/\{\{notes\}\}/g, escJsonStr(notes))
      .replace(/\{\{itemsSummary\}\}/g, escJsonStr(itemsSummary))
      .replace(/\{\{originCity\}\}/g, escJsonStr(originCity))
      .replace(/\{\{apiKey\}\}/g, escJsonStr(courier.apiKey || ""))
      .replace(/\{\{apiSecret\}\}/g, escJsonStr(courier.apiSecret || ""))
      .replace(/\{\{accountCode\}\}/g, escJsonStr(courier.accountCode || ""))
      .replace(/\{\{codAmount\}\}/g, String(codAmount))
      .replace(/\{\{pieces\}\}/g, String(pieces))
      .replace(/\{\{weightKg\}\}/g, String(wKg))
      .replace(/\{\{weightGrams\}\}/g, String(wGrams));
    try {
      bodyObj = JSON.parse(rendered);
    } catch (_) {
      bodyObj = {
        order_id: orderId,
        consignee_name: customerName,
        consignee_phone: phone,
        destination_city: city,
        consignee_address: address,
        cod_amount: codAmount,
        pieces,
        weight_kg: wKg,
        item_description: itemsSummary,
      };
    }
  }

  return {
    endpoint: String(courier.apiEndpoint || "").trim(),
    method: courier.httpMethod || "POST",
    headers,
    bodyObj,
    meta: { orderId, customerName, phone, city, address, codAmount, pieces, wKg, itemsSummary },
  };
}

function extractTrackingNumberFromResponse(data) {
  if (!data) return "";
  if (typeof data === "string") {
    const m = data.match(/\b([A-Z0-9-]{7,24})\b/);
    return m ? m[1] : "";
  }
  const candidates = [
    data.trackingNumber,
    data.tracking_number,
    data.track_number,
    data.cn,
    data.CN,
    data.cnNumber,
    data.consignmentNo,
    data.consignment_number,
    data.booked_packet_cn,
    data.order_code,
    data.shipment_id,
    data.dist?.trackingNumber,
    data.dist?.cn,
    data.data?.trackingNumber,
    data.data?.tracking_number,
    data.data?.cn,
    Array.isArray(data.packet_list) ? data.packet_list[0]?.track_number : "",
    Array.isArray(data.returnStatus) ? data.returnStatus[0]?.cn : "",
  ];
  for (const val of candidates) {
    if (val !== undefined && val !== null && String(val).trim().length >= 4) {
      return String(val).trim();
    }
  }
  return "";
}

function generateLocalSlipCn(courier) {
  const prefix = String(courier?.name || "AF")
    .replace(/[^A-Za-z]/g, "")
    .slice(0, 3)
    .toUpperCase() || "AFC";
  const stamp = Date.now().toString().slice(-7);
  const rand = Math.floor(100 + Math.random() * 900);
  return `${prefix}${stamp}${rand}`;
}

export function buildCourierTrackingUrl(courier, cnNumber) {
  const tpl = String(courier?.trackingUrlTemplate || "").trim();
  if (!tpl || !cnNumber) return "";
  return tpl.replace(/\{\{cn\}\}/g, encodeURIComponent(cnNumber));
}

export function getShipmentsHistory() {
  try {
    const raw = localStorage.getItem(SHIPMENTS_HISTORY_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr;
    }
  } catch (_) {}
  return [];
}

function appendShipmentRecord(record) {
  try {
    const list = getShipmentsHistory();
    const filtered = list.filter((x) => x.cnNumber !== record.cnNumber);
    filtered.unshift(record);
    localStorage.setItem(SHIPMENTS_HISTORY_KEY, JSON.stringify(filtered.slice(0, 200)));
  } catch (_) {}
}

// ============================================================================
// 1-CLICK PARCEL BOOKING (LIVE API + SERVER RELAY + INSTANT COD SLIP FALLBACK)
// ============================================================================
export async function bookParcelOneClick({
  courier,
  order,
  weightKg = 0.5,
  allowSlipFallback = true,
}) {
  if (!courier) throw new Error("Select or add a Courier first.");
  if (!order?.customer?.name || !order?.customer?.phone || !order?.customer?.address) {
    throw new Error("Order must include Customer Name, Mobile Number, and Delivery Address.");
  }

  const reqSpec = buildPresetRequest(courier, order, weightKg);
  const wantsLiveApi =
    courier.mode !== "cod-slip" && Boolean(reqSpec.endpoint) && Boolean(courier.apiKey);

  if (wantsLiveApi) {
    try {
      let respStatus = 0;
      let respJson = null;
      let respText = "";

      if (isLiveApiConnected()) {
        // Use authenticated backend relay to avoid any browser CORS block
        const relayHeaders = { "Content-Type": "application/json" };
        if (getApiSessionToken()) {
          relayHeaders.Authorization = `Bearer ${getApiSessionToken()}`;
        }
        const relayRes = await fetch("./api/courier/book", {
          method: "POST",
          headers: relayHeaders,
          body: JSON.stringify({
            endpoint: reqSpec.endpoint,
            method: reqSpec.method,
            headers: reqSpec.headers,
            payload: reqSpec.bodyObj,
          }),
        });
        const relayData = await relayRes.json();
        if (!relayRes.ok) {
          throw new Error(relayData.error || `Courier relay HTTP ${relayRes.status}`);
        }
        respStatus = relayData.upstreamStatus || 200;
        respJson = relayData.upstreamJson || null;
        respText = relayData.upstreamText || "";
      } else {
        // Direct HTTPS call from browser
        const directRes = await fetch(reqSpec.endpoint, {
          method: reqSpec.method,
          headers: reqSpec.headers,
          body: reqSpec.method === "GET" ? undefined : JSON.stringify(reqSpec.bodyObj),
        });
        respStatus = directRes.status;
        respText = await directRes.text();
        try {
          respJson = JSON.parse(respText);
        } catch (_) {}
      }

      const cn = extractTrackingNumberFromResponse(respJson || respText);
      if (respStatus >= 200 && respStatus < 300 && cn) {
        const trackingUrl = buildCourierTrackingUrl(courier, cn);
        const shipment = {
          cnNumber: cn,
          orderId: reqSpec.meta.orderId,
          courierId: courier.id,
          courierName: courier.name,
          mode: "live-api",
          trackingUrl,
          customerName: reqSpec.meta.customerName,
          phone: reqSpec.meta.phone,
          city: reqSpec.meta.city,
          address: reqSpec.meta.address,
          codAmount: reqSpec.meta.codAmount,
          weightKg: reqSpec.meta.wKg,
          pieces: reqSpec.meta.pieces,
          itemsSummary: reqSpec.meta.itemsSummary,
          bookedAt: new Date().toLocaleString("en-PK"),
        };
        appendShipmentRecord(shipment);
        return { ok: true, ...shipment };
      }

      const upstreamErr =
        respJson?.message ||
        respJson?.error ||
        respJson?.statusMessage ||
        respText.slice(0, 160) ||
        `Courier API returned HTTP ${respStatus} without a CN number.`;
      throw new Error(upstreamErr);
    } catch (apiErr) {
      if (!allowSlipFallback) {
        throw apiErr;
      }
      // If browser CORS blocked direct static-site call, inform clearly & create COD Slip CN if fallback allowed
      const isCorsOrNet = /failed to fetch|networkerror|load failed/i.test(
        String(apiErr?.message || "")
      );
      if (!isCorsOrNet) {
        throw new Error(`${courier.name} API Error: ${apiErr.message}`);
      }
      const slipCn = generateLocalSlipCn(courier);
      const trackingUrl = buildCourierTrackingUrl(courier, slipCn);
      const shipment = {
        cnNumber: slipCn,
        orderId: reqSpec.meta.orderId,
        courierId: courier.id,
        courierName: courier.name,
        mode: "cod-slip-cors-fallback",
        trackingUrl,
        customerName: reqSpec.meta.customerName,
        phone: reqSpec.meta.phone,
        city: reqSpec.meta.city,
        address: reqSpec.meta.address,
        codAmount: reqSpec.meta.codAmount,
        weightKg: reqSpec.meta.wKg,
        pieces: reqSpec.meta.pieces,
        itemsSummary: reqSpec.meta.itemsSummary,
        bookedAt: new Date().toLocaleString("en-PK"),
        warning:
          "Browser CORS blocked direct courier server access on static hosting — generated COD Manifest Slip & Printable Label (upload CSV in Courier Portal or run Node server relay).",
      };
      appendShipmentRecord(shipment);
      return { ok: true, ...shipment };
    }
  }

  // Instant COD Slip + Printable Barcode Label Mode (works immediately with ANY courier or local rider!)
  const cn = generateLocalSlipCn(courier);
  const trackingUrl = buildCourierTrackingUrl(courier, cn);
  const shipment = {
    cnNumber: cn,
    orderId: reqSpec.meta.orderId,
    courierId: courier.id,
    courierName: courier.name,
    mode: "cod-slip",
    trackingUrl,
    customerName: reqSpec.meta.customerName,
    phone: reqSpec.meta.phone,
    city: reqSpec.meta.city,
    address: reqSpec.meta.address,
    codAmount: reqSpec.meta.codAmount,
    weightKg: reqSpec.meta.wKg,
    pieces: reqSpec.meta.pieces,
    itemsSummary: reqSpec.meta.itemsSummary,
    bookedAt: new Date().toLocaleString("en-PK"),
  };
  appendShipmentRecord(shipment);
  return { ok: true, ...shipment };
}

// ============================================================================
// PURE INLINE VECTOR CODE-39 BARCODE GENERATOR FOR 4x6 THERMAL SHIPPING LABELS
// ============================================================================
const CODE39_MAP = {
  0: "nnnwwnwnn",
  1: "wnnwnnnnw",
  2: "nnwwnnnnw",
  3: "wnwwnnnnn",
  4: "nnnwwnnnw",
  5: "wnnwwnnnn",
  6: "nnwwwmnnn".replace("m", "n"),
  7: "nnnwnnwnw",
  8: "wnnwnnwnn",
  9: "nnwwnnwnn",
  A: "wnnnnwnnw",
  B: "nnwnnwnnw",
  C: "wnwnnwnnn",
  D: "nnnnwwnnw",
  E: "wnnnwwnnn",
  F: "nnwnwwnnn",
  G: "nnnnnwwnw",
  H: "wnnnnwwnn",
  I: "nnwnnwwnn",
  J: "nnnnwwwnn",
  K: "wnnnnnnww",
  L: "nnwnnnnww",
  M: "wnwnnnnwn",
  N: "nnnnwnnww",
  O: "wnnnwnnwn",
  P: "nnwnwnnwn",
  Q: "nnnnnnwww",
  R: "wnnnnnwwn",
  S: "nnwnnnwwn",
  T: "nnnnwnwwn",
  U: "wwnnnnnnw",
  V: "nwwnnnnnw",
  W: "wwwnnnnnn",
  X: "nwnnwnnnw",
  Y: "wwnnwnnnn",
  Z: "nwwnwnnnn",
  "-": "nwnnnnwnw",
  "*": "nwnnwnwnn",
};

export function renderBarcodeSvg(codeText, height = 52) {
  const clean =
    "*" +
    String(codeText || "AF0001")
      .toUpperCase()
      .replace(/[^0-9A-Z-]/g, "")
      .slice(0, 22) +
    "*";
  let x = 6;
  const rects = [];
  for (const ch of clean) {
    const pat = CODE39_MAP[ch] || CODE39_MAP["0"];
    for (let i = 0; i < 9; i++) {
      const w = pat[i] === "w" ? 4.5 : 1.8;
      if (i % 2 === 0) {
        rects.push(`<rect x="${x.toFixed(1)}" y="2" width="${w}" height="${height}" fill="#000"/>`);
      }
      x += w;
    }
    x += 2; // inter-character narrow gap
  }
  const totalW = Math.ceil(x + 6);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${height + 4}" width="100%" height="${height}" style="max-width:340px;display:block;margin:0 auto;">${rects.join("")}</svg>`;
}

// ============================================================================
// 1-CLICK PRINTABLE 4x6 COD AIRWAY BILL / PARCEL SLIP
// ============================================================================
export function openPrintableCodLabel(order, storeInfo = {}, courier = null) {
  const cn = order.courierCn || order.trackingNote || order.orderId || "AF-COD";
  const courierName = order.courierName || courier?.name || "Express COD Courier";
  const codRs = Math.max(0, Math.round(Number(order.total || 0)));
  const weightKg = Number(order.parcelWeightKg || courier?.defaultWeightKg || 0.5).toFixed(1);
  const pieces = Math.max(
    1,
    (order.items || []).reduce((s, x) => s + Number(x.qty || 1), 0) || 1
  );
  const itemsText = buildItemsSummary(order);
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const barcodeSvg = renderBarcodeSvg(cn, 54);
  const win = window.open("", "_blank", "width=540,height=740");
  if (!win) return;

  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>COD Parcel Slip — ${esc(cn)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; }
    body { background: #f3f4f6; padding: 16px; color: #111; }
    .label { width: 384px; margin: 0 auto; background: #fff; border: 2.5px solid #000; padding: 12px; }
    .row { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 8px; }
    .brand { font-size: 16px; font-weight: 900; letter-spacing: 0.04em; }
    .courier-pill { background: #000; color: #fff; font-weight: 800; font-size: 12px; padding: 4px 9px; border-radius: 4px; text-transform: uppercase; }
    .cod-box { border: 2.5px solid #000; padding: 8px 10px; text-align: center; margin-bottom: 10px; background: #fafafa; }
    .cod-label { font-size: 11px; font-weight: 800; letter-spacing: 0.08em; }
    .cod-val { font-size: 24px; font-weight: 900; margin-top: 2px; }
    .barcode-box { text-align: center; border-bottom: 2px dashed #000; padding-bottom: 8px; margin-bottom: 8px; }
    .cn-num { font-size: 14px; font-weight: 900; letter-spacing: 0.12em; margin-top: 4px; }
    .sec { border-bottom: 1.5px solid #000; padding-bottom: 8px; margin-bottom: 8px; font-size: 12px; line-height: 1.45; }
    .sec-h { font-size: 10px; font-weight: 900; text-transform: uppercase; color: #444; margin-bottom: 2px; }
    .dest-city { display: inline-block; font-size: 15px; font-weight: 900; border: 2px solid #000; padding: 2px 8px; margin-top: 4px; }
    .meta-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; font-size: 11px; font-weight: 700; text-align: center; border-bottom: 1.5px solid #000; padding-bottom: 8px; margin-bottom: 8px; }
    .no-print { text-align: center; margin-bottom: 12px; }
    .print-btn { background: #111; color: #d4af37; border: 0; padding: 9px 18px; border-radius: 6px; font-weight: 800; cursor: pointer; font-size: 13px; }
    @media print { body { background: #fff; padding: 0; } .no-print { display: none; } .label { width: 100%; max-width: 384px; } }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="print-btn" onclick="window.print()">🖨️ Print 4×6 COD Parcel Label</button>
  </div>
  <div class="label">
    <div class="row">
      <div>
        <div class="brand">${esc(storeInfo.name || "AZEEM FASHION")}</div>
        <div style="font-size:10px;font-weight:700;">Order Ref: ${esc(order.orderId || "-")}</div>
      </div>
      <div class="courier-pill">${esc(courierName)}</div>
    </div>

    <div class="cod-box">
      <div class="cod-label">CASH ON DELIVERY (COD AMOUNT TO COLLECT)</div>
      <div class="cod-val">Rs. ${codRs.toLocaleString("en-PK")}/-</div>
    </div>

    <div class="barcode-box">
      ${barcodeSvg}
      <div class="cn-num">CN: ${esc(cn)}</div>
    </div>

    <div class="sec">
      <div class="sec-h">Deliver To (Consignee):</div>
      <div style="font-size:15px;font-weight:900;">${esc(order.customer?.name || "")}</div>
      <div style="font-size:13px;font-weight:800;">📞 ${esc(order.customer?.phone || "")}</div>
      <div>${esc(order.customer?.address || "")}</div>
      <div class="dest-city">DEST: ${esc((order.customer?.city || "KARACHI").toUpperCase())}</div>
    </div>

    <div class="meta-grid">
      <div>Weight: ${esc(weightKg)} KG</div>
      <div>Pieces: ${esc(pieces)}</div>
      <div>Date: ${esc(new Date().toLocaleDateString("en-PK"))}</div>
    </div>

    <div class="sec">
      <div class="sec-h">Parcel Contents (Stitched Couture):</div>
      <div style="font-weight:700;">${esc(itemsText)}</div>
      ${order.customer?.notes ? `<div style="margin-top:3px;">Note: ${esc(order.customer.notes)}</div>` : ""}
    </div>

    <div style="font-size:10.5px;line-height:1.4;">
      <strong>Shipper / Return Address:</strong> ${esc(storeInfo.name || "Azeem Fashion")}, ${esc(
    storeInfo.addressLine || "Basera Shopping Mall, Chowrangi Street, Block 17, Gulistan-e-Johar, Karachi"
  )} · 📞 ${esc(storeInfo.phoneDisplay || "+92 331 2206617")}
    </div>
  </div>
</body>
</html>`);
  win.document.close();
}

// ============================================================================
// 1-CLICK WHATSAPP CUSTOMER TRACKING NOTIFICATION
// ============================================================================
export function buildCustomerTrackingWaUrl(order, storeInfo = {}) {
  let digits = String(order.customer?.phone || "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = "92" + digits.slice(1);
  else if (digits.startsWith("3") && digits.length === 10) digits = "92" + digits;

  const cn = order.courierCn || order.trackingNote || "";
  const courierName = order.courierName || "Express Courier";
  const trackUrl = order.courierTrackingUrl || "";
  const lines = [
    `Assalam-o-Alaikum *${order.customer?.name || "Valued Customer"}*! ✨`,
    `Your *${storeInfo.name || "Azeem Fashion"}* parcel (*${order.orderId}*) has been booked & dispatched!`,
    ``,
    `🚚 *Courier:* ${courierName}`,
    `🔢 *Tracking / CN #:* ${cn}`,
    `💵 *COD Amount:* Rs. ${Math.round(Number(order.total || 0)).toLocaleString("en-PK")}`,
    ...(trackUrl ? [`🔍 *Live Track Parcel:* ${trackUrl}`] : []),
    ``,
    `Thank you for shopping with *${storeInfo.name || "Azeem Fashion"} — The Smart Choice*!`,
  ];
  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join("\n"))}`;
}
