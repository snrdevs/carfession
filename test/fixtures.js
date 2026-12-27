// Sayfa yapısı, herkese açık eski ayrıştırıcılardaki seçicilere göre kurulmuş örnektir; gerçek sayfa kopyası değildir.
export const DETAIL_URL = "https://www.sahibinden.com/ilan/vasita-otomobil-volkswagen-hatasiz-boyasiz-golf-1234567890/detay";
export const SEARCH_URL = "https://www.sahibinden.com/volkswagen-golf?pagingOffset=20";
const li = (k, v) => `<li><strong>${k}</strong>&nbsp;<span>${v}</span></li>`;
export const DETAIL = `<!DOCTYPE html><html lang="tr"><body>
<div class="classifiedDetailTitle"><h1>HATASIZ BOYASIZ GOLF 1.6 TDI</h1></div>
<div class="classifiedInfo"><h3>850.000 TL <a>Kredi Teklifleri</a></h3><h2><a>İstanbul</a> / <a>Kadıköy</a> / <a>Moda Mh.</a></h2>
<ul class="classifiedInfoList">${li("İlan No", "1234567890")}${li("İlan Tarihi", "20 Aralık 2026")}${li("Marka", "Volkswagen")}${li("Seri", "Golf")}${li("Model", "1.6 TDI Comfortline")}${li("Yıl", "2016")}${li("Yakıt Tipi", "Dizel")}${li("Vites", "Otomatik")}${li("KM", "168.000")}${li("Ağır Hasar Kayıtlı", "Hayır")}${li("Plaka / Uyruk", "Türkiye (TR) Plakalı")}${li("Kimden", "Sahibinden")}</ul></div>
<div id="classifiedDescription"><p>Aracım ağır hasar kayıtlı, takas olmaz.</p><p>Kapora gönderene ayırırım.<br>Haciz, rehin yoktur. Tel 0532 123 45 67</p><img src=x onerror="window.__xss=1"></div>
<div class="gallery"><img src="https://i0.shbdn.com/photos/56/78/90/x5_1234567890abc.jpg"><img data-src="https://i0.shbdn.com/photos/56/78/90/thmb_1234567890abc.jpg"><img data-src="https://i0.shbdn.com/photos/56/78/90/thmb_1234567890def.jpg"></div><div class="similar"><img src="https://i0.shbdn.com/photos/11/11/11/thmb_9999999999zzz.jpg"></div>
<div><h3>Boya, Değişen</h3><ul><li class="pair-title">Boyalı Parçalar</li><li>Sol Ön Kapı</li><li>Kaput</li></ul><ul><li class="pair-title">Değişen Parçalar</li><li>Sağ Ön Çamurluk</li></ul></div>
</body></html>`;
const rows = [1150, 1180, 1200, 1210, 1230, 1260].map((p, i) =>
  `<tr class="searchResultsItem" data-id="20000000${i}"><td><img></td><td>1.6 TDI Comfortline</td><td>Temiz Golf</td><td>${2015 + (i % 3)}</td><td>${150 + i * 5}.000</td><td>${String(p).replace(/^1/, "1.")}.000 TL</td><td>İzmir</td></tr>`).join("");
export const SEARCH = `<!DOCTYPE html><html lang="tr"><body><table id="searchResultsTable"><thead><tr><td></td><td>Model</td><td>İlan Başlığı</td><td>Yıl</td><td>KM</td><td>Fiyat</td><td>İl / İlçe</td></tr></thead><tbody>${rows}<tr class="nativeAd"><td>reklam</td></tr></tbody></table></body></html>`;

// Gerçek favori sayfası görülmedi; iki farklı olası düzen denenir.
export const FAV_URL = "https://banaozel.sahibinden.com/favori-ilanlar/liste/1";
const fav = (id, slug, t, y, km, p) => `<tr><td><a href="https://www.sahibinden.com/ilan/${slug}-${id}/detay"><img alt="x"></a></td><td><a href="https://www.sahibinden.com/ilan/${slug}-${id}/detay">${t}</a><span>20 Aralık 2026</span></td><td>${y}</td><td>${km} km</td><td><del>2.000.000 TL</del><span>${p} TL</span></td></tr>`;
export const FAV = `<!DOCTYPE html><html lang="tr"><body><h1>Golf adayları</h1><table>${fav("1234567890", "vasita-otomobil-volkswagen-golf", "HATASIZ GOLF", 2016, "168.000", "850.000")}${fav("1234567891", "vasita-otomobil-volkswagen-golf", "Temiz Golf 1.4 TSI", 2018, "95.000", "1.150.000")}${fav("1234567892", "emlak-konut-satilik", "Daire", 2020, "1", "5.000.000")}</table></body></html>`;
export const FAV_CARDS = `<!DOCTYPE html><html lang="tr"><body><div><div class="c"><a href="/ilan/vasita-otomobil-fiat-egea-1234567893/detay">Egea 1.3</a><p>Yıl: 2019</p><p>KM: 120.500</p><b>720.000 TL</b></div></div></body></html>`;

// Kullanıcının gönderdiği gerçek sayfa iskeletine göre kurulmuş favori listesi.
const K = "favorite-classified-list-card";
const card = (id, t, crumb, p, st = "live", stText = "Yayında") => ["mobile", "desktop"].map((v) => `<div class="${K} hidden-${v === "mobile" ? "desktop" : "mobile"} ${K}--clickable"><div class="${K}__${v === "mobile" ? "mobile" : "main"}-row">
<a class="${K}__${v === "mobile" ? "mobile-link" : "left"}" href="https://www.sahibinden.com/${id}"><img class="${K}__image" src="https://i0.shbdn.com/photos/00/00/00/${id}abc.jpg" alt="${t}">
<div class="${K}__info"><div class="${K}__title"> ${t} </div>${v === "desktop" ? `<div class="${K}__breadcrumb">${crumb.map((c) => `<span> ${c} </span>`).join("<i></i>")}</div>` : ""}<p class="${K}__status ${K}__status--${st}"> ${stText} </p>${v === "mobile" ? `<span class="${K}__price"> ${p} TL </span>` : ""}</div></a>
${v === "desktop" ? `<div class="${K}__right"><span class="${K}__price"> ${p} TL </span></div>` : ""}</div></div>`).join("");
export const FAV_REAL = `<!DOCTYPE html><html lang="tr"><body><div class="favorite-classified-list-redesign__list">${card("1234567890", "2004 / HATASIZ / Megane", ["Vasıta", "Otomobil", "Renault", "Megane", "1.6 Sedan", "Authentique"], "350.000")}${card("1234567895", "^^ 2009 Corsa 1.3 ^^", ["Vasıta", "Otomobil", "Opel", "Corsa", "1.3", "Essentia"], "420.000")}${card("200000000", "Temiz araba", ["Vasıta", "Otomobil", "Volkswagen", "Golf", "1.6 TDI", "Comfortline"], "300.000", "passive", "Yayında Değil")}${card("1234567897", "Kiralık daire 2020", ["Emlak", "Konut"], "20.000")}</div></body></html>`;
