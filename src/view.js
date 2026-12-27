import { askRegion, chat, checkChronic, fetchPhoto, photoRefs, markPhotos, reviewTech, reviewWithGemini } from "./ai.js";
import { pickRegion } from "./region.js";
import { partsFigure } from "./figure.js";
import { renderAi, renderHistory, renderRisks, renderTech } from "./render.js";
import { h, money, send } from "./ui.js";

const MAX = 16, BATCH = 4, PARALLEL = 2;
const NAME = { kotu: "Kötü", supheli: "Şüpheli", iyi: "İyi" };
const ORDER = Object.keys(NAME);
const main = document.querySelector("main");
const id = new URLSearchParams(location.search).get("id");

// Uzun galerilerde seçim baştan sona yayılır.
const pick = (len) => (len <= MAX ? Array.from({ length: len }, (_, i) => i + 1)
  : Array.from({ length: MAX }, (_, i) => 1 + Math.round((i * (len - 1)) / (MAX - 1))));

function shape(m) {
  const { x, y, w, h: hh } = m.box;
  const el = document.createElementNS("http://www.w3.org/2000/svg", m.durum === "iyi" ? "rect" : "ellipse");
  const at = m.durum === "iyi" ? { x, y, width: w, height: hh, rx: 8 }
    // Daire bulguyu kapatmasın diye biraz geniş çizilir.
    : { cx: x + w / 2, cy: y + hh / 2, rx: Math.max(w * 0.6, 18), ry: Math.max(hh * 0.6, 18) };
  for (const [k, v] of Object.entries(at)) el.setAttribute(k, v);
  el.setAttribute("class", `mark ${m.durum}`);
  return el;
}

function card(n, total) {
  const pic = h("div", { class: "photo rounded-top" });
  const status = h("p", { class: "muted mb-0", "aria-live": "polite" }, "Sırada");
  const list = h("div", {});
  const el = h("section", { class: "card mb-3", id: `foto-${n}` }, h("div", { class: "row g-0" },
    h("div", { class: "col-lg-8" }, pic),
    h("div", { class: "col-lg-4" }, h("div", { class: "card-body" }, h("h2", { class: "h6" }, `Fotoğraf ${n} / ${total}`), status, list))));
  return { n, el, pic, status, list };
}

function showMarks(c, marks) {
  c.pic.querySelectorAll("svg, .pin").forEach((x) => x.remove());
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 1000 1000"); svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("aria-hidden", "true");
  c.pic.append(svg);
  const sorted = [...marks].sort((a, b) => ORDER.indexOf(a.durum) - ORDER.indexOf(b.durum));
  c.list.replaceChildren(...sorted.map((m, i) => {
    const s = m.box && shape(m);
    const row = h("button", { type: "button", class: `finding ${m.durum}` }, h("span", { class: `num ${m.durum}` }, String(i + 1)),
      h("span", {}, h("b", {}, `${NAME[m.durum]}: ${m.parca}`), h("br"), m.aciklama, !m.box && h("span", { class: "muted" }, " (yeri işaretlenemedi)")));
    const focus = (on) => { s?.classList.toggle("on", on); row.classList.toggle("on", on); };
    for (const [ev, on] of [["mouseenter", true], ["mouseleave", false], ["focus", true], ["blur", false]]) row.addEventListener(ev, () => focus(on));
    if (s) {
      svg.append(s);
      const pin = h("button", { type: "button", class: `pin ${m.durum}`, style: `left:${Math.min(97, Math.max(3, m.box.x / 10))}%;top:${Math.min(97, Math.max(3, m.box.y / 10))}%`,
        "aria-label": `${i + 1}. ${NAME[m.durum]}: ${m.parca}`, onclick: () => { row.scrollIntoView({ block: "nearest" }); row.focus(); } }, String(i + 1));
      c.pic.append(pin);
    }
    return row;
  }));
  c.status.textContent = marks.length ? "" : "Bu fotoğrafta işaretlenecek belirgin bir durum bulunmadı.";
}

const section = (title, kids, open) => kids.length > 0 && h("details", { class: "card card-body mb-2", open }, h("summary", {}, title), h("div", { class: "pt-2" }, kids));

async function start() {
  const { detail, key, history } = id ? await send("detailGet", { id }) : {};
  if (!detail) return main.replaceChildren(h("div", { class: "alert alert-warning" }, "Bu ilanın kaydı bulunamadı. İlan sayfasındaki “Detaylı analiz” düğmesini yeniden kullanın."));
  const { car, risks } = detail;
  let ai = detail.ai;
  let marks = detail.marks, done = new Set(detail.done), busy = false;
  document.title = `Detaylı analiz: ${car.title}`;
  const cards = pick(car.photos.length).map((n) => card(n, car.photos.length));
  const photos = new Map();

  const progress = h("span", { class: "text-body-secondary", role: "status" });
  const filters = ORDER.map((d) => {
    const label = h("span", {});
    const box = h("input", { type: "checkbox", class: "form-check-input", id: `f-${d}`, checked: true, onchange: () => main.classList.toggle(`hide-${d}`, !box.checked) });
    return { d, label, el: h("div", { class: "form-check form-check-inline mb-0" }, box, h("label", { class: "form-check-label", for: `f-${d}` }, label)) };
  });
  const again = h("button", { class: "btn btn-outline-secondary btn-sm", onclick: () => { if (cards.every((c) => done.has(c.n))) { marks = []; done = new Set(); } run(); } });
  const fold = h("button", { class: "btn btn-outline-secondary btn-sm", onclick: () => {
    const all = [...main.querySelectorAll("details")], open = all.some((x) => !x.open);
    all.forEach((x) => { x.open = open; }); label();
  } });
  const label = () => { fold.textContent = [...main.querySelectorAll("details")].some((x) => !x.open) ? "Yorumları aç" : "Yorumları kapat"; };
  const summary = h("div", {});

  // Yorum daha önce alınmadıysa motor ve şanzıman burada ayrıca incelenir.
  // Yorum ile teknik bilgi ayrı biter; ikisi birlikte saklanır.
  const persist = () => ai && send("detailSave", { id, ai: { ...ai, teknik: detail.teknik ?? ai.teknik ?? null } });
  const techBox = h("div", { "aria-live": "polite" });
  async function tech() {
    // Eski kayıtlarda kronik sorun kontrolü yoktur; bir kez yeniden incelenir.
    const known = [detail.teknik, ai?.teknik].find((t) => t?.v === 2);
    if (known && (known.kontrol === "tamam" || !key)) return techBox.replaceChildren(...renderTech({ teknik: known }, car.parts).filter(Boolean));
    if (!key) return techBox.replaceChildren(h("p", { class: "muted mb-0" }, "Önce ayarlardan Gemini API anahtarınızı ekleyin."));
    techBox.replaceChildren(h("p", { class: "muted mb-0" }, "Gemini motor ve şanzımanı inceliyor…"));
    const r = known ? { teknik: known } : await reviewTech(key, car);
    techBox.replaceChildren(...renderTech(r, car.parts).filter(Boolean));
    if (!r.teknik) return techBox.append(h("button", { type: "button", onclick: tech }, "Yeniden dene"));
    techBox.append(h("p", { class: "muted mb-0", role: "status" }, "Kronik sorunlar bu aracın fotoğraflarında ve metninde aranıyor…"));
    detail.teknik = await checkChronic(key, car, { ...r.teknik, kontrol: undefined });
    techBox.replaceChildren(...renderTech({ teknik: detail.teknik }, car.parts).filter(Boolean));
    if (detail.teknik.kontrol === "hata") techBox.append(h("button", { type: "button", onclick: tech }, "Yeniden dene"));
    await send("detailSave", { id, teknik: detail.teknik });
    await persist();
  }

  const aiBox = h("div", {});
  const showAi = (x) => aiBox.replaceChildren(...renderAi({ ...x, teknik: null, techError: null }).filter(Boolean));
  async function review(force) {
    const redo = () => h("button", { type: "button", class: "btn btn-outline-secondary btn-sm ms-2", onclick: () => review(true) }, "Yeniden yorumla");
    // Karar bilgisi olmayan eski yorum bir kez yenilenir.
    if (!force && ai && "karar" in ai) { showAi(ai); return aiBox.append(redo()); }
    if (!key) return aiBox.replaceChildren(h("p", { class: "muted mb-0" }, "Önce ayarlardan Gemini API anahtarınızı ekleyin."));
    const wait = (t) => h("p", { class: "muted mb-0", role: "status" }, t);
    aiBox.replaceChildren(wait("Gemini ilanı yorumluyor…"));
    try {
      const next = await reviewWithGemini(key, car, detail.price ?? null, risks, (x) => { showAi(x); if (x.photoFound == null) aiBox.append(wait("Parça kontrolü için fotoğraflar inceleniyor…")); }, { tech: false });
      ai = { ...next, teknik: ai?.teknik ?? null };
      showAi(ai); aiBox.append(redo());
      await persist();
    } catch (e) {
      if (ai) showAi(ai); else aiBox.replaceChildren();
      aiBox.append(h("p", { class: "text-danger mb-2", role: "alert" }, `Yorum alınamadı: ${e.message}`), redo());
    }
  }

  // ---- Sohbet
  let talk = detail.chat ?? [], asking = false;
  const log = h("div", { class: "chat-log", role: "log", "aria-label": "Gemini ile konuşma" });
  const input = h("textarea", { class: "form-control", rows: 2, maxlength: 2000, "aria-label": "Gemini'ye sorunuz", placeholder: "Örn. Fotoğraf 3'te ön tampon sağ köşesi farklı renkte gibi, boyanmış olabilir mi?" });
  const sendBtn = h("button", { type: "submit", class: "btn btn-primary" }, "Sor");
  const wipe = h("button", { type: "button", class: "btn btn-link btn-sm p-0", onclick: async () => { if (asking) return; talk = []; drawTalk(); await send("detailSave", { id, chat: talk }); } }, "Konuşmayı sil");
  const chatErr = h("p", { class: "text-danger mb-0", role: "alert" });
  const tips = h("div", { class: "d-flex flex-wrap gap-2" }, ["Bu araçta en çok neye dikkat etmeliyim?", "Satıcıya ilk ne sormalıyım?", "Fiyat için nasıl pazarlık yapayım?"]
    .map((t) => h("button", { type: "button", class: "btn btn-outline-secondary btn-sm", onclick: () => question(t) }, t)));
  const bubble = (m) => h("div", { class: `msg ${m.role}` }, h("span", { class: "visually-hidden" }, m.role === "user" ? "Siz: " : "Gemini: "), m.text);
  function drawTalk() {
    log.replaceChildren(...talk.map(bubble));
    log.hidden = !talk.length; tips.hidden = talk.length > 0; wipe.hidden = !talk.length;
    log.scrollTop = log.scrollHeight;
  }
  async function question(text) {
    text = text.trim();
    if (!text || asking) return;
    chatErr.textContent = "";
    if (!key) { chatErr.textContent = "Önce ayarlardan Gemini API anahtarınızı ekleyin."; return; }
    asking = true; sendBtn.disabled = true; input.value = "";
    const turns = [...talk, { role: "user", text }];
    const live = h("div", { class: "msg model" }, "Fotoğraflar hazırlanıyor…");
    log.hidden = false; tips.hidden = true; log.append(bubble(turns.at(-1)), live); log.scrollTop = log.scrollHeight;
    try {
      // Adı geçen fotoğraf varsa yalnızca onlar, yakından; yoksa galeriden 12 kare.
      const named = [...new Set(turns.filter((m) => m.role === "user").slice(-3).reverse().flatMap((m) => photoRefs(m.text)))].filter((n) => car.photos[n - 1]).slice(0, 3);
      const step = Math.max(1, cards.length / 12);
      const wanted = named.length ? named : Array.from({ length: Math.min(12, cards.length) }, (_, i) => cards[Math.floor(i * step)].n);
      const got = (await Promise.all(wanted.map(async (n) => {
        const c = cards.find((x) => x.n === n);
        if (c) return show(c);
        const p = await fetchPhoto(car.photos[n - 1]);
        return p && { ...p, n };
      }))).filter(Boolean);
      live.textContent = "Gemini yazıyor…";
      const analysis = { karar: ai?.karar, ozet: ai?.ozet, dikkat: ai?.dikkat, parca_kontrolu: ai?.kontrol, teknik: detail.teknik ?? ai?.teknik,
        fotograf_isaretleri: marks.map(({ foto, durum, parca, aciklama }) => ({ foto, durum, parca, aciklama })), fiyat_gecmisi: history };
      const answer = await chat(key, { car, price: detail.price ?? null, risks, analysis }, turns, got, (t) => {
        const end = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
        live.textContent = t || "Gemini yazıyor…"; if (end) log.scrollTop = log.scrollHeight;
      });
      talk = [...turns, { role: "model", text: answer }].slice(-40);
      drawTalk();
      await send("detailSave", { id, chat: talk });
    } catch (e) { drawTalk(); chatErr.textContent = e.message; input.value ||= text; }
    finally { asking = false; sendBtn.disabled = false; }
  }
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); question(input.value); } });
  const chatBox = h("section", { class: "chat card card-body mb-3" },
    h("div", { class: "d-flex justify-content-between align-items-baseline" }, h("h2", { class: "h6" }, "Gemini'ye bu ilan hakkında sorun"), wipe),
    h("div", { class: "d-grid gap-2" }, log, tips,
      h("form", { class: "chat-form", onsubmit: (e) => { e.preventDefault(); question(input.value); } }, input, sendBtn), chatErr,
      h("p", { class: "muted mb-0 small" }, "Fotoğraf numarası yazarsanız o kareye yakından bakar. Gemini yanılabilir; son kararı ekspertizle verin.")));
  for (const c of cards) c.status.after(h("button", { type: "button", class: "btn btn-outline-primary btn-sm mb-2", onclick: () => {
    input.value = `Fotoğraf ${c.n}: ${input.value.replace(/^Fotoğraf \d+: /, "")}`; chatBox.scrollIntoView({ block: "start" }); input.focus();
  } }, "Bu fotoğrafı sor"), h("button", { type: "button", class: "btn btn-outline-primary btn-sm mb-2 ms-2", onclick: async () => {
    if (!(await show(c))) return;
    const img = c.pic.querySelector("img");
    await img.decode().catch(() => {});
    c.pic.scrollIntoView({ block: "center", behavior: "instant" });
    const r = img.getBoundingClientRect();
    pickRegion({ x: r.left, y: r.top, w: r.width, h: r.height }, (box, turns, onText) => {
      if (!key) throw new Error("Önce ayarlardan Gemini API anahtarınızı ekleyin.");
      return askRegion(key, { car, price: detail.price ?? null, risks, analysis: { ozet: ai?.ozet, dikkat: ai?.dikkat, teknik: detail.teknik ?? ai?.teknik, fotograf_isaretleri: marks.filter((m) => m.foto === c.n).map(({ durum, parca, aciklama }) => ({ durum, parca, aciklama })) } },
        { urls: car.photos[c.n - 1], n: c.n, box }, turns, onText);
    });
  } }, "Bölge seç"));
  drawTalk();

  function refresh() {
    for (const f of filters) f.label.textContent = `${NAME[f.d]} (${marks.filter((m) => m.durum === f.d).length})`;
    const n = cards.filter((c) => done.has(c.n)).length;
    progress.textContent = busy ? `${n} / ${cards.length} fotoğraf incelendi, sürüyor…` : `${n} / ${cards.length} fotoğraf incelendi`;
    again.textContent = n === cards.length ? "Yeniden analiz et" : "Kalanları incele"; again.disabled = busy;
    const bad = marks.filter((m) => m.durum !== "iyi").sort((a, b) => ORDER.indexOf(a.durum) - ORDER.indexOf(b.durum) || a.foto - b.foto);
    summary.replaceChildren(...(bad.length ? bad.map((m) => h("button", { type: "button", class: `finding ${m.durum}`, onclick: () => document.querySelector(`#foto-${m.foto}`).scrollIntoView({ behavior: "smooth" }) },
      h("span", { class: `num ${m.durum}` }, NAME[m.durum]), h("span", {}, `${m.parca} (Fotoğraf ${m.foto}): ${m.aciklama}`)))
      : [h("p", { class: "muted mb-0" }, n ? "İncelenen fotoğraflarda kötü ya da şüpheli bir işaret yok. Bu, aracın sorunsuz olduğunu göstermez." : "Henüz sonuç yok.")]));
  }

  async function show(c) {
    if (photos.has(c.n)) return photos.get(c.n);
    const p = await fetchPhoto(car.photos[c.n - 1]);
    if (!p) return null;
    c.pic.prepend(h("img", { src: URL.createObjectURL(new Blob([p.buf], { type: p.mime })), alt: `İlan fotoğrafı ${c.n}` }));
    photos.set(c.n, { ...p, n: c.n });
    return photos.get(c.n);
  }

  async function batch(group) {
    group.forEach((c) => { c.status.textContent = "Gemini inceliyor…"; c.list.replaceChildren(); });
    const ok = (await Promise.all(group.map(show))).filter(Boolean);
    for (const c of group) if (!photos.has(c.n)) c.status.textContent = "Fotoğraf indirilemedi.";
    if (!ok.length) return;
    const mine = group.filter((c) => photos.has(c.n));
    try {
      const found = await markPhotos(key, car, ok);
      for (const c of mine) { done.add(c.n); showMarks(c, found.filter((m) => m.foto === c.n)); }
      marks = [...marks.filter((m) => !mine.some((c) => c.n === m.foto)), ...found];
      await send("detailSave", { id, marks, done: [...done] });
    } catch (e) { for (const c of mine) if (!done.has(c.n)) c.status.textContent = `İncelenemedi: ${e.message}`; }
  }

  async function run() {
    if (busy) return;
    busy = true;
    const todo = cards.filter((c) => !done.has(c.n)), groups = [];
    for (let i = 0; i < todo.length; i += BATCH) groups.push(todo.slice(i, i + BATCH));
    refresh();
    await Promise.all(Array.from({ length: PARALLEL }, async () => { while (groups.length) { await batch(groups.shift()); refresh(); } }));
    busy = false; refresh();
  }

  main.replaceChildren(...[
    h("h1", { class: "h4 mb-1" }, car.title),
    h("p", { class: "text-body-secondary" }, `${car.make} ${car.series} ${car.model}, ${car.year}, ${money(car.price, car.currency ?? "TL")}`),
    chatBox,
    h("div", { class: "bar bg-white border rounded p-2 mb-3 d-flex flex-wrap align-items-center gap-2" }, filters.map((f) => f.el), progress,
      h("span", { class: "ms-auto d-flex gap-2" }, fold, again)),
    section("Gemini yorumu", [aiBox], true),
    section("Kötü ve şüpheli bulgular", [summary], true),
    section("Motor, şanzıman ve kronik sorunlar", [techBox], true),
    section("Fiyat geçmişi", renderHistory(history), true),
    section("Boya ve değişen (satıcının beyanı)", [partsFigure(car.parts)], true),
    section("Risk işaretleri", renderRisks(risks), false),
    h("p", { class: "muted mt-3" }, "Yeşil çerçeve iyi görünen, kırmızı daire kusurlu görünen, turuncu kesik daire emin olunamayan yeri gösterir. İşaretlerin yeri yaklaşıktır; ekspertizin yerini tutmaz."),
    ...cards.map((c) => c.el),
  ].filter(Boolean));
  main.addEventListener("toggle", label, true); label();
  for (const c of cards) if (done.has(c.n)) {
    showMarks(c, marks.filter((m) => m.foto === c.n));
    show(c).then((p) => { if (!p) c.status.textContent = "Fotoğraf indirilemedi, ilan kaldırılmış olabilir."; });
  }
  refresh();
  tech().catch((e) => techBox.replaceChildren(h("p", { class: "muted" }, e.message)));
  review().catch((e) => aiBox.replaceChildren(h("p", { class: "muted" }, e.message)));
  if (!key) { progress.textContent = "Önce ayarlardan Gemini API anahtarınızı ekleyin."; return; }
  if (!done.size) run(); // önceki sonuç varsa yeni istek harcanmaz
}
start().catch((e) => main.replaceChildren(h("div", { class: "alert alert-danger" }, e.message)));
