(() => {
  // src/guard.js
  function guard() {
    if (globalThis.__ilanGuard) return globalThis.__ilanGuard;
    const g = globalThis.__ilanGuard = { onKey: null };
    const ours = (n) => n instanceof Element && n.hasAttribute("data-ilan-inceleme");
    for (const type of ["keydown", "keypress", "keyup", "beforeinput", "input", "paste", "cut", "copy", "focus", "blur", "focusin", "focusout"])
      addEventListener(type, (e) => {
        const inside = ours(e.target);
        if (!inside && !ours(e.relatedTarget) && !(g.onKey && type.startsWith("key"))) return;
        e.stopImmediatePropagation();
        if (type === "keydown") g.onKey?.(e, inside);
      }, true);
    return g;
  }
  guard();
})();
