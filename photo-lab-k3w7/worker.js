// 사진을 영상으로 (시험) · AI를 받고, 지우고, 돌리는 곳 (화면과 따로, 모듈 워커). app.js가 불러요.
// 모델: FastWan 2.2 TI2V-5B (Apache-2.0). 가중치 5.4GB는 Hugging Face에서 받아 이 컴퓨터(OPFS)에 저장하고, 고친 그래프(model/)로 돌려요.
// 사진은 이 컴퓨터 안에서만 쓰여요. 어디에도 보내지 않아요 (받는 것은 모델 파일과 계산 도구뿐).
// 받는 것  { type:"space", need } · { type:"bench" } (컴퓨터 확인)
//          { type:"status" } · { type:"download" } · { type:"pause" } · { type:"wipe" }
//          { type:"make", id, rgb(Float32 3×H×W, 0~1), W, H, F(잠재 장면 수), text, seed, tone(색 맞추기 0~1) }
// 보내는 것 { type:"status", got, total, gpu } · { type:"dl", got, total } · { type:"dlEnd", ok, paused, text }
//          { type:"step", id, phase, k, n } · { type:"frames", id, at, count, rgba } · { type:"done", id, info } · { type:"fail", id, phase, text }

const ORT_VER = "1.31.1";
const ORT_BASE = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VER}/dist/`;
const REV = "be5c3e118918b31a600c2e055f33050f904689b1";
const HF = `https://huggingface.co/jean-is/FastWan2.2-TI2V-5B-ONNX/resolve/${REV}/`;
const DIR = "photo-motion-v1";
const FILES = [
  { name: "w0", url: HF + "transformer/transformer.onnx.data0", size: 1899927552 },
  { name: "w1", url: HF + "transformer/transformer.onnx.data1", size: 1865023488 },
  { name: "w2", url: HF + "transformer/transformer.onnx.data2", size: 1657816064 },
  { name: "dec", url: HF + "decoder/taehv.onnx", size: 20037678 }
];
const TOTAL = FILES.reduce((a, f) => a + f.size, 0);

let ORT = null, PHASE = "", ctl = null, MAP = null;
const folder = async make => (await navigator.storage.getDirectory()).getDirectoryHandle(DIR, { create: !!make });
async function sizes() {
  let d; try { d = await folder(false); } catch (e) { return FILES.map(() => 0); }
  return Promise.all(FILES.map(async f => { try { return (await (await d.getFileHandle(f.name)).getFile()).size; } catch (e) { return 0; } }));
}
const sum = a => a.reduce((x, y) => x + y, 0);

async function gpuInfo() {
  if (!navigator.gpu) return { ok: false, why: "none" };
  try {
    const a = await navigator.gpu.requestAdapter();
    if (!a) return { ok: false, why: "none" };
    const i = a.info || {};
    if (i.isFallbackAdapter) return { ok: false, why: "none" };
    return { ok: a.features.has("shader-f16"), why: "f16", vendor: i.vendor || "", name: [i.vendor, i.architecture].filter(Boolean).join(" "), buf: a.limits.maxStorageBufferBindingSize };
  } catch (e) { return { ok: false, why: "none" }; }
}
// ---------- 컴퓨터 확인 ----------
// 저장 공간: 브라우저가 알려 주는 숫자(estimate)와 truncate는 진짜 남은 용량과 달라요 (12/22 확인). 그래서 임시 파일을 정말 써 보고 바로 지워요.
const PROBE = "photo-motion-space-check";
async function space(need) {
  const root = await navigator.storage.getDirectory(), buf = new Uint8Array(32e6), t0 = performance.now();
  let at = 0, ok = true, h = null, last = 0;
  try {
    h = await (await root.getFileHandle(PROBE, { create: true })).createSyncAccessHandle();
    while (at < need) {
      const n = h.write(buf, { at }); at += n;
      if (n !== buf.length) { ok = false; break; }
      const now = performance.now();
      if (now - last > 200) { last = now; postMessage({ type: "spaceStep", at, need }); await new Promise(r => setTimeout(r)); }
      if (now - t0 > 40000) break;   // 아주 느린 디스크: 여기까지만 봐요
    }
    if (ok) h.flush();
  } catch (e) { if (e.name !== "QuotaExceededError") { at = -1; } ok = false; }
  if (h) { try { h.truncate(0); } catch (e) {} h.close(); }
  try { await root.removeEntry(PROBE); } catch (e) {}
  postMessage({ type: "space", ok, have: at, need, unknown: at < 0 });
}
// 그래픽 칩 빠르기: 모델이 주로 하는 계산(절반 정밀도 행렬 곱하기)을 1초쯤 시켜 봐요. 돌려주는 값 = 1초에 몇십억 번
async function bench() {
  let dev = null;
  try {
    const ad = await navigator.gpu.requestAdapter(); dev = await ad.requestDevice({ requiredFeatures: ["shader-f16"] });
    const N = 1024, S = GPUBufferUsage.STORAGE, mk = init => { const b = dev.createBuffer({ size: N * N * 2, usage: S, mappedAtCreation: init }); if (init) { new Uint16Array(b.getMappedRange()).fill(0x2c00); b.unmap(); } return b; };
    const pipe = await dev.createComputePipelineAsync({ layout: "auto", compute: { entryPoint: "main", module: dev.createShaderModule({ code: `enable f16;
      @group(0) @binding(0) var<storage, read> A: array<vec4<f16>>; @group(0) @binding(1) var<storage, read> B: array<vec4<f16>>; @group(0) @binding(2) var<storage, read_write> C: array<vec4<f16>>;
      @compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3<u32>) { var s = vec4<f16>(0);
        for (var k = 0u; k < 256u; k++) { let a = A[g.y * 256u + k]; let o = k * 1024u + g.x; s += a.x * B[o] + a.y * B[o + 256u] + a.z * B[o + 512u] + a.w * B[o + 768u]; }
        C[g.y * 256u + g.x] = s; }` }) } });
    const bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [mk(true), mk(true), mk(false)].map((buffer, binding) => ({ binding, resource: { buffer } })) });
    const go = async n => { const t = performance.now(); for (let i = 0; i < n; i++) { const e = dev.createCommandEncoder(), p = e.beginComputePass(); p.setPipeline(pipe); p.setBindGroup(0, bg); p.dispatchWorkgroups(32, 128); p.end(); dev.queue.submit([e.finish()]); } await dev.queue.onSubmittedWorkDone(); return performance.now() - t; };
    await go(1);
    let n = 1, ms = await go(1);
    while (ms < 25 && n < 512) { n *= 2; ms = await go(n); }
    // 잠들었던 그래픽 칩이 깨어나는 시간, 다른 창이 끼어드는 때가 있어서 여러 번 재고 가장 빠른 값을 써요 (1.5초쯤)
    const all = [ms], t0 = performance.now();
    while (performance.now() - t0 < 1500 && all.length < 60) all.push(await go(n));
    const mid = [...all].sort((a, b) => a - b)[all.length >> 1];
    postMessage({ type: "bench", score: 2 * N ** 3 * n / Math.min(...all) / 1e6, busy: mid > 2.2 * Math.min(...all), all: all.map(Math.round), n });
  } catch (e) { postMessage({ type: "bench", score: 0, text: String(e && e.message || e).slice(0, 160) }); }
  if (dev) dev.destroy();
}

async function status() { postMessage({ type: "status", got: sum(await sizes()), total: TOTAL, gpu: await gpuInfo() }); }

// ---------- 모델 받기: 끊기면 받은 데서 이어 받아요 ----------
async function download() {
  if (ctl) return;
  ctl = new AbortController();
  const my = ctl;
  try {
    const d = await folder(true), had = await sizes();
    let got = sum(had), last = 0;
    for (let k = 0; k < FILES.length; k++) {
      const f = FILES[k];
      let at = had[k];
      if (at > f.size) { got -= at; at = 0; }
      if (at === f.size) continue;
      const h = await (await d.getFileHandle(f.name, { create: true })).createSyncAccessHandle();
      try {
        if (at === 0) h.truncate(0);
        for (let tries = 0; at < f.size;) {
          try {
            const res = await fetch(f.url, { signal: my.signal, cache: "no-store", headers: at ? { Range: `bytes=${at}-` } : {} });
            if (!res.ok) throw new Error("서버 응답 " + res.status);
            if (at && res.status !== 206) { got -= at; at = 0; h.truncate(0); }   // 이어 받기를 못 해 주면 처음부터
            const rd = res.body.getReader();
            for (;;) {
              const { done, value } = await rd.read();
              if (done) break;
              const w = h.write(value, { at });
              if (w !== value.length) throw Object.assign(new Error("저장 공간이 모자라요"), { full: true });
              at += w; got += w; tries = 0;
              const now = performance.now();
              if (now - last > 250) { last = now; postMessage({ type: "dl", got, total: TOTAL }); }
            }
          } catch (e) {
            if (my.signal.aborted || e.full || e.name === "QuotaExceededError" || ++tries > 4) throw e;
            await new Promise(r => setTimeout(r, 1500 * tries));
          }
        }
        if (at !== f.size) throw new Error("파일 크기가 달라요");
      } finally { try { h.flush(); } catch (e) {} h.close(); }
    }
    postMessage({ type: "dlEnd", ok: true });
  } catch (e) {
    const full = e.full || e.name === "QuotaExceededError";
    postMessage({ type: "dlEnd", ok: false, paused: my.signal.aborted, full, text: String(e && e.message || e).slice(0, 200) });
  } finally { ctl = null; status(); }
}
async function wipe() {
  try { await (await navigator.storage.getDirectory()).removeEntry(DIR, { recursive: true }); }
  catch (e) { if (e.name !== "NotFoundError") { postMessage({ type: "wipeEnd", ok: false }); return status(); } }
  postMessage({ type: "wipeEnd", ok: true }); status();
}

// ---------- 계산 도구 ----------
async function tool() {
  if (ORT) return ORT;
  const o = await import(ORT_BASE + "ort.webgpu.min.mjs");
  o.env.wasm.wasmPaths = ORT_BASE; o.env.wasm.numThreads = 1; o.env.logLevel = "error";
  return ORT = o;
}
const bytesOf = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + " " + r.status); return new Uint8Array(await r.arrayBuffer()); };
const fbuf = new Float32Array(1), ubuf = new Uint32Array(fbuf.buffer);
function toHalf(v) {
  fbuf[0] = v; const x = ubuf[0], s = x >>> 16 & 0x8000, e = (x >>> 23 & 255) - 112; let m = x & 0x7fffff;
  if (e >= 31) return s | 0x7bff;
  if (e <= 0) { if (e < -10) return s; m |= 0x800000; const sh = 14 - e; return s | (m + (1 << sh - 1) >> sh); }
  return s | (e << 10) + (m + 0x1000 >> 13);
}
const HALF = new Float32Array(65536);
for (let h = 0; h < 65536; h++) { const s = h & 32768 ? -1 : 1, e = h >> 10 & 31, m = h & 1023; HALF[h] = e === 31 ? (m ? NaN : s * Infinity) : e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -14 * m / 1024; }
const bits = d => new Uint16Array(d.buffer, d.byteOffset, d.length);
const f16 = u16 => self.Float16Array ? new Float16Array(u16.buffer, u16.byteOffset, u16.length) : u16;
const f16T = (u16, dims) => new ORT.Tensor("float16", f16(u16), dims);
function gauss(seed) {   // 씨앗이 같으면 늘 같은 값
  let a = seed >>> 0, spare = null;
  const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  return () => { if (spare !== null) { const v = spare; spare = null; return v; } const q = Math.sqrt(-2 * Math.log(1 - r())), w = 2 * Math.PI * r(); spare = q * Math.sin(w); return q * Math.cos(w); };
}

// 색 맞추기: 장면마다 48개 면의 평균·퍼짐을 사진의 것에 맞춰요 (사진 바로 뒤에서 색과 명암이 튀지 않게). a = 세기 0~1
function tone(x, frame, plane, a) {
  const st = o => { let m = 0, v = 0; for (let i = 0; i < plane; i++) m += x[o + i]; m /= plane; for (let i = 0; i < plane; i++) v += (x[o + i] - m) ** 2; return [m, Math.sqrt(v / plane) + 1e-6]; };
  const n = x.length / frame, C = frame / plane;
  for (let c = 0; c < C; c++) {
    const [m0, s0] = st(c * plane);
    for (let t = 1; t < n; t++) { const o = t * frame + c * plane, [m, s] = st(o), g = 1 + a * (s0 / s - 1), b = m + a * (m0 - m); for (let i = 0; i < plane; i++) x[o + i] = (x[o + i] - m) * g + b; }
  }
}

// ---------- 사진 1장 → 영상 ----------
const SIG = [1, 0.756757, 0.521739], TS = [1000, 757, 522], C = 48;
async function make(q) {
  const t0 = performance.now(), T = { load: 0, run: 0 };
  const say = (phase, k, n) => { PHASE = phase; postMessage({ type: "step", id: q.id, phase, k, n }); };
  say("photo");
  if (sum(await sizes()) !== TOTAL) throw new Error("모델을 다 받지 않았어요");
  const ort = await tool(), gpu = { executionProviders: ["webgpu"] };
  const { W, H, F } = q, h = H / 16, w = W / 16, th = h / 2, tw = w / 2, per = th * tw, N = F * per, plane = h * w;
  MAP = MAP || await (await fetch("model/map.json")).json();
  const dir = await folder(false), wf = await Promise.all([0, 1, 2].map(async k => (await dir.getFileHandle("w" + k)).getFile()));

  // 사진 → 첫 장면
  let s = await ort.InferenceSession.create(await bytesOf("model/photo-encoder.onnx"), gpu);
  let y = await s.run({ image: new ort.Tensor("float32", q.rgb, [1, 3, H, W]) });
  const z = Float32Array.from(y.latent.data); await s.release();
  if (!z.every(isFinite)) throw new Error("사진을 읽은 값이 이상해요");

  // 고른 동작의 문장 (미리 계산해 둔 값) + 빈자리는 0
  const tb = await bytesOf(`model/text/${q.text}.bin`), text = new Uint16Array(512 * 4096); text.set(new Uint16Array(tb.buffer));
  // 자리표: 시간 44 · 세로 42 · 가로 42
  const cos = new Float32Array(N * 128), sin = new Float32Array(N * 128), pick = new Float32Array(N * 2);
  for (let t = 0, n = 0; t < F; t++) for (let i = 0; i < th; i++) for (let j = 0; j < tw; j++, n++) {
    let p = n * 128;
    for (const [pos, dim] of [[t, 44], [i, 42], [j, 42]]) for (let k = 0; k < dim / 2; k++, p += 2) {
      const a = pos / 10000 ** (2 * k / dim); cos[p] = cos[p + 1] = Math.cos(a); sin[p] = -Math.sin(a); sin[p + 1] = Math.sin(a);
    }
    pick[n * 2 + (t === 0 ? 1 : 0)] = 1;   // 첫 장면(사진)은 '이미 끝난 장면'으로 알려 줘요
  }
  const rnd = gauss(q.seed), x = new Float32Array(F * C * plane);   // [장면, 48, h, w]
  for (let i = 0; i < x.length; i++) x[i] = rnd();
  x.set(z, 0);
  const at = (t, c, i, j) => ((t * C + c) * h + i) * w + j;

  for (let st = 0; st < 3; st++) {
    const patches = new Uint16Array(N * 192);
    for (let t = 0, n = 0; t < F; t++) for (let i = 0; i < th; i++) for (let j = 0; j < tw; j++, n++)
      for (let c = 0; c < C; c++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) patches[n * 192 + c * 4 + a * 2 + b] = toHalf(x[at(t, c, 2 * i + a, 2 * j + b)]);
    const pool = {
      patches: f16T(patches, [1, N, 192]), text: f16T(text, [1, 512, 4096]), timestep: new ort.Tensor("int64", BigInt64Array.from([BigInt(TS[st]), 0n]), [2]),
      rope_cos: new ort.Tensor("float32", cos, [1, N, 1, 128]), rope_sin: new ort.Tensor("float32", sin, [1, N, 1, 128]), pick: new ort.Tensor("float32", pick, [1, N, 2])
    };
    for (let g = 0; g < MAP.length; g++) {   // 모델을 여섯 조각으로 나눠 한 조각씩 올리고 내려요 (메모리를 아껴요)
      say("run", st * MAP.length + g, 3 * MAP.length);
      const m = MAP[g]; let t1 = performance.now();
      let data = new Uint8Array(m.bytes);
      for (const [f, o, l, d] of m.ranges) data.set(new Uint8Array(await wf[f].slice(o, o + l).arrayBuffer()), d);
      s = await ort.InferenceSession.create(await bytesOf(`model/i2v-${g}.onnx`), { ...gpu, externalData: [{ path: `w${g}.bin`, data }] });
      data = null; T.load += performance.now() - t1; t1 = performance.now();
      const feeds = {}; for (const k of m.ins) feeds[k] = pool[k];
      const o = await s.run(feeds); for (const k of m.outs) pool[k] = o[k];
      await s.release(); T.run += performance.now() - t1;
    }
    const out = bits(pool.out.data), sg = SIG[st], nx = SIG[st + 1] || 0;
    let bad = 0;
    for (let t = 1; t < F; t++) for (let i = 0; i < th; i++) for (let j = 0; j < tw; j++) {
      const n = (t * per + i * tw + j) * 192;
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < C; c++) {
        const k = at(t, c, 2 * i + a, 2 * j + b), v = HALF[out[n + (a * 2 + b) * C + c]]; if (!isFinite(v)) bad++;
        x[k] -= sg * v;   // 이 단계에서 짐작한 완성 장면
      }
    }
    if (q.tone) tone(x, C * plane, plane, q.tone);
    if (nx) for (let k = C * plane; k < x.length; k++) x[k] = nx * rnd() + (1 - nx) * x[k];
    if (bad) throw new Error("계산 값이 깨졌어요 (" + bad + ")");
  }

  // 장면 그리기: 앞 장면 4칸을 겹쳐 넣으면서 4칸씩 (한꺼번에 그리면 메모리를 많이 써요)
  const t2 = performance.now(), all = 4 * F - 3;
  say("draw", 0, all);
  try { s = await ort.InferenceSession.create(await bytesOf("model/decoder-super.onnx"), gpu); }   // 더 또렷하게 그리는 판 (TAEW2.2-Super)
  catch (e) { s = await ort.InferenceSession.create(new Uint8Array(await (await (await dir.getFileHandle("dec")).getFile()).arrayBuffer()), gpu); }   // 안 되면 예전 판
  let made = 0;
  for (let a = 0; a < F; a += 4) {
    const b = Math.min(F, a + 4), from = Math.max(0, a - 4), part = new Uint16Array((b - from) * C * plane);
    for (let i = 0, o = from * C * plane; i < part.length; i++) part[i] = toHalf(x[o + i]);
    y = (await s.run({ latents: f16T(part, [b - from, C, h, w]) })).frames;
    const v = bits(y.data), px = W * H, have = y.dims[0], count = a ? 4 * (b - a) : have, rgba = new Uint8ClampedArray(count * px * 4);
    for (let f = 0; f < count; f++) {
      const o = (have - count + f) * 3 * px; let p = f * px * 4;
      for (let i = 0; i < px; i++, p += 4) { rgba[p] = HALF[v[o + i]] * 255; rgba[p + 1] = HALF[v[o + px + i]] * 255; rgba[p + 2] = HALF[v[o + 2 * px + i]] * 255; rgba[p + 3] = 255; }
    }
    postMessage({ type: "frames", id: q.id, at: made, count, rgba }, [rgba.buffer]);
    made += count; say("draw", made, all);
  }
  await s.release();
  postMessage({ type: "done", id: q.id, info: { frames: made, tokens: N, total: performance.now() - t0, load: T.load, run: T.run, draw: performance.now() - t2 } });
}

onmessage = async e => {
  const q = e.data;
  if (q.type === "status") return status();
  if (q.type === "space") return space(q.need);
  if (q.type === "bench") return bench();
  if (q.type === "download") return download();
  if (q.type === "pause") { if (ctl) ctl.abort(); return; }
  if (q.type === "wipe") return wipe();
  if (q.type === "make") try { await make(q); } catch (err) { postMessage({ type: "fail", id: q.id, phase: PHASE, text: String(err && err.message || err).slice(0, 300) }); }
};
