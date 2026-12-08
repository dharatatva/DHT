/* DukaanSathi Smart Retail POS — ONNX Runtime Web + Quantized DINOv2-small AI Vision Worker (v75)
 * Runs fine-grained visual embedding extraction (384-dim CLS + Patch blend) completely off the main thread
 * for 60fps camera fluidity and 100% offline Cache API persistence after initial ~22 MB download.
 */

const ORT_VERSION = "1.19.2";
const ORT_CDN_BASES = [
  `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist`,
  `https://unpkg.com/onnxruntime-web@${ORT_VERSION}/dist`
];

const MODEL_CACHE_NAME = "dukaansathi-ai-models-v1";
const MODEL_CACHE_KEY = "https://dukaansathi.local/models/dinov2-small-q8.onnx";
const DEFAULT_MODEL_URLS = [
  "https://huggingface.co/Xenova/dinov2-small/resolve/main/onnx/model_quantized.onnx",
  "https://hf-mirror.com/Xenova/dinov2-small/resolve/main/onnx/model_quantized.onnx"
];

const IMAGENET_MEAN = [0.485, 0.456, 0.406];
const IMAGENET_STD = [0.229, 0.224, 0.225];
const IMG_SIZE = 224;
const PIXEL_COUNT = IMG_SIZE * IMG_SIZE;

let ortLoaded = false;
let activeOrtBase = ORT_CDN_BASES[0];
let ortSession = null;
let sessionInputName = "pixel_values";
let initPromise = null;
let modelCachedOffline = false;
const floatInputBuf = new Float32Array(3 * PIXEL_COUNT);

function postProgress(pct, loadedMB, totalMB, stage) {
  try {
    self.postMessage({
      type: "PROGRESS",
      pct: Math.max(0, Math.min(100, Math.round(pct || 0))),
      loadedMB: Number((loadedMB || 0).toFixed(1)),
      totalMB: Number((totalMB || 0).toFixed(1)),
      stage: stage || "downloading"
    });
  } catch (e) {}
}

function loadOrtRuntime() {
  if (ortLoaded && self.ort) return true;
  for (const base of ORT_CDN_BASES) {
    try {
      importScripts(`${base}/ort.min.js`);
      if (self.ort && self.ort.InferenceSession) {
        activeOrtBase = base;
        if (self.ort.env && self.ort.env.wasm) {
          self.ort.env.wasm.wasmPaths = `${base}/`;
          // Single-threaded WASM SIMD works on EVERY static host (zero COOP/COEP SharedArrayBuffer errors)
          self.ort.env.wasm.numThreads = 1;
          self.ort.env.wasm.simd = true;
          self.ort.env.wasm.proxy = false;
        }
        ortLoaded = true;
        return true;
      }
    } catch (e) {}
  }
  return false;
}

async function hasCachedModel() {
  if (typeof caches === "undefined") return false;
  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    const hit = await cache.match(MODEL_CACHE_KEY);
    return !!(hit && hit.ok);
  } catch (e) {
    return false;
  }
}

async function readCachedModelBytes() {
  if (typeof caches === "undefined") return null;
  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    const hit = await cache.match(MODEL_CACHE_KEY);
    if (!hit || !hit.ok) return null;
    const buf = await hit.arrayBuffer();
    if (buf && buf.byteLength > 1000000) {
      modelCachedOffline = true;
      return new Uint8Array(buf);
    }
  } catch (e) {}
  return null;
}

async function saveModelBytesToCache(u8Bytes) {
  if (typeof caches === "undefined" || !u8Bytes || u8Bytes.byteLength < 1000000) return;
  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    const res = new Response(u8Bytes, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(u8Bytes.byteLength)
      }
    });
    await cache.put(MODEL_CACHE_KEY, res);
    modelCachedOffline = true;
  } catch (e) {}
}

async function fetchModelWithProgress(url) {
  const res = await fetch(url, { mode: "cors", cache: "force-cache" });
  if (!res || !res.ok) throw new Error(`HTTP ${res ? res.status : 0}`);

  const totalBytes = Number(res.headers.get("content-length")) || 22800000;
  const totalMB = totalBytes / (1024 * 1024);

  if (!res.body || typeof res.body.getReader !== "function") {
    const buf = await res.arrayBuffer();
    postProgress(100, buf.byteLength / (1024 * 1024), totalMB, "compiling");
    return new Uint8Array(buf);
  }

  const reader = res.body.getReader();
  const chunks = [];
  let loadedBytes = 0;
  let lastEmitPct = -1;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength) {
      chunks.push(value);
      loadedBytes += value.byteLength;
      const pct = Math.min(99, Math.round((loadedBytes / Math.max(1, totalBytes)) * 100));
      if (pct >= lastEmitPct + 3) {
        lastEmitPct = pct;
        postProgress(pct, loadedBytes / (1024 * 1024), totalMB, "downloading");
      }
    }
  }

  const merged = new Uint8Array(loadedBytes);
  let offset = 0;
  for (const ch of chunks) {
    merged.set(ch, offset);
    offset += ch.byteLength;
  }
  postProgress(100, loadedBytes / (1024 * 1024), totalMB, "compiling");
  return merged;
}

async function loadModelBytes(customModelUrl = "") {
  const cached = await readCachedModelBytes();
  if (cached) {
    postProgress(100, cached.byteLength / (1024 * 1024), cached.byteLength / (1024 * 1024), "cached");
    return cached;
  }

  const urls = [];
  if (customModelUrl && /^https?:\/\//i.test(customModelUrl)) {
    urls.push(customModelUrl);
  }
  for (const u of DEFAULT_MODEL_URLS) urls.push(u);

  let lastErr = null;
  for (const url of urls) {
    try {
      const bytes = await fetchModelWithProgress(url);
      if (bytes && bytes.byteLength > 1000000) {
        await saveModelBytesToCache(bytes);
        return bytes;
      }
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("Could not download DINOv2 model");
}

function l2NormalizeInPlace(vec) {
  let sq = 0;
  for (let i = 0; i < vec.length; i++) sq += vec[i] * vec[i];
  const norm = Math.sqrt(sq) || 1;
  for (let i = 0; i < vec.length; i++) vec[i] /= norm;
  return vec;
}

function quantizeNormalizedFloatVec(vec) {
  const out = new Array(vec.length);
  for (let i = 0; i < vec.length; i++) {
    out[i] = Math.round(vec[i] * 1000);
  }
  return out;
}

function extractDinoVectorFromOutputs(outputs) {
  const keys = Object.keys(outputs || {});
  if (!keys.length) return null;

  // Prefer 3D last_hidden_state [1, seqLen, 384] -> 65% CLS token + 35% mean patch tokens (robust to hand occlusion!)
  let t3d = null;
  let t2d = null;
  for (const k of keys) {
    const t = outputs[k];
    if (!t || !t.data || !Array.isArray(t.dims)) continue;
    if (t.dims.length === 3 && t.dims[2] >= 128) t3d = t;
    else if (t.dims.length === 2 && t.dims[1] >= 128) t2d = t;
  }

  if (t3d) {
    const seqLen = t3d.dims[1];
    const dim = t3d.dims[2];
    const data = t3d.data;
    const cls = new Float32Array(dim);
    for (let j = 0; j < dim; j++) cls[j] = data[j];
    l2NormalizeInPlace(cls);

    if (seqLen > 1) {
      const patchMean = new Float32Array(dim);
      const patchCount = seqLen - 1;
      for (let s = 1; s < seqLen; s++) {
        const base = s * dim;
        for (let j = 0; j < dim; j++) patchMean[j] += data[base + j];
      }
      for (let j = 0; j < dim; j++) patchMean[j] /= patchCount;
      l2NormalizeInPlace(patchMean);

      const blended = new Float32Array(dim);
      for (let j = 0; j < dim; j++) {
        blended[j] = cls[j] * 0.65 + patchMean[j] * 0.35;
      }
      l2NormalizeInPlace(blended);
      return quantizeNormalizedFloatVec(blended);
    }
    return quantizeNormalizedFloatVec(cls);
  }

  if (t2d) {
    const dim = t2d.dims[1];
    const data = t2d.data;
    if (dim === 768) {
      // Standard DINOv2 pooler_output = concat([CLS(384), mean_patches(384)])
      const a = new Float32Array(384);
      const b = new Float32Array(384);
      for (let j = 0; j < 384; j++) {
        a[j] = data[j];
        b[j] = data[384 + j];
      }
      l2NormalizeInPlace(a);
      l2NormalizeInPlace(b);
      const blended = new Float32Array(384);
      for (let j = 0; j < 384; j++) blended[j] = a[j] * 0.65 + b[j] * 0.35;
      l2NormalizeInPlace(blended);
      return quantizeNormalizedFloatVec(blended);
    }
    const vec = new Float32Array(dim);
    for (let j = 0; j < dim; j++) vec[j] = data[j];
    l2NormalizeInPlace(vec);
    return quantizeNormalizedFloatVec(vec);
  }

  return null;
}

function preprocessRgbaToNchwFloat(rgbaBytes) {
  const m0 = IMAGENET_MEAN[0], m1 = IMAGENET_MEAN[1], m2 = IMAGENET_MEAN[2];
  const s0 = IMAGENET_STD[0], s1 = IMAGENET_STD[1], s2 = IMAGENET_STD[2];
  const gOff = PIXEL_COUNT;
  const bOff = PIXEL_COUNT * 2;
  const inv255 = 1 / 255;

  for (let i = 0, p = 0; i < PIXEL_COUNT; i++, p += 4) {
    floatInputBuf[i] = (rgbaBytes[p] * inv255 - m0) / s0;
    floatInputBuf[gOff + i] = (rgbaBytes[p + 1] * inv255 - m1) / s1;
    floatInputBuf[bOff + i] = (rgbaBytes[p + 2] * inv255 - m2) / s2;
  }
}

async function initDinoSession(customModelUrl = "") {
  if (ortSession) return { ok: true, cached: modelCachedOffline };
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const rtOk = loadOrtRuntime();
    if (!rtOk) return { ok: false, error: "onnxruntime-web failed to load" };

    const modelBytes = await loadModelBytes(customModelUrl);
    ortSession = await self.ort.InferenceSession.create(modelBytes, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all"
    });

    if (Array.isArray(ortSession.inputNames) && ortSession.inputNames.length > 0) {
      sessionInputName = ortSession.inputNames[0];
    }

    // Warm up WASM kernels once so the first live camera frame never stalls
    floatInputBuf.fill(0);
    const warmTensor = new self.ort.Tensor("float32", floatInputBuf, [1, 3, IMG_SIZE, IMG_SIZE]);
    const warmOut = await ortSession.run({ [sessionInputName]: warmTensor });
    const vec = extractDinoVectorFromOutputs(warmOut);
    if (!vec || vec.length < 128) {
      ortSession = null;
      return { ok: false, error: "unexpected DINOv2 output tensor" };
    }
    return { ok: true, dim: vec.length, cached: modelCachedOffline };
  })().catch((err) => {
    ortSession = null;
    return { ok: false, error: String((err && err.message) || err || "init error") };
  });

  const res = await initPromise;
  if (!res || !res.ok) initPromise = null;
  return res;
}

self.onmessage = async (ev) => {
  const msg = ev && ev.data ? ev.data : {};
  const id = msg.id;

  if (msg.type === "CHECK_CACHE") {
    const cached = await hasCachedModel();
    modelCachedOffline = cached;
    self.postMessage({ id, type: "CHECK_CACHE_RESULT", cached });
    return;
  }

  if (msg.type === "CLEAR_CACHE") {
    try {
      if (typeof caches !== "undefined") {
        const cache = await caches.open(MODEL_CACHE_NAME);
        await cache.delete(MODEL_CACHE_KEY);
      }
      modelCachedOffline = false;
      ortSession = null;
      initPromise = null;
    } catch (e) {}
    self.postMessage({ id, type: "CLEAR_CACHE_RESULT", ok: true });
    return;
  }

  if (msg.type === "INIT") {
    const res = await initDinoSession(msg.customModelUrl || "");
    self.postMessage({
      id,
      type: "INIT_RESULT",
      ok: !!(res && res.ok),
      engine: res && res.ok ? "dinov2-onnx" : "none",
      dim: (res && res.dim) || 0,
      cached: !!(res && res.cached),
      error: (res && res.error) || ""
    });
    return;
  }

  if (msg.type === "EMBED") {
    if (!ortSession || !msg.buffer || msg.width !== IMG_SIZE || msg.height !== IMG_SIZE) {
      self.postMessage({ id, type: "EMBED_RESULT", ok: false, emb: null });
      return;
    }
    try {
      const rgba = new Uint8ClampedArray(msg.buffer);
      if (rgba.length < PIXEL_COUNT * 4) {
        self.postMessage({ id, type: "EMBED_RESULT", ok: false, emb: null });
        return;
      }
      preprocessRgbaToNchwFloat(rgba);
      const tensor = new self.ort.Tensor("float32", floatInputBuf, [1, 3, IMG_SIZE, IMG_SIZE]);
      const outputs = await ortSession.run({ [sessionInputName]: tensor });
      const emb = extractDinoVectorFromOutputs(outputs);
      self.postMessage({ id, type: "EMBED_RESULT", ok: !!(emb && emb.length), emb });
    } catch (err) {
      self.postMessage({ id, type: "EMBED_RESULT", ok: false, emb: null, error: String((err && err.message) || err) });
    }
  }
};
