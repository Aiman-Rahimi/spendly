// Receipt reading in the browser. Everything is served from /ocr on this site
// (see scripts/copy-ocr.mjs): no image or text leaves the device.
import type { Worker } from "tesseract.js";

type Progress = (stage: "loading" | "reading", pct: number) => void;

let worker: Promise<Worker> | null = null;
let report: Progress = () => {};

function getWorker() {
  if (!worker) {
    worker = import("tesseract.js").then(async ({ createWorker, PSM }) => {
      const w = await createWorker("eng", 1, {
        workerPath: "/ocr/worker.min.js",
        corePath: "/ocr",
        langPath: "/ocr/lang",
        logger: (m) => {
          if (m.status === "recognizing text") report("reading", Math.round(m.progress * 100));
          else report("loading", Math.round((m.progress ?? 0) * 100));
        },
      });
      // One block, so a price at the far right stays on the same line as its item.
      await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: "1", user_defined_dpi: "300" });
      return w;
    });
    worker.catch(() => {
      worker = null;
    });
  }
  return worker;
}

/** Scales a photo to a size OCR reads well, in grey, with the contrast stretched. */
export async function prepareImage(file: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  const target = Math.min(2000, Math.max(1100, bmp.width));
  const scale = target / bmp.width;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = img.data;
  const grey = new Uint8ClampedArray(px.length / 4);
  const hist = new Uint32Array(256);
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const v = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000;
    grey[j] = v;
    hist[grey[j]]++;
  }
  // Stretch between the 2nd and 98th percentiles: faded thermal paper becomes black on white.
  const total = grey.length;
  let lo = 0;
  let hi = 255;
  for (let acc = 0, v = 0; v < 256; v++) if ((acc += hist[v]) > total * 0.02) { lo = v; break; }
  for (let acc = 0, v = 255; v >= 0; v--) if ((acc += hist[v]) > total * 0.02) { hi = v; break; }
  const span = Math.max(1, hi - lo);
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const v = ((grey[j] - lo) * 255) / span;
    px[i] = px[i + 1] = px[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export async function readReceipt(image: HTMLCanvasElement | Blob, onProgress: Progress) {
  report = onProgress;
  onProgress("loading", 0);
  const w = await getWorker();
  const canvas = image instanceof HTMLCanvasElement ? image : await prepareImage(image);
  const { data } = await w.recognize(canvas);
  return data.text;
}

/** Draws a receipt for people who want to try scanning without one to hand. */
export function sampleReceipt(today: Date) {
  const d = today;
  const date = `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
  const lines: [string, string?][] = [
    ["KEDAI RUNCIT MESRA"],
    ["No. 12, Jalan Mawar 3, Taman Melati"],
    ["TAX INVOICE"],
    [`Date: ${date}  18:42`],
    [""],
    ["GARDENIA ORIGINAL 400G", "4.20"],
    ["SUSU SEGAR 1L", "7.90"],
    ["TELUR GRED A 30 BIJI", "15.60"],
    ["BERAS 5KG", "23.50"],
    ["MILO KOTAK 2 X 3.50", "7.00"],
    ["PANADOL ACTIFAST", "12.90"],
    ["SABUN BASUH 2KG", "18.90"],
    [""],
    ["SUBTOTAL", "90.00"],
    ["ROUNDING", "0.00"],
    ["TOTAL", "90.00"],
    ["CASH", "100.00"],
    ["CHANGE", "10.00"],
    [""],
    ["TERIMA KASIH"],
  ];
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 80 + lines.length * 50;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#111";
  ctx.font = "34px 'Courier New', Courier, monospace";
  lines.forEach(([left, right], i) => {
    const y = 70 + i * 50;
    if (right === undefined) {
      ctx.textAlign = "center";
      ctx.fillText(left, canvas.width / 2, y);
    } else {
      ctx.textAlign = "left";
      ctx.fillText(left, 50, y);
      ctx.textAlign = "right";
      ctx.fillText(right, canvas.width - 50, y);
    }
  });
  return canvas;
}
