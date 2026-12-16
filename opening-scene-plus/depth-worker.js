// 식전영상 · 입체로 움직이기: AI로 사진의 '가깝고 먼 정도(깊이)'를 재는 일을 화면과 따로(워커에서) 해요. app.js가 불러요. (cut-worker.js와 같은 방식·같은 말)
// 모델: Depth Anything V2 Small (Apache-2.0, onnx-community/depth-anything-v2-small). Hugging Face에서 받아 휴대폰 안에 저장해 두고(Cache Storage), 다음부터는 다시 받지 않아요.
//   ※ 같은 이름의 Base·Large 모델은 비상업 라이선스(CC-BY-NC-4.0)라 쓰면 안 돼요. Small만 Apache-2.0이에요.
// 사진은 이 워커 안에서만 쓰여요. 어디에도 보내지 않아요 (받는 것은 모델 파일과 계산 도구뿐).
// 두 가지로 열려요 (app.js가 고름, 근거: docs/식전영상-입체/기술-검토.md 부록 B · 기기-호환-조사.md 위험 1)
//   depth-worker.js       WebGPU 계산 도구(ort.webgpu.min.js) — 그래픽 칩으로 빠르게. 안 되면 이 안에서 WASM으로 한 번 더
//   depth-worker.js?cpu   WASM만 있는 가벼운 계산 도구(ort.wasm.min.js) — WebGPU가 없는 휴대폰. 아이폰에서 메모리를 덜 써요
// 받는 것  { type:"run", id, rgba(줄인 사진의 점들, 가로·세로 14의 배수), w, h, model:{ url, mb, bytes?, sha? }, engine:"auto"|"cpu", fallback?:{ url, mb, bytes?, sha? }, post?(손질 값, 아래 POST), raw?(시험용: 모델 값 그대로도), sim?(시험용) }
//   bytes: 파일의 정확한 크기. 받은 것·저장해 둔 것이 이 크기가 아니면 깨진 것으로 보고 버려요
//   sha: 파일의 SHA-256 (Hugging Face LFS oid). 새로 받은 파일은 크기와 이것이 맞아야 저장해요. 저장해 둔 파일은 크기만 보고, 그 파일로 모델을 못 열 때만 이것으로 정말 깨졌는지 봐요
//     — 멀쩡하면(메모리 부족 등 다른 탓) 지우지도 다시 받지도 않아요 (12/15 재검토 P2-4: 전에는 원인을 가리지 않고 다시 받고, 그래도 안 되면 방금 받은 파일까지 지웠어요)
//   fallback: WebGPU에서 못 돌면 이 모델로 WASM에서 다시 (없으면 model 그대로). q4f16을 WASM에서 돌리면 메모리를 3배쯤 써서(맥 실측 +777MB) uint8을 줘요
// 보내는 것 { type:"step", id, phase:"dl"|"init"|"run", a, b, ep?, fresh? } … { type:"done", id, depth(w×h, 0~255, 클수록 가까움), w, h, info } | { type:"fail", id, phase, text } | { type:"lost", id, phase, text }
//   dl = 모델 받는 중 (a / b 바이트 — 계산 도구 .wasm을 아직 안 받은 워커면 b에 그것도 더해요: 처음 칸의 '약 23·29MB'와 같은 분모), init = 모델 준비 중(세션 만들기만), run = 깊이를 재는 중 (ep = 지금 도는 길 "webgpu"|"wasm" — app.js의 한 장 멈춤 감시 시간)
//   fresh(run일 때) = 이 세션(열어 둔 모델)이 아직 한 번도 다 재지 않았어요 — 첫 재기는 셰이더를 만드느라 오래 걸려서 app.js가 90초·240초를 기다려요
//     다시 연 워커, WASM으로 바꾼 세션도 첫 재기면 true (12/15 재검토 P1: 전에는 app.js가 워커가 끝낸 장 수로 셌어요)
//   lost = 그래픽 칩(WebGPU 장치)을 잃었어요 (12/15 QA P1). 이 워커의 WebGPU는 다시 살아나지 않아서, app.js가 워커를 새로 열어 같은 길로 한 번 더 해요
//     — 이때는 WASM으로 바꾸거나 다른 모델(27MB)을 받지 않아요
//   info.fellBack = true면 WebGPU가 안 된 기기예요 → app.js가 기억해 두고(localStorage) 다음부터는 처음부터 ?cpu 워커·uint8로 (모델을 번갈아 받지 않게)
// 시험용 sim (주소에 ?debug가 있을 때만 app.js가 보내요): "gpufail" WebGPU 준비를 일부러 실패 · "initfail" 모델 열기를 일부러 실패 · "run" 재기를 일부러 실패 · "hang" 아무 답도 안 함(멈춤 감시 시험) · "slow" 재기 전 15초 쉼 · "slowrun" 재기가 12초 (12/15)
//   · "lost" 재기를 시작하자마자 그래픽 칩을 잃은 것처럼 · "lostnow" 일을 받자마자 잃음(모델을 열지 않아서 아무것도 안 받아요) · "stall" 재기를 시작하고 끝나지 않음 · "dlstall" 받기가 멈춤(저장해 둔 모델이 있어도)
//   · "rtstall" 계산 도구(.wasm) 받기가 멈춤 · "cachebad" 저장해 둔 모델을 읽은 뒤 앞 64바이트를 0으로(한 번, 진짜로 깨진 저장본) · "openbad" 저장해 둔 모델로 열기가 늘 실패(메모리 부족 흉내, 파일은 멀쩡) · "dlbad" 받은 파일의 한 바이트가 바뀜

const CPU_ONLY = /[?&]cpu\b/.test(self.location.search);
const ORT_VER = "1.22.0";   // 인물 오려 내기(cut-worker.js)와 같은 판 → WebGPU 쪽 계산 도구는 브라우저가 한 번만 받아요
const ORT_BASE = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VER}/dist/`;
importScripts(ORT_BASE + (CPU_ONLY ? "ort.wasm.min.js" : "ort.webgpu.min.js"));   // ?cpu: WASM만 (ort-wasm-simd-threaded.wasm 약 11MB, WebGPU 쪽은 약 22MB)
ort.env.wasm.wasmPaths = ORT_BASE;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;   // GitHub Pages는 crossOriginIsolated가 아니라서 1개
ort.env.logLevel = "error";   // 계산 도구의 참고 경고(일부 계산을 CPU에 맡겼다는 말 등)는 콘솔에 남기지 않아요 — 오류만
const OPT = { logSeverityLevel: 3 };   // 모델을 열 때도 경고는 빼고 오류만
// 계산 도구(onnxruntime의 .wasm)도 받기(dl) 구간에서 진행과 함께 미리 받아요 — 받기 막대 · 25초 감시가 닿아요 (12/16 기기 시험 P2-1·3)
//   전에는 '준비 중'(init) 안에서 진행 없이 받았어요: Slow 4G에서 38초, 187kbps보다 느린 선에서는 3분 감시에 늘 걸렸어요
//   받은 조각은 버리고(메모리에 안 남김), ORT가 같은 주소를 다시 열 때 브라우저 HTTP 캐시(jsDelivr 1년 · immutable)에서 와요
//   ort.env.wasm.wasmBinary(1.22.0에 있음)로 넘기지 않는 까닭: ORT 안쪽 코드(var ua=e.wasmBinary)가 그 21.9MB · 11.2MB를 워커가 끝날 때까지 쥐고 있어요
//   Cache Storage에도 넣지 않아요(풀린 크기 21.9MB · 11.2MB) · 캐시가 없는 브라우저면 ORT가 한 번 더 받아요(전과 같은 길)
//   wire = 실제로 받는 양(브로틀리, 12/16 jsDelivr 실측) → 막대 분모 = 모델 + wire · raw = 풀린 크기(다르면 깨진 것)
const RT = CPU_ONLY ? { file: "ort-wasm-simd-threaded.wasm", raw: 11210254, wire: 1838155 } : { file: "ort-wasm-simd-threaded.jsep.wasm", raw: 21872216, wire: 4175591 };
let RTGOT = 0;   // 이 워커가 미리 받은 계산 도구 바이트 (워커마다 한 번)
// 시험용: 그 파일 요청 [몇 번, 마지막이 HTTP 캐시에서 왔는지(transferSize 0 — jsDelivr가 timing-allow-origin: * 를 보내요)]
const rtReqs = () => { try { const l = performance.getEntriesByType("resource").filter(e => e.name.endsWith("/" + RT.file)); return [l.length, l.length > 0 && l[l.length - 1].transferSize === 0]; } catch (e) { return [-1, false]; } };

const CACHE = "scene-depth-models-v1";   // app.js의 DP_CACHE와 같아야 해요 (인물 오려 내기의 scene-cut-models-v1과 따로)
// 깊이 손질 기본값 (docs/식전영상-입체/기술-검토.md '깊이 손질'):
//   lo·hi: 아주 가깝고 아주 먼 1%씩은 잘라서(퍼센타일) 0~1로 펴요 — 하늘·바로 앞 꽃잎 몇 점에 전체가 휘둘리지 않게
//   dil: 가까운 쪽을 긴 변의 몇 배만큼 넓혀요(머리카락·팔·부케 가장자리가 사람과 같이 움직이게) · blur: 그다음 부드럽게 (찢어짐 대신 배경 쪽이 살짝 늘어나요)
const POST = { lo: .01, hi: .99, dil: .014, blur: .014 };
let SES = null;   // { key, session, ep, why, cached, dlSec, initSec } — 모델 바이트는 들고 있지 않아요(메모리)
let JOB = null, PHASE = "", SIM = "", BADONCE = false;
const say = (phase, a, b, ep, fresh) => { PHASE = phase; postMessage({ type: "step", id: JOB, phase, a, b, ep, fresh }); };
// 장치를 잃은 뒤 계산 도구 안에서 처리되지 않은 약속 오류가 콘솔을 채우지 않게 (12/15 QA P1). 알릴 일은 'lost'로 따로 보내요
//   잃기 전의 오류는 그대로 콘솔에 남겨요 — 다른 고장을 숨기지 않게 (12/15 재검토 P2-6)
self.addEventListener("unhandledrejection", e => { if (LOST) e.preventDefault(); });

// ---------- 그래픽 칩(WebGPU 장치)을 잃었는지 (12/15 QA P1) ----------
// onnxruntime-web 1.22.0은 WebGPU를 처음 열 때 ort.env.webgpu.device에 장치를 넣어 둬요(밖에서 장치를 넣을 수는 없어요). 장치를 스스로 없애는(destroy) 일은 없어서, lost가 오면 진짜로 잃은 것
let LOST = "", LOSTSENT = null, lostRes = null;
const LOSTP = new Promise(r => { lostRes = r; });
function watchDevice(){
  let dev = null;
  try { dev = ort.env.webgpu && ort.env.webgpu.device; } catch (e) {}
  Promise.resolve(dev).then(d => {
    if (!d || !d.lost || d.__dpWatch) return;
    d.__dpWatch = true;
    d.lost.then(info => onLost((info && info.reason) || "unknown", (info && info.message) || ""));
  }).catch(() => {});
}
function onLost(reason, text){
  if (LOST) return;
  LOST = reason || "unknown"; SES = null;   // 이 장치로 연 모델은 더 못 써요
  lostRes();
  tellLost(JOB, text);
}
function tellLost(id, text){
  if (LOSTSENT === id) return;   // 한 일에 한 번만
  LOSTSENT = id;
  postMessage({ type: "lost", id, phase: PHASE, text: "그래픽 칩을 잃었어요 (" + LOST + (text ? ": " + String(text).slice(0, 120) : "") + ")" });
}
// WebGPU에서 오류가 났을 때: 장치를 잃은 탓인지 잠깐(ms) 기다려 봐요 (lost 알림이 오류보다 조금 늦게 오기도 해요)
const lostSoon = ms => (LOST ? Promise.resolve(true) : Promise.race([LOSTP.then(() => true), new Promise(z => setTimeout(() => z(false), ms))]));
const lostErr = () => Object.assign(new Error("그래픽 칩을 잃었어요 (" + LOST + ")"), { lost: true });

// ---------- 모델 파일이 진짜 그 파일인지 (SHA-256, 12/15 재검토 P2-4) ----------
// true 같음 · false 다름 · null 모름(SHA-256을 셀 수 없는 곳 — 보안 연결이 아니면 저장소도 없어서 받은 파일은 크기만 봐요)
async function shaOk(buf, want){
  if (!want || !(self.crypto && crypto.subtle && crypto.subtle.digest)) return null;
  try {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
    let s = ""; for (let i = 0; i < h.length; i++) s += (h[i] < 16 ? "0" : "") + h[i].toString(16);
    return s === want;
  } catch (e) { return null; }
}
// 저장해 둔 모델이 정말 깨졌는지: true 깨짐 · false 멀쩡 · null 모름. 들고 있는 바이트가 없으면(계산 도구가 가져감) 저장본을 다시 읽어요
async function fileBad(m, dl){
  let buf = dl && dl.buf;
  if (!buf || buf.byteLength !== m.bytes) {
    buf = null;
    try { const hit = await (await caches.open(CACHE)).match(m.url); if (hit) buf = await hit.arrayBuffer(); } catch (e) {}
    if (!buf) return null;
  }
  const ok = await shaOk(buf, m.sha);
  return ok == null ? null : !ok;
}

// ---------- 모델 받기 (한 번 받으면 Cache Storage에 저장) ----------
// p = 받기 진행 { a, b, on } — 모델과 계산 도구가 같은 막대를 써요
async function getModel(m, p) {
  p = p || { a: 0, b: 0, on: false };
  if (SIM === "dlstall") { say("dl", 0, m.mb * 1e6); await new Promise(() => {}); }   // 시험용: 받기가 멈춤 (app.js가 25초 뒤 그만둬요)
  let cache = null;
  try { cache = await caches.open(CACHE); } catch (e) {}   // caches가 없는 브라우저(일부 앱 안 화면)는 저장 없이 매번 받아요
  if (cache) {
    let buf = null;
    try { const hit = await cache.match(m.url); if (hit) buf = await hit.arrayBuffer(); } catch (e) { buf = null; }   // 저장해 둔 것을 못 읽으면 새로 받아요 (12/15 코드 검토 P2-5)
    if (buf && (!m.bytes || buf.byteLength === m.bytes)) {
      if (SIM === "cachebad" && !BADONCE) { BADONCE = true; new Uint8Array(buf, 0, 64).fill(0); }   // 시험용: 진짜로 깨진 저장본 (크기는 같고 앞 64바이트가 0)
      return { buf, cached: true, sec: 0 };
    }
    // 저장해 둔 파일 크기가 다르면(깨졌거나 끊긴 채 저장됨) 버리고 새로 받아요
    // 예전 주소로 받아 둔 모델이 남아 있으면 지워요 (모델 주소가 바뀌어도, 기기가 WebGPU → WASM으로 바뀌어도 하나만 남게)
    try { for (const k of await cache.keys()) await cache.delete(k); } catch (e) {}
  }
  const t0 = performance.now();
  p.b = (m.bytes || m.mb * 1e6) + (RTGOT ? 0 : RT.wire); p.on = true;   // 막대 분모: 모델 + (아직이면) 계산 도구
  say("dl", 0, p.b);
  const res = await fetch(m.url);
  if (!res.ok) throw new Error("모델을 받지 못했어요 (" + res.status + ")");
  let buf;
  if (res.body && res.body.getReader) {   // 받는 만큼 알려 줘요 (막대)
    const reader = res.body.getReader(), parts = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); got += value.length;
      say("dl", got, p.b);
    }
    buf = new Uint8Array(got);
    let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
    parts.length = 0;
  } else buf = new Uint8Array(await res.arrayBuffer());   // 나눠 읽기가 없는 브라우저: 한 번에
  if (buf.length < 1e6) throw new Error("모델 파일이 너무 작아요 (" + buf.length + ")");   // 중간에 끊긴 파일을 저장하지 않게
  if (m.bytes && buf.length !== m.bytes) throw new Error("모델 파일 크기가 달라요 (" + buf.length + " / " + m.bytes + ")");   // 커밋을 고정한 주소라 크기가 늘 같아요 → 다르면 깨진 것
  if (SIM === "dlbad") buf[buf.length >> 1] ^= 0xff;   // 시험용: 받은 파일 한가운데 한 바이트가 바뀜
  if (await shaOk(buf, m.sha) === false) throw new Error("모델 파일 내용이 달라요 (SHA-256)");   // 크기가 같아도 내용이 다르면 저장하지 않아요 (12/15 재검토 P2-4)
  const sec = (performance.now() - t0) / 1000;
  p.a = buf.length;
  if (cache) { try { await cache.put(m.url, new Response(buf, { headers: { "content-length": String(buf.length), "content-type": "application/octet-stream" } })); } catch (e) {} }
  return { buf: buf.buffer, cached: false, sec };
}

// 계산 도구(.wasm)를 미리 받아요 — 이 워커에서 처음 모델을 열기 전에 한 번. HTTP 캐시에서 금방(0.4초 안) 오면 막대를 띄우지 않아요
async function getRuntime(p) {
  if (RTGOT) return;
  const t0 = performance.now(), b = p.b || RT.wire;
  const show = got => { if (p.on || performance.now() - t0 > 400) { p.on = true; say("dl", p.a + Math.round(RT.wire * Math.min(1, got / RT.raw)), b); } };
  const tm = setTimeout(() => show(0), 450);   // 첫 바이트가 안 와도 막대를 띄워요 → 25초 감시가 닿아요
  try {
    if (SIM === "rtstall") { show(0); await new Promise(() => {}); }   // 시험용: 받기가 멈춤 (app.js의 25초 감시)
    const res = await fetch(ORT_BASE + RT.file);
    if (!res.ok) throw new Error("계산 도구를 받지 못했어요 (" + res.status + ")");
    let got = 0;
    if (res.body && res.body.getReader) {
      const reader = res.body.getReader();
      for (;;) { const { done, value } = await reader.read(); if (done) break; got += value.length; show(got); }   // 조각은 버려요
    } else got = (await res.arrayBuffer()).byteLength;
    if (got !== RT.raw) throw new Error("계산 도구 파일 크기가 달라요 (" + got + " / " + RT.raw + ")");
    RTGOT = got;
  } catch (e) { PHASE = "dl"; throw e; }   // 못 받으면 '받기 실패'(인터넷 연결 확인 · 다시 받기)로 — '준비 실패'가 아니에요
  finally { clearTimeout(tm); }
}

let NOGPU = "";   // 이 워커에서 WebGPU가 한 번 안 되면 그 이유. 그다음부터는 WebGPU를 다시 시도하지 않고 바로 fallback 모델로
async function getSession(m, engine, fb) {
  if (CPU_ONLY) engine = "cpu";   // 가벼운 계산 도구에는 WebGPU가 없어요
  // WebGPU가 없거나 이미 안 된 기기 + fallback 모델이 있으면: 처음부터 그 모델로 WASM
  if (engine === "auto" && fb && fb.url !== m.url && (!self.navigator.gpu || NOGPU)) {
    const s = await getSession(fb, "cpu");
    return { ...s, why: NOGPU || "이 브라우저엔 WebGPU가 없어요", fell: true };
  }
  const key = m.url + "|" + engine;
  if (SES && SES.key === key) return { ...SES, reused: true };
  if (SES) { try { await SES.session.release(); } catch (e) {} SES = null; }
  const prog = { a: 0, b: 0, on: false };
  let dl = await getModel(m, prog);
  await getRuntime(prog);
  say("init");
  if (SIM === "initfail") throw new Error("시험용: 모델 열기 실패");
  const t0 = performance.now();
  const open = ep => {
    if (SIM === "gpufail" && ep === "webgpu") throw new Error("시험용: WebGPU 준비 실패");
    if (SIM === "openbad" && dl.cached) throw new Error("시험용: 메모리가 모자라요 (저장해 둔 파일은 멀쩡)");
    return ort.InferenceSession.create(dl.buf, { ...OPT, executionProviders: [ep] });
  };
  // 저장해 둔 모델로 못 열면: 그 파일이 정말 깨졌을 때만(SHA-256이 다름) 버리고 한 번 새로 받아서 같은 길로 다시 — 다른 길·다른 모델로 바꾸기 전에 (12/15 QA: 깨진 저장 파일 하나로 이 기기가 늘 WASM이 되지 않게)
  //   파일이 멀쩡하면(메모리 부족 등) 지우지도 다시 받지도 않고 그 오류 그대로 (12/15 재검토 P2-4: 전에는 원인을 가리지 않고 19MB·27MB를 다시 받았어요)
  const openFresh = async ep => {
    try { return await open(ep); }
    catch (e) {
      if (ep === "webgpu") { watchDevice(); if (await lostSoon(400)) throw lostErr(); }   // 장치를 잃은 탓이면 다시 받지 않아요
      if (!dl.cached) throw e;   // 방금 받은 파일은 크기·SHA-256을 확인했어요 → 파일 탓이 아니에요
      if (await fileBad(m, dl) !== true) throw e;
      try { await (await caches.open(CACHE)).delete(m.url); } catch (_) {}
      dl = null; dl = await getModel(m);
      say("init");
      return open(ep);
    }
  };
  let session = null, ep = "wasm", why = "";
  if (engine === "auto" && self.navigator.gpu) {
    try { session = await openFresh("webgpu"); ep = "webgpu"; watchDevice(); }
    catch (e) { if (e && e.lost) throw e; why = String(e && e.message || e).slice(0, 160); session = null; }
  } else if (engine === "auto") why = "이 브라우저엔 WebGPU가 없어요";
  if (!session && engine === "auto" && fb && fb.url !== m.url) { NOGPU = why || "WebGPU 안 됨"; dl = null; return getSession(m, engine, fb); }   // → 맨 위 줄에서 fallback 모델로
  if (!session) session = await openFresh("wasm");   // 못 열어도 지우지 않아요 — 깨진 저장본(SHA-256이 다름)은 openFresh가 이미 버리고 다시 받았어요 (12/15 재검토 P2-4)
  SES = { key, session, ep, why, cached: dl.cached, dlSec: dl.sec, initSec: (performance.now() - t0) / 1000, runs: 0 };   // runs = 이 세션이 다 잰 장 수 (fresh)
  dl = null;   // 모델 바이트는 모델 안으로 들어갔으니 놓아줘요
  return { ...SES, reused: false };
}
// 이 세션의 첫 재기인지 (셰이더를 만들어서 오래 걸려요) — 아직 한 장도 다 재지 않았으면 true
const isFresh = s => !(SES && SES.session === s.session && SES.runs > 0);

// ---------- 숫자 바꾸기 (fp16 모델이 반정밀도 입력·출력을 쓸 때) ----------
const F32 = new Float32Array(1), U32 = new Uint32Array(F32.buffer);
function toHalf(v) {
  F32[0] = v; const x = U32[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 0xff) - 127 + 15, m = x & 0x7fffff;
  if (e <= 0) return s;
  if (e >= 31) return s | 0x7c00;
  return s | (e << 10) | ((m + 0x1000) >>> 13);
}
function fromHalf(h) {
  const s = h & 0x8000 ? -1 : 1, e = (h >>> 10) & 31, m = h & 1023;
  if (e === 0) return s * m * 5.960464477539063e-8;
  if (e === 31) return m ? NaN : s * Infinity;
  return s * (1 + m / 1024) * Math.pow(2, e - 15);
}
const inType = session => {
  try { const md = session.inputMetadata; if (md && md[0] && md[0].type) return md[0].type; } catch (e) {}   // 1.22에 있으면 씀
  return "float32";
};

// ---------- 사진(줄인 것) → 모델 → 깊이(모델 값 그대로, 클수록 가까움) ----------
// 모델에 넣는 값: preprocessor_config.json 그대로 — 0~1로 나눈 뒤 ImageNet 평균·표준편차로 맞춰요 (mean .485 .456 .406, std .229 .224 .225), 모양 [1, 3, 높이, 너비]
async function infer(rgba, w, h, session) {
  const n = w * h, M = [.485, .456, .406], S = [.229, .224, .225];
  let x = new Float32Array(3 * n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    x[i] = (rgba[p] / 255 - M[0]) / S[0]; x[n + i] = (rgba[p + 1] / 255 - M[1]) / S[1]; x[2 * n + i] = (rgba[p + 2] / 255 - M[2]) / S[2];
  }
  const type = inType(session);
  let t;
  if (type === "float16") { const hx = new Uint16Array(3 * n); for (let i = 0; i < hx.length; i++) hx[i] = toHalf(x[i]); t = new ort.Tensor("float16", hx, [1, 3, h, w]); x = null; }
  else t = new ort.Tensor("float32", x, [1, 3, h, w]);
  const feeds = {}; feeds[session.inputNames[0]] = t;
  const out = await session.run(feeds);
  const y = out[session.outputNames[0]];
  let data = y.location && y.location !== "cpu" ? await y.getData() : y.data;
  if (y.type === "float16") { const u16 = data instanceof Uint16Array, f = new Float32Array(data.length); for (let i = 0; i < f.length; i++) f[i] = u16 ? fromHalf(data[i]) : data[i]; data = f; }   // Float16Array가 있는 브라우저는 이미 숫자
  if (data.length !== n) throw new Error("모델 결과 크기가 달라요 (" + data.length + " / " + n + ")");
  const raw = new Float32Array(n);
  let bad = 0;
  for (let i = 0; i < n; i++) { const v = data[i]; if (!isFinite(v)) { bad++; raw[i] = 0; } else raw[i] = v; }
  if (y.dispose) y.dispose();
  return { raw, bad };
}

// ---------- 깊이 손질: 0~1로 펴기 → 가까운 쪽 넓히기 → 부드럽게 → 0~255 ----------
function pct(a, qs) {   // 퍼센타일 (점이 많으면 고르게 뽑아서)
  const step = Math.max(1, Math.floor(a.length / 40000)), s = [];
  for (let i = 0; i < a.length; i += step) s.push(a[i]);
  s.sort((p, q) => p - q);
  return qs.map(q => s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))]);
}
// 한 방향(가로 또는 세로)으로 r칸 안의 가장 큰 값 (단조 덱, O(n))
function maxLine(src, dst, n, r, at) {
  const q = new Int32Array(n); let h = 0, t = 0;
  for (let i = 0, j = 0; i < n; i++) {
    for (; j < Math.min(n, i + r + 1); j++) { const v = src[at(j)]; while (t > h && src[at(q[t - 1])] <= v) t--; q[t++] = j; }
    while (q[h] < i - r) h++;
    dst[at(i)] = src[at(q[h])];
  }
}
function dilate(v, w, h, r) {
  if (r < 1) return v;
  const t = new Float32Array(v.length), o = new Float32Array(v.length);
  for (let y = 0; y < h; y++) maxLine(v, t, w, r, i => y * w + i);
  for (let x = 0; x < w; x++) maxLine(t, o, h, r, i => i * w + x);
  return o;
}
// 상자 흐림 (가장자리는 끝 값을 이어 붙여요). 두 번 하면 종 모양에 가까워요
function boxLine(src, dst, n, r, at) {
  let s = 0; const k = 2 * r + 1, g = i => src[at(Math.min(n - 1, Math.max(0, i)))];
  for (let i = -r; i <= r; i++) s += g(i);
  for (let i = 0; i < n; i++) { dst[at(i)] = s / k; s += g(i + r + 1) - g(i - r); }
}
function blur(v, w, h, r) {
  if (r < 1) return v;
  const t = new Float32Array(v.length), o = new Float32Array(v.length);
  for (let pass = 0; pass < 2; pass++) {
    const a = pass ? o : v;
    for (let y = 0; y < h; y++) boxLine(a, t, w, r, i => y * w + i);
    for (let x = 0; x < w; x++) boxLine(t, o, h, r, i => i * w + x);
  }
  return o;
}
function polish(raw, w, h, post) {
  const P = { ...POST, ...(post || {}) }, n = w * h, L = Math.max(w, h);
  const [lo, hi] = pct(raw, [P.lo, P.hi]), span = hi - lo || 1;
  let v = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (raw[i] - lo) / span; v[i] = x < 0 ? 0 : x > 1 ? 1 : x; }
  v = dilate(v, w, h, Math.round(P.dil * L));
  v = blur(v, w, h, Math.round(P.blur * L / 2));   // 두 번 흐리니 반씩
  const d = new Uint8Array(n);
  for (let i = 0; i < n; i++) d[i] = Math.round(v[i] * 255);
  return { d, lo, hi };
}

onmessage = async (e) => {
  const d = e.data;
  if (d.type !== "run") return;
  JOB = d.id; PHASE = ""; SIM = d.sim || "";
  if (SIM === "hang") return;   // 시험용: 답하지 않아요 (app.js의 멈춤 감시가 찾아요)
  if (LOST) { tellLost(d.id, "이 워커는 이미 잃었어요"); return; }   // 쉬는 사이에 잃었으면 바로 알려요 → app.js가 새 워커로
  if (SIM === "lostnow") { onLost("unknown", "시험용"); return; }   // 시험용: 일을 받자마자 잃음 (모델을 열지 않아요)
  try {
    const t0 = performance.now();
    let s = await getSession(d.model, d.engine, d.fallback), r, t1 = performance.now(), retried = "";
    if (SIM === "slow") await new Promise(z => setTimeout(z, 15000));   // 시험용: 재기 전에 15초 (만드는 중에 누르는 시험)
    say("run", 0, 1, s.ep, isFresh(s));
    if (SIM === "lost") { onLost("unknown", "시험용"); return; }   // 시험용: 재는 중에 장치를 잃음 (답은 lost 하나)
    if (SIM === "stall") return;   // 시험용: 재기가 끝나지 않음 (app.js의 한 장 멈춤 감시가 찾아요)
    if (SIM === "slowrun") await new Promise(z => setTimeout(z, 12000));   // 시험용: 재기가 12초 (워커의 첫 사진이 셰이더를 만드느라 오래 걸리는 기기 흉내)
    try {
      if (SIM === "run") throw new Error("시험용: 재기 실패");
      r = await infer(d.rgba, d.w, d.h, s.session); if (r.bad > d.w * d.h * .01) throw new Error("결과에 못 쓰는 값이 있어요");
    }
    catch (err) {
      if (s.ep === "webgpu" && await lostSoon(500)) throw lostErr();   // 장치를 잃어서 못 돈 것: WASM으로 바꾸지 않아요 (app.js가 새 워커로 한 번 더)
      // 그래픽 칩(WebGPU)에서 못 돌리는 기기: 느리지만 어디서나 되는 방식(WASM)으로 한 번 더
      if (s.ep !== "webgpu" || SIM === "run") throw err;
      retried = String(err && err.message || err).slice(0, 160);
      try { await s.session.release(); } catch (_) {}
      SES = null; NOGPU = retried;
      s = await getSession(d.fallback || d.model, "cpu"); t1 = performance.now();
      say("run", 0, 1, s.ep, isFresh(s));   // 바꾼 세션의 첫 재기 (fresh)
      r = await infer(d.rgba, d.w, d.h, s.session);
    }
    if (SES && SES.session === s.session) SES.runs++;   // 다음 장부터는 이 세션의 첫 재기가 아니에요
    const t2 = performance.now();
    const p = polish(r.raw, d.w, d.h, d.post);
    const t3 = performance.now();
    const msg = { type: "done", id: d.id, depth: p.d, w: d.w, h: d.h, info: {
      ep: s.ep, why: s.why || retried, fellBack: !!(retried || s.fell), cpuOnly: CPU_ONLY, threads: ort.env.wasm.numThreads, cached: s.cached, reused: s.reused,
      dlSec: s.reused ? 0 : s.dlSec, initSec: s.reused ? 0 : s.initSec, prepSec: (t1 - t0) / 1000, runSec: (t2 - t1) / 1000, postSec: (t3 - t2) / 1000, bad: r.bad, lo: p.lo, hi: p.hi, rt: RTGOT, rtReq: rtReqs()[0], rtHit: rtReqs()[1],
    } };
    const tr = [p.d.buffer];
    if (d.raw) { msg.raw = r.raw; tr.push(r.raw.buffer); }   // 시험용
    postMessage(msg, tr);
  } catch (err) {
    if (err && err.lost) { tellLost(d.id, ""); return; }
    postMessage({ type: "fail", id: d.id, phase: PHASE, text: String(err && err.message || err) });
  }
};
