import { avoidHits } from "./figure.js";
import { fmt } from "./text.js";
import { CHECK, LEVEL, h, money, unitText } from "./ui.js";

const list = (title, items) => items.length > 0 && [h("h3", {}, title), h("ul", {}, items.map((x) => h("li", {}, x)))];

function photoNote(ai) {
  if (ai.photoError) return `Fotoğraflar incelenemedi: ${ai.photoError}`;
  if (!ai.photoCount) return ai.photoFound ? "Fotoğraflar indirilemedi; yorum yalnızca metne dayanıyor." : "Fotoğraf bulunamadı; yorum yalnızca metne dayanıyor.";
  return `${ai.photoFound} fotoğraftan ${ai.photoCount} tanesi${ai.photoPx ? ` (en küçüğünün uzun kenarı ${fmt(ai.photoPx)} piksel)` : ""} incelendi. Fotoğraf ekspertizin yerini tutmaz.${ai.aiMs ? ` Süre: metin ${Math.round(ai.aiMs / 1000)} sn, fotoğraf indirme ${Math.round(ai.photoMs / 1000)} sn, fotoğraf inceleme ${Math.round((ai.photoAiMs ?? 0) / 1000)} sn${ai.techMs ? `, motor ve şanzıman ${Math.round(ai.techMs / 1000)} sn` : ""}.` : ""}`;
}

function renderChecks(ai) {
  const all = ai.kontrol ?? [], gear = ai.donanim ?? [];
  const order = Object.keys(CHECK);
  const seen = all.filter((k) => k.durum !== "gorunmuyor").sort((a, b) => order.indexOf(a.durum) - order.indexOf(b.durum));
  const hidden = all.filter((k) => k.durum === "gorunmuyor");
  const GEAR = { var: "Var", farkli: "Farklı olabilir", gorunmuyor: "Görünmüyor" };
  return [
    seen.length > 0 && h("h3", {}, "Modele göre parça kontrolü"),
    ...seen.map((k) => h("div", { class: `risk ${CHECK[k.durum][1]}` }, h("span", { class: "tag" }, CHECK[k.durum][0]), h("b", {}, k.parca),
      h("p", {}, `Görülen: ${k.gorulen} (Fotoğraf ${k.foto})`), k.beklenen && h("p", {}, `Olması gereken: ${k.beklenen}`))),
    hidden.length > 0 && h("details", {}, h("summary", {}, `Fotoğraflarda görünmeyen ${hidden.length} parça: satıcıdan fotoğraf isteyin`),
      h("ul", {}, hidden.map((k) => h("li", {}, k.beklenen ? `${k.parca}. Olması gereken: ${k.beklenen}` : k.parca)))),
    ...[list("Bu modelde beklenen donanım", gear.map((g) => `${g.ozellik}: ${GEAR[g.durum]}${g.aciklama ? `. ${g.aciklama}` : ""}`))].flat(),
    all.length + gear.length > 0 && h("p", { class: "muted" }, "“Olması gereken” bilgisi Gemini'nin genel model bilgisidir, bu şasiye ait kayıt değildir. Boya ve değişen ancak ekspertizle kesinleşir."),
  ];
}

const ACT = { boyali: "boyalı", degisen: "değişen", ikisi: "boyalı ya da değişen" };
function renderAvoid(list, parts) {
  if (!list?.length) return [];
  const rows = list.map((a) => ({ a, hits: avoidHits(a, parts) })).sort((x, y) => y.hits.length - x.hits.length);
  return [h("h3", {}, "Bu modelde kaçınılması gereken boya ve değişenler"),
    ...rows.map(({ a, hits }) => h("div", { class: `risk ${hits.length ? "high" : ""}` }, h("span", { class: "tag" }, hits.length ? "İlanda var" : "Kaçının"),
      h("b", {}, `${a.parca}: ${ACT[a.islem] ?? ACT.ikisi}`), hits.length > 0 && h("p", {}, `İlanda: ${hits.join(", ")}`), h("p", {}, a.neden))),
    !parts && h("p", { class: "muted" }, "İlanda boya ve değişen bilgisi okunamadı; bu parçaları satıcıya sorun.")];
}

export function renderTech(ai, parts) {
  if (ai.techError) return [h("p", { class: "muted" }, `Motor ve şanzıman bilgisi alınamadı: ${ai.techError}`)];
  const t = ai.teknik;
  if (!t) return [];
  const NAME = { motor: "Motor", sanziman: "Şanzıman", elektrik: "Elektrik", ic_mekan: "İç mekân", kaporta: "Kaporta", diger: "Diğer" };
  const FOUND = { var: ["Bu araçta izi var", "high"], supheli: ["Bu araçta olabilir", "medium"], anlasilamaz: ["İlandan anlaşılamadı", ""], yok: ["Fotoğrafta izi yok", "ok"] };
  const rank = (a) => { const i = Object.keys(FOUND).indexOf(a.sonuc?.durum); return i < 0 ? 9 : i; };
  const chronic = [...t.arizalar].sort((a, b) => rank(a) - rank(b));
  const proof = (r) => [r.aciklama, r.foto > 0 && `(Fotoğraf ${r.foto})`, r.alinti && `İlanda: “${r.alinti}”`].filter(Boolean).join(" ");
  return [h("h3", {}, "Motor ve şanzıman"),
    h("p", {}, h("b", {}, "Motor: "), unitText(t.motor)), h("p", {}, h("b", {}, "Şanzıman: "), unitText(t.sanziman)),
    ...(t.arizalar.length ? [h("h3", {}, "Bu modelde bilinen kronik sorunlar"),
      t.kontrol === "hata" && h("p", { class: "muted" }, `Bu araçta aranamadı: ${t.kontrolHata}`),
      !t.kontrol && h("p", { class: "muted" }, "Bu araçta olup olmadığı henüz aranmadı."),
      ...chronic.map((a) => h("div", { class: `risk ${FOUND[a.sonuc?.durum]?.[1] ?? ""}` }, a.sonuc && h("span", { class: "tag" }, FOUND[a.sonuc.durum][0]), h("b", {}, `${NAME[a.bolum] ?? "Diğer"}: ${a.ariza}`),
        a.sonuc && proof(a.sonuc) && h("p", {}, proof(a.sonuc)),
        a.belirti && h("p", {}, `Belirtisi: ${a.belirti}`), a.kontrol && h("p", {}, h("em", {}, `Nasıl bakılır: ${a.kontrol}`)), a.soru && a.sonuc?.durum !== "yok" && h("p", {}, `Satıcıya sorun: ${a.soru}`)))] : []),
    ...renderAvoid(t.kacinilacak, parts),
    h("p", { class: "muted" }, "Sorun listesi genel model bilgisidir; “izi var” yazmayanlar bu araçta arıza olduğu anlamına gelmez. Fotoğrafta iz görünmemesi de sorunsuz olduğunu göstermez. Motor kodunu ruhsattan, şanzıman kodunu şasi numarasıyla yetkili servisten doğrulayın.")];
}

const VERDICT = { uygun: ["İncelemeye değer", "ok"], dikkatli: ["Dikkatli ilerleyin", "medium"], uzak_dur: ["Uzak durun", "high"] };
export function renderAi(ai, parts) {
  const v = VERDICT[ai.karar?.sonuc];
  return [v && h("div", { class: `risk ${v[1]}` }, h("span", { class: "tag" }, "Gemini'nin görüşü"), h("b", {}, v[0]), h("p", {}, ai.karar.gerekce)), h("p", {}, ai.ozet), list("Artılar", ai.artilar), list("Dikkat", ai.dikkat), renderTech(ai, parts), renderChecks(ai), list("Fotoğraflarda diğer bulgular", (ai.gorseller ?? []).map((g) => `Fotoğraf ${g.foto}: ${g.bulgu}`)),
    ai.photoFound != null && h("p", { class: "muted" }, photoNote(ai)), list("Pazarlıkta kullanabilecekleriniz", ai.pazarlik ?? []), list("Satıcıya sorun", ai.sorular),
    h("button", { onclick: async (e) => {
      const b = e.currentTarget;
      try { await navigator.clipboard.writeText(ai.sorular.join("\n")); b.textContent = "Kopyalandı"; }
      catch { b.textContent = "Kopyalanamadı"; }
    } }, "Soruları kopyala")].flat(3);
}

export const renderRisks = (risks) => risks.map((r) => h("div", { class: `risk ${r.level}` }, h("span", { class: "tag" }, LEVEL[r.level]), h("b", {}, r.title), h("p", {}, r.detail)));

// Renk tek başına anlam taşımaz; yön ok ve yazıyla da belirtilir. Yeniden eskiye sıralanır.
export function renderHistory(hist) {
  if (!hist?.length) return [h("p", { class: "muted" }, "TL fiyat okunamadığı için geçmiş tutulmuyor.")];
  const day = (t) => new Date(t).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
  const move = (a, b) => ({ dir: b < a ? "down" : "up", text: `${b < a ? "▼" : "▲"} ${money(Math.abs(b - a))} (%${(Math.abs(b - a) / a * 100).toLocaleString("tr-TR", { maximumFractionDigits: 1 })}) ${b < a ? "düştü" : "arttı"}` });
  const first = hist[0], last = hist.at(-1), max = Math.max(...hist.map((x) => x.price));
  const net = last.price !== first.price && move(first.price, last.price);
  return [h("div", { class: `ph-top ${net ? net.dir : ""}` }, h("span", { class: "ph-now" }, money(last.price)),
    h("span", { class: "ph-net" }, net ? `İlk görülenden beri ${net.text}` : hist.length > 1 ? "İlk görülen fiyata döndü" : "Henüz değişiklik görülmedi")),
  h("ol", { class: "ph-list" }, hist.map((x, i) => {
    const m = i > 0 && move(hist[i - 1].price, x.price);
    return h("li", { class: m ? m.dir : "" }, h("div", { class: "ph-row" }, h("b", {}, money(x.price)), h("span", {}, day(x.at))),
      h("div", { class: "ph-bar" }, h("i", { style: `width:${Math.max(4, Math.round(x.price / max * 100))}%` })),
      h("div", { class: "ph-move" }, m ? m.text : "İlk görülen fiyat"));
  }).reverse()),
  h("p", { class: "muted" }, "Eklentinin gördüğü fiyatlardır; ilk görülmeden önceki değişiklikleri içermez.")];
}
