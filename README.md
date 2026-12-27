<img src="extension/icons/128.png" width="96" alt="Carfession ikonu">

# Carfession

*Car + confession: arabanın itirafı.*

Sahibinden.com'da açtığınız otomobil ilanının yanında risk işaretlerini, fiyat karşılaştırmasını ve isteğe bağlı Gemini yorumunu (metin ve fotoğraflar) gösteren Chrome/Edge eklentisi. Yalnızca sizin açtığınız sayfaları okur; kendiliğinden sayfa açmaz ya da ilan taramaz.

## Kurulum
1. Sürümler (Releases) sayfasından `carfession-….zip` dosyasını indirip kalıcı bir klasöre çıkarın.
2. `chrome://extensions` (Edge: `edge://extensions`) sayfasında **Geliştirici modu**nu açın.
3. **Paketlenmemiş öğe yükle** ile çıkardığınız klasörü seçin (depoyu klonladıysanız `extension` klasörünü).
4. Gemini yorumu için eklentinin ayarlarına API anahtarı ekleyin (https://aistudio.google.com). Ücretsiz katmanda içerik Google ürünlerini geliştirmek için kullanılabilir.

## Kullanım
- Aynı modelin arama sonuçlarında birkaç sayfa gezin; satırlardaki fiyatlar bu bilgisayara kaydedilir.
- Bir ilan açın; panel sağ altta görünür. **Karşılaştırmaya ekle** ile listeye alın.
- **Detaylı analiz** yeni pencerede açılır; en çok 16 fotoğrafta iyi, şüpheli ve kötü yerleri işaretler, Gemini yorumunu da kendiliğinden alır. Sonuç saklanır, yeniden açınca istek harcanmaz.
- Pencerenin üstünde Gemini'ye ilanla ilgili soru sorabilirsiniz; konuşma ilanla birlikte bu bilgisayarda saklanır.
- İlanda büyük fotoğrafı açınca **Bölge seç ve Gemini'ye sor** düğmesi çıkar; bölgeyi fareyle çizip sorunuzu yazın.
- Sahibinden'de bir favori listenizi açın; sayfada görünen araçlar panelde kendiliğinden karşılaştırılır.
- Arama sonuçlarında fiyatın altında benzerlerine göre fark ve son görülen fiyat değişimi yazar.
- Araç çubuğundaki eklenti simgesi karşılaştırma tablosunu açar.

## Sınırlar
- Risk işaretleri kelime kurallarına dayanır; ekspertizin ve tramer sorgusunun yerini tutmaz.
- Fiyat karşılaştırması ilan fiyatlarıyladır, en az 5 benzer ilan ister.
- Yorum için en çok 12 fotoğraf gönderilir; fotoğraflardaki plaka ve yüzler maskelenmez.
- Kronik sorunların çoğu (ses, vuruntu, yağ tüketimi) fotoğraftan anlaşılamaz; bunlar için satıcıya sorulacak soru verilir.
- Motor/şanzıman kodları ve kronik arızalar Gemini'nin genel bilgisidir; ruhsat ve şasi numarasıyla doğrulanmalıdır.
- Sayfa okunamazsa `src/parser.js` güncellenmelidir.

## Esinlenilen projeler
Tramer tutarı, fiyat geçmişi ve arama sayfası etiketleri fikri zeitgeist352/sahibinden-arac-analiz; karar ve pazarlık önerisi fikri muratclkdev/sahibinden-ilan-analiz-araci projesinden. Kod kopyalanmadı.

Sahibinden.com ya da Google ile bağlantılı değildir.

## Geliştirme
`npm install`, `npm run build`, `npm test`. İkonlar `icons/` içindeki SVG'lerden `npm run icons` ile üretilir. Örnek sayfalarla denemek için: `node test/harness.mjs`.
