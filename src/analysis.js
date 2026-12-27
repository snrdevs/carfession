import { clean, fmt, fold } from "./text.js";

// ---------- Fiyat ----------
const DAY = 86400000;
export const COMP_MAX_AGE_DAYS = 45;
const norm = (s) => ` ${fold(s).replace(/[^a-z0-9.]+/g, " ").trim()} `;

export function quantile(sorted, q) {
  const p = (sorted.length - 1) * q, i = Math.floor(p);
  return sorted[i] + ((sorted[i + 1] ?? sorted[i]) - sorted[i]) * (p - i);
}

const STAGES = [
  { model: true, year: 1, km: 30000 }, { model: true, year: 2, km: 50000 },
  { model: false, year: 2, km: 50000 }, { model: false, year: 3, km: null },
];
const MIN_COMPS = 5;

export function assessPrice(car, comps, now = Date.now()) {
  if (car.price == null || car.currency !== "TL") return { status: "no-price", count: 0 };
  const series = norm(`${car.make} ${car.series}`);
  const model = norm(`${car.make} ${car.series} ${car.model}`);
  const pool = comps.filter((c) => c.id !== car.id && now - c.seen < COMP_MAX_AGE_DAYS * DAY
    && norm(c.name).includes(series));
  let best = 0;
  for (const s of STAGES) {
    if (s.model && !car.model) continue;
    const hit = pool.filter((c) => Math.abs(c.year - car.year) <= s.year
      && (!s.model || norm(c.name).includes(model))
      && (s.km == null || (c.km != null && car.km != null && Math.abs(c.km - car.km) <= s.km)));
    best = Math.max(best, hit.length);
    if (hit.length < MIN_COMPS) continue;
    const p = hit.map((c) => c.price).sort((a, b) => a - b);
    const median = quantile(p, 0.5);
    const diff = (car.price - median) / median;
    return {
      status: "ok", count: p.length, median: Math.round(median),
      low: Math.round(quantile(p, 0.25)), high: Math.round(quantile(p, 0.75)), diff,
      sameModel: s.model, yearSpan: s.year, kmSpan: s.km,
      label: diff < -0.25 ? "Şüpheli derecede düşük" : diff < -0.07 ? "Benzerlerinden ucuz"
        : diff <= 0.07 ? "Benzerleriyle uyumlu" : "Benzerlerinden pahalı",
    };
  }
  return { status: "few", count: best, needed: MIN_COMPS };
}

// Arama satırı: adı aynı, yılı ve km'si yakın ilanların ortancasına göre fark. Az veriyle null.
export function marketDiffs(rows, comps, now = Date.now()) {
  const by = new Map();
  for (const c of comps) if (now - c.seen < COMP_MAX_AGE_DAYS * DAY) { const k = norm(c.name); by.set(k, [...(by.get(k) ?? []), c]); }
  return Object.fromEntries(rows.map((r) => {
    const p = (by.get(norm(r.name)) ?? []).filter((c) => c.id !== r.id && Math.abs(c.year - r.year) <= 1 && c.km != null && r.km != null && Math.abs(c.km - r.km) <= 30000)
      .map((c) => c.price).sort((a, b) => a - b);
    const median = p.length >= MIN_COMPS ? quantile(p, 0.5) : null;
    return [r.id, median && { diff: (r.price - median) / median, median: Math.round(median), count: p.length }];
  }));
}

// ---------- Tramer beyanı ----------
const AMOUNT = /(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)\s*(bin|milyon)?\s*(tl|₺|lira)?(?![\d.]*\s*(?:km|kilometre|model))/g;
// Yalnızca hasar sözcüğü geçen bölümlerdeki tutarlar: { total, items } ya da { clean: true }. Bilgi yoksa null.
export function tramerInfo(text, price = null) {
  const items = [];
  let sum = null, near = false, isClean = false;
  for (const seg of fold(text).split(/[!?;\n•]|\.(?!\d)|,(?!\d)/)) {
    const s = clean(seg);
    const hit = s.search(/\b(tramer(?!siz)|hasar(?!siz)|kaza(?!siz|n)|carpma)/);
    const only = /^(ve |\+ ?)?[\d.,]+ ?(bin|milyon)? ?(tl|₺|lira)?$/.test(s);
    if (/\b(tramersiz|hasarsiz|kazasiz)\b|\b(tramer|hasar)\w*( \w+){0,2} (yok|bulunma)/.test(s)) isClean = true;
    if (hit < 0 && !(near && only)) { if (s) near = false; continue; }
    near = true;
    if (/\b(tramer|hasar)\w*( kayd\w*)? (yok|bulunma)/.test(s)) continue;
    for (const m of s.matchAll(AMOUNT)) {
      const n = Math.round(Number(m[1].replace(/\./g, "").replace(",", ".")) * (m[2] === "bin" ? 1000 : m[2] === "milyon" ? 1e6 : 1));
      const before = s.slice(0, m.index);
      // Birimsiz sayı ancak hasar sözcüğünden hemen sonraysa ve yıl değilse tutardır.
      const bare = !m[2] && !m[3];
      if (n < 500 || n === price || /(fiyat\w*|satilik|satis)\W*$/.test(before)) continue;
      if (bare && (hit < 0 ? !m[1].includes(".") : m.index < hit || m.index - hit > 30 || (n >= 1950 && n <= 2100))) continue;
      if (/toplam\W*(\w+\W+){0,2}$/.test(before)) sum = n; else items.push(n);
    }
  }
  if (sum || items.length) return { total: sum ?? items.reduce((a, b) => a + b, 0), items, saysClean: isClean };
  return isClean ? { clean: true } : null;
}

// Satıcının olumlu beyanları; ilandaki başka bilgiyle çelişen yazılmaz.
export function findPositives(car) {
  const cs = clauses(`${car.title}\n${car.description}`), p = car.parts, t = tramerInfo(car.description, car.price);
  const has = (re) => cs.some((c) => re.test(c) && !/\b(degil|haric|disinda)\b/.test(c));
  return [
    [/yetkili servis\w* bakim|bakimlari? yetkili|servis bakimli/, "Yetkili servis bakımlı"], [/\bilk (sahibi|elden)/, "İlk sahibinden"],
    [/\bgaranti(li|si devam|si var)/, "Garantisi sürüyor"],
    [/\bboyasiz/, "Boyasız", !(p && p.painted.length + p.local.length)], [/\bdegisensiz/, "Değişensiz", !p?.changed.length],
  ].filter(([re, , ok = true]) => ok && has(re)).map(([, name]) => name)
    .concat(t?.clean && !/^evet/.test(fold(car.heavyDamage)) && !asserted(cs, /agir hasar|\bpert\b/) ? ["Tramer / hasar kaydı yok"] : []);
}

export const kmPerYear = (car, now = new Date()) => (car.km == null || !car.year ? null : Math.round(car.km / Math.max(1, now.getFullYear() - car.year)));

// ---------- Risk işaretleri ----------
const NEG = /\b(yok|yoktur|degil|degildir|bulunmamakta\w*|bulunmuyor|olmayan|olmadi|almiyor\w*|almam|istemiyor\w*|istemem|istenmez|hicbir|kapali|temiz|sifir|0)\b|\w+(siz|suz)dir\b/;

// Cümlelere böler; "boya, değişen, tramer yok" gibi kısa sıralamaları tek parça tutar.
export function clauses(text) {
  const out = [];
  for (const sentence of fold(text).split(/[!?;\n•]|\.(?!\d)/)) {
    let carry = "";
    for (const seg of sentence.split(",")) {
      const s = clean(carry ? `${carry}, ${seg}` : seg);
      if (clean(seg).split(" ").length <= 2 && !NEG.test(s)) carry = s;
      else { if (s) out.push(s); carry = ""; }
    }
    if (carry) out.push(carry);
  }
  return out;
}
const asserted = (cs, re) => cs.find((c) => re.test(c) && !NEG.test(c));

const LEVELS = { high: 0, medium: 1, low: 2 };

export function findRisks(car, price, now = new Date()) {
  const r = [];
  const add = (level, title, detail) => r.push({ level, title, detail });
  const cs = clauses(car.description);
  const title = fold(car.title);
  const original = clean(car.description), folded = fold(original);
  // Eşleşme sade metinde aranır, kullanıcıya satıcının kendi yazımı gösterilir.
  const quote = (c) => {
    const i = folded.length === original.length ? folded.indexOf(c) : -1;
    const t = i >= 0 ? original.slice(i, i + c.length) : c;
    return `Açıklamada: “${t.length > 140 ? t.slice(0, 140) + "…" : t}”`;
  };
  const heavy = fold(car.heavyDamage);

  // Dolandırıcılık
  let c = asserted(cs, /\b(kapora|kapara|on odeme)/);
  if (c) add("high", "Kapora / ön ödeme geçiyor", `${quote(c)} Aracı ve ruhsatı görmeden para göndermeyin.`);
  c = asserted(cs, /\b(kargo ile|nakliye ile gonder|yurt ?disindayim|adresinize teslim|gormeden sat)/);
  if (c) add("high", "Aracı görmeden satış ifadesi", quote(c));
  if (price?.status === "ok" && price.diff < -0.25)
    add("high", "Fiyat benzerlerinin çok altında", `Ortancadan %${Math.round(-price.diff * 100)} düşük. Hasar, borç ya da sahte ilan olasılığını sorun.`);

  // Hasar
  if (heavy === "evet") add("high", "Ağır hasar kayıtlı", "Satıcı ilanda “Evet” olarak işaretlemiş.");
  c = asserted(cs, /\b(agir hasar|pert\b|cekme belgeli|hurda belgeli)/);
  if (c && heavy !== "evet")
    add("high", heavy.startsWith("hay") ? "Ağır hasar bilgisi çelişkili" : "Açıklamada ağır hasar geçiyor",
      `${quote(c)}${heavy.startsWith("hay") ? " İlan alanında ise “Hayır” yazıyor." : ""}`);
  c = asserted(cs, /\b(airbag|hava yasti[gk]\w*)\b.*\b(acik|acildi\w*|acilmis\w*|patladi\w*|patlamis\w*)/);
  if (c) add("high", "Hava yastığı açılmış olabilir", quote(c));
  c = asserted(cs, /\b(motor|sanziman|vites kutusu)\b.*\b(ariza\w*|yapildi|yapilacak|rektefe\w*|masraf\w*|revizyon\w*|ses var)/);
  if (c) add("medium", "Motor / şanzıman işlemi geçiyor", `${quote(c)} Fatura ve yapılan işi sorun.`);

  // Başlık ile parça bilgisi çelişkisi
  const p = car.parts;
  const nP = p ? p.painted.length + p.local.length : 0, nC = p ? p.changed.length : 0;
  const claims = { paint: /\b(boyasiz|hatasiz)\b/.test(title), change: /\b(degisensiz|hatasiz)\b/.test(title) };
  const paintText = asserted(cs, /\b(boyali|boya var|boyandi)\b/);
  const changeText = asserted(cs, /\bdegisen (var|mevcut)|\bdegisti\b.*(kapi|kaput|camurluk|tampon|bagaj)|(kapi|kaput|camurluk|bagaj)\w*( kapagi)? degisen\b/);
  if (claims.paint && (nP || paintText))
    add("high", "Başlık boyasız diyor, ilan boyalı gösteriyor", nP ? `Boyalı: ${[...p.painted, ...p.local].join(", ")}` : quote(paintText));
  if (claims.change && (nC || changeText))
    add("high", "Başlık değişensiz diyor, ilan değişen gösteriyor", nC ? `Değişen: ${p.changed.join(", ")}` : quote(changeText));
  const whole = (re) => cs.find((x) => re.test(x) && !/\b(degil|haric|disinda|tavan|direk\w*|kapi\w*|kaput\w*|bagaj|camurluk\w*)\b/.test(x));
  c = !claims.paint && nP && whole(/\bboyasiz/);
  if (c) add("high", "Açıklama boyasız diyor, ilan boyalı gösteriyor", `${quote(c)} Boyalı: ${[...p.painted, ...p.local].join(", ")}`);
  c = !claims.change && nC && whole(/\bdegisensiz/);
  if (c) add("high", "Açıklama değişensiz diyor, ilan değişen gösteriyor", `${quote(c)} Değişen: ${p.changed.join(", ")}`);

  // Hasarı küçümseyen ya da ciddi hasara işaret eden ifadeler
  c = asserted(cs, /\bsel (hasar|bask|gor)|\bsu basm/);
  if (c) add("high", "Sel ya da su hasarı geçiyor", quote(c));
  c = asserted(cs, /\b(podye|sase|sasi)\w*\b.*\b(islem(?!siz)\w*|duzelt\w*|kaynak\w*|degis(?!ensiz)\w*|hasar(?!siz)\w*)/);
  if (c) add("high", "Podye ya da şasi işlemi geçiyor", `${quote(c)} Ekspertizde özellikle baktırın.`);
  c = asserted(cs, /\bsisirme|\bcitir hasar|\bkeyfe keder|\bbel alti\b/);
  if (c) add("medium", "Hasarı küçümseyen ifade", `${quote(c)} Hasar dökümünü ve ekspertizi isteyin.`);

  const tr = tramerInfo(car.description, car.price);
  if (tr?.total) {
    const big = tr.total >= 50000 || (car.currency === "TL" && car.price && tr.total / car.price >= 0.05);
    add(big ? "medium" : "low", `Tramer: ${fmt(tr.total)} TL`, `${tr.items.length > 1 ? `Açıklamada ${tr.items.length} tutar geçiyor: ${tr.items.map(fmt).join(", ")} TL. ` : ""}Satıcının beyanıdır, sorguyla doğrulayın. Eski tarihli tutar bugünkü onarım bedelinden düşük görünür.`);
    if (tr.saysClean) add("medium", "Hasarsız deniyor ama tutar yazılmış", "Açıklamada hem hasar kaydı olmadığı hem de bir hasar tutarı geçiyor.");
  }
  const structural = nC ? p.changed.filter((x) => /tavan|direk|podye|sase/.test(fold(x))) : [];
  if (structural.length) add("high", "Taşıyıcı ya da tavan parçası değişmiş", structural.join(", "));
  else if (nC >= 3) add("medium", `${nC} parça değişmiş`, p.changed.join(", "));
  if (!p && !cs.some((x) => /boya|degisen|hatasiz/.test(x)) && !/boya|degisen|hatasiz/.test(title))
    add("medium", "Boya ve değişen bilgisi yok", "Satıcıdan parça parça sorun, ekspertizle doğrulayın.");
  if (!cs.some((x) => /tramer|hasar kayd/.test(x)))
    add("low", "Tramer bilgisi verilmemiş", "Hasar geçmişini plaka ya da şasi numarasıyla sorgulayın.");

  // Kilometre
  const age = car.year ? Math.max(1, now.getFullYear() - car.year) : null;
  if (car.km == null) add("medium", "Kilometre okunamadı ya da yazılmamış", "Satıcıdan güncel kilometreyi isteyin.");
  else if (age >= 5 && car.km / age < 5000)
    add("medium", "Kilometre yaşına göre çok düşük", `Yılda yaklaşık ${fmt(Math.round(car.km / age))} km. Muayene ve servis kayıtlarıyla doğrulayın.`);
  else if (age >= 2 && car.km / age > 35000)
    add("low", "Yoğun kullanılmış", `Yılda yaklaşık ${fmt(Math.round(car.km / age))} km. Ticari ya da kiralık geçmişini sorun.`);
  c = cs.find((x) => /\b(km|kilometre)\w*\b.*(dusurul|orijinal degil|garanti(si)? (yok|degil)|degistiril)/.test(x));
  if (c) add("high", "Kilometre güvenilir olmayabilir", quote(c));

  // Hukuki durum
  c = asserted(cs, /\b(haciz\w*|rehin\w*|icra\w*|hak mahrumiyeti|vergi borcu|ceza borcu|yakalama\w*)\b/);
  if (c) add("high", "Borç, rehin ya da haciz ifadesi", `${quote(c)} Noterden önce kaydı sorgulatın.`);
  const plate = fold(car.plate);
  if (plate && !/\btr\b|turkiye/.test(plate)) add("high", "Türkiye plakalı değil", `Plaka / uyruk: ${car.plate}. Devir koşullarını araştırın.`);

  if (clean(car.description).length < 80) add("low", "Açıklama çok kısa", "Bakım, hasar ve değişim bilgilerini ayrıca isteyin.");
  if (!car.heavyDamage) add("low", "Ağır hasar alanı boş", "Kayıt olup olmadığını yazılı olarak sorun.");
  return r.sort((a, b) => LEVELS[a.level] - LEVELS[b.level]);
}
