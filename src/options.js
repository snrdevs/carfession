import { fmt } from "./text.js";
import { send } from "./ui.js";
const $ = (s) => document.querySelector(s);
const say = (t) => { $("#status").textContent = t; };
async function refresh() {
  const s = await send("settings");
  $("#state").textContent = s.hasKey ? "Kayıtlı bir anahtar var." : "Kayıtlı anahtar yok.";
  $("#comps").textContent = `${fmt(s.comps)} ilan fiyatı kayıtlı.`;
}
const run = (fn, done) => async (e) => { e.preventDefault(); try { await fn(); await refresh(); say(done); } catch (x) { say(x.message); } };
$("form").addEventListener("submit", run(async () => {
  const key = $("#key").value.trim();
  if (!key) throw new Error("Anahtar boş.");
  await send("setKey", { key }); $("#key").value = "";
}, "Anahtar kaydedildi."));
$("#removeKey").addEventListener("click", run(() => send("setKey", { key: "" }), "Anahtar silindi."));
$("#clear").addEventListener("click", run(() => send("clearComps"), "Fiyat verisi silindi."));
refresh().catch((e) => say(e.message));
