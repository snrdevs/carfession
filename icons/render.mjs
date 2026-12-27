// SVG çizimlerinden PNG ikonları üretir: npm run icons
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { Resvg } from "@resvg/resvg-js";
await mkdir("extension/icons", { recursive: true });
for (const n of [16, 32, 48, 128]) {
  const svg = await readFile(n <= 32 ? "icons/icon-small.svg" : "icons/icon.svg", "utf8");
  await writeFile(`extension/icons/${n}.png`, new Resvg(svg, { fitTo: { mode: "width", value: n } }).render().asPng());
}
