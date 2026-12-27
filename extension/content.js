(() => {
  // src/text.js
  function fold(s2) {
    return String(s2 ?? "").toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c").replace(/â/g, "a").replace(/î/g, "i").replace(/û/g, "u");
  }
  var clean = (s2) => String(s2 ?? "").replace(/\s+/g, " ").trim();
  function toInt(s2) {
    const m = String(s2 ?? "").match(/\d{1,3}(?:[.\s]\d{3})+|\d+/);
    return m ? Number(m[0].replace(/\D/g, "")) : null;
  }
  var fmt = (n) => n == null ? "–" : new Intl.NumberFormat("tr-TR").format(n);

  // src/analysis.js
  var AMOUNT = /(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)\s*(bin|milyon)?\s*(tl|₺|lira)?(?![\d.]*\s*(?:km|kilometre|model))/g;
  function tramerInfo(text, price = null) {
    const items = [];
    let sum = null, near = false, isClean = false;
    for (const seg of fold(text).split(/[!?;\n•]|\.(?!\d)|,(?!\d)/)) {
      const s2 = clean(seg);
      const hit = s2.search(/\b(tramer(?!siz)|hasar(?!siz)|kaza(?!siz|n)|carpma)/);
      const only = /^(ve |\+ ?)?[\d.,]+ ?(bin|milyon)? ?(tl|₺|lira)?$/.test(s2);
      if (/\b(tramersiz|hasarsiz|kazasiz)\b|\b(tramer|hasar)\w*( \w+){0,2} (yok|bulunma)/.test(s2)) isClean = true;
      if (hit < 0 && !(near && only)) {
        if (s2) near = false;
        continue;
      }
      near = true;
      if (/\b(tramer|hasar)\w*( kayd\w*)? (yok|bulunma)/.test(s2)) continue;
      for (const m of s2.matchAll(AMOUNT)) {
        const n = Math.round(Number(m[1].replace(/\./g, "").replace(",", ".")) * (m[2] === "bin" ? 1e3 : m[2] === "milyon" ? 1e6 : 1));
        const before = s2.slice(0, m.index);
        const bare = !m[2] && !m[3];
        if (n < 500 || n === price || /(fiyat\w*|satilik|satis)\W*$/.test(before)) continue;
        if (bare && (hit < 0 ? !m[1].includes(".") : m.index < hit || m.index - hit > 30 || n >= 1950 && n <= 2100)) continue;
        if (/toplam\W*(\w+\W+){0,2}$/.test(before)) sum = n;
        else items.push(n);
      }
    }
    if (sum || items.length) return { total: sum ?? items.reduce((a, b) => a + b, 0), items, saysClean: isClean };
    return isClean ? { clean: true } : null;
  }
  function findPositives(car) {
    const cs = clauses(`${car.title}
${car.description}`), p = car.parts, t = tramerInfo(car.description, car.price);
    const has = (re) => cs.some((c) => re.test(c) && !/\b(degil|haric|disinda)\b/.test(c));
    return [
      [/yetkili servis\w* bakim|bakimlari? yetkili|servis bakimli/, "Yetkili servis bakımlı"],
      [/\bilk (sahibi|elden)/, "İlk sahibinden"],
      [/\bgaranti(li|si devam|si var)/, "Garantisi sürüyor"],
      [/\bboyasiz/, "Boyasız", !(p && p.painted.length + p.local.length)],
      [/\bdegisensiz/, "Değişensiz", !p?.changed.length]
    ].filter(([re, , ok = true]) => ok && has(re)).map(([, name]) => name).concat(t?.clean && !/^evet/.test(fold(car.heavyDamage)) && !asserted(cs, /agir hasar|\bpert\b/) ? ["Tramer / hasar kaydı yok"] : []);
  }
  var kmPerYear = (car, now = /* @__PURE__ */ new Date()) => car.km == null || !car.year ? null : Math.round(car.km / Math.max(1, now.getFullYear() - car.year));
  var NEG = /\b(yok|yoktur|degil|degildir|bulunmamakta\w*|bulunmuyor|olmayan|olmadi|almiyor\w*|almam|istemiyor\w*|istemem|istenmez|hicbir|kapali|temiz|sifir|0)\b|\w+(siz|suz)dir\b/;
  function clauses(text) {
    const out = [];
    for (const sentence of fold(text).split(/[!?;\n•]|\.(?!\d)/)) {
      let carry = "";
      for (const seg of sentence.split(",")) {
        const s2 = clean(carry ? `${carry}, ${seg}` : seg);
        if (clean(seg).split(" ").length <= 2 && !NEG.test(s2)) carry = s2;
        else {
          if (s2) out.push(s2);
          carry = "";
        }
      }
      if (carry) out.push(carry);
    }
    return out;
  }
  var asserted = (cs, re) => cs.find((c) => re.test(c) && !NEG.test(c));

  // src/parser.js
  var FIELD_KEYS = {
    "ilan no": "id",
    "ilan tarihi": "date",
    "marka": "make",
    "seri": "series",
    "model": "model",
    "yil": "year",
    "km": "km",
    "kilometre": "km",
    "yakit tipi": "fuel",
    "yakit": "fuel",
    "vites": "gear",
    "arac durumu": "condition",
    "kasa tipi": "body",
    "motor gucu": "power",
    "motor hacmi": "engine",
    "renk": "color",
    "garanti": "warranty",
    "agir hasar kayitli": "heavyDamage",
    "plaka / uyruk": "plate",
    "kimden": "from",
    "takas": "trade"
  };
  function parsePrice(text) {
    const m = clean(text).match(/(\d{1,3}(?:\.\d{3})+|\d+)\s*(TL|₺|€|\$|£|EUR|USD|GBP)/i);
    if (!m) return null;
    const c = m[2].toUpperCase();
    return { amount: toInt(m[1]), currency: c === "₺" ? "TL" : c };
  }
  var all = (root, sel) => [...root.querySelectorAll(sel)];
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
  function readParts(doc) {
    const parts = { painted: [], local: [], changed: [], found: false };
    const heads = {
      "boyali": "painted",
      "boyali parcalar": "painted",
      "lokal boyali": "local",
      "lokal boyali parcalar": "local",
      "degisen": "changed",
      "degisen parcalar": "changed"
    };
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
      if (items.length) {
        parts.found = true;
        parts[key].push(...items);
      }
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
  var BIG = ["x16_", "big_", "x5_"];
  function readPhotos(doc, id, base) {
    const byName = /* @__PURE__ */ new Map();
    for (const el of all(doc, "img, source, a")) {
      for (const attr of ["data-source", "data-src", "src", "srcset", "data-srcset", "href"]) {
        for (const part of (el.getAttribute(attr) ?? "").split(/,\s+|\s+/)) {
          const m = part.match(/\/([a-z0-9]+_)?([^/_?]+)\.(jpe?g|png|webp|avif)(?:\?.*)?$/i);
          if (!m || !m[2].startsWith(id)) continue;
          let abs;
          try {
            abs = new URL(part, base).href;
          } catch {
            continue;
          }
          if (!/(^|\.)(shbdn|sahibinden)\.com$/.test(new URL(abs).hostname)) continue;
          const urls = byName.get(m[2]) ?? BIG.map((p) => abs.replace(/\/(?:[a-z0-9]+_)?([^/]+)$/i, `/${p}$1`));
          if (!urls.includes(abs)) urls.push(abs);
          byName.set(m[2], urls);
        }
      }
    }
    for (const box of all(doc, ".mega-photo-img")) {
      for (const el of [box, ...all(box, "img, source, a")]) {
        const raw = ["data-source", "data-src", "src", "srcset", "data-srcset", "href"].flatMap((a) => (el.getAttribute(a) ?? "").split(/,\s+|\s+/));
        raw.push(...[...(el.getAttribute("style") ?? "").matchAll(/url\(["']?([^"')]+)/g)].map((m) => m[1]));
        for (const part of raw) {
          const m = part.match(/\/([a-z0-9]+_)?([^/_?]+)\.(jpe?g|png|webp|avif)(?:\?.*)?$/i);
          if (!m) continue;
          let abs;
          try {
            abs = new URL(part, base).href;
          } catch {
            continue;
          }
          if (!/(^|\.)(shbdn|sahibinden)\.com$/.test(new URL(abs).hostname)) continue;
          byName.set(m[2], [.../* @__PURE__ */ new Set([abs, ...byName.get(m[2]) ?? []])]);
        }
      }
    }
    return [...byName.values()].slice(0, 30);
  }
  var digits = (s2) => (String(s2 ?? "").match(/\d{6,}/) || [null])[0];
  var isDetailUrl = (url) => /\/ilan\/.+|^\/\d{9,11}\/?$/.test(new URL(url).pathname);
  function parseDetail(doc, url) {
    const f = readFields(doc);
    const id = digits(f.id) || (new URL(url).pathname.match(/-(\d{6,})(?:\/|$)/) || [])[1] || null;
    if (!id || !f.make || !f.year) return null;
    const priceEl = doc.querySelector(".classifiedInfo h3, .classified-price-wrapper, .classifiedInfo .price");
    const price = parsePrice(priceEl?.textContent) || parsePrice(doc.querySelector("#favoriteClassifiedPrice")?.value);
    const loc = all(doc, ".classifiedInfo h2 a").map((a) => clean(a.textContent)).filter(Boolean);
    const u = new URL(url);
    return {
      id,
      url: u.origin + u.pathname,
      title: clean(doc.querySelector(".classifiedDetailTitle h1, h1")?.textContent),
      price: price?.amount ?? null,
      currency: price?.currency ?? null,
      make: f.make,
      series: f.series ?? "",
      model: f.model ?? "",
      year: toInt(f.year),
      km: toInt(f.km),
      location: loc.slice(0, 3).join(" / "),
      fuel: f.fuel ?? "",
      gear: f.gear ?? "",
      body: f.body ?? "",
      power: f.power ?? "",
      engine: f.engine ?? "",
      color: f.color ?? "",
      warranty: f.warranty ?? "",
      heavyDamage: f.heavyDamage ?? "",
      plate: f.plate ?? "",
      from: f.from ?? "",
      trade: f.trade ?? "",
      date: f.date ?? "",
      parts: readParts(doc),
      description: readDescription(doc),
      photos: readPhotos(doc, id, url)
    };
  }
  function parseSearch(doc, url, onRow = () => {
  }) {
    const table = doc.querySelector("#searchResultsTable");
    if (!table) return [];
    const heads = all(table, "thead td, thead th").map((h2) => fold(clean(h2.textContent)));
    const slug = fold(decodeURIComponent(new URL(url).pathname.split("/")[1] || "")).replace(/-/g, " ");
    const col = (name) => heads.indexOf(name);
    const out = [];
    for (const tr of all(table, "tr[data-id]")) {
      const tds = [...tr.children];
      const get = (name2) => col(name2) >= 0 ? clean(tds[col(name2)]?.textContent) : "";
      const price = parsePrice(get("fiyat") || tr.querySelector(".searchResultsPriceValue")?.textContent);
      const year = toInt(get("yil"));
      if (!price || price.currency !== "TL" || !year || year < 1950) continue;
      const name = [slug, get("marka"), get("seri"), get("model")].filter(Boolean).join(" ");
      out.push({ id: tr.dataset.id, name: fold(name), year, km: toInt(get("km")), price: price.amount });
      onRow(tr.dataset.id, tds[col("fiyat")] ?? tr.querySelector(".searchResultsPriceValue"));
    }
    return out;
  }
  var isFavoritesUrl = (url) => /favori/i.test(new URL(url).pathname + new URL(url).hash);
  function deepRoots(doc) {
    const out = [doc];
    for (const r of out) for (const el of all(r, "*")) if (el.shadowRoot) out.push(el.shadowRoot);
    return out;
  }
  function favoriteCards(doc, base) {
    const found = /* @__PURE__ */ new Map();
    const cards = all(doc, ".favorite-classified-list-card");
    for (const card of cards) {
      const link = all(card, "a[href]").map((a) => {
        try {
          return new URL(a.getAttribute("href"), base);
        } catch {
          return null;
        }
      }).find((u) => u && /(^|\.)sahibinden\.com$/.test(u.hostname) && /\d{9,11}/.test(u.pathname));
      if (!link) continue;
      const id = link.pathname.match(/\d{9,11}/)[0];
      const text = (cls) => clean(card.querySelector(`.favorite-classified-list-card__${cls}`)?.textContent);
      const price = parsePrice(text("price")), status = card.querySelector(".favorite-classified-list-card__status");
      const old = found.get(id) ?? {};
      found.set(id, {
        id,
        url: "https://www.sahibinden.com" + link.pathname,
        title: (text("title") || old.title || `İlan ${id}`).slice(0, 160),
        price: price?.amount ?? old.price ?? null,
        currency: price?.currency ?? old.currency ?? null,
        crumb: old.crumb?.length ? old.crumb : all(card, ".favorite-classified-list-card__breadcrumb span").map((x) => clean(x.textContent)).filter(Boolean),
        passive: status && !/--live\b/.test(status.className) ? clean(status.textContent) : ""
      });
    }
    if (!cards.length) return null;
    return [...found.values()].filter((f) => fold(f.crumb[0]) === "vasita").map(({ crumb, ...f }) => {
      const year = (f.title.match(/(?<![\d.])(19[5-9]\d|20[0-4]\d)(?![\d.])/) || [])[1];
      return { ...f, make: crumb[2] ?? "", series: crumb[3] ?? "", model: crumb.slice(4).join(" "), year: year ? Number(year) : null, yearGuess: !!year, km: null };
    });
  }
  function parseFavorites(doc, base) {
    const cards = favoriteCards(doc, base);
    if (cards) return cards;
    const links = /* @__PURE__ */ new Map();
    const skip = /* @__PURE__ */ new Set();
    const put = (id, el, url, sure) => {
      const l = links.get(id) ?? { url: null, els: [], sure: false };
      l.url ??= url;
      l.sure ||= sure;
      l.els.push(el);
      links.set(id, l);
    };
    const root = deepRoots(doc);
    const every = (sel) => root.flatMap((r) => all(r, sel));
    for (const a of every("a[href]")) {
      let u;
      try {
        u = new URL(a.getAttribute("href"), base);
      } catch {
        continue;
      }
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
      let box = els[0];
      while (box.parentElement && box.parentElement !== doc.body && alone(box.parentElement, id) && !(parsePrice(box.textContent) && box.parentElement.textContent.length > 1500)) box = box.parentElement;
      const copy = box.cloneNode(true);
      all(copy, "del, s, script, style").forEach((x) => x.remove());
      const leaves = all(copy, "*").filter((x) => !x.children.length).map((x) => clean(x.textContent)).filter(Boolean);
      const own = (re) => leaves.find((t) => re.test(t));
      const price = parsePrice(own(/^\d[\d.]*\s*(TL|₺|€|\$|£|EUR|USD|GBP)$/i)) || leaves.map(parsePrice).find(Boolean) || null;
      const year = own(/^(19[5-9]\d|20[0-4]\d)$/) ?? (leaves.join(" | ").match(/Yıl\s*[:|]?\s*((?:19|20)\d{2})/i) || [])[1];
      const km = leaves.map((t) => t.match(/(?:^|\s)(\d{1,3}(?:\.\d{3})+|\d+)\s*km\b/i)).find(Boolean)?.[1] ?? (leaves.join(" | ").match(/\bKM\s*[:|]\s*(\d[\d.]*)/i) || [])[1];
      const title = els.map((a) => clean(a.textContent || a.getAttribute("title"))).sort((a, b) => b.length - a.length)[0] || clean(box.querySelector("img[alt]")?.getAttribute("alt")) || `İlan ${id}`;
      if (!sure && !(price && year && km)) continue;
      out.push({ id, url: url ?? `https://www.sahibinden.com/${id}`, title: title.slice(0, 160), price: price?.amount ?? null, currency: price?.currency ?? null, year: year ? Number(year) : null, km: km ? toInt(km) : null });
    }
    return out;
  }
  function pageOutline(doc, href) {
    const mask = (s2) => clean(s2).replace(/\d/g, "0").replace(new RegExp("\\p{L}", "gu"), "a").slice(0, 60);
    const attr = (n, v) => n === "class" || n === "type" || n === "role" ? v.replace(/\d{4,}/g, "0000").slice(0, 120) : /^(href|src|srcset|data-src|data-srcset)$/.test(n) ? v.split("?")[0].split("/").map((x, i) => i < 4 && !/\d/.test(x) ? x : mask(x)).join("/").slice(0, 120) : mask(v);
    const roots = deepRoots(doc), lines = [];
    const draw = (el, d) => {
      if (lines.length > 220 || d > 14 || /^(script|style|svg|noscript)$/i.test(el.tagName)) return;
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ");
      lines.push(`${" ".repeat(d)}<${el.tagName.toLowerCase()}${[...el.attributes].filter((x) => x.name !== "style").slice(0, 8).map((x) => ` ${x.name}="${attr(x.name, x.value)}"`).join("")}> ${mask(own)}`);
      [...el.children].slice(0, 14).forEach((c) => draw(c, d + 1));
    };
    const priced = roots.flatMap((r) => all(r, "body *")).filter((el) => !el.closest("script, style") && [...el.childNodes].some((n) => n.nodeType === 3 && parsePrice(n.textContent)));
    const done = [];
    for (const el of priced) {
      if (done.length >= 3 || done.some((x) => x.contains(el))) continue;
      let box = el;
      for (let i = 0; i < 5 && box.parentElement && box.parentElement !== doc.body; i++) box = box.parentElement;
      done.push(box);
      lines.push(`--- fiyat ${done.length}`);
      draw(box, 0);
    }
    const u = new URL(href);
    return [`sayfa: ${u.hostname}${u.pathname.replace(/\d/g, "0")}`, `fiyat: ${priced.length}, bağlantı: ${roots.flatMap((r) => all(r, "a[href]")).length}, iframe: ${all(doc, "iframe").length}, gölge: ${roots.length - 1}, tablo: ${all(doc, "table").length}`, ...lines].join("\n").slice(0, 15e3);
  }

  // src/ui.js
  async function send(type, data = {}) {
    const r = await chrome.runtime.sendMessage({ type, ...data });
    if (!r?.ok) throw new Error(r?.error || "Eklentiyle bağlantı kesildi, sayfayı yenileyin.");
    return r.data;
  }
  function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "class") el.className = v;
      else if (v !== false && v != null) el.setAttribute(k, v === true ? "" : v);
    }
    el.append(...kids.flat(2).filter((x) => x != null && x !== false));
    return el;
  }
  var CHECK = { sorunlu: ["Sorunlu", "high"], supheli: ["Şüpheli", "medium"], uygun: ["Uygun", "ok"], gorunmuyor: ["Görünmüyor", "low"] };
  var SOURCE = { ilan: "ilanda yazıyor", olasi: "olası", bilinmiyor: "" };
  var unitText = (u) => [u.tip, u.kod && `Kod: ${u.kod} (${SOURCE[u.dayanak]})`].filter(Boolean).join(". ") || "Belirlenemedi";
  var LEVEL = { high: "Yüksek", medium: "Orta", low: "Bilgi" };
  var money = (n, c = "TL") => n == null ? "–" : `${fmt(n)} ${c}`;
  function priceText(p) {
    if (p.status === "no-price") return "TL cinsinden fiyat okunamadı.";
    if (p.status === "few") return `Karşılaştırma için en az ${p.needed} benzer ilan gerekiyor, şu an ${p.count} var. Aynı modelin arama sonuçlarında birkaç sayfa gezin.`;
    const d = Math.round(p.diff * 100);
    return `Ortanca ${money(p.median)}; bu ilan ${d === 0 ? "aynı düzeyde" : `%${Math.abs(d)} ${d < 0 ? "düşük" : "yüksek"}`}.`;
  }
  var priceBasis = (p) => p.status !== "ok" ? "" : `${p.count} ilan, ${p.sameModel ? "aynı model" : "aynı seri, farklı motor/paket olabilir"}, ±${p.yearSpan} yıl${p.kmSpan ? `, ±${fmt(p.kmSpan)} km` : ", km gözetilmedi"}. Orta yarı: ${money(p.low)} – ${money(p.high)}. İlan fiyatlarıdır, satış fiyatı değildir.`;

  // src/figure.js
  var KIND = {
    original: { name: "Orijinal", color: "#c9c9c9", code: "" },
    local: { name: "Lokal boyalı", color: "#ff9646", code: "LB" },
    painted: { name: "Boyalı", color: "#3f83c9", code: "B" },
    changed: { name: "Değişen", color: "#ff5f38", code: "D" }
  };
  function partKey(name) {
    const t = fold(name);
    const side = /\bsol\b/.test(t) ? "sol" : /\bsag\b/.test(t) ? "sag" : null;
    const end = /\bon\b/.test(t) ? "on" : /\barka\b/.test(t) ? "arka" : null;
    if (/tampon/.test(t)) return end && `tampon-${end}`;
    if (/camurluk/.test(t)) return side && end && `${side}-${end}-camurluk`;
    if (/bagaj/.test(t)) return "bagaj";
    if (/kaput/.test(t)) return "kaput";
    if (/tavan/.test(t)) return "tavan";
    if (/kapi/.test(t)) return side && end && `${side}-${end}-kapi`;
    return null;
  }
  function partStates(parts) {
    const out = {};
    for (const kind of ["local", "painted", "changed"]) for (const n of parts[kind]) {
      const k = partKey(n);
      if (k) out[k] = kind;
    }
    return out;
  }
  function s(tag, attrs, ...kids) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    el.append(...kids);
    return el;
  }
  var MIDDLE = {
    "tampon-on": ["M182 141H291Q295 141 295 145V163Q295 167 291 167H182Q178 167 178 163V145Q178 141 182 141Z", [236, 155]],
    kaput: ["M183 184Q236 172 290 184Q296 222 297 265Q236 245 176 265Q177 222 183 184Z", [236, 222]],
    tavan: ["M196 352H276V412H196Z", [236, 382]],
    bagaj: ["M179 465Q236 477 293 465L292 490Q236 507 181 490Z", [236, 484]],
    "tampon-arka": ["M182 511H291Q295 511 295 515V533Q295 537 291 537H182Q178 537 178 533V515Q178 511 182 511Z", [236, 525]]
  };
  var SIDE = {
    "on-camurluk": ["M87 183H110L118 192V227Q106 211 87 212Z", [102, 199]],
    "on-kapi": ["M87 267Q112 266 117 245Q158 280 175 355L87 341Z", [111, 303]],
    "arka-kapi": ["M87 345L174 359L173 411L121 433Q113 411 87 408Z", [111, 387]],
    "arka-camurluk": ["M87 462Q108 461 117 447V490H111L108 496H97L94 490H87Z", [103, 475]]
  };
  var SHELL = "M83 180H122L141 250Q172 300 177 356L175 414L122 496H83Z";
  var GLASS = ["M134 268Q160 300 170 351L134 344Z", "M134 358L169 364L168 408L134 421Z", "M134 429L166 416L138 449Z"];
  var MIRROR = "translate(473 0) scale(-1 1)";
  function drawing(states, label) {
    const svg = s("svg", { viewBox: "60 124 353 432", width: "190", role: "img", "aria-label": label, style: "display:block;max-width:100%;height:auto" });
    const letters = [];
    const piece = (key, title, d, x, y) => {
      const k = KIND[states[key] ?? "original"];
      if (k.code) letters.push(s("text", { x, y, fill: "#fff", "font-size": 15, "font-weight": 700, "font-family": "system-ui,sans-serif", "text-anchor": "middle", "dominant-baseline": "central" }, k.code));
      return s("path", { d, fill: k.color, stroke: "#dcdcdc", "stroke-width": 3, "stroke-linejoin": "round", "data-part": key }, s("title", {}, `${title}: ${k.name}`));
    };
    svg.append(
      s("path", { d: "M176 262Q188 300 191 350V414Q188 450 176 466L172 492Q236 512 300 492L297 466Q284 450 281 414V350Q284 300 297 262Q236 240 176 262Z", fill: "#dcdcdc" }),
      s("path", { d: "M182 270Q236 250 291 270Q281 305 278 349H194Q191 305 182 270Z", fill: "#fff" }),
      s("path", { d: "M195 416H278Q281 446 287 462Q236 473 185 462Q192 446 195 416Z", fill: "#fff" })
    );
    const TITLE = {
      "tampon-on": "Ön tampon",
      kaput: "Motor kaputu",
      tavan: "Tavan",
      bagaj: "Bagaj kapağı",
      "tampon-arka": "Arka tampon",
      "on-camurluk": "ön çamurluk",
      "on-kapi": "ön kapı",
      "arka-kapi": "arka kapı",
      "arka-camurluk": "arka çamurluk"
    };
    for (const [key, [d, [x, y]]] of Object.entries(MIDDLE)) svg.append(piece(key, TITLE[key], d, x, y));
    for (const [side, name] of [["sol", "Sol"], ["sag", "Sağ"]]) {
      const g = s("g", side === "sag" ? { transform: MIRROR } : {}, s("path", { d: SHELL, fill: "#dcdcdc" }));
      for (const [key, [d, [x, y]]] of Object.entries(SIDE)) g.append(piece(`${side}-${key}`, `${name} ${TITLE[key]}`, d, side === "sag" ? 473 - x : x, y));
      for (const d of GLASS) g.append(s("path", { d, fill: "#fff" }));
      for (const cy of [237, 436]) g.append(s("circle", { cx: 87, cy, r: 24, fill: "#dcdcdc", stroke: "#fff", "stroke-width": 2 }));
      svg.append(g);
    }
    svg.append(...letters);
    return svg;
  }
  function partsFigure(parts) {
    if (!parts) return h("p", { style: "margin:0" }, "İlanda boya ve değişen bilgisi okunamadı.");
    const lines = ["changed", "painted", "local"].filter((k) => parts[k].length).map((k) => [k, `${KIND[k].name} (${parts[k].length}): ${parts[k].join(", ")}`]);
    const text = lines.length ? lines.map(([, t]) => t).join(". ") : "Boyalı ya da değişen parça işaretlenmemiş";
    const box = (k) => h("span", { style: `display:inline-block;width:11px;height:11px;margin-right:5px;background:${KIND[k].color}` });
    return h(
      "div",
      {},
      h("div", { style: "display:flex;flex-wrap:wrap;gap:2px 10px;font-size:12px;margin-bottom:6px" }, Object.keys(KIND).map((k) => h("span", {}, box(k), KIND[k].name))),
      drawing(partStates(parts), `Araç şeması. ${text}`),
      h("ul", { style: "list-style:none;margin:8px 0 0;padding:0;font-size:13px" }, lines.length ? lines.map(([k, t]) => h("li", {}, box(k), t)) : h("li", {}, text))
    );
  }
  function avoidHits(avoid, parts) {
    if (!parts) return [];
    const bare = (n) => (partKey(n) ?? partKey(`sol ${n}`))?.replace(/^(sol|sag)-/, "");
    const key = bare(avoid.parca);
    const kinds = { boyali: ["painted", "local"], degisen: ["changed"] }[avoid.islem] ?? ["changed", "painted", "local"];
    return key ? kinds.flatMap((k) => parts[k].filter((n) => bare(n) === key).map((n) => `${n} (${KIND[k].name.toLocaleLowerCase("tr")})`)) : [];
  }

  // src/render.js
  var list = (title, items) => items.length > 0 && [h("h3", {}, title), h("ul", {}, items.map((x) => h("li", {}, x)))];
  function photoNote(ai) {
    if (ai.photoError) return `Fotoğraflar incelenemedi: ${ai.photoError}`;
    if (!ai.photoCount) return ai.photoFound ? "Fotoğraflar indirilemedi; yorum yalnızca metne dayanıyor." : "Fotoğraf bulunamadı; yorum yalnızca metne dayanıyor.";
    return `${ai.photoFound} fotoğraftan ${ai.photoCount} tanesi${ai.photoPx ? ` (en küçüğünün uzun kenarı ${fmt(ai.photoPx)} piksel)` : ""} incelendi. Fotoğraf ekspertizin yerini tutmaz.${ai.aiMs ? ` Süre: metin ${Math.round(ai.aiMs / 1e3)} sn, fotoğraf indirme ${Math.round(ai.photoMs / 1e3)} sn, fotoğraf inceleme ${Math.round((ai.photoAiMs ?? 0) / 1e3)} sn${ai.techMs ? `, motor ve şanzıman ${Math.round(ai.techMs / 1e3)} sn` : ""}.` : ""}`;
  }
  function renderChecks(ai) {
    const all2 = ai.kontrol ?? [], gear = ai.donanim ?? [];
    const order = Object.keys(CHECK);
    const seen = all2.filter((k) => k.durum !== "gorunmuyor").sort((a, b) => order.indexOf(a.durum) - order.indexOf(b.durum));
    const hidden = all2.filter((k) => k.durum === "gorunmuyor");
    const GEAR = { var: "Var", farkli: "Farklı olabilir", gorunmuyor: "Görünmüyor" };
    return [
      seen.length > 0 && h("h3", {}, "Modele göre parça kontrolü"),
      ...seen.map((k) => h(
        "div",
        { class: `risk ${CHECK[k.durum][1]}` },
        h("span", { class: "tag" }, CHECK[k.durum][0]),
        h("b", {}, k.parca),
        h("p", {}, `Görülen: ${k.gorulen} (Fotoğraf ${k.foto})`),
        k.beklenen && h("p", {}, `Olması gereken: ${k.beklenen}`)
      )),
      hidden.length > 0 && h(
        "details",
        {},
        h("summary", {}, `Fotoğraflarda görünmeyen ${hidden.length} parça: satıcıdan fotoğraf isteyin`),
        h("ul", {}, hidden.map((k) => h("li", {}, k.beklenen ? `${k.parca}. Olması gereken: ${k.beklenen}` : k.parca)))
      ),
      ...[list("Bu modelde beklenen donanım", gear.map((g) => `${g.ozellik}: ${GEAR[g.durum]}${g.aciklama ? `. ${g.aciklama}` : ""}`))].flat(),
      all2.length + gear.length > 0 && h("p", { class: "muted" }, "“Olması gereken” bilgisi Gemini'nin genel model bilgisidir, bu şasiye ait kayıt değildir. Boya ve değişen ancak ekspertizle kesinleşir.")
    ];
  }
  var ACT = { boyali: "boyalı", degisen: "değişen", ikisi: "boyalı ya da değişen" };
  function renderAvoid(list3, parts) {
    if (!list3?.length) return [];
    const rows = list3.map((a) => ({ a, hits: avoidHits(a, parts) })).sort((x, y) => y.hits.length - x.hits.length);
    return [
      h("h3", {}, "Bu modelde kaçınılması gereken boya ve değişenler"),
      ...rows.map(({ a, hits }) => h(
        "div",
        { class: `risk ${hits.length ? "high" : ""}` },
        h("span", { class: "tag" }, hits.length ? "İlanda var" : "Kaçının"),
        h("b", {}, `${a.parca}: ${ACT[a.islem] ?? ACT.ikisi}`),
        hits.length > 0 && h("p", {}, `İlanda: ${hits.join(", ")}`),
        h("p", {}, a.neden)
      )),
      !parts && h("p", { class: "muted" }, "İlanda boya ve değişen bilgisi okunamadı; bu parçaları satıcıya sorun.")
    ];
  }
  function renderTech(ai, parts) {
    if (ai.techError) return [h("p", { class: "muted" }, `Motor ve şanzıman bilgisi alınamadı: ${ai.techError}`)];
    const t = ai.teknik;
    if (!t) return [];
    const NAME = { motor: "Motor", sanziman: "Şanzıman", elektrik: "Elektrik", ic_mekan: "İç mekân", kaporta: "Kaporta", diger: "Diğer" };
    const FOUND = { var: ["Bu araçta izi var", "high"], supheli: ["Bu araçta olabilir", "medium"], anlasilamaz: ["İlandan anlaşılamadı", ""], yok: ["Fotoğrafta izi yok", "ok"] };
    const rank = (a) => {
      const i = Object.keys(FOUND).indexOf(a.sonuc?.durum);
      return i < 0 ? 9 : i;
    };
    const chronic = [...t.arizalar].sort((a, b) => rank(a) - rank(b));
    const proof = (r) => [r.aciklama, r.foto > 0 && `(Fotoğraf ${r.foto})`, r.alinti && `İlanda: “${r.alinti}”`].filter(Boolean).join(" ");
    return [
      h("h3", {}, "Motor ve şanzıman"),
      h("p", {}, h("b", {}, "Motor: "), unitText(t.motor)),
      h("p", {}, h("b", {}, "Şanzıman: "), unitText(t.sanziman)),
      ...t.arizalar.length ? [
        h("h3", {}, "Bu modelde bilinen kronik sorunlar"),
        t.kontrol === "hata" && h("p", { class: "muted" }, `Bu araçta aranamadı: ${t.kontrolHata}`),
        !t.kontrol && h("p", { class: "muted" }, "Bu araçta olup olmadığı henüz aranmadı."),
        ...chronic.map((a) => h(
          "div",
          { class: `risk ${FOUND[a.sonuc?.durum]?.[1] ?? ""}` },
          a.sonuc && h("span", { class: "tag" }, FOUND[a.sonuc.durum][0]),
          h("b", {}, `${NAME[a.bolum] ?? "Diğer"}: ${a.ariza}`),
          a.sonuc && proof(a.sonuc) && h("p", {}, proof(a.sonuc)),
          a.belirti && h("p", {}, `Belirtisi: ${a.belirti}`),
          a.kontrol && h("p", {}, h("em", {}, `Nasıl bakılır: ${a.kontrol}`)),
          a.soru && a.sonuc?.durum !== "yok" && h("p", {}, `Satıcıya sorun: ${a.soru}`)
        ))
      ] : [],
      ...renderAvoid(t.kacinilacak, parts),
      h("p", { class: "muted" }, "Sorun listesi genel model bilgisidir; “izi var” yazmayanlar bu araçta arıza olduğu anlamına gelmez. Fotoğrafta iz görünmemesi de sorunsuz olduğunu göstermez. Motor kodunu ruhsattan, şanzıman kodunu şasi numarasıyla yetkili servisten doğrulayın.")
    ];
  }
  var VERDICT = { uygun: ["İncelemeye değer", "ok"], dikkatli: ["Dikkatli ilerleyin", "medium"], uzak_dur: ["Uzak durun", "high"] };
  function renderAi(ai, parts) {
    const v = VERDICT[ai.karar?.sonuc];
    return [
      v && h("div", { class: `risk ${v[1]}` }, h("span", { class: "tag" }, "Gemini'nin görüşü"), h("b", {}, v[0]), h("p", {}, ai.karar.gerekce)),
      h("p", {}, ai.ozet),
      list("Artılar", ai.artilar),
      list("Dikkat", ai.dikkat),
      renderTech(ai, parts),
      renderChecks(ai),
      list("Fotoğraflarda diğer bulgular", (ai.gorseller ?? []).map((g) => `Fotoğraf ${g.foto}: ${g.bulgu}`)),
      ai.photoFound != null && h("p", { class: "muted" }, photoNote(ai)),
      list("Pazarlıkta kullanabilecekleriniz", ai.pazarlik ?? []),
      list("Satıcıya sorun", ai.sorular),
      h("button", { onclick: async (e) => {
        const b = e.currentTarget;
        try {
          await navigator.clipboard.writeText(ai.sorular.join("\n"));
          b.textContent = "Kopyalandı";
        } catch {
          b.textContent = "Kopyalanamadı";
        }
      } }, "Soruları kopyala")
    ].flat(3);
  }
  var renderRisks = (risks) => risks.map((r) => h("div", { class: `risk ${r.level}` }, h("span", { class: "tag" }, LEVEL[r.level]), h("b", {}, r.title), h("p", {}, r.detail)));
  function renderHistory(hist) {
    if (!hist?.length) return [h("p", { class: "muted" }, "TL fiyat okunamadığı için geçmiş tutulmuyor.")];
    const day2 = (t) => new Date(t).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
    const move = (a, b) => ({ dir: b < a ? "down" : "up", text: `${b < a ? "▼" : "▲"} ${money(Math.abs(b - a))} (%${(Math.abs(b - a) / a * 100).toLocaleString("tr-TR", { maximumFractionDigits: 1 })}) ${b < a ? "düştü" : "arttı"}` });
    const first = hist[0], last = hist.at(-1), max = Math.max(...hist.map((x) => x.price));
    const net = last.price !== first.price && move(first.price, last.price);
    return [
      h(
        "div",
        { class: `ph-top ${net ? net.dir : ""}` },
        h("span", { class: "ph-now" }, money(last.price)),
        h("span", { class: "ph-net" }, net ? `İlk görülenden beri ${net.text}` : hist.length > 1 ? "İlk görülen fiyata döndü" : "Henüz değişiklik görülmedi")
      ),
      h("ol", { class: "ph-list" }, hist.map((x, i) => {
        const m = i > 0 && move(hist[i - 1].price, x.price);
        return h(
          "li",
          { class: m ? m.dir : "" },
          h("div", { class: "ph-row" }, h("b", {}, money(x.price)), h("span", {}, day2(x.at))),
          h("div", { class: "ph-bar" }, h("i", { style: `width:${Math.max(4, Math.round(x.price / max * 100))}%` })),
          h("div", { class: "ph-move" }, m ? m.text : "İlk görülen fiyat")
        );
      }).reverse()),
      h("p", { class: "muted" }, "Eklentinin gördüğü fiyatlardır; ilk görülmeden önceki değişiklikleri içermez.")
    ];
  }

  // src/ai.js
  var MAX_TOTAL = 12 * 1024 * 1024;
  var list2 = (description) => ({ type: "ARRAY", items: { type: "STRING" }, description });
  var unit = (what) => ({ type: "OBJECT", properties: {
    tip: { type: "STRING", description: `${what} tipi; bilinmiyorsa boş` },
    kod: { type: "STRING", description: `${what} kodu ya da olası kodlar; bilinmiyorsa boş` },
    dayanak: { type: "STRING", enum: ["ilan", "olasi", "bilinmiyor"] }
  }, required: ["tip", "kod", "dayanak"] });
  var SCHEMA = {
    type: "OBJECT",
    properties: {
      ozet: { type: "STRING", description: "İlanın 2-3 cümlelik özeti" },
      karar: { type: "OBJECT", properties: { sonuc: { type: "STRING", enum: ["uygun", "dikkatli", "uzak_dur"] }, gerekce: { type: "STRING", description: "En çok 2 cümle, ilandaki bilgiye dayanan gerekçe" } }, required: ["sonuc", "gerekce"] },
      pazarlik: list2("Satıcıya karşı kullanılabilecek, bu ilana özgü en çok 4 pazarlık dayanağı"),
      artilar: list2("İlandaki bilgiye dayanan olumlu yönler"),
      dikkat: list2("Çelişkiler, eksikler, kontrol edilmesi gerekenler"),
      gorseller: {
        type: "ARRAY",
        description: "Fotoğraflarda görülen, alıcı için önemli bulgular",
        items: { type: "OBJECT", properties: {
          foto: { type: "INTEGER", description: "Fotoğraf numarası" },
          bulgu: { type: "STRING" }
        }, required: ["foto", "bulgu"] }
      },
      kontrol: {
        type: "ARRAY",
        description: "Parça parça durum",
        items: { type: "OBJECT", properties: {
          parca: { type: "STRING" },
          durum: { type: "STRING", enum: ["uygun", "supheli", "sorunlu", "gorunmuyor"] },
          beklenen: { type: "STRING", description: "Bu marka, model ve yılda fabrika çıkışı nasıl olmalı" },
          gorulen: { type: "STRING", description: "Fotoğrafta ne görülüyor; görünmüyorsa boş" },
          foto: { type: "INTEGER", description: "Dayanak fotoğraf numarası, yoksa 0" }
        }, required: ["parca", "durum", "beklenen", "gorulen", "foto"] }
      },
      donanim: {
        type: "ARRAY",
        description: "Bu model ve pakette beklenen, fotoğrafla doğrulanabilecek en çok 6 donanım",
        items: { type: "OBJECT", properties: {
          ozellik: { type: "STRING" },
          durum: { type: "STRING", enum: ["var", "farkli", "gorunmuyor"] },
          aciklama: { type: "STRING" }
        }, required: ["ozellik", "durum", "aciklama"] }
      },
      teknik: { type: "OBJECT", properties: {
        motor: unit("Motor"),
        sanziman: unit("Şanzıman"),
        arizalar: { type: "ARRAY", items: { type: "OBJECT", properties: {
          bolum: { type: "STRING", enum: ["motor", "sanziman", "elektrik", "ic_mekan", "kaporta", "diger"] },
          ariza: { type: "STRING" },
          belirti: { type: "STRING" },
          kontrol: { type: "STRING", description: "Alıcı bunu nasıl kontrol eder" },
          soru: { type: "STRING", description: "Satıcıya sorulacak tek soru" }
        }, required: ["bolum", "ariza", "belirti", "kontrol", "soru"] } },
        kacinilacak: { type: "ARRAY", description: "Bu modelde boyalı ya da değişen olması özellikle sakıncalı parçalar", items: { type: "OBJECT", properties: {
          parca: { type: "STRING", enum: ["Motor kaputu", "Ön çamurluk", "Arka çamurluk", "Ön kapı", "Arka kapı", "Tavan", "Bagaj kapağı", "Ön tampon", "Arka tampon", "Direkler", "Podye ve şasi"] },
          islem: { type: "STRING", enum: ["boyali", "degisen", "ikisi"] },
          neden: { type: "STRING" }
        }, required: ["parca", "islem", "neden"] } }
      }, required: ["motor", "sanziman", "arizalar", "kacinilacak"] },
      kronik: { type: "ARRAY", items: { type: "OBJECT", properties: {
        no: { type: "INTEGER" },
        durum: { type: "STRING", enum: ["var", "supheli", "yok", "anlasilamaz"] },
        foto: { type: "INTEGER", description: "Dayanak fotoğraf numarası, yoksa 0" },
        alinti: { type: "STRING", description: "Dayanak ilan metniyse aynen alıntı, yoksa boş" },
        aciklama: { type: "STRING", description: "Ne görüldüğü ya da neden anlaşılamadığı, tek cümle" }
      }, required: ["no", "durum", "foto", "alinti", "aciklama"] } },
      isaretler: {
        type: "ARRAY",
        items: { type: "OBJECT", properties: {
          foto: { type: "INTEGER" },
          durum: { type: "STRING", enum: ["iyi", "supheli", "kotu"] },
          parca: { type: "STRING" },
          aciklama: { type: "STRING" },
          box_2d: { type: "ARRAY", items: { type: "INTEGER" }, description: "[ymin, xmin, ymax, xmax], 0-1000" }
        }, required: ["foto", "durum", "parca", "aciklama", "box_2d"] }
      },
      sorular: list2("Satıcıya sorulacak, bu ilana özgü 4-7 soru")
    }
  };
  function isPhotoUrl(u) {
    try {
      const { protocol, hostname } = new URL(u);
      return protocol === "https:" && /(^|\.)(shbdn|sahibinden)\.com$/.test(hostname);
    } catch {
      return false;
    }
  }

  // src/box.js
  function drawnBox(rect, nw, nh, fit) {
    if (!nw || !nh || !["contain", "cover", "scale-down", "none"].includes(fit)) return { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
    const inside = Math.min(rect.width / nw, rect.height / nh);
    const k = fit === "cover" ? Math.max(rect.width / nw, rect.height / nh) : fit === "contain" ? inside : fit === "none" ? 1 : Math.min(1, inside);
    return { x: rect.left + (rect.width - nw * k) / 2, y: rect.top + (rect.height - nh * k) / 2, w: nw * k, h: nh * k };
  }
  function toRegion(a, b, img) {
    const cut = (v) => Math.min(1, Math.max(0, v));
    const x1 = cut((Math.min(a.x, b.x) - img.x) / img.w), x2 = cut((Math.max(a.x, b.x) - img.x) / img.w);
    const y1 = cut((Math.min(a.y, b.y) - img.y) / img.h), y2 = cut((Math.max(a.y, b.y) - img.y) / img.h);
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }

  // src/guard.js
  function guard() {
    if (globalThis.__ilanGuard) return globalThis.__ilanGuard;
    const g = globalThis.__ilanGuard = { onKey: null };
    const ours = (n) => n instanceof Element && n.hasAttribute("data-ilan-inceleme");
    for (const type of ["keydown", "keypress", "keyup", "beforeinput", "input", "paste", "cut", "copy", "focus", "blur", "focusin", "focusout"])
      addEventListener(type, (e) => {
        const inside = ours(e.target);
        if (!inside && !ours(e.relatedTarget) && !(g.onKey && type.startsWith("key"))) return;
        e.stopImmediatePropagation();
        if (type === "keydown") g.onKey?.(e, inside);
      }, true);
    return g;
  }
  guard();

  // src/region.css
  var region_default = ':host{all:initial;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;overflow:hidden!important;pointer-events:none;z-index:2147483647}\n:host([hidden]){display:none!important}\n*{box-sizing:border-box;font-family:system-ui,"Segoe UI",sans-serif}\nbutton{font-size:13.5px;padding:7px 12px;border:1px solid #b9c5d1;border-radius:6px;background:#fff;color:#203a52;cursor:pointer}button:hover{background:#eef3f8}button:disabled{opacity:.55;cursor:default}\nbutton:focus-visible,textarea:focus-visible{outline:3px solid #ffb020;outline-offset:1px}\n.primary{background:#1f5f92;border-color:#1f5f92;color:#fff;font-weight:600}.primary:hover{background:#174b75}\n.start{position:absolute;pointer-events:auto;box-shadow:0 2px 10px #0007}\n.stage{position:absolute;inset:0;pointer-events:auto;cursor:crosshair;touch-action:none;overflow:hidden}\n.hint{position:absolute;left:50%;top:14px;transform:translateX(-50%);padding:8px 14px;border-radius:6px;background:#10202ff0;color:#fff;font-size:14px;pointer-events:none}\n.sel{position:absolute;border:2px solid #ffb020;box-shadow:0 0 0 9999px #0009;pointer-events:none}\n.frame{position:absolute;outline:1px dashed #ffffffa0;pointer-events:none}\n.pop{position:absolute;width:360px;max-width:calc(100vw - 16px);max-height:min(560px,calc(100vh - 16px));display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:10px;background:#fff;color:#1d2b38;font-size:14px;line-height:1.45;box-shadow:0 8px 30px #000a;cursor:auto;touch-action:auto}\n.pop header{display:flex;justify-content:space-between;align-items:center;gap:8px}\n.log{overflow-y:auto;display:flex;flex-direction:column;gap:8px;min-height:0}\n.msg{max-width:92%;padding:8px 11px;border-radius:10px;white-space:pre-wrap;overflow-wrap:anywhere}\n.user{align-self:flex-end;background:#1f5f92;color:#fff}.model{align-self:flex-start;background:#eef2f6}\ntextarea{width:100%;min-height:62px;padding:8px;border:1px solid #b9c5d1;border-radius:6px;font-size:14px;color:#1d2b38;background:#fff;resize:vertical}\n.row{display:flex;flex-wrap:wrap;gap:8px}.err{margin:0;color:#a3221b}.err:empty{display:none}\n';

  // src/region.js
  function layer(...kids) {
    const host = h("div", { popover: "manual", "data-ilan-inceleme": "" });
    host.attachShadow({ mode: "closed" }).append(h("style", {}, region_default), ...kids);
    document.documentElement.append(host);
    for (const ev of ["keydown", "keyup", "keypress", "click", "pointerdown", "mousedown", "wheel"]) host.addEventListener(ev, (e) => e.stopPropagation());
    const raise = () => {
      try {
        host.hidePopover();
      } catch {
      }
      try {
        host.showPopover();
      } catch {
      }
    };
    raise();
    document.addEventListener("fullscreenchange", raise);
    return { host, raise, close() {
      document.removeEventListener("fullscreenchange", raise);
      host.remove();
    } };
  }
  var TIPS = ["Burada boya ya da değişen izi var mı?", "Bu bir hasar mı?", "Bu normal mi?"];
  function pickRegion(img, ask) {
    const sel = h("div", { class: "sel" }), hint = h("div", { class: "hint" }, "Sormak istediğiniz bölgeyi fareyle çizin. Vazgeçmek için Esc.");
    const frame = h("div", { class: "frame", style: `left:${img.x}px;top:${img.y}px;width:${img.w}px;height:${img.h}px` });
    sel.hidden = true;
    sel.style.display = "none";
    const stage = h("div", { class: "stage" }, frame, sel, hint);
    const top = layer(stage);
    let from = null, pop = null, busy = false, box = null, submit = null;
    const keys = guard();
    const close = () => {
      if (keys.onKey === onKey) keys.onKey = null;
      removeEventListener("resize", close);
      top.close();
    };
    function onKey(e, inside) {
      if (e.key === "Escape") {
        e.preventDefault();
        return close();
      }
      if (!pop) return;
      if (!inside) box.focus();
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && (!inside || box.matches(":focus"))) {
        e.preventDefault();
        submit();
      }
    }
    keys.onKey = onKey;
    addEventListener("resize", close);
    stage.addEventListener("wheel", (e) => {
      if (!pop?.contains(e.target)) e.preventDefault();
    }, { passive: false });
    const point = (e) => ({ x: e.clientX, y: e.clientY });
    const place = (r) => Object.assign(sel.style, { display: "block", left: `${img.x + r.x * img.w}px`, top: `${img.y + r.y * img.h}px`, width: `${r.w * img.w}px`, height: `${r.h * img.h}px` });
    const reset = () => {
      pop?.remove();
      pop = box = null;
      from = null;
      sel.style.display = "none";
      hint.style.display = "";
    };
    stage.addEventListener("pointerdown", (e) => {
      if (pop || e.button) return;
      e.preventDefault();
      from = point(e);
      stage.setPointerCapture(e.pointerId);
      hint.style.display = "none";
    });
    stage.addEventListener("pointermove", (e) => {
      if (from && !pop) place(toRegion(from, point(e), img));
    });
    stage.addEventListener("pointercancel", () => {
      if (!pop) reset();
    });
    stage.addEventListener("pointerup", (e) => {
      if (!from || pop) return;
      const r = toRegion(from, point(e), img);
      from = null;
      if (r.w * img.w < 12 || r.h * img.h < 12) return reset();
      place(r);
      open(r);
    });
    function open(r) {
      let turns = [];
      const log = h("div", { class: "log", role: "log" }), err = h("p", { class: "err", role: "alert" });
      const input = h("textarea", { maxlength: 2e3, "aria-label": "Seçtiğiniz bölge hakkında sorunuz", placeholder: "Seçtiğiniz bölgede ne gördünüz, neyi merak ediyorsunuz?" });
      const tips = h("div", { class: "row" }, TIPS.map((t) => h("button", { type: "button", onclick: () => go(t) }, t)));
      const ok = h("button", { type: "button", class: "primary", onclick: () => go(input.value) }, "Gemini'ye sor");
      const redo = h("button", { type: "button", onclick: () => !busy && reset() }, "Yeniden seç");
      const bubble = (m) => h("div", { class: `msg ${m.role}` }, m.text);
      async function go(text) {
        text = text.trim();
        if (!text || busy) return;
        busy = true;
        ok.disabled = redo.disabled = true;
        err.textContent = "";
        input.value = "";
        tips.remove();
        const next = [...turns, { role: "user", text }], live = bubble({ role: "model", text: "Gemini bölgeyi inceliyor…" });
        log.append(bubble(next.at(-1)), live);
        log.scrollTop = log.scrollHeight;
        fit();
        try {
          const answer = await ask(r, next, (t) => {
            live.textContent = t || "Gemini bölgeyi inceliyor…";
            log.scrollTop = log.scrollHeight;
            fit();
          });
          live.textContent = answer;
          turns = [...next, { role: "model", text: answer }];
        } catch (e) {
          live.previousSibling.remove();
          live.remove();
          err.textContent = e.message;
          input.value ||= text;
        }
        busy = false;
        ok.disabled = redo.disabled = false;
        fit();
        input.focus();
      }
      box = input;
      submit = () => go(input.value);
      pop = h(
        "div",
        { class: "pop", role: "dialog", "aria-label": "Seçilen bölgeyi Gemini'ye sor" },
        h("header", {}, h("b", {}, "Seçtiğiniz bölgeyi sorun"), h("button", { type: "button", onclick: close }, "Kapat")),
        log,
        tips,
        input,
        h("div", { class: "row" }, ok, redo),
        err
      );
      const fit = () => {
        if (!pop) return;
        const x1 = img.x + r.x * img.w, x2 = x1 + r.w * img.w, w = pop.offsetWidth, hh = pop.offsetHeight;
        const x = x2 + 12 + w <= innerWidth - 8 ? x2 + 12 : x1 - 12 - w >= 8 ? x1 - 12 - w : innerWidth - w - 8;
        pop.style.left = `${Math.max(8, x)}px`;
        pop.style.top = `${Math.max(8, Math.min(img.y + r.y * img.h, innerHeight - hh - 8))}px`;
      };
      pop.addEventListener("mousedown", (e) => {
        if (!e.target.closest("button, textarea, .log")) e.preventDefault();
      });
      stage.append(pop);
      fit();
      input.focus();
    }
    return close;
  }

  // src/panel.css
  var panel_default = ':host{all:initial}\n*{box-sizing:border-box}\n.box{position:fixed;right:16px;bottom:16px;z-index:2147483000;width:340px;max-width:calc(100vw - 32px);max-height:min(80vh,760px);display:flex;flex-direction:column;background:#fff;color:#1d2733;border:1px solid #c9d1da;border-radius:8px;box-shadow:0 6px 24px #0003;font:14px/1.45 system-ui,sans-serif}\nheader{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:#1f3a52;color:#fff;border-radius:7px 7px 0 0}\n.closed header{border-radius:7px}.closed .body{display:none}\n.body{overflow:auto;padding:0 14px 14px;overflow-wrap:anywhere}\nsection{padding:12px 0;border-bottom:1px solid #e3e8ed}\nh2{font-size:14px;margin:0 0 6px}h3{font-size:13px;margin:10px 0 4px}\np{margin:0 0 6px}ul{margin:0;padding-left:18px}\n.muted{color:#5a6875;font-size:12.5px}.verdict{font-size:17px;font-weight:600}.verdict.high,.error{color:#a3221b}\n.risk{padding:8px 0}.risk p{margin:2px 0 0;color:#45525f;font-size:13px}\n.tag{display:inline-block;min-width:52px;margin-right:6px;padding:1px 6px;border-radius:4px;font-size:11.5px;text-align:center;background:#e6ebf0;color:#33414e}\n.high .tag{background:#a3221b;color:#fff}.medium .tag{background:#f3d9a4;color:#4d3500}\nfooter{display:flex;flex-wrap:wrap;gap:8px;padding-top:12px}\nbutton{font:inherit;padding:6px 10px;border:1px solid #9aa7b4;border-radius:6px;background:#fff;color:#1d2733;cursor:pointer}\nbutton:hover{background:#eef2f6}button:focus-visible{outline:2px solid #2f7fc1;outline-offset:2px}button:disabled{opacity:.55;cursor:default}\n.primary{background:#1f5f92;border-color:#1f5f92;color:#fff}.primary:hover{background:#174b75}\n.toggle{background:transparent;color:#fff;border-color:#ffffff66;padding:2px 8px}.toggle:hover{background:#ffffff22}\n.ok .tag{background:#cfe9d5;color:#17492a}details{margin:6px 0}summary{cursor:pointer}\n.actions{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}\n.wide{width:560px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:7px 6px;border-bottom:1px solid #e3e8ed;text-align:left;vertical-align:top}td:not(:first-child){white-space:nowrap}td a{color:#1f5f92}.best{background:#dff2e4}.best div{font-size:11.5px;color:#17492a}\n\n.ph-top{padding:10px 12px;border-radius:8px;background:#e8eef4;color:#203a52;margin-bottom:10px}.ph-top.down{background:#dff2e4;color:#17492a}.ph-top.up{background:#fde6d8;color:#7a2e06}\n.ph-now{display:block;font-size:20px;font-weight:700}.ph-net{font-size:13px;font-weight:600}\n.ph-list{list-style:none;margin:0;padding:0 0 0 16px;border-left:2px solid #d3dce5}.ph-list li{position:relative;padding:0 0 12px}\n.ph-list li::before{content:"";position:absolute;left:-22px;top:5px;width:10px;height:10px;border-radius:50%;background:#5b7690;box-shadow:0 0 0 2px #fff}\n.ph-list .down::before{background:#1f8a4c}.ph-list .up::before{background:#d9601a}\n.ph-row{display:flex;justify-content:space-between;gap:8px}.ph-row span{font-size:12.5px;color:#56677a}\n.ph-bar{height:6px;margin:4px 0;border-radius:3px;background:#edf1f5}.ph-bar i{display:block;height:100%;border-radius:3px;background:#5b7690}\n.down .ph-bar i{background:#1f8a4c}.up .ph-bar i{background:#d9601a}\n.ph-move{font-size:12.5px;color:#56677a}.down>.ph-move{color:#17693a;font-weight:600}.up>.ph-move{color:#a5400c;font-weight:600}\n';

  // src/content.js
  function panel(kind = "") {
    const host = h("div", { id: "ilan-inceleme-panel" });
    const root = host.attachShadow({ mode: "closed" });
    const body = h("div", { class: "body" });
    const toggle = h("button", { class: "toggle", "aria-expanded": "true", onclick: () => {
      const open = box.classList.toggle("closed") === false;
      toggle.setAttribute("aria-expanded", open);
      toggle.textContent = open ? "Gizle" : "Göster";
    } }, "Gizle");
    const box = h(
      "aside",
      { class: `box ${kind}`, "aria-label": "Carfession" },
      h("header", {}, h("strong", {}, "Carfession"), toggle),
      body
    );
    root.append(h("style", {}, panel_default), box);
    document.documentElement.append(host);
    body.closestHost = host;
    return body;
  }
  var change = (a, b) => `%${Math.max(1, Math.round(Math.abs(b - a) / a * 100))} ${b < a ? "düştü" : "arttı"}`;
  var day = (t) => new Date(t).toLocaleDateString("tr-TR");
  function badge(cell, m, hist) {
    const note = (text, color, title) => cell.append(h("div", { style: `margin-top:3px;font:600 11px/1.3 system-ui,sans-serif;color:${color};white-space:normal`, title }, text));
    if (m && Math.abs(m.diff) >= 0.05) note(`Benzerlerinden %${Math.round(Math.abs(m.diff) * 100)} ${m.diff < 0 ? "ucuz" : "pahalı"}`, m.diff < -0.25 ? "#a3221b" : m.diff < 0 ? "#1b6b34" : "#8a4b00", `${m.count} benzer ilanın ortancası ${money(m.median)}. İlan fiyatlarıdır.`);
    if (hist.length > 1) {
      const [a, b] = hist.slice(-2);
      note(`Fiyat ${change(a.price, b.price)}`, b.price < a.price ? "#1b6b34" : "#8a4b00", `Önce ${money(a.price)}, ${day(b.at)} tarihinde ${money(b.price)}`);
    }
  }
  function render(body, car, res) {
    const { price, risks } = res;
    let saved = !!res.saved;
    const err = h("p", { class: "error", role: "alert" });
    const guard2 = (fn) => async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      err.textContent = "";
      try {
        await fn(b);
      } catch (x) {
        err.textContent = x.message;
      } finally {
        b.disabled = false;
      }
    };
    const fresh = () => {
      const p = readPhotos(document, car.id, location.href);
      if (p.length >= car.photos.length) car.photos = p;
      return car;
    };
    const saveBtn = h("button", { class: "primary", onclick: guard2(async (b) => {
      if (saved) await send("remove", { id: car.id });
      else await send("save", { car });
      saved = !saved;
      b.textContent = saved ? "Listeden çıkar" : "Karşılaştırmaya ekle";
    }) }, saved ? "Listeden çıkar" : "Karşılaştırmaya ekle");
    const aiBox = h("div", { "aria-live": "polite" });
    const aiBtn = h("button", { onclick: guard2(async (b) => {
      if (!res.hasKey && !(res.hasKey = await send("hasKey"))) return send("open", { page: "options" });
      const t0 = Date.now();
      let stage = "Gemini ilan metnini inceliyor";
      const line = h("p", { class: "muted" });
      const tick = () => {
        line.textContent = `${stage[0].toLocaleUpperCase("tr")}${stage.slice(1)}… ${Math.round((Date.now() - t0) / 1e3)} sn`;
      };
      const onText = (m) => {
        if (m.type !== "aiText" || m.id !== car.id) return;
        stage = [m.ai.teknik === void 0 && "motor ve şanzıman", m.ai.teknik && !m.ai.teknik.kontrol && "kronik sorunlar", m.ai.photoFound == null && "fotoğraflar"].filter(Boolean).join(", ") + " inceleniyor";
        tick();
        aiBox.replaceChildren(...renderAi(m.ai, car.parts).filter(Boolean), line);
      };
      chrome.runtime.onMessage.addListener(onText);
      const timer = setInterval(tick, 1e3);
      aiBox.setAttribute("aria-live", "off");
      tick();
      aiBox.replaceChildren(line);
      try {
        ai = await send("ai", { car: fresh() });
        aiBox.replaceChildren(...renderAi(ai, car.parts).filter(Boolean));
        b.textContent = "Yeniden yorumla";
      } catch (x) {
        aiBox.replaceChildren();
        throw x;
      } finally {
        clearInterval(timer);
        chrome.runtime.onMessage.removeListener(onText);
        aiBox.setAttribute("aria-live", "polite");
      }
    }) }, res.hasKey ? "Gemini ile yorumla" : "API anahtarı ekle");
    let ai = res.ai ?? null;
    const deepBtn = h("button", { onclick: guard2(() => res.hasKey ? send("detailOpen", { car: fresh(), ai }) : send("open", { page: "options" })) }, "Detaylı analiz");
    if (ai) aiBox.append(...renderAi(ai, car.parts).filter(Boolean));
    const good = findPositives(car), yearly = kmPerYear(car), hist = res.history ?? [];
    const n = (l) => risks.filter((r) => r.level === l).length;
    body.replaceChildren(
      h(
        "section",
        {},
        h("h2", {}, "Fiyat"),
        price.status === "ok" && h("p", { class: `verdict ${price.diff < -0.25 ? "high" : ""}` }, price.label),
        h("p", {}, priceText(price)),
        h("p", { class: "muted" }, priceBasis(price)),
        yearly != null && h("p", {}, `Kullanım: yılda ortalama ${fmt(yearly)} km`)
      ),
      h("section", {}, h("h2", {}, "Fiyat geçmişi"), renderHistory(hist)),
      h("section", {}, h("h2", {}, "Boya ve değişen"), partsFigure(car.parts), h("p", { class: "muted" }, "Satıcının ilandaki beyanıdır.")),
      h(
        "section",
        {},
        h("h2", {}, "Risk işaretleri"),
        h("p", { class: "muted" }, risks.length ? `${n("high")} yüksek, ${n("medium")} orta, ${n("low")} bilgi` : "Otomatik kurallara takılan bir şey yok. Bu, aracın sorunsuz olduğu anlamına gelmez."),
        renderRisks(risks),
        good.length > 0 && h("p", {}, h("b", {}, "Satıcının olumlu beyanları: "), good.join(", "), h("span", { class: "muted" }, " (doğrulanmamış)"))
      ),
      h(
        "section",
        {},
        h("h2", {}, "Yapay zekâ yorumu"),
        aiBox,
        h("div", { class: "actions" }, aiBtn, deepBtn),
        deepBtn && h("p", { class: "muted" }, "Detaylı analiz yeni pencerede açılır, Gemini yorumunu kendisi alır, bulguları fotoğrafların üzerinde işaretler ve daha uzun sürer.")
      ),
      h("footer", {}, saveBtn, h("button", { onclick: guard2(() => send("open", { page: "compare" })) }, "Listeyi aç"), err)
    );
  }
  function watchMega(car, res) {
    let top = null, now = null, closePick = null;
    const btn = h("button", { type: "button", class: "primary start", onclick: async () => {
      if (!now) return;
      if (!res.hasKey && !(res.hasKey = await send("hasKey"))) return send("open", { page: "options" });
      const { el, url } = now;
      const box = await place(el);
      const photos = readPhotos(document, car.id, location.href);
      const i = photos.findIndex((p) => p.includes(url));
      const target = { car: { ...car, photos }, urls: [url, ...photos[i] ?? []], n: i + 1 };
      const close = pickRegion(box, async (region, turns, onText) => {
        const rid = crypto.randomUUID();
        const on = (m) => {
          if (m.type === "regionText" && m.rid === rid) onText(m.text);
        };
        chrome.runtime.onMessage.addListener(on);
        try {
          return await send("region", { ...target, box: region, turns, rid });
        } finally {
          chrome.runtime.onMessage.removeListener(on);
        }
      });
      closePick = { el, url, close };
    } }, "Bölge seç ve Gemini'ye sor");
    const bg = (el) => (getComputedStyle(el).backgroundImage.match(/url\(["']?([^"')]+)/) ?? [])[1];
    const source = (el) => [el.currentSrc, el.src, ...["data-source", "data-src"].map((k) => el.getAttribute(k)), bg(el)].filter(Boolean).map((u) => {
      try {
        return new URL(u, location.href).href;
      } catch {
        return "";
      }
    }).find(isPhotoUrl);
    async function place(el) {
      const r = el.getBoundingClientRect();
      if (el.tagName === "IMG") return drawnBox(r, el.naturalWidth, el.naturalHeight, getComputedStyle(el).objectFit);
      const i = new Image();
      i.src = bg(el);
      await i.decode().catch(() => {
      });
      const size = getComputedStyle(el).backgroundSize;
      return drawnBox(r, i.naturalWidth, i.naturalHeight, ["contain", "cover"].includes(size) ? size : "fill");
    }
    function current() {
      let best = null;
      for (const box of document.querySelectorAll(".mega-photo-img")) for (const el of [box, ...box.querySelectorAll("img")]) {
        const r = el.getBoundingClientRect();
        if (r.width < 200 || r.height < 150 || r.right < 40 || r.bottom < 40 || r.left > innerWidth - 40 || r.top > innerHeight - 40) continue;
        if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        const url = source(el);
        if (!url) continue;
        const d = Math.hypot(r.left + r.width / 2 - innerWidth / 2, r.top + r.height / 2 - innerHeight / 2);
        if (!best || d < best.d) best = { el, url, d, r };
      }
      return best;
    }
    setInterval(() => {
      if (document.hidden) return;
      now = current();
      if (closePick && (!closePick.el.isConnected || now?.url !== closePick.url)) {
        closePick.close();
        closePick = null;
      }
      if (!now) {
        top?.close();
        top = null;
        return;
      }
      top ??= layer(btn);
      btn.style.left = `${Math.max(12, now.r.left + 12)}px`;
      btn.style.top = `${Math.max(12, now.r.top + 12)}px`;
    }, 400);
  }
  function renderFavorites(body, { name, items }) {
    const best = (get) => {
      const v = items.filter((s2) => !s2.car.passive).map(get).filter((x) => x != null);
      return v.length > 1 && new Set(v).size > 1 ? Math.min(...v) : null;
    };
    const cols = [
      ["Fiyat", (s2) => money(s2.car.price, s2.car.currency ?? "TL"), (s2) => s2.car.currency === "TL" ? s2.car.price : null, "en düşük"],
      ["Yıl", (s2) => s2.car.year ? `${s2.car.year}${s2.car.yearGuess ? " (başlıktan)" : ""}` : "–", (s2) => s2.car.year && !s2.car.yearGuess ? -s2.car.year : null, "en yeni"],
      ["Km", (s2) => fmt(s2.car.km), (s2) => s2.car.km, "en düşük"]
    ].map((c) => [...c, best(c[2])]);
    const sorted = [...items].sort((a, b) => (a.car.price ?? Infinity) - (b.car.price ?? Infinity));
    const missing = items.filter((s2) => s2.basic).length;
    body.replaceChildren(
      h(
        "section",
        {},
        h("h2", {}, `${name}: ${items.length} araç`),
        h(
          "table",
          {},
          h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Araç"), cols.map(([t]) => h("th", { scope: "col" }, t)))),
          h("tbody", {}, sorted.map((s2) => {
            const hi = s2.risks.filter((r) => r.level === "high").length;
            return h(
              "tr",
              {},
              h(
                "td",
                {},
                h("a", { href: s2.car.url }, s2.car.title),
                s2.car.make && h("div", {}, [s2.car.make, s2.car.series, s2.car.model].filter(Boolean).join(" ")),
                s2.car.passive && h("div", { class: "error" }, s2.car.passive),
                h("div", { class: "muted" }, s2.basic ? "Ayrıntı için ilanı açın" : [s2.price.status === "ok" && s2.price.label, hi ? `${hi} yüksek risk işareti` : "Yüksek risk işareti yok"].filter(Boolean).join(", "))
              ),
              cols.map(([, show, get, text, b]) => {
                const top = b != null && !s2.car.passive && get(s2) === b;
                return h("td", { class: top ? "best" : "" }, show(s2), top && h("div", {}, text));
              })
            );
          }))
        )
      ),
      h(
        "footer",
        {},
        h("button", { class: "primary", onclick: () => send("open", { page: "favorites" }).catch(() => {
        }) }, "Yan yana karşılaştır"),
        h("p", { class: "muted" }, "Yalnızca bu sayfada görünen araçlar karşılaştırılır.", missing > 0 && ` ${missing} aracın boya, risk ve motor bilgisi, ilanını bir kez açtığınızda dolar. Favori sayfasında yıl ve km yazmaz; “başlıktan” yazan yıl satıcının başlığından alınmıştır.`)
      )
    );
  }
  function watchFavorites() {
    let body = null, last = "", timer = 0;
    const check = async () => {
      if (!isFavoritesUrl(location.href)) {
        if (body) body.closestHost.style.display = "none";
        last = "";
        return;
      }
      const items = parseFavorites(document, location.href);
      const sign = JSON.stringify(items);
      if (!items.length || sign === last) return;
      last = sign;
      body ??= panel("wide");
      body.closestHost.style.display = "";
      const name = (document.querySelector("h1")?.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60) || "Favori listesi";
      try {
        renderFavorites(body, await send("favorites", { name, items }));
      } catch (e) {
        body.replaceChildren(h("p", { class: "error" }, e.message));
      }
    };
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(check, 400);
    };
    new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
    addEventListener("popstate", later);
    check();
    setTimeout(() => {
      if (body || !isFavoritesUrl(location.href)) return;
      body = panel("wide");
      body.append(
        h("p", {}, "Bu favori listesinde araç ilanı bulunamadı ya da sayfa okunamadı."),
        h("button", { onclick: async (e) => {
          const b = e.currentTarget;
          try {
            await navigator.clipboard.writeText(pageOutline(document, location.href));
            b.textContent = "Kopyalandı";
          } catch {
            b.textContent = "Kopyalanamadı";
          }
        } }, "Sayfa yapısını kopyala"),
        h("p", { class: "muted" }, "Hiçbir yere gönderilmez, yalnızca panoya kopyalanır. Yazılar ve sayılar gizlenir; etiket ve sınıf adları kalır.")
      );
    }, 1e4);
  }
  async function main() {
    if (location.hostname !== "www.sahibinden.com" && location.hostname !== "localhost" || isFavoritesUrl(location.href)) return watchFavorites();
    if (isDetailUrl(location.href)) {
      const car = parseDetail(document, location.href);
      if (!car) {
        if (/\/ilan\/vasita/.test(location.pathname))
          panel().append(h("p", {}, "Bu ilan okunamadı. Araç yalnızca otomobil ilanlarını tanır; sayfa tasarımı değişmiş de olabilir."));
        return;
      }
      const body = panel();
      try {
        const res = await send("detail", { car });
        render(body, car, res);
        watchMega(car, res);
      } catch (e) {
        body.replaceChildren(h("p", { class: "error" }, e.message));
      }
    } else {
      const cells = /* @__PURE__ */ new Map();
      const rows = parseSearch(document, location.href, (id, el) => el && cells.set(id, el));
      if (!rows.length) return;
      const { market, history } = await send("search", { rows });
      for (const [id, el] of cells) badge(el, market[id], history[id]);
    }
  }
  main().catch((e) => console.warn("[Carfession]", e));
})();
