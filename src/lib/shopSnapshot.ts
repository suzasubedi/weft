import { parseProductPage, type ProductInfo } from "./productPage.js";

/**
 * The "Grade it in Weft" bookmark. Big stores (Zara, H&M, Reserved…) block servers from reading
 * their pages, but never the shopper's own browser. The bookmark runs on the product page the
 * shopper already has open, copies the few bits Weft needs, and opens Weft with them in the link's
 * #hash (which never leaves the browser). Weft then reads them with the same parser the server uses.
 */
export interface ShopSnapshot {
  v: 1;
  /** Page address. */
  u: string;
  /** og:title or the page title. */
  t?: string;
  /** og:image. */
  i?: string;
  /** og:site_name. */
  b?: string;
  /** schema.org JSON-LD blocks that mention a product. */
  ld?: string[];
  /** The product's composition fields from the page data, or else short bits of page text
   *  around percentages that sit next to a fibre word. One per line. */
  x?: string;
}

export const HASH_KEY = "from-shop=";

/**
 * The bookmark's code. It runs inside the shop's page, so it is plain old JavaScript with no
 * imports or helpers, kept as text so no build step can change it. Keep it small.
 */
const GRAB_SOURCE = String.raw`function (origin) {
  var d = document;
  var meta = function (p) {
    var m = d.querySelector('meta[property="' + p + '"],meta[name="' + p + '"]');
    return (m && m.getAttribute("content")) || "";
  };
  var ld = [];
  var room = 30000;
  d.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
    var t = s.textContent || "";
    if (/product/i.test(t) && t.length <= room) {
      ld.push(t);
      room -= t.length;
    }
  });
  // Visible text, then everything: closed "Composition" panels and the page's own data, where
  // JSON escapes ("\u0025") are undone.
  var all = (d.body.innerText || "") + "\n" + (d.body.textContent || "");
  all = all.replace(/\\u([0-9a-f]{4})/gi, function (_, h) {
    return String.fromCharCode(parseInt(h, 16));
  });
  var m;
  var bits = [];
  // 1. The product's own composition fields in the page data. The first one is the product on
  //    the page; later ones often belong to "you may also like" pieces.
  var obj = /"[a-z]*composition[a-z]*"\s*:\s*\{([^{}]*)\}/i.exec(all);
  if (obj) {
    var pair = /"([^"]+)"\s*:\s*"([^"]*\d\s*%[^"]*)"/g;
    while ((m = pair.exec(obj[1]))) {
      var part = /vuori|lining|foder|futter|podszew|forro|doublure/i.test(m[1])
        ? "Lining"
        : /täyte|filling|padding|wypełn|vaddering/i.test(m[1])
          ? "Filling"
          : "Shell";
      bits.push(part + ": " + m[2]);
    }
  }
  if (!bits.length) {
    var field = /"(?:[a-z]*composition|materials?|fabric)"\s*:\s*"([^"]*\d\s*%[^"]*)"/i.exec(all);
    if (field) bits.push(field[1]);
  }
  // 2. Otherwise, short bits of text around percentages next to a fibre word.
  if (!bits.length) {
    var fibre =
      /cotton|polyest|poliést|viscos|wiskoz|elast|spandex|lycra|wool|wolle|laine|lana|villa|linen|leinen|lino|pellava|nylon|polyamid|acryl|akryyli|lyocell|tencel|modal|silk|seide|soie|seda|silkki|cashmere|hemp|rayon|acetat|mohair|alpaca|puuvill|bomull|baumwoll|algod|coton|bawełn/i;
    var seen = {};
    var size = 0;
    var re = /\d{1,3}(?:[.,]\d+)?\s?%/g;
    var last = -1;
    while ((m = re.exec(all)) && size < 6000) {
      if (m.index < last) continue;
      var bit = all.slice(Math.max(0, m.index - 100), m.index + 200);
      last = m.index + 200;
      bit = bit.replace(/\s+/g, " ");
      if (!fibre.test(bit) || seen[bit]) continue;
      seen[bit] = true;
      bits.push(bit);
      size += bit.length;
    }
  }
  var snap = {
    v: 1,
    u: location.href,
    t: meta("og:title") || d.title,
    i: meta("og:image"),
    b: meta("og:site_name"),
    ld: ld,
    x: bits.join("\n"),
  };
  var url = origin + "/#" + "from-shop=" + encodeURIComponent(JSON.stringify(snap));
  var w = window.open(url, "_blank");
  if (!w) location.href = url;
}`;

/** The bookmark's address: drag it to the bookmarks bar. */
export function bookmarkletHref(origin: string): string {
  return "javascript:" + encodeURIComponent(`(${GRAB_SOURCE})(${JSON.stringify(origin)});void 0`);
}

/** Reads a snapshot out of Weft's own address, if the bookmark sent one. */
export function snapshotFromHash(hash: string): ShopSnapshot | null {
  const at = hash.indexOf(HASH_KEY);
  if (at < 0) return null;
  try {
    const snap = JSON.parse(decodeURIComponent(hash.slice(at + HASH_KEY.length))) as ShopSnapshot;
    if (snap?.v !== 1 || typeof snap.u !== "string" || !/^https?:/i.test(snap.u)) return null;
    return snap;
  } catch {
    return null;
  }
}

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;");
const text = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Turns a snapshot back into a tiny page and reads it like any other product page. */
export function productFromSnapshot(snap: ShopSnapshot): ProductInfo {
  const head = [
    snap.t ? `<title>${text(snap.t)}</title><meta property="og:title" content="${attr(snap.t)}">` : "",
    snap.i ? `<meta property="og:image" content="${attr(snap.i)}">` : "",
    snap.b ? `<meta property="og:site_name" content="${attr(snap.b)}">` : "",
    // "<\/" is the same string to JSON, and can't end the script block early.
    ...(snap.ld ?? []).map((j) => `<script type="application/ld+json">${String(j).replace(/<\//g, "<\\/")}</script>`),
  ].join("\n");
  const body = (snap.x ?? "")
    .split("\n")
    .map((line) => `<p>${text(line)}</p>`)
    .join("\n");
  return parseProductPage(`<html><head>${head}</head><body>${body}</body></html>`, snap.u);
}
