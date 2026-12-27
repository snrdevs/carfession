import { COMP_MAX_AGE_DAYS, assessPrice, findRisks, marketDiffs } from "./analysis.js";
import { askRegion, reviewWithGemini } from "./ai.js";

const MAX_COMPS = 5000;
const store = chrome.storage.local;
// Anahtar dahil hiçbir kayıt sayfa içinde çalışan betikten okunamaz.
store.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" });

store.remove("apiKey"); // önceki sürümün Claude anahtarı

const load = async (k, d) => (await store.get(k))[k] ?? d;

// Birden çok sekme aynı anda yazabilir; yazmalar sıraya alınır.
let queue = Promise.resolve();
const locked = (fn) => (queue = queue.then(fn, fn));

const addComps = (rows) => locked(async () => {
  const now = Date.now();
  const comps = await load("comps", {});
  for (const r of rows) comps[r.id] = { ...r, seen: now };
  const fresh = Object.values(comps).filter((c) => now - c.seen < COMP_MAX_AGE_DAYS * 86400000)
    .sort((a, b) => b.seen - a.seen).slice(0, MAX_COMPS);
  await store.set({ comps: Object.fromEntries(fresh.map((c) => [c.id, c])) });
  return fresh.length;
});

// Görülen her ilanın fiyat değişimi; yalnızca bu bilgisayarda. { id: { seen, h: [{ price, at }] } }
const trackPrices = (rows) => locked(async () => {
  const now = Date.now(), all = await load("prices", {}), saved = await load("saved", {});
  for (const { id, price } of rows) {
    if (price == null) continue;
    // Karşılaştırma listesinde önceden tutulan geçmiş de kullanılır.
    const old = all[id]?.h ?? saved[id]?.history ?? [];
    all[id] = { seen: now, h: old.at(-1)?.price === price ? old : [...old, { price, at: now }].slice(-12) };
  }
  await store.set({ prices: Object.fromEntries(Object.entries(all).sort((a, b) => b[1].seen - a[1].seen).slice(0, MAX_COMPS)) });
  return all;
});

const analyse = async (car) => {
  const price = assessPrice(car, Object.values(await load("comps", {})));
  return { price, risks: findRisks(car, price) };
};

function withPrice(old, car) {
  const h = old?.history ?? [];
  return car.price != null && h.at(-1)?.price !== car.price ? [...h, { price: car.price, at: Date.now() }] : h;
}

// Açılan ilanların bilgisi, favori karşılaştırmasını doldurmak için tutulur.
const remember = (id, change) => locked(async () => {
  const cars = await load("cars", {});
  if (!change.car && !cars[id]) return;
  cars[id] = { ...cars[id], ...change, at: Date.now() };
  const keep = Object.entries(cars).sort((a, b) => b[1].at - a[1].at).slice(0, 200);
  await store.set({ cars: Object.fromEntries(keep) });
});

async function favoriteView() {
  const fav = await load("favorites", null);
  if (!fav) return null;
  const [cars, details, saved] = [await load("cars", {}), await load("details", {}), await load("saved", {})];
  const prices = await load("prices", {}), comps = await load("comps", {});
  const items = await Promise.all(fav.items.map(async (f) => {
    const full = cars[f.id]?.car ?? saved[f.id]?.car ?? details[f.id]?.car;
    // Listede görünen fiyat, daha önce açılmış ilandakinden günceldir.
    const car = full ? { ...full, ...(f.price != null && { price: f.price, currency: f.currency }), passive: f.passive }
      // Arama sonuçlarında görülmüşse yıl ve km oradan tamamlanır.
      : comps[f.id] ? { ...f, year: comps[f.id].year ?? f.year, yearGuess: comps[f.id].year ? false : f.yearGuess, km: f.km ?? comps[f.id].km } : f;
    const ai = cars[f.id]?.ai ?? saved[f.id]?.ai ?? details[f.id]?.ai ?? (details[f.id]?.teknik ? { teknik: details[f.id].teknik } : null);
    return { basic: !full, car, ai, note: "", history: prices[f.id]?.h ?? [], ...(full ? await analyse(car) : { price: null, risks: [] }) };
  }));
  return { name: fav.name, at: fav.at, items };
}

const updateSaved = (id, fn) => locked(async () => {
  const saved = await load("saved", {});
  const next = fn(saved[id]);
  if (next) saved[id] = next; else delete saved[id];
  await store.set({ saved });
  return next ?? null;
});

const handlers = {
  async search({ rows }) {
    const total = await addComps(rows), prices = await trackPrices(rows);
    return { total, market: marketDiffs(rows, Object.values(await load("comps", {}))), history: Object.fromEntries(rows.map((r) => [r.id, prices[r.id]?.h ?? []])) };
  },
  async detail({ car }) {
    const tl = car.price != null && car.currency === "TL";
    const history = tl ? (await trackPrices([car]))[car.id].h : [];
    if (tl)
      await addComps([{ id: car.id, name: `${car.make} ${car.series} ${car.model}`, year: car.year, km: car.km, price: car.price }]);
    await remember(car.id, { car });
    const a = await analyse(car);
    let saved = (await load("saved", {}))[car.id] ?? null;
    if (saved) saved = await updateSaved(car.id, (o) => o && { ...o, car, ...a, history: withPrice(o, car) });
    const ai = saved?.ai ?? (await load("cars", {}))[car.id]?.ai ?? null;
    return { ...a, saved, ai, history, hasKey: !!(await load("geminiKey", "")) };
  },
  async save({ car }) {
    const a = await analyse(car), known = (await load("cars", {}))[car.id]?.ai ?? null;
    return updateSaved(car.id, (o) => ({ note: "", ai: known, savedAt: Date.now(), ...o, car, ...a, history: withPrice(o, car) }));
  },
  // Detay penceresi: ilan ve varsa yorum saklanır, pencere bunları numarayla okur.
  async detailOpen({ car, ai }) {
    const { price, risks } = await analyse(car);
    await locked(async () => {
      const all = await load("details", {});
      let old = all[car.id];
      if (old?.done?.length) { // işaretler fotoğraf sırasına bağlıdır; galeri değiştiyse yeni sıraya taşınır
        const name = (p) => p.at(-1).replace(/^.*\/(?:[a-z0-9]+_)?/i, "").replace(/\..*$/, "");
        const now = car.photos.map(name), to = (n) => now.indexOf(name(old.car.photos[n - 1])) + 1;
        old = { ...old, done: old.done.map(to).filter(Boolean), marks: old.marks.map((m) => ({ ...m, foto: to(m.foto) })).filter((m) => m.foto) };
      }
      all[car.id] = { marks: [], done: [], ...old, car, price, risks, ai: ai ?? old?.ai ?? null, at: Date.now() };
      const keep = Object.entries(all).sort((x, y) => y[1].at - x[1].at).slice(0, 30);
      await store.set({ details: Object.fromEntries(keep) });
    });
    await chrome.windows.create({ url: chrome.runtime.getURL(`analysis.html?id=${encodeURIComponent(car.id)}`), type: "popup", width: 1240, height: 860 });
  },
  async detailGet({ id }) { return { history: (await load("prices", {}))[id]?.h ?? [], detail: (await load("details", {}))[id] ?? null, key: await load("geminiKey", "") }; },
  async detailSave({ id, ...change }) {
    if (change.ai) { await updateSaved(id, (o) => o && { ...o, ai: change.ai }); await remember(id, { ai: change.ai }); }
    return locked(async () => {
    const all = await load("details", {});
    if (!all[id]) return;
    for (const k of ["marks", "done", "teknik", "ai", "chat"]) if (k in change) all[id][k] = change[k];
    await store.set({ details: all });
    });
  },
  async favorites({ name, items }) {
    await trackPrices(items.filter((x) => x.currency === "TL"));
    await locked(() => store.set({ favorites: { name, items, at: Date.now() } }));
    return favoriteView();
  },
  favoritesGet: () => favoriteView(),
  async hasKey() { return !!(await load("geminiKey", "")); },
  remove: ({ id }) => updateSaved(id, () => null),
  note: ({ id, note }) => updateSaved(id, (o) => o && { ...o, note }),
  async list() { return Object.values(await load("saved", {})); },
  async ai({ car }, sender) {
    const onPart = (ai) => sender.tab && chrome.tabs.sendMessage(sender.tab.id, { type: "aiText", id: car.id, ai })?.catch(() => {});
    const key = await load("geminiKey", "");
    if (!key) throw new Error("Önce ayarlardan Gemini API anahtarınızı ekleyin.");
    const a = await analyse(car);
    // Uzun yanıtta servis çalışanı uyutulmasın.
    const awake = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);
    try {
      const ai = await reviewWithGemini(key, car, a.price, a.risks, onPart);
      await updateSaved(car.id, (o) => o && { ...o, ai });
      await remember(car.id, { ai });
      return ai;
    } finally { clearInterval(awake); }
  },
  // Büyük fotoğrafta seçilen bölge hakkında soru. Yanıt geldikçe sekmeye yazılır.
  async region({ car, urls, n, box, turns, rid }, sender) {
    const key = await load("geminiKey", "");
    if (!key) throw new Error("Önce ayarlardan Gemini API anahtarınızı ekleyin.");
    const a = await analyse(car), ai = (await load("cars", {}))[car.id]?.ai;
    const analysis = { ozet: ai?.ozet, dikkat: ai?.dikkat, teknik: ai?.teknik, parca_kontrolu: ai?.kontrol };
    const awake = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);
    try {
      return await askRegion(key, { car, ...a, analysis }, { urls, n, box }, turns,
        (text) => sender.tab && chrome.tabs.sendMessage(sender.tab.id, { type: "regionText", rid, text })?.catch(() => {}));
    } finally { clearInterval(awake); }
  },
  async open({ page }) {
    if (page === "options") await chrome.runtime.openOptionsPage();
    else await chrome.tabs.create({ url: chrome.runtime.getURL(page === "favorites" ? "compare.html?liste=favori" : "compare.html") });
  },
  async settings() { return { hasKey: !!(await load("geminiKey", "")), comps: Object.keys(await load("comps", {})).length }; },
  setKey: ({ key }) => store.set({ geminiKey: key }),
  clearComps: () => locked(() => store.remove(["comps", "prices"])),
};
const PAGE_ONLY = new Set(["setKey", "clearComps", "settings", "list", "note", "detailGet", "detailSave", "favoritesGet"]);

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const own = sender.url?.startsWith(chrome.runtime.getURL(""));
  if (sender.id !== chrome.runtime.id || !Object.hasOwn(handlers, msg.type) || (PAGE_ONLY.has(msg.type) && !own)) return false;
  Promise.resolve().then(() => handlers[msg.type](msg, sender))
    .then((data) => reply({ ok: true, data }), (e) => reply({ ok: false, error: e.message }));
  return true;
});
chrome.action.onClicked.addListener(() => handlers.open({ page: "compare" }));
