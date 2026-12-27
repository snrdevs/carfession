import { fmt } from "./text.js";

export async function send(type, data = {}) {
  const r = await chrome.runtime.sendMessage({ type, ...data });
  if (!r?.ok) throw new Error(r?.error || "Eklentiyle bağlantı kesildi, sayfayı yenileyin.");
  return r.data;
}

// Metin her zaman düğüm olarak eklenir; ilandan gelen HTML çalıştırılmaz.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (v !== false && v != null) el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat(2).filter((x) => x != null && x !== false));
  return el;
}

export const CHECK = { sorunlu: ["Sorunlu", "high"], supheli: ["Şüpheli", "medium"], uygun: ["Uygun", "ok"], gorunmuyor: ["Görünmüyor", "low"] };
export const SOURCE = { ilan: "ilanda yazıyor", olasi: "olası", bilinmiyor: "" };
export const unitText = (u) => [u.tip, u.kod && `Kod: ${u.kod} (${SOURCE[u.dayanak]})`].filter(Boolean).join(". ") || "Belirlenemedi";
export const LEVEL = { high: "Yüksek", medium: "Orta", low: "Bilgi" };
export const money = (n, c = "TL") => (n == null ? "–" : `${fmt(n)} ${c}`);

export function priceText(p) {
  if (p.status === "no-price") return "TL cinsinden fiyat okunamadı.";
  if (p.status === "few") return `Karşılaştırma için en az ${p.needed} benzer ilan gerekiyor, şu an ${p.count} var. Aynı modelin arama sonuçlarında birkaç sayfa gezin.`;
  const d = Math.round(p.diff * 100);
  return `Ortanca ${money(p.median)}; bu ilan ${d === 0 ? "aynı düzeyde" : `%${Math.abs(d)} ${d < 0 ? "düşük" : "yüksek"}`}.`;
}
export const priceBasis = (p) => p.status !== "ok" ? "" :
  `${p.count} ilan, ${p.sameModel ? "aynı model" : "aynı seri, farklı motor/paket olabilir"}, ±${p.yearSpan} yıl${p.kmSpan ? `, ±${fmt(p.kmSpan)} km` : ", km gözetilmedi"}. Orta yarı: ${money(p.low)} – ${money(p.high)}. İlan fiyatlarıdır, satış fiyatı değildir.`;
