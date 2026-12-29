// ============================================================================
// AZEEM FASHION — STYLE & BUYING GUIDES (informational / top-of-funnel content)
// v107 — from "Shopify SEO Strategy" (Ghulam Ali): blogs, buying guides & how-to
// articles target long-tail informational keywords and route readers to the
// relevant collections + products through contextual internal links.
// Structure per guide: SEO title, meta, H1, intro, table of contents, H2 sections,
// product recommendations, conclusion + CTA, FAQ.
// Markup in section HTML: [[c:collection-id|anchor]] -> collection link,
// [[p:SKU|anchor]] -> product link, [[g:guide-slug|anchor]] -> other guide.
// All facts come from the live catalog (prices, fabrics, sizes) — no invented claims.
// ============================================================================

export const GUIDES = [
  {
    slug: "kurti-with-jeans-styling-guide",
    quick: ["Pick a hip-covering kurti with a rounded apple-cut hem — modest, but the jeans still show their shape.", "Busy print → plain dark or black jeans; plain or light kurti → mid or light-wash jeans.", "Baggy and wide-leg jeans balance a straight kurti; flats, khussa or white sneakers finish the look.", "Our kurtis are Rs. 999 and jeans Rs. 1,499, with Cash on Delivery all over Pakistan."],
    title: "Kurti with Jeans: 7 Styling Ideas for Girls | Azeem Fashion",
    h1: "Kurti with Jeans – 7 Easy Styling Ideas for Girls in Pakistan",
    desc: "How to wear a kurti with jeans: 7 modest, easy outfit ideas for university, office and outings, with kurti length tips. Kurtis from Rs. 999, COD in Pakistan.",
    short: "Kurti with jeans styling ideas",
    image: "./images/kurti-999-coral-paisley-pose3.jpg",
    collections: ["ladies-kurti", "jeans", "trouser"],
    picks: ["AF-KR-22", "AF-KR-20", "AF-KR-12", "AF-JN-05", "AF-JN-09", "AF-JN-01"],
    intro: [
      "A kurti with jeans is the go-to outfit for girls in Pakistan who want something modest, comfortable and quick to put together — for university, office, shopping or a casual dinner. The trick is matching the kurti print, length and colour with the right denim.",
      "Below are seven easy combinations you can copy, plus tips on kurti length and footwear. Every kurti mentioned is a stitched single shirt from our [[c:ladies-kurti|ladies kurti collection]] at Rs. 999, and every pair of jeans is from our [[c:jeans|ladies jeans collection]] at Rs. 1,499 — so a complete outfit costs under Rs. 2,500.",
    ],
    sections: [
      {
        h2: "Why kurti with jeans works so well",
        html: "<p>Jeans give a kurti a modern, relaxed look while the kurti keeps the outfit modest — it covers the hips, so you get the comfort of denim without a fitted western top. It is also budget-friendly: one pair of jeans can be worn with many kurtis through the week.</p><p>Breathable cotton, cambric and lawn kurtis are comfortable in Karachi's heat, and dark denim hides creases on long university or office days.</p>",
      },
      {
        h2: "7 kurti with jeans outfit ideas",
        html: `<h3>1. Printed kurti + light-wash baggy jeans (campus look)</h3>
<p>A bold botanical or geometric print pairs perfectly with light sky-blue denim. Try the [[p:AF-KR-22|Olive Botanica kurti]] with the [[p:AF-JN-05|sky-blue baggy palazzo jeans]] for an easy university outfit.</p>
<h3>2. Bright print + plain black jeans (smart and slimming)</h3>
<p>Plain black jeans let a colourful print stand out and look neat enough for the office. The [[p:AF-KR-20|Coral Paisley kurti]] with our [[p:AF-JN-09|plain black jeans]] is a safe, polished choice.</p>
<h3>3. Busy print + dark indigo denim (balanced)</h3>
<p>When the kurti print is busy, keep the denim dark and plain. Dark indigo wide-leg jeans like the [[p:AF-JN-01|high-waist dark indigo jeans]] balance the outfit.</p>
<h3>4. Light or ivory kurti + mid-wash jeans (summer fresh)</h3>
<p>Cream, ivory and pastel kurtis look fresh with a mid-blue wash. This combination photographs beautifully for day events and family outings.</p>
<h3>5. Geometric print + straight jeans (modern minimal)</h3>
<p>Clean geometric prints such as the [[p:AF-KR-12|Indigo Pinwheel kurti]] suit a straighter, minimal denim cut for a sharp, modern look.</p>
<h3>6. Swap jeans for a trouser (eastern alternative)</h3>
<p>For family visits or a more traditional look, replace jeans with a cambric or chikankari ankle trouser from our [[c:trouser|ladies trouser collection]] (Rs. 799). The same kurti instantly looks more eastern.</p>
<h3>7. Add a stole or light dupatta</h3>
<p>For extra coverage or a dressier look, drape a light stole or dupatta in a colour picked from the kurti print. It works with every idea above.</p>`,
      },
      {
        h2: "What kurti length looks best with jeans?",
        html: "<p>A hip-covering kurti with a rounded apple-cut hem is the most flattering length with jeans — long enough to stay modest, short enough to show the denim's shape. Our Rs. 999 kurtis are cut as single shirts at this length. Wide-leg and baggy jeans balance a straight kurti, while slimmer jeans suit a slightly longer kurti.</p>",
      },
      {
        h2: "Footwear and accessories",
        html: "<ul><li><strong>Khussa or flats</strong> — the easiest match for printed kurtis.</li><li><strong>White sneakers</strong> — perfect for campus and travel with baggy jeans.</li><li><strong>Block heels or sandals</strong> — for dinners and dressier outings.</li><li><strong>Small studs or jhumkay</strong> — keep jewellery light so the print stays the focus.</li></ul>",
      },
      {
        h2: "Choosing your size",
        html: "<p>Kurtis come in S, M, L and XL; jeans come in waist sizes 26 to 36. If you are unsure, read our [[g:ladies-dress-size-guide-pakistan|ladies dress size guide]] — it explains how to measure in two minutes.</p>",
      },
    ],
    conclusion:
      "A kurti with jeans is the most versatile outfit in a Pakistani girl's wardrobe: modest, comfortable and affordable. Pick one plain pair of jeans and rotate printed kurtis through the week. Browse all [[c:ladies-kurti|ladies kurtis]] and [[c:jeans|ladies jeans]] — Cash on Delivery all over Pakistan, or visit our store at Basera Shopping Mall, Gulistan-e-Johar, Karachi.",
    faq: [
      ["Can I wear a kurti with jeans to the office?", "Yes. Choose a solid or subtle print kurti with plain black or dark indigo jeans and simple flats — it looks neat and modest for most offices."],
      ["Which jeans go best with a short kurti?", "Wide-leg and baggy high-rise jeans balance a straight, hip-length kurti best. Plain black jeans are the most versatile pair."],
      ["How much does a kurti with jeans outfit cost at Azeem Fashion?", "Our stitched kurtis are Rs. 999 and our ladies jeans are Rs. 1,499, so a complete outfit is Rs. 2,498 plus delivery (Karachi Rs. 250)."],
    ],
  },
  {
    slug: "best-fabric-for-summer-in-pakistan",
    quick: ["Lawn is the best fabric for Pakistani summers — the lightest and most breathable for daily wear.", "Cotton or cambric is softer, slightly thicker and not see-through — good for office and all seasons.", "Georgette (jorgat) is for parties and evenings; choose lined designs so it is not see-through.", "Crinkle-textured co ord sets are airy and need little ironing — ideal for travel."],
    title: "Lawn vs Cotton vs Georgette: Best Summer Fabric | Azeem Fashion",
    h1: "Lawn vs Cotton vs Georgette – Which Fabric Is Best for Summer in Pakistan?",
    desc: "Lawn, cotton, cambric, georgette or denim? Compare feel, breathability and care to pick the best fabric for Karachi summer, office, Eid and parties.",
    short: "Best summer fabric guide",
    image: "./images/og/home-square.jpg",
    collections: ["lawn-2pcs", "3-pcs-suit", "jorgat-long-maxi", "lawn-long-maxi-3pcs", "kaftaan-printed-2pcs", "coat-set"],
    picks: ["AF-L2-16", "AF-KP-16", "AF-LM-13", "AF-3P-10", "AF-JM-11", "AF-CS-09"],
    intro: [
      "Lawn vs cotton vs georgette — choosing the right fabric matters as much as choosing the design — especially in Karachi, where summer is long, hot and humid. The same outfit can feel light and fresh or heavy and sticky depending on what it is made of.",
      "This guide compares the fabrics we stitch at Azeem Fashion — lawn, cotton and cambric, georgette (jorgat), crinkle-textured fabric and denim — so you know which one to pick for daily wear, office, Eid and parties.",
    ],
    sections: [
      {
        h2: "Quick comparison",
        html: `<div class="tbl"><table><thead><tr><th>Fabric</th><th>Feel</th><th>Best for</th><th>Shop</th></tr></thead><tbody>
<tr><td>Lawn</td><td>Very light, breathable</td><td>Summer daily wear, office, college</td><td>[[c:lawn-2pcs|2 piece lawn suits]], [[c:lawn-long-maxi-3pcs|lawn maxi]], [[c:kaftaan-printed-2pcs|printed kaftan]]</td></tr>
<tr><td>Cotton / cambric</td><td>Soft, slightly thicker, non-see-through</td><td>Everyday & office, all seasons</td><td>[[c:3-pcs-suit|3 piece suits]], [[c:ladies-kurti|kurtis]], [[c:trouser|trousers]]</td></tr>
<tr><td>Georgette (jorgat)</td><td>Flowing, lined, dressy</td><td>Parties, dinners, Eid evenings</td><td>[[c:jorgat-long-maxi|georgette long maxi]]</td></tr>
<tr><td>Crinkle textured</td><td>Airy, low-iron</td><td>Travel, brunch, office casual</td><td>[[c:coat-set|co ord sets]]</td></tr>
<tr><td>Denim</td><td>Sturdy, year-round</td><td>Campus, travel, casual</td><td>[[c:jeans|ladies jeans]]</td></tr>
</tbody></table></div>`,
      },
      {
        h2: "Lawn – the summer favourite",
        html: "<p>Lawn is a fine, lightweight cotton weave that lets air pass through, which is why it is the most popular summer fabric in Pakistan. It takes digital and block prints beautifully, so lawn suits come in bright, fresh designs.</p><p>Choose lawn for hot days, office, college and family visits. Our [[c:lawn-2pcs|2 piece lawn suits]] (shirt + trouser, Rs. 1,499) and [[c:kaftaan-printed-2pcs|printed kaftan sets]] (Rs. 1,850) are made in summer lawn, and the [[c:lawn-long-maxi-3pcs|lawn long maxi 3 piece]] adds a flared long frock with dupatta.</p>",
      },
      {
        h2: "Cotton and cambric – everyday comfort",
        html: "<p>Cotton and cambric are a little thicker and smoother than lawn. They are non-see-through, hold their shape and feel comfortable from spring to early winter. That makes them ideal for trousers, kurtis and everyday 3 piece suits.</p><p>Our [[c:3-pcs-suit|ladies 3 piece suits]] are pure soft cotton with a printed dupatta, our [[c:trouser|ladies trousers]] are cambric, and most [[c:ladies-kurti|Rs. 999 kurtis]] are cotton, cambric-lawn or cotton-viscose.</p>",
      },
      {
        h2: "Georgette (jorgat) – for evenings and events",
        html: "<p>Georgette is a light, flowing fabric with a soft drape that looks elegant in long maxis. Because it is sheer, a good georgette dress is lined. It is dressier than lawn, so it suits dinners, parties, wedding-guest outfits and Eid evenings rather than hot afternoons.</p><p>Our [[c:jorgat-long-maxi|georgette long maxi dresses]] are soft chiffon georgette with inner lining (Rs. 1,850).</p>",
      },
      {
        h2: "Crinkle textured fabric and denim",
        html: "<p>Crinkle-textured fabric has a natural wrinkled finish, so it needs little or no ironing — great for travel. Our [[c:coat-set|co ord sets]] use breathable Korean crinkle fabric with matching wide-leg trousers.</p><p>Denim is the year-round casual option. Pair [[c:jeans|ladies jeans]] with a cotton kurti for a modest everyday outfit — see our [[g:kurti-with-jeans-styling-guide|kurti with jeans styling ideas]].</p>",
      },
      {
        h2: "Fabric care tips",
        html: "<ul><li><strong>Lawn:</strong> wash gently in cold water, dry in shade, iron on medium while slightly damp.</li><li><strong>Cotton / cambric:</strong> cold wash, separate dark shades for the first few washes, iron on medium on the reverse side.</li><li><strong>Georgette:</strong> hand wash in cold water or dry clean, do not wring, iron on low heat.</li><li><strong>Crinkle:</strong> cold wash and hang to dry to keep the texture.</li><li><strong>Denim:</strong> wash inside out in cold water and line-dry.</li></ul>",
      },
    ],
    conclusion:
      "For Karachi summer, lawn is the most comfortable choice for daytime, cotton and cambric are the best all-rounders, and georgette is for evenings and events. Explore our [[c:lawn-2pcs|lawn suits]], [[c:3-pcs-suit|cotton 3 piece suits]] and [[c:jorgat-long-maxi|georgette maxis]] — all stitched and ready to wear, with Cash on Delivery all over Pakistan.",
    faq: [
      ["Which fabric is best for summer in Pakistan?", "Lawn is the best summer fabric for daily wear because it is light and breathable. Soft cotton and cambric are good all-season choices."],
      ["Is georgette good for summer?", "Georgette is light but dressy and usually lined, so it is better for evening events, dinners and parties than for hot afternoons."],
      ["What is the difference between lawn and cambric?", "Lawn is a finer, lighter weave that breathes well in heat; cambric is smoother, slightly thicker and non-see-through, so it is popular for trousers and kurtis."],
    ],
  },
  {
    slug: "ladies-dress-size-guide-pakistan",
    quick: ["Measure a shirt that fits you flat across the chest, armpit to armpit.", "Flat chest: S 19\", M 20.5\", L 22\", XL 23.5\" (double it for the full chest).", "Between two sizes? Choose the larger one. Jeans come in waist sizes 26 to 36.", "Unused outfits with tags can be exchanged for another size within 7 days."],
    title: "Ladies Dress Size Guide Pakistan: S, M, L, XL | Azeem Fashion",
    h1: "Ladies Dress Size Guide Pakistan – How to Choose S, M, L, XL and Jeans Size",
    desc: "Find your size before ordering: Azeem Fashion's ladies pret size chart (S–XL chest in inches), jeans waist sizes 26–36 and a 2-minute way to measure at home.",
    short: "Ladies size guide",
    image: "./images/og/home-square.jpg",
    collections: ["3-pcs-suit", "farshi-shalwar-suit", "ladies-kurti", "jeans"],
    picks: ["AF-FS-10", "AF-3P-13", "AF-KR-15", "AF-JN-02"],
    intro: [
      "This ladies dress size guide makes ordering stitched clothes online in Pakistan easy. It explains Azeem Fashion's standard Pakistani pret sizes (S, M, L, XL), our jeans waist sizes, and a simple way to measure yourself at home in two minutes.",
      "All our dresses are stitched and ready to wear. If a size does not fit, our 7-day size exchange policy covers unused outfits with original tags.",
    ],
    sections: [
      {
        h2: "Ladies pret size chart (S, M, L, XL)",
        html: `<p>These are the measurements shown in the Size Guide on every product page. The chest is measured flat across the front of the shirt, from armpit to armpit (so double it for the full chest round).</p>
<div class="tbl"><table><thead><tr><th>Size</th><th>Chest (flat, armpit to armpit)</th><th>Full chest approx.</th></tr></thead><tbody>
<tr><td>S</td><td>19"</td><td>38"</td></tr>
<tr><td>M</td><td>20.5"</td><td>41"</td></tr>
<tr><td>L</td><td>22"</td><td>44"</td></tr>
<tr><td>XL</td><td>23.5"</td><td>47"</td></tr>
</tbody></table></div>
<p>Shirt length depends on the style: long kameez, kaftans and maxis are longer, while our [[c:ladies-kurti|single kurtis]] are cut to a hip-covering length.</p>`,
      },
      {
        h2: "How to measure yourself in 2 minutes",
        html: "<ol><li>Take a shirt that already fits you well and lay it flat on a bed.</li><li>Measure straight across the chest from one armpit seam to the other — this is the flat chest measurement.</li><li>Compare it with the chart above and pick the closest size.</li><li>If you are between two sizes, choose the larger one for a comfortable, modest fit.</li></ol>",
      },
      {
        h2: "Jeans size guide (waist 26–36)",
        html: "<p>Our [[c:jeans|ladies jeans]] come in waist sizes 26, 28, 30, 32, 34 and 36 (inches). Measure around your natural waist, or measure the waistband of jeans that fit you well (flat, then double it). Between sizes? Pick the larger size — high-rise wide-leg denim is meant to sit comfortably.</p>",
      },
      {
        h2: "Size tips by collection",
        html: "<ul><li><strong>[[c:farshi-shalwar-suit|Farshi shalwar suits]]:</strong> the farshi shalwar is very wide, so choose your size by the kameez chest.</li><li><strong>[[c:3-pcs-suit|3 piece suits]] and [[c:lawn-2pcs|2 piece lawn suits]]:</strong> standard pret fit — follow the chart.</li><li><strong>[[c:coat-set|Co ord sets]]:</strong> relaxed fit with wide-leg trousers; your usual size works for most.</li><li><strong>[[c:jorgat-long-maxi|Georgette maxis]]:</strong> flowing cut with inner lining — choose by chest.</li><li><strong>[[c:trouser|Trousers]]:</strong> S–XL ankle-length; match your usual shalwar/trouser size.</li></ul>",
      },
      {
        h2: "Exchange and delivery",
        html: "<p>Unused outfits with original tags can be exchanged for another size within 7 days. Delivery is Rs. 250 in Karachi and Rs. 350 to the rest of Pakistan, free above Rs. 8,000, with Cash on Delivery everywhere. You can also try sizes in person at our store in Basera Shopping Mall, Block 17, Gulistan-e-Johar, Karachi.</p>",
      },
    ],
    conclusion:
      "Measure a well-fitting shirt flat across the chest, compare it with the chart and choose the closest size — go one size up if you are in between. Then browse our [[c:3-pcs-suit|3 piece suits]], [[c:farshi-shalwar-suit|farshi shalwar suits]] and [[c:ladies-kurti|kurtis]] with confidence. Still unsure? Message us on WhatsApp and we will help you choose.",
    faq: [
      ["What size is M in Pakistani ladies clothes?", "At Azeem Fashion, size M has a flat chest of 20.5 inches (about 41 inches full chest)."],
      ["What if my size does not fit?", "Unused outfits with original tags can be exchanged for another size within 7 days."],
      ["Which jeans sizes are available?", "Ladies jeans are available in waist sizes 26, 28, 30, 32, 34 and 36 inches."],
    ],
  },
];
