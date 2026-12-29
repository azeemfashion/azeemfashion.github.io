// ============================================================================
// v108 — TRUST / E-E-A-T PAGES (About, Contact, Delivery & Exchange, Privacy)
// Lessons (Ghulam Ali SEO: "Website Architecture", "EEAT Masterclass", local SEO):
// footer must link About / Contact / Policies; real business identity (NAP,
// hours, map) builds trust for Google, AI answers and shoppers.
// Facts only from storeInfo — nothing invented (no founding year, no fake claims).
// ============================================================================
export function buildInfoPages(S, ctx) {
  const { SITE_ORIGIN, N_COLS, N_PRODUCTS, MIN_PRICE, MAX_PRICE, fmt, PRICE_LIST = "" } = ctx;
  const NAP = "Basera Shopping Mall, Chowrangi Street, Block 17, Gulistan-e-Johar, Karachi";
  const phone = S.phoneDisplay || "+92 331 2206617";
  const wa = `https://wa.me/${S.whatsappNumber || "923312206617"}`;
  const maps = S.googleMapsShortUrl || "https://maps.app.goo.gl/PTuHhgvPrWQZowBd9";
  const dK = fmt(S.deliveryKarachi ?? 250);
  const dN = fmt(S.deliveryNationwide ?? 350);
  const free = fmt(S.freeDeliveryThreshold ?? 8000);
  const hoursRows = (Array.isArray(S.hours) ? S.hours : [])
    .map((h) => `<tr><td>${h.day}</td><td>${h.open === false ? "Closed" : h.hours}</td></tr>`)
    .join("");
  const rating = S.rating && S.reviewCount ? `${S.rating} out of 5 from ${S.reviewCount} Google reviews` : "";

  // v110 — FAQ page for answer engines / voice search / AI answers (AEO · VSO · GEO).
  // Questions are phrased the way people ask out loud; each answer starts with a
  // short, direct sentence. Facts only from storeInfo + live catalog data.
  const faq = [
    ["Where is Azeem Fashion in Karachi?", `Azeem Fashion is at ${NAP}. <a href="${maps}" rel="noopener">Open in Google Maps</a> for directions.`],
    ["What time does Azeem Fashion open and close?", "Azeem Fashion is open Monday to Saturday from 12 PM to 11 PM. The shop is closed on Sunday."],
    ["Is Azeem Fashion open on Sunday?", "No. Azeem Fashion is closed on Sunday and open Monday to Saturday, 12 PM to 11 PM."],
    ["What is Azeem Fashion's phone or WhatsApp number?", `Call or WhatsApp Azeem Fashion on <a href="tel:+${S.whatsappNumber || "923312206617"}">${phone}</a>.`],
    ["How do I order a dress from Azeem Fashion online?", `Open any dress on the website, choose your size and colour, and tap Order on WhatsApp. You can also send a screenshot to <a href="${wa}" rel="noopener">${phone}</a> on WhatsApp.`],
    ["Does Azeem Fashion deliver all over Pakistan?", "Yes. Azeem Fashion delivers to every city in Pakistan with Cash on Delivery."],
    ["How much is delivery?", `Delivery is Rs. ${dK} in Karachi and Rs. ${dN} for the rest of Pakistan. It is free on orders above Rs. ${free}.`],
    ["How long does delivery take?", "Orders are usually dispatched within a day and arrive in about 1 to 4 days, depending on your city."],
    ["Can I pay cash on delivery?", "Yes. You can pay in cash when the parcel arrives, or pay and collect in the shop."],
    ["Can I exchange the size?", `Yes. You can exchange an outfit for another size within 7 days if it is unused, unwashed and has its tags. Read the <a href="${SITE_ORIGIN}/delivery-exchange-policy/">exchange policy</a>.`],
    ["Are Azeem Fashion dresses stitched or unstitched?", "All Azeem Fashion dresses are stitched and ready to wear in standard Pakistani pret sizes."],
    ["What sizes are available?", `Most outfits come in S, M, L and XL, and jeans in waist sizes 26 to 36. See the <a href="${SITE_ORIGIN}/guides/ladies-dress-size-guide-pakistan/">size guide</a> to find your size.`],
    ["What is the price range at Azeem Fashion?", `Prices start from Rs. ${fmt(MIN_PRICE)} and go up to Rs. ${fmt(MAX_PRICE)}.${PRICE_LIST ? ` ${PRICE_LIST}` : ""}`],
    ["Can I see the dresses in the shop before buying?", `Yes. You can visit the shop at ${NAP} to see and try outfits before you buy.`],
  ];
  const stripTags = (h) => h.replace(/<[^>]+>/g, "");
  return [
    {
      slug: "about",
      type: "AboutPage",
      title: "About Azeem Fashion – Ladies Boutique in Gulistan-e-Johar, Karachi",
      short: "About us",
      desc: `Azeem Fashion is a women's clothing boutique at Basera Shopping Mall, Gulistan-e-Johar, Karachi, selling ${N_PRODUCTS} stitched designs with Cash on Delivery across Pakistan.`,
      h1: "About Azeem Fashion",
      body: `<p><strong>Azeem Fashion is a women's clothing boutique in Gulistan-e-Johar, Karachi.</strong> Our shop is at ${NAP}, and we also deliver all over Pakistan with Cash on Delivery.</p>
<h2>What we sell</h2>
<p>We sell ready-to-wear (stitched) women's clothing: ${N_PRODUCTS} designs across ${N_COLS} collections — 3 piece suits, 2 piece lawn suits, co ord sets, farshi shalwar suits, printed kaftans, georgette and lawn maxi dresses, single kurtis, ladies jeans and trousers. Prices range from Rs. ${fmt(MIN_PRICE)} to Rs. ${fmt(MAX_PRICE)}.</p>
<h2>How we work</h2>
<ul><li>Every design is stitched in standard Pakistani pret sizes, so you can wear it the day it arrives.</li><li>You can see and try outfits in our shop before buying, or order online and pay on delivery.</li><li>We help customers choose sizes and outfits on WhatsApp and in store every day — our <a href="${SITE_ORIGIN}/guides/">style and size guides</a> share the same advice.</li><li>Unused outfits with tags can be exchanged for another size within 7 days.</li></ul>
${rating ? `<h2>What customers say</h2><p>Azeem Fashion is rated ${rating}. You can read and leave reviews on our <a href="${maps}" rel="noopener">Google Maps listing</a>.</p>` : ""}
<h2>Visit or contact us</h2>
<p>${NAP} · ${phone} · Open Monday to Saturday, 12 PM to 11 PM (Sunday closed). See all details on our <a href="${SITE_ORIGIN}/contact/">contact page</a>.</p>`,
    },
    {
      slug: "contact",
      type: "ContactPage",
      title: "Contact Azeem Fashion – Address, Phone, WhatsApp & Hours",
      short: "Contact",
      desc: `Contact Azeem Fashion Karachi: ${NAP}. Call or WhatsApp ${phone}. Open Monday–Saturday 12 PM–11 PM.`,
      h1: "Contact Azeem Fashion",
      body: `<p><strong>Call or WhatsApp us on <a href="tel:+${S.whatsappNumber || "923312206617"}">${phone}</a>, or visit our shop at ${NAP}.</strong></p>
<h2>Shop address</h2>
<p>${NAP}, Pakistan. <a href="${maps}" rel="noopener">Open in Google Maps</a> for directions.</p>
<h2>Phone &amp; WhatsApp</h2>
<p>Phone: <a href="tel:+${S.whatsappNumber || "923312206617"}">${phone}</a> · WhatsApp: <a href="${wa}" rel="noopener">chat with us</a> — send a product link or screenshot and we will confirm size, colour and delivery.</p>
<h2>Opening hours</h2>
<div class="tbl"><table><thead><tr><th>Day</th><th>Hours</th></tr></thead><tbody>${hoursRows}</tbody></table></div>
<h2>Orders &amp; delivery</h2>
<p>Delivery is Rs. ${dK} in Karachi and Rs. ${dN} for the rest of Pakistan, free above Rs. ${free}, with Cash on Delivery. Read the full <a href="${SITE_ORIGIN}/delivery-exchange-policy/">delivery and exchange policy</a>.</p>`,
    },
    {
      slug: "faq",
      type: "FAQPage",
      title: "Azeem Fashion FAQs – Delivery, Sizes, Prices & Shop Timings",
      short: "FAQs",
      desc: `Quick answers about Azeem Fashion Karachi: shop address and timings, WhatsApp orders, Cash on Delivery charges, delivery time, sizes, prices and 7-day size exchange.`,
      h1: "Frequently Asked Questions",
      faq: faq.map(([q, a]) => ({ q, a: stripTags(a) })),
      body: `<p><strong>Short answers to the questions customers ask us most.</strong> Still have a question? WhatsApp us on <a href="${wa}" rel="noopener">${phone}</a>.</p>
${faq.map(([q, a]) => `<h2>${q}</h2>\n<p>${a}</p>`).join("\n")}`,
    },
    {
      slug: "delivery-exchange-policy",
      type: "WebPage",
      title: "Delivery & Exchange Policy – Azeem Fashion Karachi",
      short: "Delivery & exchange",
      desc: `Azeem Fashion delivery charges (Rs. ${dK} Karachi, Rs. ${dN} Pakistan, free above Rs. ${free}), Cash on Delivery, delivery times and 7-day size exchange.`,
      h1: "Delivery & Exchange Policy",
      body: `<p><strong>We deliver all over Pakistan with Cash on Delivery: Rs. ${dK} in Karachi, Rs. ${dN} nationwide, and free on orders above Rs. ${free}. Unused outfits with tags can be exchanged for another size within 7 days.</strong></p>
<h2>Delivery charges</h2>
<div class="tbl"><table><thead><tr><th>Area</th><th>Delivery charge</th></tr></thead><tbody><tr><td>Karachi</td><td>Rs. ${dK}</td></tr><tr><td>Rest of Pakistan</td><td>Rs. ${dN}</td></tr><tr><td>Orders above Rs. ${free}</td><td>Free</td></tr></tbody></table></div>
<h2>Delivery time</h2>
<p>Orders are usually dispatched within a day and delivered in about 1–4 days, depending on your city and the courier.</p>
<h2>Payment</h2>
<p>Pay in cash when the parcel arrives (Cash on Delivery). You can also pay and collect in our shop.</p>
<h2>Size exchange</h2>
<ul><li>You can exchange an outfit for another size within 7 days of delivery.</li><li>The outfit must be unused, unwashed and have its tags attached.</li><li>To start an exchange, WhatsApp us on <a href="${wa}" rel="noopener">${phone}</a> with your order details.</li></ul>
<p>Not sure about your size? Read our <a href="${SITE_ORIGIN}/guides/ladies-dress-size-guide-pakistan/">ladies size guide</a> before ordering.</p>
<h2>Questions</h2>
<p>For anything about an order, contact us on WhatsApp or visit the shop — details on the <a href="${SITE_ORIGIN}/contact/">contact page</a>.</p>`,
    },
    {
      slug: "privacy-policy",
      type: "WebPage",
      title: "Privacy Policy – Azeem Fashion",
      short: "Privacy policy",
      desc: "How Azeem Fashion uses the details you share when you order (name, phone, address) and the cookies used on this website.",
      h1: "Privacy Policy",
      body: `<p><strong>We only use your details to process and deliver your order, and we never sell them.</strong></p>
<h2>Information we collect</h2>
<ul><li>When you order, you share your name, phone number and delivery address so we can confirm and deliver the order.</li><li>Your bag and saved favourites are stored in your own browser (local storage) so they stay when you come back.</li><li>We use the Meta Pixel, an advertising and measurement cookie, to understand which pages are visited and to show relevant ads.</li></ul>
<h2>How we use it</h2>
<ul><li>To confirm your order by phone or WhatsApp and send it with our courier partner.</li><li>To answer your questions and handle size exchanges.</li><li>We share your delivery details only with the courier that delivers your parcel.</li></ul>
<h2>Your choices</h2>
<p>You can clear cookies and local storage in your browser settings at any time. To ask us to delete your order details, WhatsApp us on <a href="${wa}" rel="noopener">${phone}</a>.</p>
<h2>Contact</h2>
<p>Azeem Fashion, ${NAP} · ${phone}.</p>`,
    },
  ];
}
