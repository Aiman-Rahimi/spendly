// Copies the OCR engine, its worker and the English model into public/ocr,
// so receipt scanning runs from this site with no third-party CDN.
import { copyFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const out = join(process.cwd(), "public", "ocr");
mkdirSync(join(out, "lang"), { recursive: true });

const pkgDir = (name) => dirname(require.resolve(`${name}/package.json`));
const tess = pkgDir("tesseract.js");
const core = dirname(require.resolve("tesseract.js-core/package.json", { paths: [tess] }));
const eng = pkgDir("@tesseract.js-data/eng");

copyFileSync(join(tess, "dist", "worker.min.js"), join(out, "worker.min.js"));
for (const f of readdirSync(core)) if (f.endsWith(".wasm.js")) copyFileSync(join(core, f), join(out, f));
const model = join(eng, "4.0.0_best_int", "eng.traineddata.gz");
if (existsSync(model)) copyFileSync(model, join(out, "lang", "eng.traineddata.gz"));
console.log("OCR files copied to public/ocr");
