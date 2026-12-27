// Türkçe metni karşılaştırma için sadeleştirir: küçük harf + aksansız.
export function fold(s) {
  return String(s ?? "")
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g")
    .replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c")
    .replace(/â/g, "a").replace(/î/g, "i").replace(/û/g, "u");
}

export const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

// "123.000 km", "1.250.000 TL" -> sayı
export function toInt(s) {
  const m = String(s ?? "").match(/\d{1,3}(?:[.\s]\d{3})+|\d+/);
  return m ? Number(m[0].replace(/\D/g, "")) : null;
}

export const fmt = (n) => (n == null ? "–" : new Intl.NumberFormat("tr-TR").format(n));

// Telefon, plaka ve e-posta yapay zekâya gönderilmeden önce maskelenir.
export function redact(s) {
  return String(s ?? "")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[e-posta]")
    .replace(/(?:\+?90[\s.-]?)?\(?0?5\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}(?!\d)/g, "[telefon]")
    .replace(/\b(?:0[1-9]|[1-7]\d|8[01])\s?[A-ZÇĞİÖŞÜ]{1,3}\s?\d{2,5}\b/g, "[plaka]");
}
