(() => {
  // src/text.js
  function fold(s2) {
    return String(s2 ?? "").toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c").replace(/â/g, "a").replace(/î/g, "i").replace(/û/g, "u");
  }
  var clean = (s2) => String(s2 ?? "").replace(/\s+/g, " ").trim();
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
  var kmPerYear = (car, now = /* @__PURE__ */ new Date()) => car.km == null || !car.year ? null : Math.round(car.km / Math.max(1, now.getFullYear() - car.year));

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
  var SOURCE = { ilan: "ilanda yazıyor", olasi: "olası", bilinmiyor: "" };
  var unitText = (u) => [u.tip, u.kod && `Kod: ${u.kod} (${SOURCE[u.dayanak]})`].filter(Boolean).join(". ") || "Belirlenemedi";
  var money = (n, c = "TL") => n == null ? "–" : `${fmt(n)} ${c}`;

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

  // src/compare.js
  var isFav = new URLSearchParams(location.search).get("liste") === "favori";
  document.querySelector(isFav ? "#nav-fav" : "#nav-saved").classList.add("active");
  var main = document.querySelector("main");
  var date = (t) => new Date(t).toLocaleDateString("tr-TR");
  var muted = (t) => h("span", { class: "text-body-secondary" }, t);
  var badge = (t, tone) => h("span", { class: `badge text-bg-${tone}` }, t);
  var count = (s2, l) => s2.risks.filter((r) => r.level === l).length;
  var bullets = (items) => h("ul", { class: "mb-0 mt-1 ps-3 small" }, items.map((x) => h("li", {}, x)));
  function group(title, n) {
    return h("tr", { class: "group" }, h("th", { colspan: n + 1, scope: "rowgroup" }, h("span", {}, title)));
  }
  function row(name, items, get, better, bestText = "En iyi") {
    const vals = better ? items.filter((s2) => !s2.car.passive).map(better).filter((v) => v != null) : [];
    const best = vals.length > 1 && new Set(vals).size > 1 ? Math.min(...vals) : null;
    return h("tr", {}, h("th", { scope: "row" }, name), items.map((s2) => {
      const top = best != null && !s2.car.passive && better(s2) === best;
      return h("td", { class: top ? "bg-success-subtle" : "" }, get(s2), top && h("span", { class: "badge text-bg-success ms-2" }, bestText));
    }));
  }
  var ilanUrl = (s2) => /^https:\/\/www\.sahibinden\.com\//.test(s2.car.url) ? s2.car.url : null;
  var full = (fn) => (s2) => s2.basic ? muted("İlanı bir kez açınca dolar") : fn(s2);
  function head(s2) {
    const url = ilanUrl(s2);
    return h(
      "th",
      { scope: "col" },
      h("a", { class: "d-block fw-semibold link-dark link-underline-opacity-25", href: url, target: "_blank", rel: "noreferrer" }, s2.car.title || s2.car.id),
      s2.car.passive && badge(s2.car.passive, "secondary"),
      h("div", { class: "fs-4 fw-semibold mt-1" }, money(s2.car.price, s2.car.currency ?? "TL")),
      h("div", { class: "small fw-normal text-body-secondary" }, !s2.car.make ? "" : `${s2.car.make} ${s2.car.series} ${s2.car.model}`)
    );
  }
  function priceCell(s2) {
    if (s2.price.status !== "ok") return muted("Yeterli benzer ilan yok");
    const d = Math.round(s2.price.diff * 100);
    const tone = s2.price.diff < -0.25 ? "danger" : s2.price.diff < -0.07 ? "success" : s2.price.diff <= 0.07 ? "secondary" : "warning";
    return [badge(s2.price.label, tone), h(
      "div",
      { class: "small text-body-secondary mt-1" },
      `Ortanca ${money(s2.price.median)}, ${d === 0 ? "aynı düzeyde" : `%${Math.abs(d)} ${d < 0 ? "düşük" : "yüksek"}`}`
    )];
  }
  function historyCell(s2) {
    return s2.history.map((x, i) => {
      const diff = i ? x.price - s2.history[i - 1].price : 0;
      return h(
        "div",
        { class: "small" },
        `${date(x.at)}: ${money(x.price, s2.car.currency)} `,
        diff !== 0 && h("span", { class: diff < 0 ? "text-success" : "text-danger" }, `(${diff < 0 ? "−" : "+"}${fmt(Math.abs(diff))})`)
      );
    });
  }
  var partsCell = (s2) => s2.car.parts ? partsFigure(s2.car.parts) : muted("Bilgi yok");
  function riskCell(s2) {
    const hi = count(s2, "high"), mid = count(s2, "medium");
    return [
      h(
        "div",
        { class: "d-flex flex-wrap gap-1" },
        hi > 0 && badge(`${hi} yüksek`, "danger"),
        mid > 0 && badge(`${mid} orta`, "warning"),
        hi + mid === 0 && muted("Yüksek ya da orta risk işareti yok")
      ),
      hi > 0 && bullets(s2.risks.filter((r) => r.level === "high").map((r) => r.title))
    ];
  }
  function photoCell(s2) {
    const k = s2.ai?.kontrol ?? [];
    if (!k.length) return muted("İncelenmedi");
    const by = (d) => k.filter((x) => x.durum === d);
    const bad = [...by("sorunlu"), ...by("supheli")];
    return [
      h(
        "div",
        { class: "d-flex flex-wrap gap-1" },
        by("sorunlu").length > 0 && badge(`${by("sorunlu").length} sorunlu`, "danger"),
        by("supheli").length > 0 && badge(`${by("supheli").length} şüpheli`, "warning"),
        by("uygun").length > 0 && badge(`${by("uygun").length} uygun`, "success"),
        by("gorunmuyor").length > 0 && badge(`${by("gorunmuyor").length} görünmüyor`, "secondary")
      ),
      bad.length > 0 && bullets(bad.map((x) => x.parca))
    ];
  }
  function noteCell(s2) {
    const t = h("textarea", {
      class: "form-control form-control-sm",
      rows: 3,
      placeholder: "Örn. satıcıyla konuşuldu",
      "aria-label": `Not: ${s2.car.title}`,
      onchange: () => send("note", { id: s2.car.id, note: t.value }).catch(fail)
    });
    t.value = s2.note;
    return t;
  }
  async function draw() {
    const fav = isFav ? await send("favoritesGet") : null;
    const items = isFav ? fav?.items ?? [] : (await send("list")).sort((a, b) => a.savedAt - b.savedAt);
    document.querySelector("#list-name").textContent = isFav ? fav?.name ?? "Favori listesi" : "Kaydettiklerim";
    document.querySelector("#count").textContent = items.length ? `(${items.length} ilan)` : "";
    if (!items.length) return main.replaceChildren(h("div", { class: "card mx-auto mt-4", style: "max-width:32rem" }, h(
      "div",
      { class: "card-body" },
      h("h2", { class: "h6" }, "Listeniz boş"),
      h("p", { class: "mb-0" }, isFav ? "Sahibinden'de bir favori listenizi açın; araçlar buraya kendiliğinden gelir." : "Bir otomobil ilanı açıp paneldeki “Karşılaştırmaya ekle” düğmesine basın.")
    )));
    const n = items.length;
    main.replaceChildren(
      h(
        "div",
        { class: "compare-wrap border rounded bg-white", tabindex: 0, role: "region", "aria-label": "Karşılaştırma tablosu" },
        h(
          "table",
          { class: "compare table align-top mb-0" },
          h("thead", {}, h("tr", {}, h("td", { class: "corner" }), items.map(head))),
          h(
            "tbody",
            {},
            group("Fiyat", n),
            row("İlan fiyatı", items, (s2) => money(s2.car.price, s2.car.currency ?? "TL"), (s2) => s2.car.currency === "TL" ? s2.car.price : null, "En düşük"),
            row("Benzerlerine göre", items, full(priceCell)),
            row("Fiyat geçmişi", items, historyCell),
            group("Araç", n),
            row("Yıl", items, (s2) => s2.car.year ? `${s2.car.year}${s2.car.yearGuess ? " (başlıktan)" : ""}` : "–", (s2) => s2.car.year && !s2.car.yearGuess ? -s2.car.year : null, "En yeni"),
            row("Kilometre", items, (s2) => s2.car.km == null ? "–" : `${fmt(s2.car.km)} km`, (s2) => s2.car.km, "En düşük"),
            row("Yıllık kullanım", items, (s2) => kmPerYear(s2.car) == null ? "–" : `${fmt(kmPerYear(s2.car))} km`),
            row("Yakıt / vites", items, (s2) => [s2.car.fuel, s2.car.gear].filter(Boolean).join(" / ") || "–"),
            row("Motor", items, (s2) => s2.ai?.teknik ? unitText(s2.ai.teknik.motor) : muted("İncelenmedi")),
            row("Şanzıman", items, (s2) => s2.ai?.teknik ? unitText(s2.ai.teknik.sanziman) : muted("İncelenmedi")),
            row("Kronik sorunlar", items, (s2) => s2.ai?.teknik?.arizalar.length ? bullets(s2.ai.teknik.arizalar.map((a) => a.ariza + ({ var: " (bu araçta izi var)", supheli: " (bu araçta olabilir)" }[a.sonuc?.durum] ?? ""))) : muted("–")),
            row("Kimden", items, (s2) => s2.car.from || "–"),
            row("Konum", items, (s2) => s2.car.location || "–"),
            group("Durum", n),
            row("Ağır hasar", items, full((s2) => /^evet/i.test(s2.car.heavyDamage) ? badge("Evet", "danger") : s2.car.heavyDamage || muted("Belirtilmemiş"))),
            row("Tramer (satıcının beyanı)", items, full((s2) => {
              const t = tramerInfo(s2.car.description, s2.car.price);
              return t?.total ? money(t.total) : t ? "Yok deniyor" : muted("Belirtilmemiş");
            })),
            row("Boya / değişen", items, full(partsCell)),
            row("Kaçınılacak boya / değişen", items, (s2) => {
              const list = s2.ai?.teknik?.kacinilacak;
              if (!list?.length) return muted(list ? "Modele özgü bilgi yok" : "İncelenmedi");
              const hit = list.flatMap((a) => avoidHits(a, s2.car.parts));
              return [hit.length > 0 && h("div", {}, badge("İlanda var", "danger"), ` ${[...new Set(hit)].join(", ")}`), bullets(list.map((a) => `${a.parca}: ${a.neden}`))];
            }),
            row("Risk işaretleri", items, full(riskCell)),
            row("Fotoğraf kontrolü", items, photoCell),
            group("Değerlendirme", n),
            row("Gemini'nin görüşü", items, (s2) => {
              const v = { uygun: ["İncelemeye değer", "success"], dikkatli: ["Dikkatli ilerleyin", "warning"], uzak_dur: ["Uzak durun", "danger"] }[s2.ai?.karar?.sonuc];
              return v ? badge(...v) : muted("Yorum alınmadı");
            }),
            row("Gemini özeti", items, (s2) => s2.ai?.ozet ? h("div", { class: "small" }, s2.ai.ozet) : muted("Yorum alınmadı")),
            !isFav && row("Notunuz", items, noteCell),
            row("İşlem", items, (s2) => isFav ? h("a", { class: "btn btn-outline-primary btn-sm", href: ilanUrl(s2), target: "_blank", rel: "noreferrer" }, "İlanı aç") : h("button", {
              class: "btn btn-outline-danger btn-sm",
              "aria-label": `Listeden çıkar: ${s2.car.title}`,
              onclick: () => send("remove", { id: s2.car.id }).then(draw).catch(fail)
            }, "Listeden çıkar"))
          )
        )
      ),
      h("p", { class: "small text-body-secondary mt-2 mb-0" }, isFav ? "İlanları açtıktan sonra bu sayfayı yenileyin. Risk ve fotoğraf kontrolleri ekspertizin yerini tutmaz." : "Fiyat geçmişi, ilanı yeniden açtığınızda güncellenir. Risk ve fotoğraf kontrolleri ekspertizin yerini tutmaz.")
    );
  }
  var fail = (e) => main.prepend(h("div", { role: "alert", class: "alert alert-danger" }, e.message));
  document.querySelector("#options").addEventListener("click", () => send("open", { page: "options" }).catch(fail));
  draw().catch(fail);
})();
