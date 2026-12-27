import { fold } from "./text.js";
import { h } from "./ui.js";

const KIND = {
  original: { name: "Orijinal", color: "#c9c9c9", code: "" },
  local: { name: "Lokal boyalı", color: "#ff9646", code: "LB" },
  painted: { name: "Boyalı", color: "#3f83c9", code: "B" },
  changed: { name: "Değişen", color: "#ff5f38", code: "D" },
};

// "Sol Ön Kapı", "Motor Kaputu" gibi adları şemadaki parçaya eşler; tanınmayan ad null döner.
export function partKey(name) {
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

export function partStates(parts) {
  const out = {};
  for (const kind of ["local", "painted", "changed"]) for (const n of parts[kind]) { const k = partKey(n); if (k) out[k] = kind; }
  return out;
}

function s(tag, attrs, ...kids) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}

// Orta sütun: d çizimi, [x, y] harf yeri.
const MIDDLE = {
  "tampon-on": ["M182 141H291Q295 141 295 145V163Q295 167 291 167H182Q178 167 178 163V145Q178 141 182 141Z", [236, 155]],
  kaput: ["M183 184Q236 172 290 184Q296 222 297 265Q236 245 176 265Q177 222 183 184Z", [236, 222]],
  tavan: ["M196 352H276V412H196Z", [236, 382]],
  bagaj: ["M179 465Q236 477 293 465L292 490Q236 507 181 490Z", [236, 484]],
  "tampon-arka": ["M182 511H291Q295 511 295 515V533Q295 537 291 537H182Q178 537 178 533V515Q178 511 182 511Z", [236, 525]],
};
// Sol taraf; sağ taraf bunun aynadaki görüntüsüdür.
const SIDE = {
  "on-camurluk": ["M87 183H110L118 192V227Q106 211 87 212Z", [102, 199]],
  "on-kapi": ["M87 267Q112 266 117 245Q158 280 175 355L87 341Z", [111, 303]],
  "arka-kapi": ["M87 345L174 359L173 411L121 433Q113 411 87 408Z", [111, 387]],
  "arka-camurluk": ["M87 462Q108 461 117 447V490H111L108 496H97L94 490H87Z", [103, 475]],
};
const SHELL = "M83 180H122L141 250Q172 300 177 356L175 414L122 496H83Z";
const GLASS = ["M134 268Q160 300 170 351L134 344Z", "M134 358L169 364L168 408L134 421Z", "M134 429L166 416L138 449Z"];
const MIRROR = "translate(473 0) scale(-1 1)";

function drawing(states, label) {
  const svg = s("svg", { viewBox: "60 124 353 432", width: "190", role: "img", "aria-label": label, style: "display:block;max-width:100%;height:auto" });
  const letters = [];
  const piece = (key, title, d, x, y) => {
    const k = KIND[states[key] ?? "original"];
    if (k.code) letters.push(s("text", { x, y, fill: "#fff", "font-size": 15, "font-weight": 700, "font-family": "system-ui,sans-serif", "text-anchor": "middle", "dominant-baseline": "central" }, k.code));
    return s("path", { d, fill: k.color, stroke: "#dcdcdc", "stroke-width": 3, "stroke-linejoin": "round", "data-part": key }, s("title", {}, `${title}: ${k.name}`));
  };
  svg.append(s("path", { d: "M176 262Q188 300 191 350V414Q188 450 176 466L172 492Q236 512 300 492L297 466Q284 450 281 414V350Q284 300 297 262Q236 240 176 262Z", fill: "#dcdcdc" }),
    s("path", { d: "M182 270Q236 250 291 270Q281 305 278 349H194Q191 305 182 270Z", fill: "#fff" }),
    s("path", { d: "M195 416H278Q281 446 287 462Q236 473 185 462Q192 446 195 416Z", fill: "#fff" }));
  const TITLE = { "tampon-on": "Ön tampon", kaput: "Motor kaputu", tavan: "Tavan", bagaj: "Bagaj kapağı", "tampon-arka": "Arka tampon",
    "on-camurluk": "ön çamurluk", "on-kapi": "ön kapı", "arka-kapi": "arka kapı", "arka-camurluk": "arka çamurluk" };
  for (const [key, [d, [x, y]]] of Object.entries(MIDDLE)) svg.append(piece(key, TITLE[key], d, x, y));
  for (const [side, name] of [["sol", "Sol"], ["sag", "Sağ"]]) {
    const g = s("g", side === "sag" ? { transform: MIRROR } : {}, s("path", { d: SHELL, fill: "#dcdcdc" }));
    for (const [key, [d, [x, y]]] of Object.entries(SIDE)) g.append(piece(`${side}-${key}`, `${name} ${TITLE[key]}`, d, side === "sag" ? 473 - x : x, y));
    for (const d of GLASS) g.append(s("path", { d, fill: "#fff" }));
    for (const cy of [237, 436]) g.append(s("circle", { cx: 87, cy, r: 24, fill: "#dcdcdc", stroke: "#fff", "stroke-width": 2 }));
    svg.append(g);
  }
  svg.append(...letters); // harfler aynalanmasın diye en üste ayrı çizilir
  return svg;
}

// Şema, renk açıklaması ve metin. Bilgi okunamadıysa yalnızca metin.
export function partsFigure(parts) {
  if (!parts) return h("p", { style: "margin:0" }, "İlanda boya ve değişen bilgisi okunamadı.");
  const lines = ["changed", "painted", "local"].filter((k) => parts[k].length).map((k) => [k, `${KIND[k].name} (${parts[k].length}): ${parts[k].join(", ")}`]);
  const text = lines.length ? lines.map(([, t]) => t).join(". ") : "Boyalı ya da değişen parça işaretlenmemiş";
  const box = (k) => h("span", { style: `display:inline-block;width:11px;height:11px;margin-right:5px;background:${KIND[k].color}` });
  return h("div", {},
    h("div", { style: "display:flex;flex-wrap:wrap;gap:2px 10px;font-size:12px;margin-bottom:6px" }, Object.keys(KIND).map((k) => h("span", {}, box(k), KIND[k].name))),
    drawing(partStates(parts), `Araç şeması. ${text}`),
    h("ul", { style: "list-style:none;margin:8px 0 0;padding:0;font-size:13px" }, lines.length ? lines.map(([k, t]) => h("li", {}, box(k), t)) : h("li", {}, text)));
}

// Modele özgü sakıncalı parçanın ilandaki karşılığı: "Motor Kaputu (değişen)" gibi. Tarafı belirtilmeyen ad iki yanı da kapsar.
export function avoidHits(avoid, parts) {
  if (!parts) return [];
  const bare = (n) => (partKey(n) ?? partKey(`sol ${n}`))?.replace(/^(sol|sag)-/, "");
  const key = bare(avoid.parca);
  const kinds = { boyali: ["painted", "local"], degisen: ["changed"] }[avoid.islem] ?? ["changed", "painted", "local"];
  return key ? kinds.flatMap((k) => parts[k].filter((n) => bare(n) === key).map((n) => `${n} (${KIND[k].name.toLocaleLowerCase("tr")})`)) : [];
}
