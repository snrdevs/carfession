// Görselin ekranda gerçekten çizildiği alan; "contain" ve "cover" boşlukları hesaba katılır.
export function drawnBox(rect, nw, nh, fit) {
  if (!nw || !nh || !["contain", "cover", "scale-down", "none"].includes(fit)) return { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
  const inside = Math.min(rect.width / nw, rect.height / nh);
  const k = fit === "cover" ? Math.max(rect.width / nw, rect.height / nh) : fit === "contain" ? inside : fit === "none" ? 1 : Math.min(1, inside);
  return { x: rect.left + (rect.width - nw * k) / 2, y: rect.top + (rect.height - nh * k) / 2, w: nw * k, h: nh * k };
}

// Ekrandaki iki nokta -> görsele göre 0-1 kutu.
export function toRegion(a, b, img) {
  const cut = (v) => Math.min(1, Math.max(0, v));
  const x1 = cut((Math.min(a.x, b.x) - img.x) / img.w), x2 = cut((Math.max(a.x, b.x) - img.x) / img.w);
  const y1 = cut((Math.min(a.y, b.y) - img.y) / img.h), y2 = cut((Math.max(a.y, b.y) - img.y) / img.h);
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}
