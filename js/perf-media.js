// Responsive WebP Media Helper (Zero Visual Change, 80%+ Mobile Bandwidth Reduction)
const WEBP_READY_SET = new Set([
  "3pc-tassel-rose.jpg",
  "3pc-tassel-black.jpg",
  "3pc-tassel-zinc.jpg",
  "3pc-tassel-darkgreen.jpg",
  "3pc-tassel-mehndi.jpg",
  "3pc-tassel-maroon.jpg",
  "3pc-black-gold-formal.jpg",
  "3pc-champagne-organza.jpg",
  "3pc-maroon-zari.jpg",
  "3pc-silk-4.jpg",
  "3pc-slate-formal.jpg",
  "coatset-emerald-botanical.jpg",
  "coatset-ivory-floral.jpg",
  "coatset-maroon-boho.jpg",
  "coatset-monochrome-baroque.jpg",
  "coatset-navy-silk.jpg",
  "coatset-stone-minimal.jpg",
  "coatset-terracotta-print.jpg",
  "farshi-black-gold.jpg",
  "farshi-cotton-baroque.jpg",
  "farshi-ice-sequin.jpg",
  "farshi-ivory-angrakha.jpg",
  "farshi-mint-silk.jpg",
  "farshi-orange-emb.jpg",
  "farshi-plum-silk.jpg",
  "georgette-formal-3.jpg",
  "georgette-formal-5.jpg",
  "georgette-ivory-maxi.jpg",
  "georgette-mint-emb.jpg",
  "gmap-3pc-royal-blue.jpg",
  "gmap-lawn3pc-noir.jpg",
  "gmap-lawnmaxi-crimson.jpg",
  "gmap-maxi-black.jpg",
  "jeans-classic-blue.jpg",
  "jeans-dark-rinse-wide.jpg",
  "jeans-indigo-tailored-studio.jpg",
  "jeans-indigo-wide.jpg",
  "jeans-sky-relaxed.jpg",
  "jeans-straight-mid.jpg",
  "kaftan-embroidered-noir.jpg",
  "kaftan-grip-print.jpg",
  "kaftan-premium-3.jpg",
  "kaftan-printed-onyx.jpg",
  "kaftan-silk-emb-2.jpg",
  "kaftan2pc-apricot-baroque.jpg",
  "kaftan2pc-emerald-silk.jpg",
  "kaftan2pc-noir-diamond.jpg",
  "kaftan2pc-plum-paisley.jpg",
  "kaftan3pc-bronze-zari.jpg",
  "kaftan3pc-champagne-sequin.jpg",
  "kaftan3pc-noir-gold-couture.jpg",
  "kaftan3pc-sapphire-royal.jpg",
  "kurti-green-print.jpg",
  "kurti-ivory-gold.jpg",
  "kurti-khaddar-emb.jpg",
  "kurti-noir-resham.jpg",
  "kurti-pearl-schiffli.jpg",
  "kurti-pink-lawn.jpg",
  "kurti-ruby-frock.jpg",
  "kurti-sage-emb.jpg",
  "lawn2pc-cobalt-floral.jpg",
  "lawn2pc-emerald-floral.jpg",
  "lawn2pc-ivory-gold.jpg",
  "lawn2pc-noir-print.jpg",
  "lawn2pc-pink-print.jpg",
  "lawn2pc-plum-print.jpg",
  "lawn2pc-sage-schiffli.jpg",
  "lawn3pc-emerald-gold.jpg",
  "lawn3pc-festive-3.jpg",
  "lawn3pc-indigo-emb.jpg",
  "lawn3pc-ivory-crimson.jpg",
  "lawn3pc-rose-floral.jpg",
  "lawn3pc-texture-5.jpg",
  "lawnmaxi-blush-lace.jpg",
  "lawnmaxi-ivory-ajrak.jpg",
  "lawnmaxi-mustard-summer.jpg",
  "lawnmaxi-pistachio-floral.jpg",
  "lawnmaxi-teal-festive.jpg",
  "maxi-crimson-gold-couture.jpg",
  "maxi-noir-lace-3pc.jpg",
  "maxi-slate-embroidered.jpg",
  "premium-3pc-cream-emerald.jpg",
  "premium-boutique-display.jpg",
  "premium-boutique-racks.jpg",
  "premium-coatset-cobalt-gold.jpg",
  "premium-jeans-indigo-wide.jpg",
  "storefront-closeup.jpg",
  "storefront-main.jpg",
  "top-black-peplum.jpg",
  "top-blush-satin.jpg",
  "top-champagne-wrap.jpg",
  "top-ivory-pleated.jpg",
  "top-navy-tunic.jpg",
  "top-noir-peplum-studio.jpg",
  "top-sand-tunic.jpg",
  "trouser-black.jpg",
  "trouser-ice-cutwork.jpg",
  "trouser-ivory-palazzo.jpg",
  "trouser-pink.jpg",
  "trouser-purple.jpg",
  "trouser-red.jpg",
  "trouser-white.jpg",
  "farshi-3pc-seagreen.jpg",
  "farshi-3pc-pink.jpg",
  "farshi-3pc-maroon.jpg",
  "farshi-3pc-asmani.jpg",
  "farshi-3pc-mustard.jpg",
  "kaftaan-3pc-ivory-pastel.jpg",
  "kaftaan-3pc-black-botanical.jpg",
  "kaftaan-3pc-cream-rose.jpg",
  "kaftaan-3pc-lime-indigo.jpg",
  "maxi-af3p01-p1.jpg",
  "maxi-af3p01-p2.jpg",
  "maxi-af3p01-p3.jpg",
  "maxi-af3p01-p4.jpg",
  "maxi-af3p01-p5.jpg",
  "maxi-lm09-p1.jpg",
  "maxi-lm09-p2.jpg",
  "maxi-lm09-p3.jpg",
  "maxi-lm09-p4.jpg",
  "maxi-lm09-p5.jpg",
  "maxi-lm10-p1.jpg",
  "maxi-lm10-p2.jpg",
  "maxi-lm10-p3.jpg",
  "maxi-lm10-p4.jpg",
  "maxi-lm11-p1.jpg",
  "maxi-lm11-p2.jpg",
  "maxi-lm11-p3.jpg",
  "maxi-lm11-p4.jpg",
  "maxi-lm12-p1.jpg",
  "maxi-lm12-p2.jpg",
  "maxi-lm12-p3.jpg",
  "maxi-lm12-p4.jpg",
  "maxi-lm12-p5.jpg",
  "maxi-lm13-p1.jpg",
  "maxi-lm13-p2.jpg",
  "maxi-lm13-p3.jpg",
  "maxi-lm13-p4.jpg",
  "maxi-lm14-p1.jpg",
  "maxi-lm14-p2.jpg",
  "maxi-lm14-p3.jpg",
  "maxi-lm14-p4.jpg",
  "maxi-lm15-p1.jpg",
  "maxi-lm15-p2.jpg",
  "maxi-lm15-p3.jpg",
  "maxi-lm15-p4.jpg",
  "col-circle-3-pcs-suit.jpg",
  "col-circle-lawn-2pcs.jpg",
  "col-circle-lawn-3pcs.jpg",
  "col-circle-coat-set.jpg",
  "col-circle-ladies-kurti.jpg",
  "col-circle-farshi-shalwar-suit.jpg",
  "col-circle-kaftaan-printed-2pcs.jpg",
  "col-circle-kaftaan-embroided-3pcs.jpg",
  "col-circle-jorgat-long-maxi.jpg",
  "col-circle-lawn-long-maxi-3pcs.jpg",
  "col-circle-top.jpg",
  "col-circle-jeans.jpg",
  "col-circle-trouser.jpg",
  "lawn2pc-af09-p1.jpg",
  "lawn2pc-af09-p2.jpg",
  "lawn2pc-af10-p1.jpg",
  "lawn2pc-af10-p2.jpg",
  "lawn2pc-af11-p1.jpg",
  "lawn2pc-af11-p2.jpg",
  "lawn2pc-af12-p1.jpg",
  "lawn2pc-af12-p2.jpg",
  "lawn2pc-af13-p1.jpg",
  "lawn2pc-af13-p2.jpg",
  "lawn2pc-af14-p1.jpg",
  "lawn2pc-af14-p2.jpg",
  "lawn2pc-af15-p1.jpg",
  "lawn2pc-af15-p2.jpg",
  "lawn2pc-af16-p1.jpg",
  "lawn2pc-af16-p2.jpg",
  "coord-af09-cream.jpg",
  "coord-af09-mint.jpg",
  "coord-af09-skyblue.jpg",
  "coord-af09-pink.jpg",
  "coord-af09-lilac.jpg",
  "coord-af09-peach.jpg",
  "coord-af10-crimson.jpg",
  "coord-af10-maroon.jpg",
  "coord-af10-denim.jpg",
  "coord-af11-navy.jpg",
  "coord-af11-charcoal.jpg",
  "coord-af12-mistblue.jpg",
  "coord-af12-peach.jpg",
  "coord-af12-lilac.jpg",
  "coord-af12-mustard.jpg",
  "coord-af12-pink.jpg",
  "farshi-af09-crimson.jpg",
  "farshi-af09-iceblue.jpg",
  "farshi-af09-tearose.jpg",
  "suit3p10-skyblue.jpg",
  "suit3p10-black.jpg",
  "suit3p10-yellow.jpg",
  "suit3p10-ivory.jpg",
  "suit3p12-skyblue.jpg",
  "suit3p12-yellow.jpg",
  "suit3p12-pink.jpg",
  "suit3p12-sage.jpg",
  "suit3p12-beige.jpg",
  "suit3p09-zinc.jpg",
  "suit3p09-peachrose.jpg",
  "suit3p09-charcoal.jpg",
  "suit3p09-mauve.jpg",
  "suit3p09-emerald.jpg",
  "jmaxi-af09-p1.jpg",
  "jmaxi-af09-p2.jpg",
  "jmaxi-af10-p1.jpg",
  "jmaxi-af10-p2.jpg",
  "jmaxi-af11-p1.jpg",
  "jmaxi-af11-p2.jpg",
  "jmaxi-af12-p1.jpg",
  "jmaxi-af12-p2.jpg",
]);

function extractKnownBase(src) {
  if (!src || typeof src !== "string") return "";
  const clean = src.split("?")[0].split("#")[0];
  const m = clean.match(/(?:^|\/)images\/([^/]+)$/i);
  if (!m) return "";
  const fname = m[1];
  if (!WEBP_READY_SET.has(fname)) return "";
  return fname.replace(/\.(jpe?g|png)$/i, "");
}

function extractQuerySuffix(src) {
  if (!src || typeof src !== "string") return "";
  const noHash = src.split("#")[0];
  const qIdx = noHash.indexOf("?");
  if (qIdx < 0) return "";
  return noHash.slice(qIdx).replace(/[^a-zA-Z0-9?=&._-]/g, "");
}

export function responsiveImgAttrs(src, { spotlight = false, eager = false, sizes = "" } = {}) {
  const safeSrc = String(src || "").replace(/"/g, "&quot;");
  const base = extractKnownBase(src);
  const loadAttr = eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"';
  if (!base) {
    return `src="${safeSrc}" ${loadAttr}`;
  }
  const q = extractQuerySuffix(src);
  const resolvedSizes =
    sizes ||
    (spotlight
      ? "(max-width: 720px) 93vw, (max-width: 1100px) 48vw, 360px"
      : "(max-width: 720px) 45vw, 300px");
  return `src="./images/webp-sm/${base}.webp${q}" srcset="./images/webp-sm/${base}.webp${q} 340w, ./images/webp-md/${base}.webp${q} 660w" sizes="${resolvedSizes}" ${loadAttr}`;
}

export function applyResponsiveAttrsToElement(imgEl, src, { eager = false, sizes = "" } = {}) {
  if (!imgEl) return;
  const base = extractKnownBase(src);
  if (!base) {
    imgEl.removeAttribute("srcset");
    imgEl.removeAttribute("sizes");
    imgEl.src = src;
    return;
  }
  const q = extractQuerySuffix(src);
  const resolvedSizes = sizes || "(max-width: 720px) 94vw, 560px";
  imgEl.sizes = resolvedSizes;
  imgEl.srcset = `./images/webp-sm/${base}.webp${q} 340w, ./images/webp-md/${base}.webp${q} 660w`;
  imgEl.src = `./images/webp-md/${base}.webp${q}`;
  if (eager) imgEl.setAttribute("fetchpriority", "high");
}
