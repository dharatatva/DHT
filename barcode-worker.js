/* DukaanSathi Smart Retail POS — zxing-cpp WASM Barcode Web Worker (v57)
 * Offloads 1D/2D barcode decoding (EAN-13, EAN-8, UPC-A/E, Code-128, Code-39, ITF, QR, DataMatrix)
 * completely off the main thread for 60fps camera fluidity on budget Android devices.
 */

const ZXING_VERSION = "2.1.0";
const ZXING_CDN_BASES = [
  `https://cdn.jsdelivr.net/npm/zxing-wasm@${ZXING_VERSION}/dist`,
  `https://unpkg.com/zxing-wasm@${ZXING_VERSION}/dist`
];

let zxingReady = false;
let zxingInitPromise = null;
let activeCdnBase = ZXING_CDN_BASES[0];

const RETAIL_READER_OPTIONS = {
  tryHarder: true,
  tryRotate: true,
  tryInvert: true,
  tryDownscale: true,
  formats: [
    "EAN-13",
    "EAN-8",
    "UPC-A",
    "UPC-E",
    "Code128",
    "Code39",
    "ITF",
    "QRCode",
    "DataMatrix"
  ],
  maxNumberOfSymbols: 1
};

async function initZxingWasm() {
  if (zxingReady) return true;
  if (zxingInitPromise) return zxingInitPromise;

  zxingInitPromise = (async () => {
    let loaded = false;
    for (const base of ZXING_CDN_BASES) {
      try {
        importScripts(`${base}/iife/reader/index.js`);
        if (self.ZXingWASM && typeof self.ZXingWASM.readBarcodesFromImageData === "function") {
          activeCdnBase = base;
          loaded = true;
          break;
        }
      } catch (e) {}
    }
    if (!loaded || !self.ZXingWASM) return false;

    try {
      if (typeof self.ZXingWASM.prepareZXingModule === "function") {
        await self.ZXingWASM.prepareZXingModule({
          overrides: {
            locateFile: (path, prefix) => {
              if (path && path.endsWith(".wasm")) {
                return `${activeCdnBase}/reader/${path}`;
              }
              return (prefix || "") + path;
            }
          },
          fireImmediately: true
        });
      }
      zxingReady = true;
      return true;
    } catch (e) {
      return false;
    }
  })();

  const ok = await zxingInitPromise;
  if (!ok) zxingInitPromise = null;
  return ok;
}

self.onmessage = async (ev) => {
  const msg = ev && ev.data ? ev.data : {};
  const id = msg.id;

  if (msg.type === "INIT") {
    const ok = await initZxingWasm();
    self.postMessage({ id, type: "INIT_RESULT", ok, engine: ok ? "zxing-cpp-wasm" : "none" });
    return;
  }

  if (msg.type === "DECODE") {
    const ok = await initZxingWasm();
    if (!ok || !msg.buffer || !msg.width || !msg.height) {
      self.postMessage({ id, type: "DECODE_RESULT", ok: false, code: "" });
      return;
    }
    try {
      const clamped = new Uint8ClampedArray(msg.buffer);
      const imgData = new ImageData(clamped, msg.width, msg.height);
      const results = await self.ZXingWASM.readBarcodesFromImageData(imgData, RETAIL_READER_OPTIONS);
      if (Array.isArray(results) && results.length > 0 && results[0] && results[0].text) {
        self.postMessage({
          id,
          type: "DECODE_RESULT",
          ok: true,
          code: String(results[0].text).trim(),
          format: String(results[0].format || "")
        });
        return;
      }
      self.postMessage({ id, type: "DECODE_RESULT", ok: true, code: "" });
    } catch (err) {
      self.postMessage({ id, type: "DECODE_RESULT", ok: false, code: "" });
    }
  }
};
