import { h } from "./ui.js";
import { guard } from "./guard.js";
import { toRegion } from "./box.js";
import css from "./region.css";

// Sayfanın açtığı büyük fotoğrafın da üstünde kalması için üst katmanda (popover) açılır.
export function layer(...kids) {
  const host = h("div", { popover: "manual", "data-ilan-inceleme": "" });
  host.attachShadow({ mode: "closed" }).append(h("style", {}, css), ...kids);
  document.documentElement.append(host);
  // Yazarken ok tuşları sayfadaki fotoğrafı değiştirmesin.
  for (const ev of ["keydown", "keyup", "keypress", "click", "pointerdown", "mousedown", "wheel"]) host.addEventListener(ev, (e) => e.stopPropagation());
  const raise = () => { try { host.hidePopover(); } catch { /* kapalı */ } try { host.showPopover(); } catch { /* eski tarayıcı: z-index yeter */ } };
  raise();
  document.addEventListener("fullscreenchange", raise);
  return { host, raise, close() { document.removeEventListener("fullscreenchange", raise); host.remove(); } };
}

const TIPS = ["Burada boya ya da değişen izi var mı?", "Bu bir hasar mı?", "Bu normal mi?"];

// img: { x, y, w, h } ekran alanı. ask(region, turns, onText) yanıt metnini döndürür.
export function pickRegion(img, ask) {
  const sel = h("div", { class: "sel" }), hint = h("div", { class: "hint" }, "Sormak istediğiniz bölgeyi fareyle çizin. Vazgeçmek için Esc.");
  const frame = h("div", { class: "frame", style: `left:${img.x}px;top:${img.y}px;width:${img.w}px;height:${img.h}px` });
  sel.hidden = true; sel.style.display = "none";
  const stage = h("div", { class: "stage" }, frame, sel, hint);
  const top = layer(stage);
  let from = null, pop = null, busy = false, box = null, submit = null;
  const keys = guard();
  const close = () => { if (keys.onKey === onKey) keys.onKey = null; removeEventListener("resize", close); top.close(); };
  function onKey(e, inside) {
    if (e.key === "Escape") { e.preventDefault(); return close(); }
    if (!pop) return;
    // Sayfa odağı geri çektiyse tuş yine soru kutusuna gider.
    if (!inside) box.focus();
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && (!inside || box.matches(":focus"))) { e.preventDefault(); submit(); }
  }
  keys.onKey = onKey; addEventListener("resize", close);
  stage.addEventListener("wheel", (e) => { if (!pop?.contains(e.target)) e.preventDefault(); }, { passive: false });

  const point = (e) => ({ x: e.clientX, y: e.clientY });
  const place = (r) => Object.assign(sel.style, { display: "block", left: `${img.x + r.x * img.w}px`, top: `${img.y + r.y * img.h}px`, width: `${r.w * img.w}px`, height: `${r.h * img.h}px` });
  const reset = () => { pop?.remove(); pop = box = null; from = null; sel.style.display = "none"; hint.style.display = ""; };
  stage.addEventListener("pointerdown", (e) => {
    if (pop || e.button) return;
    e.preventDefault(); from = point(e); stage.setPointerCapture(e.pointerId); hint.style.display = "none";
  });
  stage.addEventListener("pointermove", (e) => { if (from && !pop) place(toRegion(from, point(e), img)); });
  stage.addEventListener("pointercancel", () => { if (!pop) reset(); });
  stage.addEventListener("pointerup", (e) => {
    if (!from || pop) return;
    const r = toRegion(from, point(e), img); from = null;
    if (r.w * img.w < 12 || r.h * img.h < 12) return reset(); // yanlışlıkla tıklama
    place(r); open(r);
  });

  function open(r) {
    let turns = [];
    const log = h("div", { class: "log", role: "log" }), err = h("p", { class: "err", role: "alert" });
    const input = h("textarea", { maxlength: 2000, "aria-label": "Seçtiğiniz bölge hakkında sorunuz", placeholder: "Seçtiğiniz bölgede ne gördünüz, neyi merak ediyorsunuz?" });
    const tips = h("div", { class: "row" }, TIPS.map((t) => h("button", { type: "button", onclick: () => go(t) }, t)));
    const ok = h("button", { type: "button", class: "primary", onclick: () => go(input.value) }, "Gemini'ye sor");
    const redo = h("button", { type: "button", onclick: () => !busy && reset() }, "Yeniden seç");
    const bubble = (m) => h("div", { class: `msg ${m.role}` }, m.text);
    async function go(text) {
      text = text.trim();
      if (!text || busy) return;
      busy = true; ok.disabled = redo.disabled = true; err.textContent = ""; input.value = ""; tips.remove();
      const next = [...turns, { role: "user", text }], live = bubble({ role: "model", text: "Gemini bölgeyi inceliyor…" });
      log.append(bubble(next.at(-1)), live); log.scrollTop = log.scrollHeight; fit();
      try {
        const answer = await ask(r, next, (t) => { live.textContent = t || "Gemini bölgeyi inceliyor…"; log.scrollTop = log.scrollHeight; fit(); });
        live.textContent = answer; turns = [...next, { role: "model", text: answer }];
      } catch (e) { live.previousSibling.remove(); live.remove(); err.textContent = e.message; input.value ||= text; }
      busy = false; ok.disabled = redo.disabled = false; fit(); input.focus();
    }
    box = input; submit = () => go(input.value);
    pop = h("div", { class: "pop", role: "dialog", "aria-label": "Seçilen bölgeyi Gemini'ye sor" },
      h("header", {}, h("b", {}, "Seçtiğiniz bölgeyi sorun"), h("button", { type: "button", onclick: close }, "Kapat")), log, tips, input, h("div", { class: "row" }, ok, redo), err);
    // Seçimin yanına, sığmazsa öbür yanına; ekranın dışına taşmaz.
    const fit = () => {
      if (!pop) return;
      const x1 = img.x + r.x * img.w, x2 = x1 + r.w * img.w, w = pop.offsetWidth, hh = pop.offsetHeight;
      const x = x2 + 12 + w <= innerWidth - 8 ? x2 + 12 : x1 - 12 - w >= 8 ? x1 - 12 - w : innerWidth - w - 8;
      pop.style.left = `${Math.max(8, x)}px`; pop.style.top = `${Math.max(8, Math.min(img.y + r.y * img.h, innerHeight - hh - 8))}px`;
    };
    // Boşluğa tıklamak yazma odağını düşürmesin.
    pop.addEventListener("mousedown", (e) => { if (!e.target.closest("button, textarea, .log")) e.preventDefault(); });
    stage.append(pop); fit(); input.focus();
  }
  return close;
}
