import { findPositives, kmPerYear } from "./analysis.js";
import { isDetailUrl, isFavoritesUrl, parseDetail, parseFavorites, pageOutline, parseSearch, readPhotos } from "./parser.js";
import { h, money, priceBasis, priceText, send } from "./ui.js";
import { fmt } from "./text.js";
import { partsFigure } from "./figure.js";
import { renderAi, renderHistory, renderRisks } from "./render.js";
import { isPhotoUrl } from "./ai.js";
import { drawnBox } from "./box.js";
import { layer, pickRegion } from "./region.js";
import css from "./panel.css";

function panel(kind = "") {
  const host = h("div", { id: "ilan-inceleme-panel" });
  const root = host.attachShadow({ mode: "closed" });
  const body = h("div", { class: "body" });
  const toggle = h("button", { class: "toggle", "aria-expanded": "true", onclick: () => {
    const open = box.classList.toggle("closed") === false;
    toggle.setAttribute("aria-expanded", open); toggle.textContent = open ? "Gizle" : "Göster";
  } }, "Gizle");
  const box = h("aside", { class: `box ${kind}`, "aria-label": "Carfession" },
    h("header", {}, h("strong", {}, "Carfession"), toggle), body);
  root.append(h("style", {}, css), box);
  document.documentElement.append(host);
  body.closestHost = host;
  return body;
}

const change = (a, b) => `%${Math.max(1, Math.round(Math.abs(b - a) / a * 100))} ${b < a ? "düştü" : "arttı"}`;
const day = (t) => new Date(t).toLocaleDateString("tr-TR");

// Arama sonuçlarında fiyatın altına kısa not: benzerlerine göre fark ve önceki fiyat.
function badge(cell, m, hist) {
  const note = (text, color, title) => cell.append(h("div", { style: `margin-top:3px;font:600 11px/1.3 system-ui,sans-serif;color:${color};white-space:normal`, title }, text));
  if (m && Math.abs(m.diff) >= 0.05) note(`Benzerlerinden %${Math.round(Math.abs(m.diff) * 100)} ${m.diff < 0 ? "ucuz" : "pahalı"}`, m.diff < -0.25 ? "#a3221b" : m.diff < 0 ? "#1b6b34" : "#8a4b00", `${m.count} benzer ilanın ortancası ${money(m.median)}. İlan fiyatlarıdır.`);
  if (hist.length > 1) { const [a, b] = hist.slice(-2); note(`Fiyat ${change(a.price, b.price)}`, b.price < a.price ? "#1b6b34" : "#8a4b00", `Önce ${money(a.price)}, ${day(b.at)} tarihinde ${money(b.price)}`); }
}

function render(body, car, res) {
  const { price, risks } = res;
  let saved = !!res.saved;
  const err = h("p", { class: "error", role: "alert" });
  const guard = (fn) => async (e) => {
    const b = e.currentTarget; b.disabled = true; err.textContent = "";
    try { await fn(b); } catch (x) { err.textContent = x.message; } finally { b.disabled = false; }
  };
  // Büyük fotoğraflar sonradan yüklenebilir; istekten hemen önce yeniden okunur.
  const fresh = () => { const p = readPhotos(document, car.id, location.href); if (p.length >= car.photos.length) car.photos = p; return car; };
  const saveBtn = h("button", { class: "primary", onclick: guard(async (b) => {
    if (saved) await send("remove", { id: car.id }); else await send("save", { car });
    saved = !saved; b.textContent = saved ? "Listeden çıkar" : "Karşılaştırmaya ekle";
  }) }, saved ? "Listeden çıkar" : "Karşılaştırmaya ekle");

  const aiBox = h("div", { "aria-live": "polite" });
  const aiBtn = h("button", { onclick: guard(async (b) => {
    if (!res.hasKey && !(res.hasKey = await send("hasKey"))) return send("open", { page: "options" });
    const t0 = Date.now();
    let stage = "Gemini ilan metnini inceliyor";
    const line = h("p", { class: "muted" });
    const tick = () => { line.textContent = `${stage[0].toLocaleUpperCase("tr")}${stage.slice(1)}… ${Math.round((Date.now() - t0) / 1000)} sn`; };
    const onText = (m) => { if (m.type !== "aiText" || m.id !== car.id) return;
      stage = [m.ai.teknik === undefined && "motor ve şanzıman", m.ai.teknik && !m.ai.teknik.kontrol && "kronik sorunlar", m.ai.photoFound == null && "fotoğraflar"].filter(Boolean).join(", ") + " inceleniyor"; tick();
      aiBox.replaceChildren(...renderAi(m.ai, car.parts).filter(Boolean), line); };
    chrome.runtime.onMessage.addListener(onText);
    const timer = setInterval(tick, 1000);
    // Saniye sayacı ekran okuyucuda sürekli okunmasın.
    aiBox.setAttribute("aria-live", "off"); tick(); aiBox.replaceChildren(line);
    try { ai = await send("ai", { car: fresh() }); aiBox.replaceChildren(...renderAi(ai, car.parts).filter(Boolean)); b.textContent = "Yeniden yorumla"; }
    catch (x) { aiBox.replaceChildren(); throw x; }
    finally { clearInterval(timer); chrome.runtime.onMessage.removeListener(onText); aiBox.setAttribute("aria-live", "polite"); }
  }) }, res.hasKey ? "Gemini ile yorumla" : "API anahtarı ekle");
  let ai = res.ai ?? null;
  const deepBtn = h("button", { onclick: guard(() => (res.hasKey ? send("detailOpen", { car: fresh(), ai }) : send("open", { page: "options" }))) }, "Detaylı analiz");
  if (ai) aiBox.append(...renderAi(ai, car.parts).filter(Boolean));

  const good = findPositives(car), yearly = kmPerYear(car), hist = res.history ?? [];
  const n = (l) => risks.filter((r) => r.level === l).length;
  body.replaceChildren(
    h("section", {}, h("h2", {}, "Fiyat"),
      price.status === "ok" && h("p", { class: `verdict ${price.diff < -0.25 ? "high" : ""}` }, price.label),
      h("p", {}, priceText(price)), h("p", { class: "muted" }, priceBasis(price)),
      yearly != null && h("p", {}, `Kullanım: yılda ortalama ${fmt(yearly)} km`)),
    h("section", {}, h("h2", {}, "Fiyat geçmişi"), renderHistory(hist)),
    h("section", {}, h("h2", {}, "Boya ve değişen"), partsFigure(car.parts), h("p", { class: "muted" }, "Satıcının ilandaki beyanıdır.")),
    h("section", {}, h("h2", {}, "Risk işaretleri"),
      h("p", { class: "muted" }, risks.length ? `${n("high")} yüksek, ${n("medium")} orta, ${n("low")} bilgi` : "Otomatik kurallara takılan bir şey yok. Bu, aracın sorunsuz olduğu anlamına gelmez."),
      renderRisks(risks),
      good.length > 0 && h("p", {}, h("b", {}, "Satıcının olumlu beyanları: "), good.join(", "), h("span", { class: "muted" }, " (doğrulanmamış)"))),
    h("section", {}, h("h2", {}, "Yapay zekâ yorumu"), aiBox, h("div", { class: "actions" }, aiBtn, deepBtn),
      deepBtn && h("p", { class: "muted" }, "Detaylı analiz yeni pencerede açılır, Gemini yorumunu kendisi alır, bulguları fotoğrafların üzerinde işaretler ve daha uzun sürer.")),
    h("footer", {}, saveBtn, h("button", { onclick: guard(() => send("open", { page: "compare" })) }, "Listeyi aç"), err),
  );
}

// Sahibinden'in büyük fotoğraf görünümü açıkken fotoğrafın üstünde "Bölge seç ve sor" düğmesi.
function watchMega(car, res) {
  let top = null, now = null, closePick = null;
  const btn = h("button", { type: "button", class: "primary start", onclick: async () => {
    if (!now) return;
    if (!res.hasKey && !(res.hasKey = await send("hasKey"))) return send("open", { page: "options" });
    const { el, url } = now;
    const box = await place(el);
    const photos = readPhotos(document, car.id, location.href);
    const i = photos.findIndex((p) => p.includes(url));
    const target = { car: { ...car, photos }, urls: [url, ...(photos[i] ?? [])], n: i + 1 };
    const close = pickRegion(box, async (region, turns, onText) => {
      const rid = crypto.randomUUID();
      const on = (m) => { if (m.type === "regionText" && m.rid === rid) onText(m.text); };
      chrome.runtime.onMessage.addListener(on);
      try { return await send("region", { ...target, box: region, turns, rid }); } finally { chrome.runtime.onMessage.removeListener(on); }
    });
    closePick = { el, url, close };
  } }, "Bölge seç ve Gemini'ye sor");
  const bg = (el) => (getComputedStyle(el).backgroundImage.match(/url\(["']?([^"')]+)/) ?? [])[1];
  const source = (el) => [el.currentSrc, el.src, ...["data-source", "data-src"].map((k) => el.getAttribute(k)), bg(el)].filter(Boolean)
    .map((u) => { try { return new URL(u, location.href).href; } catch { return ""; } }).find(isPhotoUrl);
  async function place(el) {
    const r = el.getBoundingClientRect();
    if (el.tagName === "IMG") return drawnBox(r, el.naturalWidth, el.naturalHeight, getComputedStyle(el).objectFit);
    const i = new Image(); i.src = bg(el); await i.decode().catch(() => {});
    const size = getComputedStyle(el).backgroundSize;
    return drawnBox(r, i.naturalWidth, i.naturalHeight, ["contain", "cover"].includes(size) ? size : "fill");
  }
  // Görünen büyük fotoğraflardan ekranın ortasına en yakın olanı.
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
    if (closePick && (!closePick.el.isConnected || now?.url !== closePick.url)) { closePick.close(); closePick = null; }
    if (!now) { top?.close(); top = null; return; }
    top ??= layer(btn);
    btn.style.left = `${Math.max(12, now.r.left + 12)}px`; btn.style.top = `${Math.max(12, now.r.top + 12)}px`;
  }, 400);
}

function renderFavorites(body, { name, items }) {
  const best = (get) => {
    const v = items.filter((s) => !s.car.passive).map(get).filter((x) => x != null);
    return v.length > 1 && new Set(v).size > 1 ? Math.min(...v) : null;
  };
  const cols = [
    ["Fiyat", (s) => money(s.car.price, s.car.currency ?? "TL"), (s) => (s.car.currency === "TL" ? s.car.price : null), "en düşük"],
    ["Yıl", (s) => (s.car.year ? `${s.car.year}${s.car.yearGuess ? " (başlıktan)" : ""}` : "–"), (s) => (s.car.year && !s.car.yearGuess ? -s.car.year : null), "en yeni"],
    ["Km", (s) => fmt(s.car.km), (s) => s.car.km, "en düşük"],
  ].map((c) => [...c, best(c[2])]);
  const sorted = [...items].sort((a, b) => (a.car.price ?? Infinity) - (b.car.price ?? Infinity));
  const missing = items.filter((s) => s.basic).length;
  body.replaceChildren(h("section", {}, h("h2", {}, `${name}: ${items.length} araç`),
    h("table", {}, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Araç"), cols.map(([t]) => h("th", { scope: "col" }, t)))),
      h("tbody", {}, sorted.map((s) => {
        const hi = s.risks.filter((r) => r.level === "high").length;
        return h("tr", {}, h("td", {}, h("a", { href: s.car.url }, s.car.title),
          s.car.make && h("div", {}, [s.car.make, s.car.series, s.car.model].filter(Boolean).join(" ")),
          s.car.passive && h("div", { class: "error" }, s.car.passive),
          h("div", { class: "muted" }, s.basic ? "Ayrıntı için ilanı açın" : [s.price.status === "ok" && s.price.label, hi ? `${hi} yüksek risk işareti` : "Yüksek risk işareti yok"].filter(Boolean).join(", "))),
        cols.map(([, show, get, text, b]) => { const top = b != null && !s.car.passive && get(s) === b; return h("td", { class: top ? "best" : "" }, show(s), top && h("div", {}, text)); }));
      })))),
    h("footer", {}, h("button", { class: "primary", onclick: () => send("open", { page: "favorites" }).catch(() => {}) }, "Yan yana karşılaştır"),
      h("p", { class: "muted" }, "Yalnızca bu sayfada görünen araçlar karşılaştırılır.", missing > 0 && ` ${missing} aracın boya, risk ve motor bilgisi, ilanını bir kez açtığınızda dolar. Favori sayfasında yıl ve km yazmaz; “başlıktan” yazan yıl satıcının başlığından alınmıştır.`)));
}

// Liste sonradan yüklenebilir ya da sayfa yenilenmeden değişebilir; sayfa izlenir.
function watchFavorites() {
  let body = null, last = "", timer = 0;
  const check = async () => {
    if (!isFavoritesUrl(location.href)) { if (body) body.closestHost.style.display = "none"; last = ""; return; }
    const items = parseFavorites(document, location.href);
    const sign = JSON.stringify(items);
    if (!items.length || sign === last) return;
    last = sign;
    body ??= panel("wide"); body.closestHost.style.display = "";
    const name = (document.querySelector("h1")?.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60) || "Favori listesi";
    try { renderFavorites(body, await send("favorites", { name, items })); }
    catch (e) { body.replaceChildren(h("p", { class: "error" }, e.message)); }
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(check, 400); };
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  addEventListener("popstate", later); check();
  setTimeout(() => {
    if (body || !isFavoritesUrl(location.href)) return;
    body = panel("wide");
    body.append(h("p", {}, "Bu favori listesinde araç ilanı bulunamadı ya da sayfa okunamadı."),
      h("button", { onclick: async (e) => {
        const b = e.currentTarget;
        try { await navigator.clipboard.writeText(pageOutline(document, location.href)); b.textContent = "Kopyalandı"; } catch { b.textContent = "Kopyalanamadı"; }
      } }, "Sayfa yapısını kopyala"),
      h("p", { class: "muted" }, "Hiçbir yere gönderilmez, yalnızca panoya kopyalanır. Yazılar ve sayılar gizlenir; etiket ve sınıf adları kalır."));
  }, 10000);
}

async function main() {
  if (location.hostname !== "www.sahibinden.com" && location.hostname !== "localhost" || isFavoritesUrl(location.href)) return watchFavorites();
  if (isDetailUrl(location.href)) {
    const car = parseDetail(document, location.href);
    if (!car) {
      // Araç kategorisindeyse sessiz kalmak yerine okunamadığını söyle.
      if (/\/ilan\/vasita/.test(location.pathname))
        panel().append(h("p", {}, "Bu ilan okunamadı. Araç yalnızca otomobil ilanlarını tanır; sayfa tasarımı değişmiş de olabilir."));
      return;
    }
    const body = panel();
    try { const res = await send("detail", { car }); render(body, car, res); watchMega(car, res); }
    catch (e) { body.replaceChildren(h("p", { class: "error" }, e.message)); }
  } else {
    const cells = new Map();
    const rows = parseSearch(document, location.href, (id, el) => el && cells.set(id, el));
    if (!rows.length) return;
    const { market, history } = await send("search", { rows });
    for (const [id, el] of cells) badge(el, market[id], history[id]);
  }
}
main().catch((e) => console.warn("[Carfession]", e));
