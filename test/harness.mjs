// Eklentiyi sahte Chrome API'si ve örnek sayfalarla çalıştırır: node test/harness.mjs
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { DETAIL, FAV, FAV_REAL, SEARCH } from "./fixtures.js";

const STUB = `<script>
const attach = Element.prototype.attachShadow; Element.prototype.attachShadow = function () { return attach.call(this, { mode: "open" }); };
const L = []; const ls = () => JSON.parse(localStorage.ext || "{}");
window.chrome = { runtime: { id: "x", getURL: (p) => location.origin + "/" + p, getPlatformInfo() {},
  openOptionsPage: async () => { location.href = "/options.html"; }, onMessage: { addListener: (f) => L.push(f), removeListener: (f) => L.splice(L.indexOf(f), 1) },
  sendMessage: (m) => new Promise((ok) => L[0](structuredClone(m), { id: "x", url: location.href, tab: { id: 1 } }, (r) => ok(structuredClone(r)))) },
  windows: { create: async ({ url }) => { location.href = url; } },
  tabs: { sendMessage: async (id, m) => L.slice(1).forEach((f) => f(m)), create: async ({ url }) => { location.href = url; } }, action: { onClicked: { addListener() {} } },
  storage: { local: { get: async (k) => ({ [k]: ls()[k] }), set: async (o) => { localStorage.ext = JSON.stringify({ ...ls(), ...o }); },
    remove: async (k) => { const o = ls(); delete o[k]; localStorage.ext = JSON.stringify(o); } } } };
const real = window.fetch;
window.fetch = async (u, o) => {
  const url = String(u.url ?? u);
  if (url.includes("/x16_")) return new Response("", { status: 404 });
  if (url.includes("shbdn.com")) { const c = new OffscreenCanvas(2600, 1950), g = c.getContext("2d"); for (let i = 0; i < 3000; i++) { g.fillStyle = "hsl(" + i * 7 + " 70% 50%)"; g.fillRect((i * 97) % 2600, (i * 61) % 1950, 60, 60); } return new Response(await c.convertToBlob({ type: "image/jpeg", quality: 0.95 }), { headers: { "content-type": "image/jpeg" } }); }
  if (!url.includes("generativelanguage")) return real(u, o);
  await new Promise((r) => setTimeout(r, JSON.parse(o.body).contents[0].parts.length > 1 ? 2500 : 500));
  if (JSON.parse(o.body).contents[0].parts.length > 1) window.__photo = { url, parts: JSON.parse(o.body).contents[0].parts };
  window.__req = { url, body: JSON.parse(o.body) };
  if (!JSON.parse(o.body).generationConfig.responseSchema) { window.__chat = JSON.parse(o.body); return new Response("data: " + JSON.stringify({ candidates: [{ content: { parts: [{ text: "Fotoğraf 1'de sol çamurlukta ton farkı var gibi; ışıktan da olabilir.\\n- Boya kalınlık ölçümü isteyin.\\n- Çamurluk cıvatalarında anahtar izi arayın." }] }, finishReason: "STOP" }] }) + "\\n\\n"); }
  const text = JSON.stringify({ ozet: "Örnek özet.", karar: { sonuc: "uygun", gerekce: "Bilgiler tutarlı." }, pazarlik: ["Üç değişen parça var"], artilar: ["Dizel, otomatik"], dikkat: ["Hasar bilgisi çelişkili"], kontrol: [{ parca: "Kaput", durum: "uygun", beklenen: "Çamurlukla eşit aralık", gorulen: "Aralık eşit", foto: 2 }, { parca: "Kaput altı cıvata, etiket ve mastikler", durum: "supheli", beklenen: "Boyası bozulmamış cıvatalar", gorulen: "Menteşe cıvatasında anahtar izi olabilir", foto: 1 }, { parca: "Podye", durum: "uygun", beklenen: "Düz, fabrika punta izli", gorulen: "", foto: 0 }], teknik: { motor: { tip: "1.6 dizel, common rail, turbo", kod: "CLHA, CXXB", dayanak: "olasi" }, sanziman: { tip: "7 ileri kuru çift kavrama", kod: "DQ200", dayanak: "olasi" }, arizalar: [{ bolum: "sanziman", ariza: "Mekatronik ünite arızası", belirti: "Vites geçişinde vuruntu", kontrol: "Dur kalk trafikte deneyin", soru: "Mekatronik değişti mi?" }, { bolum: "ic_mekan", ariza: "Cam düğmesi çevresinin kırılması", belirti: "Yapıştırıcı izi", kontrol: "Düğmeyi oynatın", soru: "Kapı döşemesi onarıldı mı?" }], kacinilacak: [{ parca: "Tavan", islem: "ikisi", neden: "Örnek neden." }, { parca: "Motor kaputu", islem: "ikisi", neden: "Örnek: kaput yüksekte, ciddi ön darbeyi düşündürür." }] }, kronik: [{ no: 1, durum: "anlasilamaz", foto: 0, alinti: "", aciklama: "Fotoğraftan anlaşılmaz." }, { no: 2, durum: "var", foto: 2, alinti: "", aciklama: "Düğme çevresinde yapıştırıcı görünüyor." }], isaretler: [{ foto: 1, durum: "iyi", parca: "Kaput", aciklama: "Panel aralığı eşit.", box_2d: [100, 80, 420, 460] }, { foto: 1, durum: "kotu", parca: "Sol çamurluk", aciklama: "Ezik görünüyor.", box_2d: [520, 600, 760, 820] }, { foto: 2, durum: "supheli", parca: "Kapı", aciklama: "Ton farkı olabilir.", box_2d: [300, 300, 600, 700] }, { foto: 2, durum: "iyi", parca: "Genel", aciklama: "Kutusuz not.", box_2d: [] }], donanim: [{ ozellik: "Dijital klima", durum: "farkli", aciklama: "Manuel klima görünüyor" }], gorseller: [{ foto: 1, bulgu: "Kaputta ton farkı olabilir <img src=x onerror=alert(1)>" }], sorular: ["Tramer kaydı nedir?"] });
  return new Response("data: " + JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] }) + "\\n\\n");
};
</script><script src="/background.js"></script>`;
// Klavyeyi ve odağı kendine alan sayfa.
const TRAP = `<script src="/guard.js"></script><button id="page">sayfa</button><script>
window.__eaten = 0;
for (const t of ["keydown", "keypress"]) window.addEventListener(t, (e) => { window.__eaten++; e.preventDefault(); }, true);
const back = (e) => { if (e.target.id !== "page") document.querySelector("#page").focus(); };
document.addEventListener("focusin", back); document.querySelector("#page").addEventListener("blur", () => setTimeout(() => document.querySelector("#page").focus()));
</script>`;
const TYPES = { js: "text/javascript", css: "text/css", html: "text/html" };

createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const html = (s) => { res.setHeader("content-type", "text/html; charset=utf-8"); res.end(s); };
  if (path.startsWith("/ilan/")) return html(DETAIL.replace("<li>Sol Ön Kapı</li><li>Kaput</li>", "<li>Sol Arka Çamurluk</li><li>Sağ Arka Kapı</li><li>Sağ Arka Çamurluk</li></ul><ul><li>Lokal Boyalı Parçalar</li><li>Sağ Ön Kapı</li>").replace("<li>Sağ Ön Çamurluk</li>", "<li>Motor Kaputu</li><li>Sol Ön Kapı</li><li>Sol Arka Kapı</li>").replace("<body>", `<body>${req.url.includes("tuzak") ? TRAP : ""}${STUB}`).replace("</body>", '<script src="/content.js"></script></body>'));
  // Liste, gerçek sitede olabileceği gibi sonradan yüklenir.
  if (path === "/favori-ilanlar") return html(FAV.replace("<body>", `<body>${STUB}`).replace("<table>", "<template><table>").replace("</table>", `</table></template><script src="/content.js"></script><script>setTimeout(() => document.body.append(document.querySelector("template").content), 700)</script>`));
  if (path === "/favori-ilanlar/liste") return html(FAV_REAL.replace("<body>", `<body>${STUB}`).replace("</body>", '<script src="/content.js"></script></body>'));
  if (path === "/volkswagen-golf") return html(SEARCH.replace("<body>", `<body>${STUB}`).replace("</body>", '<script src="/content.js"></script></body>'));
  const name = path.slice(1);
  if (!/^[a-z.]+\.(js|css|html)$/.test(name)) { res.statusCode = 404; return res.end(); }
  const file = await readFile(new URL(`../extension/${name}`, import.meta.url), "utf8").catch(() => null);
  if (file == null) { res.statusCode = 404; return res.end(); }
  if (name.endsWith(".html")) return html(file.replace(/<body[^>]*>/, (m) => m + STUB));
  res.setHeader("content-type", `${TYPES[name.split(".").pop()]}; charset=utf-8`); res.end(file);
}).listen(4173, "127.0.0.1", () => console.log("http://localhost:4173/volkswagen-golf"));
