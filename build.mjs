import { build } from "esbuild";
import { copyFile } from "node:fs/promises";
await build({
  entryPoints: Object.fromEntries(["background", "guard", "content", "compare", "options", "analysis"].map((n) => [n, `src/${n === "analysis" ? "view" : n}.js`])),
  outdir: "extension", bundle: true, format: "iife", target: "chrome116", charset: "utf8",
  loader: { ".css": "text" }, legalComments: "none", logLevel: "info",
});
// Eklenti sayfaları uzaktan dosya yüklemez; Bootstrap paketin içine kopyalanır.
await copyFile("node_modules/bootstrap/dist/css/bootstrap.min.css", "extension/bootstrap.min.css");
