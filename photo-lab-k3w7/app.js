// 사진을 영상으로 (시험) · 화면. AI 계산은 worker.js가 해요.
// 영상(MP4)으로 묶는 도구는 식전영상(업그레이드) 사이트의 것을 빌려 써요 (../opening-scene-plus/lib/mediabunny.min.mjs — 읽기만 해요)
"use strict";
const $ = id => document.getElementById(id), show = (id, on) => { $(id).hidden = !on; };
const ACTS = [
  ["wave", "손 흔들며 웃기", "안녕하세요 인사"], ["smile", "환하게 웃기", "가장 얌전한 동작"], ["run", "앞으로 뛰어오기", "어릴 때 사진 · 전신"], ["turn", "둘러보다 카메라 보기", "혼자 찍은 사진"],
  ["breeze", "바람에 살랑살랑", "자세는 그대로"], ["look", "마주 보고 웃기", "두 사람 사진"], ["hug", "꼭 안아 주기", "가족 · 커플 사진"], ["walk", "손잡고 걷기", "두 사람 · 전신"]
];
const LENS = [["9", "2초", "먼저 해 보기"], ["13", "3초", "더 오래 걸려요"]];          // 잠재 장면 수 F → 4F−3장, 1초 16장
const QUALS = [["high", "또렷하게", "추천 · 맥북 에어 M3에서 2초에 4분쯤"], ["low", "빠르게", "2분쯤 · 얼굴이 더 달라져요"]];
const AREA = { low: 480 * 288, high: 832 * 480 }, FPS = 16;
const TONE = +(new URLSearchParams(location.search).get("tone") ?? 1);   // 색 맞추기 세기 (시험용 ?tone=0~1)
const MATCH = new URLSearchParams(location.search).get("match") !== "0";   // 명암 맞추기 끄기 (시험용 ?match=0)
const S = { act: "wave", len: "9", qual: "high", bmp: null, ready: false, gpu: null, dl: false, job: null, url: null };

let W;
function boot() { W = new Worker("worker.js", { type: "module" }); W.onmessage = onMsg; W.onerror = e => { if (S.job) fail("도구를 불러오지 못했어요", e.message); }; }
const log = t => { const d = new Date(); $("log").textContent += `${d.toTimeString().slice(0, 5)} ${t}\n`; $("log").scrollTop = 1e6; };
const gb = b => (b / 1e9).toFixed(1) + "GB", mmss = s => `${Math.floor(s / 60)}분 ${Math.round(s % 60)}초`.replace(/^0분 /, "");
const fill = (id, v) => { $(id).firstElementChild.style.width = Math.max(0, Math.min(100, v * 100)) + "%"; };

function pickers(host, list, key) {
  $(host).innerHTML = list.map(([v, t, s]) => `<button data-v="${v}">${t}${s ? `<small>${s}</small>` : ""}</button>`).join("");
  const paint = () => $(host).querySelectorAll("button").forEach(b => { const on = b.dataset.v === S[key]; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  $(host).onclick = e => { const b = e.target.closest("button"); if (!b || S.job) return; S[key] = b.dataset.v; paint(); paintPC(); };
  paint();
}
function refresh() {
  const miss = !S.gpu ? "" : !S.gpu.ok ? "이 브라우저에서는 만들 수 없어요." : !S.ready ? "먼저 1번에서 AI 모델을 받아 주세요." : !S.bmp ? "2번에서 사진을 넣어 주세요." : "";
  $("go").disabled = !S.gpu || !!miss || !!S.job; $("why").textContent = miss; show("why", !!miss && !S.job); show("go", !S.job);
  $("wipe").disabled = !!S.job; $("drop").disabled = !!S.job; $("again").disabled = !!S.job;
}
function gate(b, t) { $("gate").innerHTML = `<b>${b}</b>${t}`; show("gate", true); }

// ---------- 내 컴퓨터 확인 ----------
// 기준: 맥북 에어 M3에서 잰 시간 (12/22) — 준비 35초 + 계산 칸 하나에 0.056초. 다른 컴퓨터는 그래픽 칩 빠르기만큼 늘리거나 줄여요
const REF = 1400, FIXED = 35, PER = .056, REAL = "photo-motion.real";
const PC = { score: null, disk: null, got: 0, total: 0 };
const tokens = (F, w, h) => F * w * h / 1024, base = n => FIXED + PER * n;
const real = () => { try { return +localStorage.getItem(REAL) || 0; } catch (e) { return 0; } };
const factor = () => real() || (PC.score ? Math.max(.25, REF / PC.score) : 0);
function guess(len, qual) { const z = S.bmp ? sizeFor(S.bmp, AREA[qual]) : { w: 1, h: AREA[qual] }, k = factor(); return k ? base(tokens(+len, z.w, z.h)) * k : 0; }   // 초
const span = s => { if (real()) return `약 ${human(s)}`; const a = Math.max(1, Math.round(s * .8 / 60)), b = Math.max(a + 1, Math.round(s * 1.4 / 60)); return b >= 90 ? `${Math.round(a / 60 * 2) / 2}~${Math.round(b / 60 * 2) / 2}시간` : `약 ${a}~${b}분`; };
const human = s => s < 90 ? Math.round(s / 10) * 10 + "초" : s < 5400 ? Math.round(s / 60) + "분" : (s / 3600).toFixed(1) + "시간";
const line = (id, cls, t, sub) => { $(id).className = cls; $(id).querySelector("b").innerHTML = (cls === "ok" ? "✓ " : cls === "bad" ? "✗ " : cls === "warn" ? "! " : "") + t + (sub ? `<small>${sub}</small>` : ""); };
const need = () => Math.max(0, PC.total - PC.got) + 3e8;   // 남은 모델 + 여유 0.3GB
function paintPC() {
  if (!S.gpu) return;
  const g = S.gpu, brand = { apple: "애플 칩", nvidia: "엔비디아", amd: "AMD", intel: "인텔", qualcomm: "퀄컴" }[g.vendor] || g.name || "이름을 알 수 없음";
  if (!g.ok) { line("kGpu", "bad", "이 컴퓨터(브라우저)에서는 쓸 수 없어요"); line("kTime", "", "–"); } else line("kGpu", "ok", brand);
  const m = navigator.deviceMemory;
  if (!m) line("kMem", "", "브라우저가 알려 주지 않아요", "16GB 이상이면 넉넉해요."); else if (m < 8) line("kMem", "bad", `${m}GB쯤`, "모자라서 중간에 멈출 가능성이 커요."); else if (m < 16) line("kMem", "warn", "8GB 이상", "16GB보다 적으면 멈출 수 있어요. 다른 창과 앱을 닫고 해 주세요."); else line("kMem", "ok", `${m}GB${m >= 32 ? " 이상" : "쯤"}`);
  const d = PC.disk;
  if (S.ready) line("kDisk", "ok", "모델이 이미 저장돼 있어요");
  else if (S.dl) line("kDisk", "", "모델을 받는 중이에요");
  else if (d && d.step) line("kDisk", "", `재는 중… ${gb(d.at)} / ${gb(d.need)}`);
  else if (!d || d.unknown) line("kDisk", "", `${gb(need())} 필요해요`, "단추를 누르면 진짜로 들어갈 자리가 있는지 재 봐요. 몇 초 걸려요.");
  else if (d.ok) line("kDisk", "ok", `넉넉해요 (${gb(d.need)} 확인)`); else line("kDisk", "bad", `모자라요. ${gb(Math.max(1e8, d.need - d.have))} 더 비워 주세요`, `모델을 받으려면 ${gb(d.need)}가 필요한데 ${gb(d.have)}만 쓸 수 있어요. 비운 뒤 다시 재 보세요.`);
  show("measure", g.ok && !S.ready && !S.dl && !(d && d.step)); $("measure").textContent = d && !d.unknown ? "저장 공간 다시 재 보기" : "저장 공간 재 보기"; $("measure").disabled = !!S.job;
  const s2 = guess("9", S.qual), s3 = guess("13", S.qual), slow = guess("9", "high");
  if (g.ok) { if (s2) line("kTime", slow > 1500 ? "bad" : slow > 700 ? "warn" : "ok", `2초 영상 ${span(s2)} · 3초 영상 ${span(s3)}`, `화질 ‘${QUALS.find(q => q[0] === S.qual)[1]}’ 기준이에요. ` + (real() ? "이 컴퓨터에서 실제로 걸린 시간으로 계산했어요." : "그래픽 칩 빠르기로 어림한 시간이라 다를 수 있어요.") + (PC.busy ? " 지금 다른 창이 그래픽 칩을 쓰고 있어서 더 걸릴 수 있어요." : "")); else line("kTime", "", PC.score === 0 ? "어림하지 못했어요" : "재는 중…"); }
  const v = $("verdict"), say = (c, t) => { v.className = "verdict " + c; v.textContent = t; };
  if (!g.ok) say("bad", "이 컴퓨터에서는 만들 수 없어요"); else if (!S.ready && d && !d.step && !d.unknown && !d.ok) say("bad", "저장 공간을 비우면 만들 수 있어요");
  else if (m && m < 8) say("bad", "메모리가 모자라 멈출 가능성이 커요"); else if (!s2 && PC.score === null) say("", "컴퓨터를 살펴보는 중…"); else if (slow > 1500) say("bad", "만들 수는 있지만 아주 오래 걸려요. 더 좋은 컴퓨터를 권해요"); else if (slow > 700) say("warn", "만들 수 있지만 오래 걸려요");
  else if (m && m < 16) say("warn", "만들 수 있어요. 다른 창은 닫고 해 주세요"); else say("ok", "이 컴퓨터에서 만들 수 있어요");
}
let afterSpace = null;
function measure(then) { afterSpace = then || null; PC.disk = { step: true, at: 0, need: need() }; $("get").disabled = true; paintPC(); W.postMessage({ type: "space", need: need() }); }
$("measure").onclick = () => { show("merr", false); measure(); };

// ---------- 모델 ----------
let spd = null;
function onStatus(m) {
  S.gpu = m.gpu; S.ready = m.got === m.total; PC.got = m.got; PC.total = m.total;
  if (!m.gpu.ok) gate("이 브라우저에서는 AI를 돌릴 수 없어요", m.gpu.why === "f16" ? "그래픽 칩이 필요한 계산을 지원하지 않아요. 다른 컴퓨터에서 열어 주세요." : "맥이나 윈도우 노트북의 최신 크롬으로 열어 주세요.");
  else if (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) { S.gpu = { ok: false }; gate("노트북에서 열어 주세요", "AI 모델이 5.4GB라 휴대폰에서는 돌릴 수 없어요."); }
  show("get", !S.ready && !S.dl && S.gpu.ok); show("pause", S.dl); show("wipe", m.got > 0 && !S.dl); show("mbar", !S.ready && m.got > 0); fill("mbar", m.got / m.total);
  $("mst").textContent = S.ready ? `✓ AI 모델이 준비됐어요 (${gb(m.total)})` : m.got ? `${gb(m.got)} / ${gb(m.total)} 받았어요` : "아직 받지 않았어요";
  $("get").textContent = m.got ? "이어 받기" : `AI 모델 받기 (${gb(m.total)})`; show("mnote", !S.ready);
  if (S.gpu.ok && PC.score === null && !PC.asked && !S.job) { PC.asked = 1; W.postMessage({ type: "bench" }); }
  refresh(); paintPC();
}
$("get").onclick = async () => {
  show("merr", false);
  try { await navigator.storage.persist(); } catch (e) {}
  if (PC.disk && PC.disk.ok) return startDl();
  $("mst").textContent = "받기 전에 저장 공간을 재 보는 중…"; measure(startDl);   // 다 받고 나서 모자란 걸 아는 일이 없게
};
function startDl() {
  PC.disk = null; S.dl = true; paintPC(); spd = null; show("get", false); show("wipe", false); show("pause", true); show("mbar", true); $("mst").textContent = "받기 시작하는 중…"; W.postMessage({ type: "download" });
}
$("pause").onclick = () => W.postMessage({ type: "pause" });
$("wipe").onclick = () => {   // 두 번 눌러야 지워요
  const b = $("wipe");
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "정말 지울까요? 한 번 더 누르면 지워요"; setTimeout(() => { delete b.dataset.sure; b.textContent = "AI 모델 지우기"; }, 4000); return; }
  delete b.dataset.sure; b.textContent = "AI 모델 지우기"; W.postMessage({ type: "wipe" });
};

// ---------- 사진 ----------
async function takePhoto(f) {
  if (!f || S.job) return;
  show("perr", false);
  try {
    const b = await createImageBitmap(f, { imageOrientation: "from-image" });
    if (Math.min(b.width, b.height) < 64) throw 0;
    S.bmp = b; const c = $("photo"), k = Math.min(1, 1200 / Math.max(b.width, b.height)); c.width = b.width * k; c.height = b.height * k; c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
    paintPC(); show("photo", true); $("dropT").textContent = "다른 사진 고르기";
  } catch (e) { $("perr").textContent = "이 사진은 열 수 없어요. JPG나 PNG 사진으로 넣어 주세요. (아이폰 HEIC 사진은 JPG로 바꿔 주세요)"; show("perr", true); }
  refresh();
}
$("drop").onclick = () => $("file").click();
$("file").onchange = e => { takePhoto(e.target.files[0]); e.target.value = ""; };
addEventListener("dragover", e => { e.preventDefault(); $("drop").classList.add("over"); });
addEventListener("dragleave", e => { if (!e.relatedTarget) $("drop").classList.remove("over"); });
addEventListener("drop", e => { e.preventDefault(); $("drop").classList.remove("over"); takePhoto(e.dataTransfer.files[0]); });

// ---------- 만들기 ----------
function sizeFor(b, area) {   // 32의 배수로, 사진 비율에 가장 가깝게 (남는 가장자리는 조금 잘려요)
  const r = Math.max(.5, Math.min(2, b.width / b.height)); let best = null;
  for (let w = 256; w <= 1024; w += 32) for (let h = 256; h <= 1024; h += 32) {
    if (w * h > area * 1.03) continue;
    const s = Math.abs(Math.log(w / h / r)) * 3 + Math.abs(Math.log(area / (w * h))); if (!best || s < best.s) best = { s, w, h };
  }
  return best;
}
let tick = 0, wake = null;
async function start(seed) {
  const { w, h } = sizeFor(S.bmp, AREA[S.qual]), F = +S.len;
  const c = new OffscreenCanvas(w, h), g = c.getContext("2d", { willReadFrequently: true }), k = Math.max(w / S.bmp.width, h / S.bmp.height);
  g.imageSmoothingQuality = "high"; g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
  g.drawImage(S.bmp, (w - S.bmp.width * k) / 2, (h - S.bmp.height * k) / 2, S.bmp.width * k, S.bmp.height * k);
  const d = g.getImageData(0, 0, w, h).data, n = w * h, rgb = new Float32Array(3 * n);
  for (let i = 0, p = 0; i < n; i++, p += 4) { rgb[i] = d[p] / 255; rgb[n + i] = d[p + 1] / 255; rgb[2 * n + i] = d[p + 2] / 255; }
  S.job = { id: Date.now(), t0: performance.now(), w, h, F, act: S.act, frames: [], first: 0 };
  show("rerr", false); show("result", false); show("run", true); { const s = guess(S.len, S.qual); $("pace").textContent = s ? `${human(s)}쯤 걸릴 거예요. 숫자 하나가 올라가는 데 ${human(Math.max(10, s / 18))}쯤 걸려요. 그동안 멈춘 것처럼 보여도 고장이 아니에요.` : ""; } $("video").pause(); fill("rbar", 0); $("rst").textContent = "준비하는 중…"; refresh();
  clearInterval(tick); tick = setInterval(() => { const j = S.job; if (!j) return; const s = (performance.now() - j.t0) / 1000; $("rel").textContent = `지난 시간 ${mmss(s)}` + (j.left ? ` · 남은 시간 약 ${mmss(Math.max(1, j.left - (performance.now() - j.leftAt) / 1000))}` : ""); }, 500);
  try { wake = await navigator.wakeLock.request("screen"); } catch (e) {}
  if (S.job) W.postMessage({ type: "make", id: S.job.id, rgb, W: w, H: h, F, text: S.act, seed, tone: TONE }, [rgb.buffer]);
}
function end() { clearInterval(tick); S.job = null; show("run", false); if (wake) { wake.release().catch(() => {}); wake = null; } refresh(); }
function fail(phase, text) {
  const j = S.job; log(`✗ 실패 · ${phase} · ${j ? `${j.w}×${j.h} ${4 * j.F - 3}장` : ""} · ${text}`); end();
  $("rerr").textContent = "만들다가 멈췄어요. 다른 창을 닫고 ‘2초 · 빠르게’로 다시 해 보세요. 메모리가 모자랄 때도 이렇게 멈춰요. 계속 안 되면 아래 기록을 복사해서 보내 주세요."; show("rerr", true);
}
$("go").onclick = () => start(42);
$("again").onclick = () => start(Math.floor(Math.random() * 1e9));
$("stop").onclick = () => { W.terminate(); log("그만뒀어요"); end(); boot(); };   // 계산 중에는 말을 못 들어서 워커를 새로 만들어요

// 다 만든 장면의 명암과 색을 사진(첫 장면)에 맞춰요. 영상 전체에 같은 값 하나를 써서 깜빡이지 않아요 (안 하면 뿌옇게 보여요)
function matchPhoto(frames, size) {
  const st = (list, from) => {
    const m = [0, 0, 0], v = [0, 0, 0]; let n = 0;
    for (const p of list) for (let i = from(p); i < p.rgba.length; i += 4 * 13) { n++; for (let c = 0; c < 3; c++) { const x = p.rgba[i + c]; m[c] += x; v[c] += x * x; } }
    return m.map((s, c) => [s / n, Math.sqrt(Math.max(1, v[c] / n - (s / n) ** 2))]);
  };
  const photo = st([{ rgba: frames[0].rgba.subarray(0, size) }], () => 0), film = st(frames, p => p === frames[0] ? size : 0);
  const lut = photo.map(([m0, s0], c) => { const [m, s] = film[c], g = Math.max(.6, Math.min(1.8, s0 / s)); return Uint8ClampedArray.from({ length: 256 }, (_, x) => (x - m) * g + m0); });
  for (const p of frames) for (let i = p === frames[0] ? size : 0; i < p.rgba.length; i += 4) for (let c = 0; c < 3; c++) p.rgba[i + c] = lut[c][p.rgba[i + c]];
}
async function finish(info) {
  const j = S.job; $("rst").textContent = "영상으로 묶는 중…";
  try {
    const mb = await import("../opening-scene-plus/lib/mediabunny.min.mjs"), cv = document.createElement("canvas"); cv.width = j.w; cv.height = j.h;
    const g = cv.getContext("2d"), target = new mb.BufferTarget(), out = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target });
    const src = new mb.CanvasSource(cv, { codec: "avc", bitrate: 12e6, keyFrameInterval: 1 }); out.addVideoTrack(src, { frameRate: FPS }); await out.start();
    const size = j.w * j.h * 4; let n = 0; if (MATCH) matchPhoto(j.frames, size);
    for (const p of j.frames) for (let f = 0; f < p.count; f++, n++) { g.putImageData(new ImageData(p.rgba.subarray(f * size, (f + 1) * size), j.w, j.h), 0, 0); await src.add(n / FPS, 1 / FPS); }
    await out.finalize();
    if (S.job !== j) return;
    if (S.url) URL.revokeObjectURL(S.url);
    S.url = URL.createObjectURL(new Blob([target.buffer], { type: "video/mp4" }));
    const name = ACTS.find(a => a[0] === j.act)[1], sec = (performance.now() - j.t0) / 1000;
    $("video").src = S.url; $("save").href = S.url; $("save").download = `사진영상_${name.replace(/\s/g, "-")}.mp4`; $("rok").textContent = `✓ ${name} 영상이 됐어요 (${mmss(sec)} 걸림)`;
    log(`✓ ${name} · ${j.w}×${j.h} ${n}장 · 모두 ${Math.round(sec)}초 (모델 올리기 ${Math.round(info.load / 1e3)} · 계산 ${Math.round(info.run / 1e3)} · 그리기 ${Math.round(info.draw / 1e3)}) · ${S.gpu.name || ""}`);
    try { localStorage.setItem(REAL, (sec / base(tokens(j.F, j.w, j.h))).toFixed(3)); } catch (e) {}
    end(); paintPC(); show("result", true); $("video").play().catch(() => {}); $("result").scrollIntoView({ block: "nearest", behavior: "smooth" });
  } catch (e) { fail("묶기", String(e && e.message || e)); }
}
function onMsg({ data: m }) {
  if (m.type === "status") return onStatus(m);
  if (m.type === "bench") { PC.score = m.score; PC.busy = m.busy; log(`컴퓨터 확인 · ${S.gpu.name} · 메모리 ${navigator.deviceMemory || "?"}GB · 빠르기 ${Math.round(m.score)}${m.text ? " · " + m.text : ""}`); return paintPC(); }
  if (m.type === "spaceStep") { PC.disk = { step: true, at: m.at, need: m.need }; return paintPC(); }
  if (m.type === "space") {
    PC.disk = m; $("get").disabled = false; const go = afterSpace; afterSpace = null; paintPC();
    if (!go) return;
    if (m.ok || m.unknown) return go();
    W.postMessage({ type: "status" }); $("merr").textContent = `저장 공간이 모자라서 받지 않았어요. ${gb(Math.max(1e8, m.need - m.have))} 더 비우고 다시 눌러 주세요. 시크릿 창이라면 보통 창으로 열어 주세요.`; return show("merr", true);
  }
  if (m.type === "dl") {
    const now = performance.now(); if (!spd) spd = { t: now, got: m.got };
    const v = (m.got - spd.got) / Math.max(1, now - spd.t) * 1000; fill("mbar", m.got / m.total);
    $("mst").textContent = `받는 중 ${gb(m.got)} / ${gb(m.total)}` + (now - spd.t > 3000 && v > 0 ? ` · 약 ${mmss((m.total - m.got) / v)} 남음` : ""); return;
  }
  if (m.type === "dlEnd") {
    S.dl = false; if (m.ok) return log("모델을 다 받았어요");
    if (!m.paused) { $("merr").textContent = m.full ? "저장 공간이 모자라서 멈췄어요. 공간을 비우고 ‘이어 받기’를 눌러 주세요." : "받다가 끊겼어요. 인터넷을 확인하고 ‘이어 받기’를 눌러 주세요."; show("merr", true); log("✗ 받기 실패 · " + m.text); }
    return;
  }
  if (m.type === "wipeEnd") { if (!m.ok) { $("merr").textContent = "지우지 못했어요. 이 페이지를 연 다른 탭을 닫고 다시 눌러 주세요."; show("merr", true); } else log("모델을 지웠어요"); return; }
  const j = S.job; if (!j || m.id !== j.id) return;
  if (m.type === "step") {
    const now = performance.now();
    if (m.phase === "photo") $("rst").textContent = "사진을 읽는 중…";
    if (m.phase === "run") { if (!m.k) j.first = now; fill("rbar", .02 + .85 * m.k / m.n); $("rst").textContent = `움직임을 만드는 중… ${m.k} / ${m.n}`; if (m.k > 1) { j.left = (now - j.first) / m.k * (m.n - m.k) * 1.1; j.leftAt = now; j.left /= 1000; } }
    if (m.phase === "draw") { j.left = 0; fill("rbar", .88 + .12 * m.k / m.n); $("rst").textContent = `장면을 그리는 중… ${m.k} / ${m.n}장`; }
  } else if (m.type === "frames") j.frames.push(m);
  else if (m.type === "done") finish(m.info);
  else if (m.type === "fail") fail(m.phase, m.text);
}
$("copy").onclick = async () => { try { await navigator.clipboard.writeText($("log").textContent + navigator.userAgent); $("copy").textContent = "복사했어요"; } catch (e) { $("copy").textContent = "직접 끌어서 복사해 주세요"; } setTimeout(() => $("copy").textContent = "기록 복사하기", 2000); };
addEventListener("beforeunload", e => { if (S.job || S.dl) e.preventDefault(); });
pickers("acts", ACTS, "act"); pickers("lens", LENS, "len"); pickers("quals", QUALS, "qual");
boot(); W.postMessage({ type: "status" });
