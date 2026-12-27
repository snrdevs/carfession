import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { isDetailUrl, isFavoritesUrl, parseDetail, pageOutline, parseFavorites, parseSearch } from "../src/parser.js";
import { assessPrice, findRisks } from "../src/analysis.js";
import { drawnBox, toRegion } from "../src/box.js";
import { chat, photoRefs, checkChronic, buildInput, isPhotoUrl, pickPhotos, markPhotos, readStream, reviewWithGemini, toBox } from "../src/ai.js";
import { redact, toInt } from "../src/text.js";
import { findPositives, marketDiffs, tramerInfo } from "../src/analysis.js";
import { readPhotos } from "../src/parser.js";
import { avoidHits, partKey, partStates } from "../src/figure.js";
import * as F from "./fixtures.js";

const dom = (s) => new JSDOM(s).window.document;
const car = parseDetail(dom(F.DETAIL), F.DETAIL_URL);
const comps = parseSearch(dom(F.SEARCH), F.SEARCH_URL).map((c) => ({ ...c, seen: Date.now() }));
const NOW = new Date("2026-12-27");
const base = { ...car, title: "Golf", heavyDamage: "Hayır", parts: { painted: [], local: [], changed: [] } };
const titles = (over) => findRisks({ ...base, ...over }, null, NOW).map((r) => r.title);

test("ilan alanları okunur", () => {
  assert.equal(car.id, "1234567890"); assert.equal(car.price, 850000); assert.equal(car.km, 168000);
  assert.equal(car.year, 2016); assert.equal(car.location, "İstanbul / Kadıköy / Moda Mh.");
  assert.deepEqual(car.parts.painted, ["Sol Ön Kapı", "Kaput"]); assert.deepEqual(car.parts.changed, ["Sağ Ön Çamurluk"]);
});
test("bilinen sınıflar yoksa etiketlerden okunur", () => {
  const c = parseDetail(dom(F.DETAIL.replace("classifiedInfoList", "yeniTasarim")), F.DETAIL_URL);
  assert.equal(c.make, "Volkswagen"); assert.equal(c.km, 168000);
});
test("otomobil olmayan ilan yok sayılır", () => assert.equal(parseDetail(dom("<h1>Kiralık daire</h1>"), F.DETAIL_URL), null));
test("arama satırları okunur, reklam atlanır", () => {
  assert.equal(comps.length, 6); assert.equal(comps[0].price, 1150000);
  assert.equal(comps[0].name, "volkswagen golf 1.6 tdi comfortline");
});
test("fiyat ortancayla kıyaslanır", () => {
  const p = assessPrice(car, comps);
  assert.equal(p.status, "ok"); assert.equal(p.median, 1205000); assert.ok(p.sameModel); assert.ok(p.diff < -0.25);
});
test("az, eski ya da başka seri veriyle fiyat hükmü verilmez", () => {
  assert.equal(assessPrice(car, comps.slice(0, 3)).status, "few");
  assert.equal(assessPrice(car, comps.map((c) => ({ ...c, seen: 0 }))).status, "few");
  assert.equal(assessPrice({ ...car, series: "Polo" }, comps).status, "few");
  assert.equal(assessPrice({ ...car, currency: "EUR" }, comps).status, "no-price");
});
test("örnek ilandaki çelişkiler yakalanır", () => {
  const t = findRisks(car, assessPrice(car, comps), NOW).map((r) => r.title);
  for (const x of ["Kapora / ön ödeme geçiyor", "Ağır hasar bilgisi çelişkili", "Fiyat benzerlerinin çok altında",
    "Başlık boyasız diyor, ilan boyalı gösteriyor", "Başlık değişensiz diyor, ilan değişen gösteriyor"]) assert.ok(t.includes(x), x);
  assert.match(findRisks(car, null, NOW).find((r) => /Kapora/.test(r.title)).detail, /“Kapora gönderene ayırırım”/);
  assert.ok(!t.includes("Borç, rehin ya da haciz ifadesi"));
});
for (const [d, bad] of [
  ["Kapora almıyorum, gelip görün", /Kapora/], ["Ağır hasar kaydı yoktur", /hasar geç|çelişkili/], ["Pert değildir", /hasar geç|çelişkili/],
  ["Boya, değişen, ağır hasar yok", /hasar geç|çelişkili/], ["Motor ve şanzıman arızası yoktur", /Motor/],
  ["Hava yastıkları açılmamış", /Hava/], ["Ağır hasar kayıtlı değil", /hasar geç|çelişkili/], ["Motorda masraf yok", /Motor/],
]) test(`yanlış alarm vermez: ${d}`, () => assert.ok(!titles({ description: d }).some((t) => bad.test(t)), titles({ description: d }).join()));
for (const [d, want] of [
  ["Araç ağır hasar kayıtlıdır, masrafı yok", /çelişkili/], ["Hava yastıkları açıldı", /Hava/], ["Üzerinde haciz var", /haciz/],
  ["KM düşürülmüştür", /güvenilir/], ["Motor arızalı", /Motor/], ["Kaporayı gönderen alır", /Kapora/],
]) test(`yakalar: ${d}`, () => assert.ok(titles({ description: d }).some((t) => want.test(t)), titles({ description: d }).join()));
test("kişisel veri maskelenir", () => {
  assert.equal(redact("Ara 0532 123 45 67 veya +905321234567, a@b.com, 34 ABC 123"), "Ara [telefon] veya [telefon], [e-posta], [plaka]");
  const s = buildInput(car, null, findRisks(car, null, NOW));
  assert.ok(!s.includes("0532")); assert.ok(!s.includes("1234567890"));
});
test("yalnızca bu ilanın fotoğrafları, büyük boyu önce", () => {
  const p = "https://i0.shbdn.com/photos/56/78/90/";
  const want = (n) => ["x16_", "big_", "x5_", "thmb_"].map((s) => `${p}${s}1234567890${n}.jpg`);
  assert.deepEqual(car.photos, [want("abc"), want("def")]);
});
test("yabancı adresten görsel indirilmez", () => {
  assert.ok(isPhotoUrl("https://i0.shbdn.com/a.jpg"));
  for (const u of ["http://i0.shbdn.com/a.jpg", "https://evilshbdn.com/a.jpg", "https://shbdn.com.evil.io/a.jpg", "x"]) assert.ok(!isPhotoUrl(u), u);
});
const sse = (...e) => e.map((x) => "data: " + JSON.stringify(x) + "\r\n\r\n").join("");
const part = (text, finishReason, extra) => ({ candidates: [{ content: { parts: [{ text, ...extra }] }, finishReason }] });
const ANSWER = JSON.stringify({ ozet: "Ö", artilar: [], dikkat: [], sorular: ["S"], gorseller: [{ foto: 1, bulgu: "Çizik" }, { foto: 9, bulgu: "Yok" }],
  kontrol: [{ parca: "Kaput", durum: "supheli", beklenen: "b", gorulen: "g", foto: 2 }, { parca: "Podye", durum: "uygun", beklenen: "b", gorulen: "g", foto: 0 }, { parca: "X", durum: "uydurma", beklenen: "", gorulen: "", foto: 1 }],
  teknik: { motor: { tip: "1.6 dizel", kod: "CXXB", dayanak: "ilan" }, sanziman: { tip: "7 ileri çift kavrama", kod: "", dayanak: "ilan" }, arizalar: [{ bolum: "sanziman", ariza: "Mekatronik", belirti: "", kontrol: "" }] },
  donanim: [{ ozellik: "Klima", durum: "var", aciklama: "" }] });
test("akış birleştirilir, düşünce parçası atlanır", () =>
  assert.equal(readStream(sse(part("düşünce", undefined, { thought: true }), part(ANSWER.slice(0, 20)), part(ANSWER.slice(20), "STOP"))).ozet, "Ö"));
test("yarım, engelli ve bozuk yanıt hata verir", () => {
  assert.throws(() => readStream(sse(part("{", "MAX_TOKENS"))), /yarım/); assert.throws(() => readStream(sse(part("{"))), /yarım/);
  assert.throws(() => readStream(sse({ promptFeedback: { blockReason: "SAFETY" } })), /reddetti/);
  assert.throws(() => readStream(sse(part("{", "STOP"))), /okunamadı/); assert.throws(() => readStream(sse(part("", "SAFETY"))), /vermedi/);
});
test("Gemini isteği fotoğrafları içerir, küçük boya geri düşer, hatalar çevrilir", async (t) => {
  let body, headers, status = 200, photoFail = false, tech = 0, techFail = false; const seen = [];
  t.mock.method(globalThis, "fetch", async (u, o) => {
    if (u.includes("shbdn")) return u.includes("1234567890def") && !u.includes("thmb_") ? new Response("", { status: 404 }) : new Response(new Uint8Array([1, 2]), { headers: { "content-type": "image/jpeg" } });
    const b = JSON.parse(o.body); headers = o.headers;
    if (u.includes("3.8-flash")) { tech++; if (techFail) return new Response("", { status: 503 }); }
    if (b.contents[0].parts.length > 1) { body = b; if (photoFail) return new Response("", { status: 503 }); }
    return status === 200 ? new Response(sse(part(ANSWER, "STOP"))) : new Response(JSON.stringify({ error: { message: "x" } }), { status });
  });
  const r = await reviewWithGemini("k", car, null, [], (x) => seen.push(x));
  assert.equal(seen[0].ozet, "Ö"); assert.equal(r.photoCount, 2); assert.deepEqual(r.gorseller.map((g) => g.foto), [1]);
  assert.deepEqual(r.kontrol.map((k) => k.durum), ["supheli", "gorunmuyor"]); assert.equal(r.donanim.length, 1);
  assert.equal(r.teknik.motor.dayanak, "olasi"); assert.equal(r.teknik.sanziman.dayanak, "bilinmiyor"); assert.equal(tech, 1);
  techFail = true; assert.equal((await reviewWithGemini("k", car, null, [])).teknik.motor.kod, "CXXB"); techFail = false;
  const y = await reviewWithGemini("k", { ...car, description: "Motor kodu CXXB" }, null, []); assert.equal(y.teknik.motor.dayanak, "ilan");
  const parts = body.contents[0].parts;
  assert.equal(parts.filter((p) => p.inlineData).length, 2); assert.equal(parts[2].inlineData.data, "AQI=");
  assert.ok(!parts[0].text.includes("shbdn")); assert.equal(headers["x-goog-api-key"], "k");
  assert.equal(body.generationConfig.mediaResolution, "MEDIA_RESOLUTION_HIGH");
  assert.equal(body.generationConfig.thinkingConfig.thinkingLevel, "low");
  photoFail = true; const pf = await reviewWithGemini("k", car, null, []); assert.equal(pf.ozet, "Ö"); assert.match(pf.photoError, /biraz sonra/); photoFail = false;
  status = 429; await assert.rejects(reviewWithGemini("k", car, null, []), /sınırına/);
  status = 403; await assert.rejects(reviewWithGemini("k", car, null, []), /geçersiz/);
});
test("düşünme düzeyi desteklenmezse onsuz yeniden denenir", async (t) => {
  const sent = [], stages = [];
  t.mock.method(globalThis, "fetch", async (u, o) => {
    const g = JSON.parse(o.body).generationConfig; sent.push(!!g.thinkingConfig);
    return g.thinkingConfig ? new Response(JSON.stringify({ error: { message: "thinking level not supported" } }), { status: 400 }) : new Response(sse(part(ANSWER, "STOP")));
  });
  const r = await reviewWithGemini("k", { ...car, photos: [] }, null, [], (x) => stages.push(x.ozet));
  assert.deepEqual([...sent].sort(), [false, false, false, true, true, true]); assert.equal(r.photoCount, 0); assert.ok(stages.length && stages.every((x) => x === "Ö"));
});
test("fotoğraf seçimi galeriye yayılır", () => {
  const p = pickPhotos(Array(30).fill([]));
  assert.equal(new Set(p).size, 12); assert.equal(p[0], 1); assert.equal(p.at(-1), 30); assert.deepEqual(pickPhotos([[], []]), [1, 2]);
});
test("işaret kutusu çevrilir, geçersiz kutu atılır", () => {
  assert.deepEqual(toBox([100, 200, 300, 600]), { x: 200, y: 100, w: 400, h: 200 });
  assert.equal(toBox([-50, 0, 100, 1200]).w, 1000);
  for (const b of [null, [1, 2, 3], [300, 0, 100, 500], [0, 0, 1000, 1000], [1, "a", 3, 4]]) assert.equal(toBox(b), null);
});
test("işaretleme güçlü modelden hızlıya düşer, gönderilmeyen fotoğraf atılır", async (t) => {
  const used = [];
  const m = (foto, durum) => ({ foto, durum, parca: "Kaput", aciklama: "a", box_2d: [1, 1, 100, 100] });
  t.mock.method(globalThis, "fetch", async (u) => { used.push(u.match(/models\/([^:]+)/)[1]);
    return used.length === 1 ? new Response("", { status: 503 }) : new Response(sse(part(JSON.stringify({ isaretler: [m(3, "kotu"), m(4, "iyi"), m(3, "baska")] }), "STOP"))); });
  const r = await markPhotos("k", car, [{ n: 3, mime: "image/jpeg", buf: new Uint8Array([1]).buffer }]);
  assert.deepEqual(used, ["gemini-3.8-flash", "gemini-3.5-flash-lite"]); assert.deepEqual(r.map((x) => [x.foto, x.durum]), [[3, "kotu"]]);
});
test("parça adları şemaya eşlenir", () => {
  const want = { "Motor Kaputu": "kaput", "Kaput": "kaput", "Tavan": "tavan", "Bagaj Kapağı": "bagaj", "Ön Tampon": "tampon-on", "Arka Tampon": "tampon-arka",
    "Sol Ön Kapı": "sol-on-kapi", "Sağ Arka Kapı": "sag-arka-kapi", "Sağ Ön Çamurluk": "sag-on-camurluk", "Sol Arka Çamurluk": "sol-arka-camurluk", "Podye": null };
  for (const [n, k] of Object.entries(want)) assert.equal(partKey(n), k, n);
  assert.deepEqual(partStates({ changed: ["Motor Kaputu"], painted: ["Sağ Arka Kapı"], local: ["Sağ Ön Kapı"] }), { "sag-on-kapi": "local", "sag-arka-kapi": "painted", kaput: "changed" });
});
test("favori listesi okunur, emlak ve eski fiyat atlanır", () => {
  assert.ok(isFavoritesUrl(F.FAV_URL)); assert.ok(!isFavoritesUrl("https://banaozel.sahibinden.com/mesajlar"));
  const f = parseFavorites(dom(F.FAV), F.FAV_URL);
  assert.deepEqual(f.map((x) => [x.id, x.title, x.year, x.km, x.price]), [["1234567890", "HATASIZ GOLF", 2016, 168000, 850000], ["1234567891", "Temiz Golf 1.4 TSI", 2018, 95000, 1150000]]);
  const [c] = parseFavorites(dom(F.FAV_CARDS), F.FAV_URL);
  assert.deepEqual([c.year, c.km, c.price, c.url], [2019, 120500, 720000, "https://www.sahibinden.com/ilan/vasita-otomobil-fiat-egea-1234567893/detay"]);
});
test("kaçınılacak parça ilandakiyle eşleşir", () => {
  const p = { changed: ["Motor Kaputu"], painted: ["Sağ Arka Kapı"], local: ["Sol Ön Kapı"] };
  const hit = (parca, islem) => avoidHits({ parca, islem }, p);
  assert.deepEqual(hit("Motor kaputu", "ikisi"), ["Motor Kaputu (değişen)"]); assert.deepEqual(hit("Motor kaputu", "boyali"), []);
  assert.deepEqual(hit("Arka kapı", "ikisi"), ["Sağ Arka Kapı (boyalı)"]); assert.deepEqual(hit("Ön kapı", "boyali"), ["Sol Ön Kapı (lokal boyalı)"]);
  assert.deepEqual(hit("Tavan", "ikisi"), []); assert.deepEqual(hit("Podye ve şasi", "ikisi"), []); assert.deepEqual(avoidHits({ parca: "Tavan", islem: "ikisi" }, null), []);
});
test("tramer tutarı yalnızca hasar bağlamında okunur", () => {
  const t = (s, p) => tramerInfo(s, p)?.total ?? (tramerInfo(s, p)?.clean ? "temiz" : null);
  for (const [s, w] of [["hasarsız ama 12 bin tramer var", 12000], ["Tramer 15,5 bin TL", 15500], ["Tramer kaydı 5.000 TL, 7.500 TL", 12500], ["tramer: 8500", 8500],
    ["168.000 km, tramer yok, fiyat 850.000 TL", "temiz"], ["Hasar kaydı yoktur", "temiz"], ["Tramersiz araç", "temiz"], ["2016 model 168.000 km hasarsız", "temiz"],
    ["Kaza 2019 yılında oldu", null], ["Fiyat 850.000 TL", null], ["Toplam 20 bin tramer", 20000], ["Kazanç için 50 bin TL", null]]) assert.equal(t(s), w, s);
  assert.equal(t("850.000 TL hasar kaydı sorun", 850000), null);
});
test("açıklama çelişkisi, küçümseyen ifade ve olumlu beyan", () => {
  const car = (description, parts = null) => ({ title: "Golf", description, parts, heavyDamage: "Hayır", km: 100000, year: 2016, price: 900000, currency: "TL", plate: "" });
  const has = (c, re) => findRisks(c, null).some((r) => re.test(r.title));
  const p = { painted: ["Kaput"], local: [], changed: [] };
  assert.ok(has(car("Aracım boyasızdır.", p), /Açıklama boyasız/)); assert.ok(!has(car("Kaput hariç boyasız.", p), /Açıklama boyasız/));
  assert.ok(has(car("Tramer sigorta şişirmesidir"), /küçümseyen/)); assert.ok(has(car("Podyede düzeltme var"), /Podye/));
  assert.ok(!has(car("Podye şase işlemsiz. Podye ve şasede işlem yok"), /Podye/)); assert.ok(has(car("Tramer 60 bin TL"), /^Tramer: 60\.000/));
  assert.deepEqual(findPositives(car("Boyasız, değişensiz, tramersiz. İlk sahibinden", p)), ["İlk sahibinden", "Değişensiz", "Tramer / hasar kaydı yok"]);
});
test("arama satırı aynı modelin ortancasıyla kıyaslanır", () => {
  const c = Array.from({ length: 6 }, (_, i) => ({ id: String(i), name: "golf 1.6", year: 2016, km: 100000, price: i ? 1000000 : 900000, seen: Date.now() }));
  assert.equal(marketDiffs([c[0]], c)["0"].diff, -0.1); assert.equal(marketDiffs([c[0]], c.slice(0, 5))["0"], null);
});
test("mega-photo-img görseli ilk denenir, sıra korunur", () => {
  const d = dom('<img src="https://i0.shbdn.com/p/thmb_123456aaa.jpg"><img src="https://i0.shbdn.com/p/thmb_123456bbb.jpg"><div class="mega-photo-img"><img src="https://i0.shbdn.com/p/mega_123456bbb.jpg"></div><div class="mega-photo-img"><img src="https://kotu.example/p/mega_123456ccc.jpg"></div>');
  const p = readPhotos(d, "123456", "https://www.sahibinden.com/");
  assert.equal(p[1][0], "https://i0.shbdn.com/p/mega_123456bbb.jpg"); assert.ok(p[1].length > 3); assert.ok(!p.some((u) => /^https:\/\/kotu/.test(u[0])));
});
test("kronik sorun yalnızca dayanağı varsa bu araçta var sayılır", async (t) => {
  const kronik = [{ no: 1, durum: "var", foto: 1, alinti: "", aciklama: "Yapıştırıcı izi" }, { no: 2, durum: "var", foto: 9, alinti: "", aciklama: "x" }, { no: 3, durum: "supheli", foto: 0, alinti: "Vites vuruntusu var", aciklama: "x" }, { no: 4, durum: "yok", foto: 0, alinti: "vites", aciklama: "x" }];
  t.mock.method(globalThis, "fetch", async () => new Response("data: " + JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ kronik }) }] }, finishReason: "STOP" }] }) + "\n\n"));
  const car = parseDetail(dom(F.DETAIL), F.DETAIL_URL); car.description = "Hafif vites vuruntusu var.";
  const tek = { arizalar: ["a", "b", "c", "d", "e"].map((ariza) => ({ ariza, belirti: "" })) };
  const r = await checkChronic("k", car, tek, Promise.resolve([{ n: 1, mime: "image/jpeg", buf: new ArrayBuffer(4) }]));
  assert.deepEqual(r.arizalar.map((a) => a.sonuc.durum), ["var", "anlasilamaz", "supheli", "anlasilamaz", "anlasilamaz"]); assert.equal(r.kontrol, "tamam");
});
test("favori: bağlantısız satır, kısa adres ve sayfa iskeleti", () => {
  const row = (id, extra, img = "") => `<div class="card" ${extra}>${img}<h3>Megane ${id}</h3><span>2004</span><span>210.000 km</span><b>300.000 TL</b></div>`;
  const d = dom("<main>" + row("1234567801", 'data-classified-id="1234567801"') + row("x", "", '<img src="https://i0.shbdn.com/photos/1/2/3/thmb_1234567802abc.jpg">')
    + row("y", "", '<a href="https://www.sahibinden.com/1234567803">Megane y</a>') + '<div data-id="1234567804"><b>5.000.000 TL</b><span>Daire</span></div></main>');
  assert.deepEqual(parseFavorites(d, F.FAV_URL).map((x) => [x.id, x.year, x.km, x.price]).sort(), ["1234567801", "1234567802", "1234567803"].map((i) => [i, 2004, 210000, 300000]));
  const o = pageOutline(d, F.FAV_URL + "?folderId=73");
  assert.match(o, /class="card"/); assert.doesNotMatch(o, /Megane|300\.000|12345678|folderId/);
});
test("gerçek favori kartları okunur", () => {
  const f = parseFavorites(dom(F.FAV_REAL.replaceAll("200000000", "2000000000")), F.FAV_URL);
  assert.deepEqual(f.map((x) => [x.id, x.make, x.series, x.model, x.year, x.price, x.passive]), [["1234567890", "Renault", "Megane", "1.6 Sedan Authentique", 2004, 350000, ""],
    ["1234567895", "Opel", "Corsa", "1.3 Essentia", 2009, 420000, ""], ["2000000000", "Volkswagen", "Golf", "1.6 TDI Comfortline", null, 300000, "Yayında Değil"]]);
  assert.ok(isDetailUrl(f[0].url)); assert.ok(!isDetailUrl("https://www.sahibinden.com/volkswagen-golf"));
});
test("sohbet: fotoğraf numarası, akış, bağlam ve yedek model", async (t) => {
  for (const [s, w] of [["Fotoğraf 3'te tampon", [3]], ["fotoğraf 3 ve 5 aynı mı", [3, 5]], ["4. fotoğrafta çizik", [4]], ["7 numaralı foto", [7]], ["2016 model mi", []]]) assert.deepEqual(photoRefs(s), w, s);
  const sent = []; let fail = true;
  const ev = (text, finishReason) => "data: " + JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason }] }) + "\r\n\r\n";
  t.mock.method(globalThis, "fetch", async (u, o) => { sent.push({ u, b: JSON.parse(o.body) }); if (fail) { fail = false; return new Response("{}", { status: 503 }); } return new Response(ev("**Evet**, ") + ev("olabilir.", "STOP")); });
  const car = parseDetail(dom(F.DETAIL), F.DETAIL_URL), seen = [];
  const ask = (h, p = []) => chat("k", { car, price: null, risks: [], analysis: { ozet: "Ö" } }, h, p, (x) => seen.push(x));
  const r = await ask([{ role: "user", text: "Tel 0532 123 45 67 mi?" }, { role: "model", text: "Hayır" }, { role: "user", text: "Boyalı mı?" }], [{ n: 3, mime: "image/jpeg", buf: new ArrayBuffer(4) }]);
  assert.equal(r, "Evet, olabilir."); assert.ok(seen.includes("Evet, ")); assert.equal(sent.length, 2); assert.notEqual(sent[0].u, sent[1].u);
  const c = sent[1].b.contents; assert.deepEqual(c.map((x) => x.role), ["user", "model", "user"]); assert.doesNotMatch(JSON.stringify(c), /0532/); assert.match(JSON.stringify(c), /Fotoğraf 3:/); assert.equal(sent[1].b.generationConfig.responseSchema, undefined);
  t.mock.method(globalThis, "fetch", async () => new Response("{}", { status: 403 })); await assert.rejects(ask([{ role: "user", text: "x" }]), /geçersiz/);
});
test("seçilen bölge görsele göre hesaplanır, taşan kısım kırpılır", () => {
  const b = drawnBox({ left: 0, top: 0, width: 1000, height: 500 }, 400, 400, "contain");
  assert.deepEqual(b, { x: 250, y: 0, w: 500, h: 500 });
  assert.deepEqual(toRegion({ x: 500, y: 250 }, { x: 375, y: 125 }, b), { x: 0.25, y: 0.25, w: 0.25, h: 0.25 });
  assert.deepEqual(toRegion({ x: 0, y: -50 }, { x: 500, y: 900 }, b), { x: 0, y: 0, w: 0.5, h: 1 });
});
test("sayılar", () => { assert.equal(toInt("1.250.000 TL"), 1250000); assert.equal(toInt("-"), null); });
