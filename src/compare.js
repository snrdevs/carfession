import { fmt } from "./text.js";
import { kmPerYear, tramerInfo } from "./analysis.js";
import { avoidHits, partsFigure } from "./figure.js";
import { h, money, send, unitText } from "./ui.js";

const isFav = new URLSearchParams(location.search).get("liste") === "favori";
document.querySelector(isFav ? "#nav-fav" : "#nav-saved").classList.add("active");
const main = document.querySelector("main");
const date = (t) => new Date(t).toLocaleDateString("tr-TR");
const muted = (t) => h("span", { class: "text-body-secondary" }, t);
const badge = (t, tone) => h("span", { class: `badge text-bg-${tone}` }, t);
const count = (s, l) => s.risks.filter((r) => r.level === l).length;
const bullets = (items) => h("ul", { class: "mb-0 mt-1 ps-3 small" }, items.map((x) => h("li", {}, x)));

function group(title, n) {
  return h("tr", { class: "group" }, h("th", { colspan: n + 1, scope: "rowgroup" }, h("span", {}, title)));
}
// better: küçük olan iyidir. En iyi değer yalnızca renkle değil, yazıyla da belirtilir.
function row(name, items, get, better, bestText = "En iyi") {
  const vals = better ? items.filter((s) => !s.car.passive).map(better).filter((v) => v != null) : [];
  const best = vals.length > 1 && new Set(vals).size > 1 ? Math.min(...vals) : null;
  return h("tr", {}, h("th", { scope: "row" }, name), items.map((s) => {
    const top = best != null && !s.car.passive && better(s) === best;
    return h("td", { class: top ? "bg-success-subtle" : "" }, get(s), top && h("span", { class: "badge text-bg-success ms-2" }, bestText));
  }));
}

const ilanUrl = (s) => (/^https:\/\/www\.sahibinden\.com\//.test(s.car.url) ? s.car.url : null);
// Favori listesinden gelip hiç açılmamış ilanda "risk yok" izlenimi verilmez.
const full = (fn) => (s) => (s.basic ? muted("İlanı bir kez açınca dolar") : fn(s));
function head(s) {
  const url = ilanUrl(s);
  return h("th", { scope: "col" },
    h("a", { class: "d-block fw-semibold link-dark link-underline-opacity-25", href: url, target: "_blank", rel: "noreferrer" }, s.car.title || s.car.id),
    s.car.passive && badge(s.car.passive, "secondary"),
    h("div", { class: "fs-4 fw-semibold mt-1" }, money(s.car.price, s.car.currency ?? "TL")),
    h("div", { class: "small fw-normal text-body-secondary" }, !s.car.make ? "" : `${s.car.make} ${s.car.series} ${s.car.model}`));
}
function priceCell(s) {
  if (s.price.status !== "ok") return muted("Yeterli benzer ilan yok");
  const d = Math.round(s.price.diff * 100);
  const tone = s.price.diff < -0.25 ? "danger" : s.price.diff < -0.07 ? "success" : s.price.diff <= 0.07 ? "secondary" : "warning";
  return [badge(s.price.label, tone), h("div", { class: "small text-body-secondary mt-1" },
    `Ortanca ${money(s.price.median)}, ${d === 0 ? "aynı düzeyde" : `%${Math.abs(d)} ${d < 0 ? "düşük" : "yüksek"}`}`)];
}
function historyCell(s) {
  return s.history.map((x, i) => {
    const diff = i ? x.price - s.history[i - 1].price : 0;
    return h("div", { class: "small" }, `${date(x.at)}: ${money(x.price, s.car.currency)} `,
      diff !== 0 && h("span", { class: diff < 0 ? "text-success" : "text-danger" }, `(${diff < 0 ? "−" : "+"}${fmt(Math.abs(diff))})`));
  });
}
const partsCell = (s) => (s.car.parts ? partsFigure(s.car.parts) : muted("Bilgi yok"));
function riskCell(s) {
  const hi = count(s, "high"), mid = count(s, "medium");
  return [h("div", { class: "d-flex flex-wrap gap-1" }, hi > 0 && badge(`${hi} yüksek`, "danger"), mid > 0 && badge(`${mid} orta`, "warning"),
    hi + mid === 0 && muted("Yüksek ya da orta risk işareti yok")),
    hi > 0 && bullets(s.risks.filter((r) => r.level === "high").map((r) => r.title))];
}
function photoCell(s) {
  const k = s.ai?.kontrol ?? [];
  if (!k.length) return muted("İncelenmedi");
  const by = (d) => k.filter((x) => x.durum === d);
  const bad = [...by("sorunlu"), ...by("supheli")];
  return [h("div", { class: "d-flex flex-wrap gap-1" }, by("sorunlu").length > 0 && badge(`${by("sorunlu").length} sorunlu`, "danger"),
    by("supheli").length > 0 && badge(`${by("supheli").length} şüpheli`, "warning"), by("uygun").length > 0 && badge(`${by("uygun").length} uygun`, "success"),
    by("gorunmuyor").length > 0 && badge(`${by("gorunmuyor").length} görünmüyor`, "secondary")),
    bad.length > 0 && bullets(bad.map((x) => x.parca))];
}
function noteCell(s) {
  const t = h("textarea", { class: "form-control form-control-sm", rows: 3, placeholder: "Örn. satıcıyla konuşuldu", "aria-label": `Not: ${s.car.title}`,
    onchange: () => send("note", { id: s.car.id, note: t.value }).catch(fail) });
  t.value = s.note;
  return t;
}

async function draw() {
  const fav = isFav ? await send("favoritesGet") : null;
  const items = isFav ? fav?.items ?? [] : (await send("list")).sort((a, b) => a.savedAt - b.savedAt);
  document.querySelector("#list-name").textContent = isFav ? fav?.name ?? "Favori listesi" : "Kaydettiklerim";
  document.querySelector("#count").textContent = items.length ? `(${items.length} ilan)` : "";
  if (!items.length) return main.replaceChildren(h("div", { class: "card mx-auto mt-4", style: "max-width:32rem" }, h("div", { class: "card-body" },
    h("h2", { class: "h6" }, "Listeniz boş"), h("p", { class: "mb-0" }, isFav ? "Sahibinden'de bir favori listenizi açın; araçlar buraya kendiliğinden gelir." : "Bir otomobil ilanı açıp paneldeki “Karşılaştırmaya ekle” düğmesine basın."))));
  const n = items.length;
  main.replaceChildren(
    h("div", { class: "compare-wrap border rounded bg-white", tabindex: 0, role: "region", "aria-label": "Karşılaştırma tablosu" },
      h("table", { class: "compare table align-top mb-0" },
        h("thead", {}, h("tr", {}, h("td", { class: "corner" }), items.map(head))),
        h("tbody", {},
          group("Fiyat", n),
          row("İlan fiyatı", items, (s) => money(s.car.price, s.car.currency ?? "TL"), (s) => (s.car.currency === "TL" ? s.car.price : null), "En düşük"),
          row("Benzerlerine göre", items, full(priceCell)),
          row("Fiyat geçmişi", items, historyCell),
          group("Araç", n),
          row("Yıl", items, (s) => (s.car.year ? `${s.car.year}${s.car.yearGuess ? " (başlıktan)" : ""}` : "–"), (s) => (s.car.year && !s.car.yearGuess ? -s.car.year : null), "En yeni"),
          row("Kilometre", items, (s) => (s.car.km == null ? "–" : `${fmt(s.car.km)} km`), (s) => s.car.km, "En düşük"),
          row("Yıllık kullanım", items, (s) => (kmPerYear(s.car) == null ? "–" : `${fmt(kmPerYear(s.car))} km`)),
          row("Yakıt / vites", items, (s) => [s.car.fuel, s.car.gear].filter(Boolean).join(" / ") || "–"),
          row("Motor", items, (s) => (s.ai?.teknik ? unitText(s.ai.teknik.motor) : muted("İncelenmedi"))),
          row("Şanzıman", items, (s) => (s.ai?.teknik ? unitText(s.ai.teknik.sanziman) : muted("İncelenmedi"))),
          row("Kronik sorunlar", items, (s) => (s.ai?.teknik?.arizalar.length ? bullets(s.ai.teknik.arizalar.map((a) => a.ariza + ({ var: " (bu araçta izi var)", supheli: " (bu araçta olabilir)" }[a.sonuc?.durum] ?? ""))) : muted("–"))),
          row("Kimden", items, (s) => s.car.from || "–"),
          row("Konum", items, (s) => s.car.location || "–"),
          group("Durum", n),
          row("Ağır hasar", items, full((s) => (/^evet/i.test(s.car.heavyDamage) ? badge("Evet", "danger") : s.car.heavyDamage || muted("Belirtilmemiş")))),
          row("Tramer (satıcının beyanı)", items, full((s) => { const t = tramerInfo(s.car.description, s.car.price); return t?.total ? money(t.total) : t ? "Yok deniyor" : muted("Belirtilmemiş"); })),
          row("Boya / değişen", items, full(partsCell)),
          row("Kaçınılacak boya / değişen", items, (s) => {
            const list = s.ai?.teknik?.kacinilacak;
            if (!list?.length) return muted(list ? "Modele özgü bilgi yok" : "İncelenmedi");
            const hit = list.flatMap((a) => avoidHits(a, s.car.parts));
            return [hit.length > 0 && h("div", {}, badge("İlanda var", "danger"), ` ${[...new Set(hit)].join(", ")}`), bullets(list.map((a) => `${a.parca}: ${a.neden}`))];
          }),
          row("Risk işaretleri", items, full(riskCell)),
          row("Fotoğraf kontrolü", items, photoCell),
          group("Değerlendirme", n),
          row("Gemini'nin görüşü", items, (s) => { const v = { uygun: ["İncelemeye değer", "success"], dikkatli: ["Dikkatli ilerleyin", "warning"], uzak_dur: ["Uzak durun", "danger"] }[s.ai?.karar?.sonuc]; return v ? badge(...v) : muted("Yorum alınmadı"); }),
          row("Gemini özeti", items, (s) => (s.ai?.ozet ? h("div", { class: "small" }, s.ai.ozet) : muted("Yorum alınmadı"))),
          !isFav && row("Notunuz", items, noteCell),
          row("İşlem", items, (s) => isFav ? h("a", { class: "btn btn-outline-primary btn-sm", href: ilanUrl(s), target: "_blank", rel: "noreferrer" }, "İlanı aç") : h("button", { class: "btn btn-outline-danger btn-sm", "aria-label": `Listeden çıkar: ${s.car.title}`,
            onclick: () => send("remove", { id: s.car.id }).then(draw).catch(fail) }, "Listeden çıkar"))))),
    h("p", { class: "small text-body-secondary mt-2 mb-0" }, isFav ? "İlanları açtıktan sonra bu sayfayı yenileyin. Risk ve fotoğraf kontrolleri ekspertizin yerini tutmaz." : "Fiyat geçmişi, ilanı yeniden açtığınızda güncellenir. Risk ve fotoğraf kontrolleri ekspertizin yerini tutmaz."));
}
const fail = (e) => main.prepend(h("div", { role: "alert", class: "alert alert-danger" }, e.message));
document.querySelector("#options").addEventListener("click", () => send("open", { page: "options" }).catch(fail));
draw().catch(fail);
