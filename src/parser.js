import { clean, fold, toInt } from "./text.js";

const FIELD_KEYS = {
  "ilan no": "id", "ilan tarihi": "date", "marka": "make", "seri": "series", "model": "model",
  "yil": "year", "km": "km", "kilometre": "km", "yakit tipi": "fuel", "yakit": "fuel", "vites": "gear",
  "arac durumu": "condition", "kasa tipi": "body", "motor gucu": "power", "motor hacmi": "engine",
  "renk": "color", "garanti": "warranty", "agir hasar kayitli": "heavyDamage",
  "plaka / uyruk": "plate", "kimden": "from", "takas": "trade",
};

function parsePrice(text) {
  const m = clean(text).match(/(\d{1,3}(?:\.\d{3})+|\d+)\s*(TL|₺|€|\$|£|EUR|USD|GBP)/i);
  if (!m) return null;
  const c = m[2].toUpperCase();
  return { amount: toInt(m[1]), currency: c === "₺" ? "TL" : c };
}

const all = (root, sel) => [...root.querySelectorAll(sel)];

// Etiket/değer çiftleri. Önce bilinen liste, bulunamazsa sayfadaki tüm satırlar taranır.
function readFields(doc) {
  const out = {};
  const scan = (els) => {
    for (const el of els) {
      const kids = [...el.children];
      if (kids.length < 2) continue;
      const key = FIELD_KEYS[fold(clean(kids[0].textContent)).replace(/:$/, "").trim()];
      const value = clean(kids[1].textContent);
      if (key && value && !(key in out)) out[key] = value;
    }
  };
  scan(all(doc, ".classifiedInfoList li"));
  if (!out.id || !out.make) scan(all(doc, "li, tr, dl > div"));
  return out;
}

// "Boyalı Parçalar" gibi bir başlığın altındaki parça listesi. Bölüm yoksa null.
function readParts(doc) {
  const parts = { painted: [], local: [], changed: [], found: false };
  const heads = { "boyali": "painted", "boyali parcalar": "painted", "lokal boyali": "local",
    "lokal boyali parcalar": "local", "degisen": "changed", "degisen parcalar": "changed" };
  for (const el of all(doc, "li, h3, h4, h5, strong, dt")) {
    const key = heads[fold(clean(el.textContent)).replace(/:$/, "")];
    if (!key) continue;
    let items = [];
    for (let n = el.nextElementSibling; n; n = n.nextElementSibling) {
      const t = fold(clean(n.textContent)).replace(/:$/, "");
      if (heads[t] || /^h\d$/i.test(n.tagName)) break;
      items.push(...(n.matches("ul, ol") ? all(n, "li") : [n]).map((x) => clean(x.textContent)));
    }
    items = items.filter((t) => t && t.length < 40);
    if (items.length) { parts.found = true; parts[key].push(...items); }
  }
  for (const k of ["painted", "local", "changed"]) parts[k] = [...new Set(parts[k])];
  return parts.found ? parts : null;
}

function readDescription(doc) {
  const el = doc.querySelector("#classifiedDescription, .classifiedDescription");
  if (!el) return "";
  const copy = el.cloneNode(true);
  all(copy, "script, style").forEach((x) => x.remove());
  all(copy, "br").forEach((x) => x.replaceWith("\n"));
  all(copy, "p, div, li").forEach((x) => x.append("\n"));
  return copy.textContent.replace(/[ \t\u00a0]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}

// Fotoğraf dosya adları ilan numarasını içerir; benzer ilanların görselleri böyle elenir.
// Her fotoğraf için önce büyük boy, olmazsa sayfadaki adres denenir.
const BIG = ["x16_", "big_", "x5_"];
export function readPhotos(doc, id, base) {
  const byName = new Map();
  for (const el of all(doc, "img, source, a")) {
    for (const attr of ["data-source", "data-src", "src", "srcset", "data-srcset", "href"]) {
      for (const part of (el.getAttribute(attr) ?? "").split(/,\s+|\s+/)) {
        const m = part.match(/\/([a-z0-9]+_)?([^/_?]+)\.(jpe?g|png|webp|avif)(?:\?.*)?$/i);
        if (!m || !m[2].startsWith(id)) continue;
        let abs; try { abs = new URL(part, base).href; } catch { continue; }
        if (!/(^|\.)(shbdn|sahibinden)\.com$/.test(new URL(abs).hostname)) continue;
        const urls = byName.get(m[2]) ?? BIG.map((p) => abs.replace(/\/(?:[a-z0-9]+_)?([^/]+)$/i, `/${p}$1`));
        if (!urls.includes(abs)) urls.push(abs);
        byName.set(m[2], urls);
      }
    }
  }
  // Büyük fotoğraf görünümündeki görsel varsa ilk o denenir; sıra değişmez.
  for (const box of all(doc, ".mega-photo-img")) {
    for (const el of [box, ...all(box, "img, source, a")]) {
      const raw = ["data-source", "data-src", "src", "srcset", "data-srcset", "href"].flatMap((a) => (el.getAttribute(a) ?? "").split(/,\s+|\s+/));
      raw.push(...[...(el.getAttribute("style") ?? "").matchAll(/url\(["']?([^"')]+)/g)].map((m) => m[1]));
      for (const part of raw) {
        const m = part.match(/\/([a-z0-9]+_)?([^/_?]+)\.(jpe?g|png|webp|avif)(?:\?.*)?$/i);
        if (!m) continue;
        let abs; try { abs = new URL(part, base).href; } catch { continue; }
        if (!/(^|\.)(shbdn|sahibinden)\.com$/.test(new URL(abs).hostname)) continue;
        byName.set(m[2], [...new Set([abs, ...(byName.get(m[2]) ?? [])])]);
      }
    }
  }
  return [...byName.values()].slice(0, 30);
}

const digits = (s) => (String(s ?? "").match(/\d{6,}/) || [null])[0];

// Favori listesindeki bağlantılar kısa biçimdedir: sahibinden.com/1234567890
export const isDetailUrl = (url) => /\/ilan\/.+|^\/\d{9,11}\/?$/.test(new URL(url).pathname);

export function parseDetail(doc, url) {
  const f = readFields(doc);
  const id = digits(f.id) || (new URL(url).pathname.match(/-(\d{6,})(?:\/|$)/) || [])[1] || null;
  if (!id || !f.make || !f.year) return null; // otomobil ilanı değil ya da okunamadı
  const priceEl = doc.querySelector(".classifiedInfo h3, .classified-price-wrapper, .classifiedInfo .price");
  const price = parsePrice(priceEl?.textContent) || parsePrice(doc.querySelector("#favoriteClassifiedPrice")?.value);
  const loc = all(doc, ".classifiedInfo h2 a").map((a) => clean(a.textContent)).filter(Boolean);
  const u = new URL(url);
  return {
    id, url: u.origin + u.pathname,
    title: clean(doc.querySelector(".classifiedDetailTitle h1, h1")?.textContent),
    price: price?.amount ?? null, currency: price?.currency ?? null,
    make: f.make, series: f.series ?? "", model: f.model ?? "",
    year: toInt(f.year), km: toInt(f.km),
    location: loc.slice(0, 3).join(" / "),
    fuel: f.fuel ?? "", gear: f.gear ?? "", body: f.body ?? "", power: f.power ?? "",
    engine: f.engine ?? "", color: f.color ?? "", warranty: f.warranty ?? "",
    heavyDamage: f.heavyDamage ?? "", plate: f.plate ?? "", from: f.from ?? "", trade: f.trade ?? "",
    date: f.date ?? "",
    parts: readParts(doc),
    description: readDescription(doc),
    photos: readPhotos(doc, id, url),
  };
}

// Kullanıcının açtığı arama sonuç sayfasındaki satırlar.
export function parseSearch(doc, url, onRow = () => {}) {
  const table = doc.querySelector("#searchResultsTable");
  if (!table) return [];
  const heads = all(table, "thead td, thead th").map((h) => fold(clean(h.textContent)));
  const slug = fold(decodeURIComponent(new URL(url).pathname.split("/")[1] || "")).replace(/-/g, " ");
  const col = (name) => heads.indexOf(name);
  const out = [];
  for (const tr of all(table, "tr[data-id]")) {
    const tds = [...tr.children];
    const get = (name) => (col(name) >= 0 ? clean(tds[col(name)]?.textContent) : "");
    const price = parsePrice(get("fiyat") || tr.querySelector(".searchResultsPriceValue")?.textContent);
    const year = toInt(get("yil"));
    if (!price || price.currency !== "TL" || !year || year < 1950) continue;
    // Süzülen sütunlar tabloda görünmez; eksik marka/seri adresten tamamlanır.
    const name = [slug, get("marka"), get("seri"), get("model")].filter(Boolean).join(" ");
    out.push({ id: tr.dataset.id, name: fold(name), year, km: toInt(get("km")), price: price.amount });
    onRow(tr.dataset.id, tds[col("fiyat")] ?? tr.querySelector(".searchResultsPriceValue"));
  }
  return out;
}

export const isFavoritesUrl = (url) => /favori/i.test(new URL(url).pathname + new URL(url).hash);

// Belge ve açık gölge ağaçları.
function deepRoots(doc) {
  const out = [doc];
  for (const r of out) for (const el of all(r, "*")) if (el.shadowRoot) out.push(el.shadowRoot);
  return out;
}

// Gerçek favori sayfasının kartları. Her ilanın mobil ve masaüstü kartı vardır; kategori yolu yalnızca masaüstündedir.
// Kart yoksa null. Yıl ve km kartta yazmaz; yıl başlıkta geçiyorsa tahmin olarak alınır.
function favoriteCards(doc, base) {
  const found = new Map();
  const cards = all(doc, ".favorite-classified-list-card");
  for (const card of cards) {
    const link = all(card, "a[href]").map((a) => { try { return new URL(a.getAttribute("href"), base); } catch { return null; } })
      .find((u) => u && /(^|\.)sahibinden\.com$/.test(u.hostname) && /\d{9,11}/.test(u.pathname));
    if (!link) continue;
    const id = link.pathname.match(/\d{9,11}/)[0];
    const text = (cls) => clean(card.querySelector(`.favorite-classified-list-card__${cls}`)?.textContent);
    const price = parsePrice(text("price")), status = card.querySelector(".favorite-classified-list-card__status");
    const old = found.get(id) ?? {};
    found.set(id, { id, url: "https://www.sahibinden.com" + link.pathname, title: (text("title") || old.title || `İlan ${id}`).slice(0, 160),
      price: price?.amount ?? old.price ?? null, currency: price?.currency ?? old.currency ?? null,
      crumb: old.crumb?.length ? old.crumb : all(card, ".favorite-classified-list-card__breadcrumb span").map((x) => clean(x.textContent)).filter(Boolean),
      passive: status && !/--live\b/.test(status.className) ? clean(status.textContent) : "" });
  }
  if (!cards.length) return null;
  return [...found.values()].filter((f) => fold(f.crumb[0]) === "vasita").map(({ crumb, ...f }) => {
    const year = (f.title.match(/(?<![\d.])(19[5-9]\d|20[0-4]\d)(?![\d.])/) || [])[1];
    return { ...f, make: crumb[2] ?? "", series: crumb[3] ?? "", model: crumb.slice(4).join(" "), year: year ? Number(year) : null, yearGuess: !!year, km: null };
  });
}

// Tanınan kart yoksa genel okuma. Favori listesi: tasarıma değil, ilan bağlantılarına ve aynı satırdaki bilgilere bakılır.
export function parseFavorites(doc, base) {
  const cards = favoriteCards(doc, base);
  if (cards) return cards;
  const links = new Map();
  const skip = new Set(); // emlak, yedek parça vb.
  const put = (id, el, url, sure) => {
    const l = links.get(id) ?? { url: null, els: [], sure: false };
    l.url ??= url; l.sure ||= sure; l.els.push(el); links.set(id, l);
  };
  const root = deepRoots(doc);
  const every = (sel) => root.flatMap((r) => all(r, sel));
  for (const a of every("a[href]")) {
    let u; try { u = new URL(a.getAttribute("href"), base); } catch { continue; }
    if (!/(^|\.)sahibinden\.com$/.test(u.hostname)) continue;
    const m = u.pathname.match(/^\/ilan\/(?:(.*)-)?(\d{6,})(?:\/|$)/);
    if (m) {
      if (/^(emlak|yedek-parca|ikinci-el|alisveris|is-makineleri|ustalar|ozel-ders|is-ilanlari|hayvanlar|yardimci)/.test(m[1] ?? "")) skip.add(m[2]);
      put(m[2], a, "https://www.sahibinden.com" + u.pathname, /^vasita/.test(m[1] ?? ""));
      continue;
    }
    const id = (u.pathname.match(/\/(\d{9,11})(?:\/|$)/) ?? u.search.match(/(?:classified|ilan)\w*=(\d{9,11})\b/i) ?? [])[1];
    if (id) put(id, a, null, false);
  }
  // Bağlantı yoksa ilan numarası satırın özelliğinden ya da fotoğrafın dosya adından bulunur.
  for (const el of every("[data-id], [data-classified-id], [data-classifiedid], [data-classified]")) {
    const id = ["data-id", "data-classified-id", "data-classifiedid", "data-classified"].map((k) => el.getAttribute(k)).find((v) => /^\d{9,11}$/.test(v ?? ""));
    if (id) put(id, el, null, false);
  }
  for (const el of every("img, source")) {
    const m = ["src", "data-src", "srcset", "data-srcset"].map((k) => el.getAttribute(k) ?? "").join(" ").match(/shbdn\.com\/\S*\/(?:[a-z0-9]+_)?(\d{10})[^/\s]*\.(?:jpe?g|png|webp|avif)/i);
    if (m) put(m[1], el, null, false);
  }
  for (const id of skip) links.delete(id);
  const marks = [...links].flatMap(([id, l]) => l.els.map((a) => [a, id]));
  const alone = (el, id) => marks.every(([a, other]) => other === id || !el.contains(a));
  const out = [];
  for (const [id, { url, els, sure }] of links) {
    // Yalnızca bu ilanı içeren en geniş kutu; tek ilanlı listede sayfanın tamamına yayılmaz.
    let box = els[0];
    while (box.parentElement && box.parentElement !== doc.body && alone(box.parentElement, id)
      && !(parsePrice(box.textContent) && box.parentElement.textContent.length > 1500)) box = box.parentElement;
    const copy = box.cloneNode(true);
    all(copy, "del, s, script, style").forEach((x) => x.remove()); // üstü çizili eski fiyat
    const leaves = all(copy, "*").filter((x) => !x.children.length).map((x) => clean(x.textContent)).filter(Boolean);
    const own = (re) => leaves.find((t) => re.test(t));
    const price = parsePrice(own(/^\d[\d.]*\s*(TL|₺|€|\$|£|EUR|USD|GBP)$/i)) || leaves.map(parsePrice).find(Boolean) || null;
    const year = own(/^(19[5-9]\d|20[0-4]\d)$/) ?? (leaves.join(" | ").match(/Yıl\s*[:|]?\s*((?:19|20)\d{2})/i) || [])[1];
    const km = leaves.map((t) => t.match(/(?:^|\s)(\d{1,3}(?:\.\d{3})+|\d+)\s*km\b/i)).find(Boolean)?.[1]
      ?? (leaves.join(" | ").match(/\bKM\s*[:|]\s*(\d[\d.]*)/i) || [])[1];
    const title = els.map((a) => clean(a.textContent || a.getAttribute("title"))).sort((a, b) => b.length - a.length)[0]
      || clean(box.querySelector("img[alt]")?.getAttribute("alt")) || `İlan ${id}`;
    // Araç olduğu adresten anlaşılmıyorsa yıl, km ve fiyatın üçü de aranır.
    if (!sure && !(price && year && km)) continue;
    out.push({ id, url: url ?? `https://www.sahibinden.com/${id}`, title: title.slice(0, 160), price: price?.amount ?? null, currency: price?.currency ?? null, year: year ? Number(year) : null, km: km ? toInt(km) : null });
  }
  return out;
}

// Sorun bildirimi için sayfa iskeleti: metin ve özellik değerlerindeki harfler "a", rakamlar "0" olur; sınıf ve etiket adları kalır.
export function pageOutline(doc, href) {
  const mask = (s) => clean(s).replace(/\d/g, "0").replace(/\p{L}/gu, "a").slice(0, 60);
  const attr = (n, v) => (n === "class" || n === "type" || n === "role" ? v.replace(/\d{4,}/g, "0000").slice(0, 120)
    : /^(href|src|srcset|data-src|data-srcset)$/.test(n) ? v.split("?")[0].split("/").map((x, i) => (i < 4 && !/\d/.test(x) ? x : mask(x))).join("/").slice(0, 120) : mask(v));
  const roots = deepRoots(doc), lines = [];
  const draw = (el, d) => {
    if (lines.length > 220 || d > 14 || /^(script|style|svg|noscript)$/i.test(el.tagName)) return;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ");
    lines.push(`${" ".repeat(d)}<${el.tagName.toLowerCase()}${[...el.attributes].filter((x) => x.name !== "style").slice(0, 8).map((x) => ` ${x.name}="${attr(x.name, x.value)}"`).join("")}> ${mask(own)}`);
    [...el.children].slice(0, 14).forEach((c) => draw(c, d + 1));
  };
  // Fiyat yazan ilk üç yer, çevresindeki beş kutuyla.
  const priced = roots.flatMap((r) => all(r, "body *")).filter((el) => !el.closest("script, style") && [...el.childNodes].some((n) => n.nodeType === 3 && parsePrice(n.textContent)));
  const done = [];
  for (const el of priced) {
    if (done.length >= 3 || done.some((x) => x.contains(el))) continue;
    let box = el; for (let i = 0; i < 5 && box.parentElement && box.parentElement !== doc.body; i++) box = box.parentElement;
    done.push(box); lines.push(`--- fiyat ${done.length}`); draw(box, 0);
  }
  const u = new URL(href);
  return [`sayfa: ${u.hostname}${u.pathname.replace(/\d/g, "0")}`, `fiyat: ${priced.length}, bağlantı: ${roots.flatMap((r) => all(r, "a[href]")).length}, iframe: ${all(doc, "iframe").length}, gölge: ${roots.length - 1}, tablo: ${all(doc, "table").length}`, ...lines].join("\n").slice(0, 15000);
}
