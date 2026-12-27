(() => {
  // src/text.js
  var fmt = (n) => n == null ? "–" : new Intl.NumberFormat("tr-TR").format(n);

  // src/ui.js
  async function send(type, data = {}) {
    const r = await chrome.runtime.sendMessage({ type, ...data });
    if (!r?.ok) throw new Error(r?.error || "Eklentiyle bağlantı kesildi, sayfayı yenileyin.");
    return r.data;
  }

  // src/options.js
  var $ = (s) => document.querySelector(s);
  var say = (t) => {
    $("#status").textContent = t;
  };
  async function refresh() {
    const s = await send("settings");
    $("#state").textContent = s.hasKey ? "Kayıtlı bir anahtar var." : "Kayıtlı anahtar yok.";
    $("#comps").textContent = `${fmt(s.comps)} ilan fiyatı kayıtlı.`;
  }
  var run = (fn, done) => async (e) => {
    e.preventDefault();
    try {
      await fn();
      await refresh();
      say(done);
    } catch (x) {
      say(x.message);
    }
  };
  $("form").addEventListener("submit", run(async () => {
    const key = $("#key").value.trim();
    if (!key) throw new Error("Anahtar boş.");
    await send("setKey", { key });
    $("#key").value = "";
  }, "Anahtar kaydedildi."));
  $("#removeKey").addEventListener("click", run(() => send("setKey", { key: "" }), "Anahtar silindi."));
  $("#clear").addEventListener("click", run(() => send("clearComps"), "Fiyat verisi silindi."));
  refresh().catch((e) => say(e.message));
})();
