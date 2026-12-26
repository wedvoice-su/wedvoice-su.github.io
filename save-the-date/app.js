// 모바일 청첩장 만들기 — 25쌍에게만 드리는 크리스마스 선물 (선물 코드가 있어야 만들 수 있어요)
// 화면 순서: 첫 화면(코드) → 7단계(두 사람 · 예식장 · 디자인 · 인사말 · 사진첩과 음악 · 계좌·안내 · 미리 보고 만들기) → 완성
// 청첩장 그림은 invite.js(하객 화면과 같은 파일), 미리 보기는 preview.html iframe.
// 저장: 서버(Cloudflare Worker, _save-the-date-server/) · 만드는 중인 글은 이 폰의 localStorage, 사진은 IndexedDB

// 공개 전에는 false. 미리 보려면 주소 뒤에 ?preview 를 붙여요. (예: …/save-the-date/?preview)
const OPEN = true;
// 서버 주소: 배포한 뒤 workers.dev 주소를 넣어요 (끝에 / 없이). 비어 있으면 '준비 중'이 떠요.
const API_PROD = "https://save-the-date.wedvoice-su.workers.dev";
// 시험용: 내 맥에서만 ?api=http://127.0.0.1:8787 로 바꿀 수 있어요
const API = (() => {
  const q = new URLSearchParams(location.search).get("api");
  if(q && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(q) && /^(127\.0\.0\.1|localhost)$/.test(location.hostname)) return q;
  return API_PROD;
})();
const INQUIRY = "https://open.kakao.com/o/sN9YLHVi";   // 카톡 오픈채팅 (예식 문의)
const DRAFT = "save-the-date.v1";        // 만드는 중인 내용
const MINE = "save-the-date.mine";       // 이 폰에서 만든 청첩장 (고치기 링크)
const MAX_GALLERY = 15;
const KEEP_DAYS = 30;

const T = INVITE.THEMES, GREETS = INVITE.GREETS;
const STEPS = [
  { key: "names",   title: "두 사람과 날짜",      lead: "청첩장 맨 앞에 크게 들어가요.",                       scroll: ".cv" },
  { key: "hall",    title: "예식장",              lead: "하객이 지도 앱으로 바로 찾아올 수 있게 적어 주세요.", scroll: ".sec-where" },
  { key: "design",  title: "대표 사진과 디자인",  lead: "사진을 넣고 디자인을 눌러 보세요. 내 사진으로 바로 보여 드려요.", scroll: ".cv" },
  { key: "greet",   title: "인사말",              lead: "마음에 드는 문장을 고르고, 우리 말로 고쳐도 돼요.",    scroll: ".sec-greet" },
  { key: "gallery", title: "사진첩과 음악",       lead: "하객이 넘겨 보는 사진과 배경음악이에요. 둘 다 비워 둬도 돼요.", scroll: ".sec-gallery" },
  { key: "extra",   title: "계좌와 안내",         lead: "넣고 싶을 때만 적어 주세요. 비워 두면 청첩장에 안 보여요.", scroll: ".sec-account" },
  { key: "review",  title: "미리 보고 만들기",    lead: "", scroll: null },
];
const REL_G = ["아들", "장남", "차남", "삼남", "막내아들"];
const REL_B = ["딸", "장녀", "차녀", "삼녀", "막내딸"];
const ROLE_G = ["신랑", "신랑 아버지", "신랑 어머니"];
const ROLE_B = ["신부", "신부 아버지", "신부 어머니"];

function blankData(){
  return {
    v: 1, theme: "editorial", palette: "a", first: "groom",
    groom: "", bride: "", date: "", time: "",
    hall: "", room: "", addr: "", tel: "", way: "",
    coverText: "", greetTitle: GREETS[0].title, greet: GREETS[0].body,
    parents: { show: false, gf: "", gm: "", bf: "", bm: "", gfLate: false, gmLate: false, bfLate: false, bmLate: false, gRel: "아들", bRel: "딸" },
    cover: "", og: "", photos: [], music: "", musicFile: "", musicName: "",   // music: "" 없음 · 기본 곡 이름 · "file" = 직접 넣은 파일
    notice: { title: "", body: "" },
    accounts: { show: false, groom: [], bride: [] },
  };
}

// ===== 상태 =====
let S = { mode: "new", code: "", id: "", key: "", step: 0, data: blankData(), done: false };
const PH = {};   // 사진id → { url, blob?, remote? }
const MU = {};   // 음악 파일 이름(id.mp3 · id.m4a) → { url, blob?, remote? }
const MAX_SONG = 12_000_000;   // 서버 index.js의 MAX_SONG_BYTES와 같게

function saveDraft(){
  try { localStorage.setItem(DRAFT, JSON.stringify({ mode: S.mode, code: S.code, id: S.id, key: S.key, step: S.step, data: S.data, at: Date.now() })); } catch {}
}
function loadDraft(){
  try { const d = JSON.parse(localStorage.getItem(DRAFT) || "null"); return d && d.data ? d : null; } catch { return null; }
}
function getMine(){ try { return JSON.parse(localStorage.getItem(MINE) || "null"); } catch { return null; } }
function setMine(o){ try { localStorage.setItem(MINE, JSON.stringify(o)); } catch {} }

// 사진 보관 (새로 고쳐도 안 사라지게)
const idb = (() => {
  let dbp;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open("save-the-date", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("photos");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const op = (mode, fn) => db().then(d => new Promise((res, rej) => {
    const tx = d.transaction("photos", mode), r = fn(tx.objectStore("photos"));
    tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error);
  }));
  const safe = p => p.catch(() => undefined);
  return {
    put: (k, v) => safe(op("readwrite", s => s.put(v, k))),
    get: k => safe(op("readonly", s => s.get(k))),
    del: k => safe(op("readwrite", s => s.delete(k))),
    clear: () => safe(op("readwrite", s => s.clear())),
  };
})();

const rid = (n = 12) => { const a = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789", b = crypto.getRandomValues(new Uint8Array(n)); return [...b].map(x => a[x % a.length]).join(""); };
const songRemote = f => `${API}/m/${S.id}/${f}`;
const remoteUrl = pid => `${API}/p/${S.id}/${pid}.jpg`;
function photoUrl(pid){ return pid && PH[pid] ? PH[pid].url : ""; }

// ===== 사진 줄이기: 긴 변 1600px JPEG (다시 그리면 위치정보 같은 사진 정보가 빠져요) =====
function loadImage(file){
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => res({ im, u }); im.onerror = () => { URL.revokeObjectURL(u); rej(new Error("decode")); };
    im.src = u;
  });
}
async function shrink(file){
  const { im, u } = await loadImage(file);
  const max = 1600, w = im.naturalWidth, h = im.naturalHeight;
  if(!w || !h){ URL.revokeObjectURL(u); throw new Error("decode"); }
  const sc = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * sc); c.height = Math.round(h * sc);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(im, 0, 0, c.width, c.height);
  URL.revokeObjectURL(u);
  let blob;
  for(const q of [0.86, 0.78, 0.7, 0.6]){
    blob = await new Promise(r => c.toBlob(r, "image/jpeg", q));
    if(blob && blob.size <= 1_400_000) break;
  }
  if(!blob) throw new Error("encode");
  return blob;
}
async function addPhoto(file){
  const blob = await shrink(file);
  const pid = "L" + rid(11);
  PH[pid] = { url: URL.createObjectURL(blob), blob };
  idb.put(pid, blob);
  return pid;
}
// ===== 직접 넣는 음악: mp3 · m4a 그대로 (폰에서 재생되는지 먼저 확인) =====
const songErr = m => Object.assign(new Error(m), { say: true });
async function addSong(file){
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isMp3 = (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 6) !== 0);
  const isM4a = b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70;
  if(!isMp3 && !isM4a) throw songErr("mp3 · m4a 음악 파일만 넣을 수 있어요.");
  if(file.size > MAX_SONG) throw songErr("파일이 너무 커요. 12MB까지 넣을 수 있어요.");
  const ext = isMp3 ? "mp3" : "m4a";
  const blob = new Blob([await file.arrayBuffer()], { type: isMp3 ? "audio/mpeg" : "audio/mp4" });
  const url = URL.createObjectURL(blob);
  const good = await new Promise(res => {
    const a = document.createElement("audio");
    const end = v => { clearTimeout(h); a.onloadedmetadata = a.onerror = null; a.removeAttribute("src"); res(v); };
    const h = setTimeout(() => end(true), 6000);   // 답이 없으면 막지 않아요
    a.preload = "metadata"; a.onloadedmetadata = () => end(a.duration > 0); a.onerror = () => end(false); a.src = url;
  });
  if(!good){ URL.revokeObjectURL(url); throw songErr("이 파일은 재생할 수 없어요. 다른 파일을 골라 주세요."); }
  const id = `L${rid(11)}.${ext}`;
  MU[id] = { url, blob };
  await idb.put(id, blob);
  return id;
}
function dropSong(){
  const f = S.data.musicFile;
  if(f && f[0] === "L" && MU[f] && MU[f].blob){ URL.revokeObjectURL(MU[f].url); delete MU[f]; idb.del(f); }
  S.data.musicFile = ""; S.data.musicName = "";
  if(S.data.music === "file") S.data.music = "";
}
const songName = d => d.music === "file" ? d.musicName || "내 음악" : INVITE.MUSIC[d.music] ? INVITE.MUSIC[d.music].name : "없음";
// 갤럭시의 인스타그램 안 브라우저는 파일 고르기가 사진첩만 열어요 (docs/입장-타이밍-큐시트 때 확인된 문의)
const igAndroid = () => /Android/i.test(navigator.userAgent) && /Instagram/i.test(navigator.userAgent);

// 카톡 미리보기는 2:1로 잘려요 → 표지에서 얼굴이 있을 만한 윗부분(세로 사진은 위에서 38% 쯤)을 2:1로 잘라 따로 만들어요
async function makeOg(blob){
  const { im, u } = await loadImage(blob);
  const w = im.naturalWidth, h = im.naturalHeight;
  let sw = w, sh = Math.round(w / 2);
  if(sh > h){ sh = h; sw = h * 2; }
  const sx = Math.round((w - sw) / 2);
  const center = h > w ? h * 0.38 : h / 2;
  const sy = Math.round(Math.max(0, Math.min(h - sh, center - sh / 2)));
  const c = document.createElement("canvas");
  c.width = 1200; c.height = 600;
  c.getContext("2d").drawImage(im, sx, sy, sw, sh, 0, 0, 1200, 600);
  URL.revokeObjectURL(u);
  const out = await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
  if(!out) throw new Error("encode");
  const pid = "L" + rid(11);
  PH[pid] = { url: URL.createObjectURL(out), blob: out };
  idb.put(pid, out);
  return pid;
}
async function restorePhotos(){
  const ids = [S.data.cover, S.data.og, ...S.data.photos].filter(Boolean);
  for(const pid of ids){
    if(PH[pid]) continue;
    if(pid[0] === "L"){
      const blob = await idb.get(pid);
      if(blob){ PH[pid] = { url: URL.createObjectURL(blob), blob }; }
    } else if(S.id){
      PH[pid] = { url: remoteUrl(pid), remote: true };
    }
  }
  const f = S.data.musicFile;
  if(f && !MU[f]){
    const blob = f[0] === "L" ? await idb.get(f) : null;
    if(blob) MU[f] = { url: URL.createObjectURL(blob), blob };
    else if(f[0] !== "L" && S.id) MU[f] = { url: songRemote(f), remote: true };
    else dropSong();
  }
  // 못 찾은 사진은 빼요
  if(S.data.cover && !PH[S.data.cover]) S.data.cover = "";
  if(S.data.og && !PH[S.data.og]) S.data.og = "";
  S.data.photos = S.data.photos.filter(p => PH[p]);
}

// ===== 서버 =====
async function api(path, o = {}){
  const headers = {};
  if(o.json) headers["content-type"] = "application/json";
  if(o.type) headers["content-type"] = o.type;
  if(o.key) headers["x-edit-key"] = o.key;
  let res;
  try { res = await fetch(API + path, { method: o.method || "GET", headers, body: o.json ? JSON.stringify(o.json) : o.body }); }
  catch { const e = new Error("인터넷 연결을 확인하고 다시 눌러 주세요."); e.code = "network"; throw e; }
  let j = {}; try { j = await res.json(); } catch {}
  if(!res.ok){ const e = new Error(j.message || "잠시 뒤에 다시 해 주세요."); e.code = j.error || "http"; e.status = res.status; throw e; }
  return j;
}

// ===== 작은 도구 =====
const $ = s => app.querySelector(s);
const $$ = s => [...app.querySelectorAll(s)];
function getPath(o, path){ return path.split(".").reduce((a, k) => a == null ? a : a[k], o); }
function setPath(o, path, v){ const ks = path.split("."); let a = o; ks.slice(0, -1).forEach(k => { a = a[k]; }); a[ks[ks.length - 1]] = v; }
const val = path => { const v = getPath(S.data, path); return v == null ? "" : v; };
function whenKo(d){
  if(!d.date) return "";
  const [y, m, day] = d.date.split("-").map(Number);
  const dow = ["일", "월", "화", "수", "목", "금", "토"][new Date(y, m - 1, day).getDay()];
  let t = `${y}년 ${m}월 ${day}일 ${dow}요일`;
  if(d.time){ const [h, mi] = d.time.split(":").map(Number); t += ` ${h < 12 ? "오전" : h < 13 ? "낮" : "오후"} ${h % 12 === 0 ? 12 : h % 12}시${mi ? " " + mi + "분" : ""}`; }
  return t;
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const plusYears = n => { const d = new Date(); return `${d.getFullYear() + n}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
function pageBase(){
  const u = new URL(location.origin + location.pathname);
  const q = new URLSearchParams(location.search);
  if(!OPEN) u.searchParams.set("preview", "");
  if(q.get("api") && API !== API_PROD) u.searchParams.set("api", q.get("api"));
  return u.toString().replace("preview=", "preview");
}
const editLink = () => `${pageBase()}#edit=${S.id}.${S.key}`;
const viewLink = () => `${API}/${S.id}`;
function flash(text){
  let t = document.getElementById("flash");
  if(!t){ t = document.createElement("div"); t.id = "flash"; t.className = "flash"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = text; t.classList.add("on");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2000);
}
async function copy(text, done = "복사했어요"){
  try { await navigator.clipboard.writeText(text); flash(done); return true; }
  catch {
    const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch {} ta.remove();
    flash(ok ? done : "복사하지 못했어요. 길게 눌러 복사해 주세요"); return ok;
  }
}

// ===== 미리 보기 (iframe 하나를 계속 써요) =====
const PV = { frame: null, box: null, ready: false, queued: false, scroll: null, timer: 0 };
function ensurePreview(){
  if(PV.box) return;
  const box = document.createElement("div");
  box.className = "pv"; box.id = "pv";
  box.innerHTML = `<div class="pv-phone"><iframe title="청첩장 미리 보기" src="preview.html" loading="eager"></iframe></div>
    <div class="pv-bar">
      <div class="pv-ctrl" hidden></div>
      <button class="btn main pv-close" type="button">닫기</button>
    </div>`;
  document.body.appendChild(box);
  PV.box = box; PV.frame = box.querySelector("iframe");
  box.querySelector(".pv-close").onclick = closePreview;
  window.addEventListener("message", e => {
    if(e.origin !== location.origin || !e.data) return;
    if(e.data.type === "preview-ready"){ PV.ready = true; sendPreview(); }
  });
}
function songMap(){ const m = {}; for(const k in MU) m[k] = MU[k].url; return m; }
function photoMap(){ const m = {}; for(const k in PH) m[k] = PH[k].url; return m; }
function sendPreview(scroll){
  if(scroll !== undefined) PV.scroll = scroll;
  if(!PV.ready || !PV.frame || !PV.frame.contentWindow) return;
  PV.frame.contentWindow.postMessage({ type: "render", data: S.data, photos: photoMap(), songs: songMap(), scrollTo: PV.scroll, credit: false }, location.origin);
  PV.scroll = null;
}
function refresh(scroll){
  clearTimeout(PV.timer);
  PV.timer = setTimeout(() => sendPreview(scroll), 120);
}
function openPreview(withCtrl){
  stopTry();
  ensurePreview();
  const ctrl = PV.box.querySelector(".pv-ctrl");
  ctrl.hidden = !withCtrl;
  if(withCtrl) drawPvCtrl();
  PV.box.querySelector(".pv-close").textContent = withCtrl ? "이 디자인으로 할게요" : "닫기";
  PV.box.classList.add("open");
  document.body.classList.add("pv-on");
  history.pushState({ step: S.step, pv: 1 }, "");
  sendPreview(STEPS[S.step].scroll || ".cv");
  PV.box.querySelector(".pv-close").focus();
}
function closePreview(fromPop){
  if(!PV.box || !PV.box.classList.contains("open")) return;
  PV.box.classList.remove("open");
  if(PV.frame.contentWindow) PV.frame.contentWindow.postMessage({ type: "hush" }, location.origin);   // 미리 보기에서 켠 음악 끄기
  document.body.classList.remove("pv-on");
  if(fromPop !== true && history.state && history.state.pv) history.back();
  if(S.step === 2 && $("#themes")) drawStep();
}
function drawPvCtrl(){
  const c = PV.box.querySelector(".pv-ctrl"), d = S.data;
  c.innerHTML = `<div class="chips sm" role="radiogroup" aria-label="디자인">${Object.keys(T).map(k => `<button type="button" role="radio" aria-checked="${d.theme === k}" class="chip${d.theme === k ? " on" : ""}" data-theme="${k}">${esc(T[k].name)}</button>`).join("")}</div>
    <div class="chips sm" role="radiogroup" aria-label="색">${Object.entries(T[d.theme].palettes).map(([k, n]) => `<button type="button" role="radio" aria-checked="${d.palette === k}" class="chip${d.palette === k ? " on" : ""}" data-pal="${k}"><i class="sw sw-${d.theme}-${k}"></i>${esc(n)}</button>`).join("")}</div>`;
  const on = c.querySelector("[data-theme].on"); if(on) requestAnimationFrame(() => on.scrollIntoView({ inline: "center", block: "nearest" }));   // 고른 디자인 칩이 화면 안에 보이게
  c.querySelectorAll("[data-theme]").forEach(b => b.onclick = () => { setTheme(b.dataset.theme); drawPvCtrl(); sendPreview(".cv"); });
  c.querySelectorAll("[data-pal]").forEach(b => b.onclick = () => { S.data.palette = b.dataset.pal; saveDraft(); drawPvCtrl(); sendPreview(".cv"); });
}
function setTheme(k){
  const d = S.data;
  const oldWords = T[d.theme].words;
  d.theme = k; d.palette = "a";
  if(oldWords.includes(d.coverText)) d.coverText = "";   // 문구를 직접 쓰지 않았으면 새 테마 기본 문구로
  saveDraft();
}

// ===== 배경음악 들어 보기 =====
const TRY = { el: null, key: "" };
function stopTry(){ TRY.key = ""; if(TRY.el) TRY.el.pause(); drawTry(); }
function drawTry(){
  $$("[data-music]").forEach(b => {
    const k = b.dataset.music, on = (S.data.music || "") === k, playing = !!k && TRY.key === k;
    b.classList.toggle("on", on); b.classList.toggle("playing", playing); b.setAttribute("aria-checked", on);
    const st = b.querySelector(".mu-st"); if(st) st.textContent = playing ? "멈추기" : "듣기";
  });
}
function pickMusic(k){
  S.data.music = k; saveDraft(); refresh();
  if(!k || TRY.key === k){ stopTry(); return; }
  if(!TRY.el){ TRY.el = new Audio(); TRY.el.addEventListener("ended", stopTry); }
  if(PV.frame && PV.frame.contentWindow) PV.frame.contentWindow.postMessage({ type: "hush" }, location.origin);   // 옆 미리 보기와 겹치지 않게
  TRY.key = k; TRY.el.src = k === "file" ? MU[S.data.musicFile].url : INVITE.musicUrl(k); drawTry();
  TRY.el.play().catch(e => { if(e && e.name === "AbortError") return; if(TRY.key === k) stopTry(); flash("음악을 틀지 못했어요. 다시 눌러 주세요"); });
}
document.addEventListener("visibilitychange", () => { if(document.hidden && TRY.key) stopTry(); });

// ===== 첫 화면 =====
function home(){
  stopTry();
  document.body.classList.add("is-cover");
  document.body.classList.remove("in-steps", "wide-pv");
  app.className = "wrap cover std-home";
  const draft = loadDraft(), mine = getMine();
  const canResume = draft && (draft.code || draft.id) && !S.done;
  app.innerHTML = `
    ${brandLogo()}
    <p class="for">25쌍에게만 드리는 크리스마스 선물</p>
    <h1>모바일<br>청첩장</h1>
    <div class="bar"></div>
    <p class="lead">선물 받은 코드를 넣고, 두 분 이름과 날짜, 사진만 넣으면 완성돼요. 무료예요.</p>
    ${API ? `
    <form class="code-form" id="codeForm" novalidate>
      <label for="code" class="code-lb">선물 코드</label>
      <input id="code" name="code" class="code-in" inputmode="latin" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="11" placeholder="XXXX-XXXX" value="${esc(S.code ? fmtCode(S.code) : "")}">
      <p class="code-msg" id="codeMsg" role="alert"></p>
      <div class="pick"><button type="submit" id="go"><span>청첩장 만들기 시작</span><span class="q">→</span></button></div>
    </form>
    ${canResume ? `<button class="resume" id="resume" type="button">만들던 청첩장 이어서 하기 <small>${esc(draft.data.groom || "")}${draft.data.groom && draft.data.bride ? " ♥ " : ""}${esc(draft.data.bride || "")}</small></button>` : ""}
    ${mine && mine.id ? `<button class="resume" id="mine" type="button">이 폰에서 만든 청첩장 고치기 <small>${esc(mine.title || "")}</small></button>` : ""}
    <p class="note">코드가 없나요? 인스타 <a href="${INSTA}" target="_blank" rel="noopener">@wed_voice.su</a>에서 다음 선물 소식을 알려 드려요.</p>`
    : `<p class="note">지금 준비 중이에요. 곧 열려요.</p>`}
    ${foot()}`;
  if(!API) return;
  const form = $("#codeForm"), inp = $("#code"), msg = $("#codeMsg");
  inp.addEventListener("input", () => { const p = inp.selectionStart, before = inp.value; inp.value = fmtCode(normCode(inp.value)); if(inp.value.length > before.length && p === before.length) inp.setSelectionRange(inp.value.length, inp.value.length); msg.textContent = ""; });
  form.onsubmit = async e => {
    e.preventDefault();
    const code = normCode(inp.value);
    if(code.length !== 8){ msg.textContent = "선물 받은 코드 8자리를 넣어 주세요."; inp.focus(); return; }
    const btn = $("#go"); btn.disabled = true; btn.querySelector("span").textContent = "확인하는 중…";
    try {
      const r = await api("/api/codes/check", { method: "POST", json: { code } });
      if(!r.ok){ msg.textContent = r.message; btn.disabled = false; btn.querySelector("span").textContent = "청첩장 만들기 시작"; inp.focus(); return; }
      const draft = loadDraft();
      if(draft && draft.code === code && !draft.id){ Object.assign(S, { mode: "new", code, id: "", key: "", step: draft.step || 0, data: Object.assign(blankData(), draft.data) }); await restorePhotos(); }
      else { Object.assign(S, { mode: "new", code, id: "", key: "", step: 0, data: blankData() }); await idb.clear(); }
      saveDraft();
      enterSteps(S.step);
    } catch(err){ msg.textContent = err.message; btn.disabled = false; btn.querySelector("span").textContent = "청첩장 만들기 시작"; }
  };
  const rs = $("#resume");
  if(rs) rs.onclick = async () => {
    const d = loadDraft();
    Object.assign(S, { mode: d.id ? "edit" : "new", code: d.code || "", id: d.id || "", key: d.key || "", step: d.step || 0, data: Object.assign(blankData(), d.data) });
    await restorePhotos(); enterSteps(S.step);
  };
  const mn = $("#mine");
  if(mn) mn.onclick = () => openEdit(mine.id, mine.key);
}
function normCode(s){ return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8); }
function fmtCode(c){ return c.length > 4 ? c.slice(0, 4) + "-" + c.slice(4) : c; }

async function openEdit(id, key){
  app.className = "wrap"; document.body.classList.remove("is-cover");
  app.innerHTML = `<p class="loading">청첩장을 불러오는 중…</p>`;
  try {
    const r = await api(`/api/invites/${encodeURIComponent(id)}`, { key });
    Object.keys(PH).forEach(k => delete PH[k]);
    Object.assign(S, { mode: "edit", code: "", id, key, step: STEPS.length - 1, data: Object.assign(blankData(), r.data), done: false });
    await restorePhotos();
    saveDraft();
    setMine({ id, key, title: [S.data.groom, S.data.bride].filter(Boolean).join(" ♥ ") });
    enterSteps(STEPS.length - 1);
  } catch(err){
    app.innerHTML = `<div class="err-page"><h2>청첩장을 열 수 없어요</h2><p>${esc(err.status === 404 ? "이미 지워졌거나 주소가 틀렸어요. 예식이 끝나고 " + KEEP_DAYS + "일이 지나면 자동으로 지워져요." : err.message)}</p><button class="btn main" id="back">처음으로</button></div>`;
    $("#back").onclick = () => { history.replaceState(null, "", pageBase()); home(); };
  }
}

// ===== 단계 =====
function go(step, replace){
  closePreview(true);
  S.step = Math.max(0, Math.min(STEPS.length - 1, step));
  saveDraft();
  // below = 이 기록 바로 아래 칸의 단계 (-1 = 첫 화면) → '이전'이 history.back()으로 갈지 정해요
  const cur = history.state || {};
  const below = replace ? cur.below : typeof cur.step === "number" ? cur.step : cur.home ? -1 : null;
  const st = { step: S.step, below };
  if(replace) history.replaceState(st, "", location.pathname + location.search); else history.pushState(st, "", location.pathname + location.search);
  drawStep();
  window.scrollTo(0, 0);
  refresh(STEPS[S.step].scroll || ".cv");
}
// 단계에 들어올 때 폰 '뒤로'가 사이트 밖으로 나가지 않게 기록을 깔아 둬요: 첫 화면 → 1단계 → … → 지금 단계
function enterSteps(step){
  const url = location.pathname + location.search;
  history.replaceState({ home: 1 }, "", url);
  for(let i = 0; i < step; i++) history.pushState({ step: i, below: i - 1 }, "", url);
  go(step);
}
window.addEventListener("popstate", e => {
  if(PV.box && PV.box.classList.contains("open")){ closePreview(true); return; }
  const st = e.state;
  if(st && typeof st.step === "number" && (S.code || S.id)){ S.done = false; S.step = st.step; saveDraft(); drawStep(); window.scrollTo(0, 0); refresh(STEPS[S.step].scroll || ".cv"); }
  else if(st && st.done && (S.done || S.id)){ if(!S.done){ S.step = STEPS.length - 1; drawStep(); window.scrollTo(0, 0); } }
  else { S.done = false; home(); }
});

function drawStep(){
  stopTry();
  ensurePreview();
  document.body.classList.remove("is-cover");
  document.body.classList.add("in-steps");
  app.className = "wrap steps";
  const s = STEPS[S.step], n = STEPS.length, edit = S.mode === "edit", last = s.key === "review";
  const title = last && edit ? "확인하고 저장하기" : s.title;
  const lead = !last ? s.lead : edit
    ? "고칠 곳의 '고치기'를 누르세요. 다 고친 뒤 맨 아래 '고친 내용 저장하기'를 눌러야 하객 화면이 바뀌어요."
    : "내용을 확인하고 맨 아래 '청첩장 만들기'를 누르면 하객에게 보낼 주소가 나와요.";
  app.innerHTML = `
    <div class="top"><span>모바일 청첩장${edit ? " 고치기" : ""}</span><span class="count">${pad(S.step + 1)} / ${pad(n)}</span></div>
    <div class="prog" aria-hidden="true"><i style="width:${Math.round((S.step + 1) / n * 100)}%"></i></div>
    <h2 class="st">${esc(title)}</h2>
    ${lead ? `<p class="st-lead">${esc(lead)}</p>` : ""}
    <div class="form" id="form">${FORMS[s.key]()}</div>
    <div class="navbar${last ? " end" : ""}">
      ${edit && !last ? `<button class="to-review" type="button" id="toReview">다 고쳤으면 저장하러 가기 →</button>` : ""}
      ${S.step > 0 ? `<button class="btn ghost" type="button" id="prev">이전</button>` : `<button class="btn ghost" type="button" id="toHome">처음</button>`}
      ${last ? "" : `<button class="btn ghost pv-btn" type="button" id="pvBtn">미리 보기</button><button class="btn main" type="button" id="next">다음</button>`}
    </div>
    ${foot()}`;
  bindInputs();
  const hs = () => history.state || {};
  const prev = $("#prev"); if(prev) prev.onclick = () => { if(hs().step === S.step && hs().below === S.step - 1) history.back(); else go(S.step - 1, true); };
  const th = $("#toHome"); if(th) th.onclick = () => { if(hs().step === 0 && hs().below === -1) history.back(); else { history.replaceState({ home: 1 }, "", location.pathname + location.search); home(); } };
  const pvb = $("#pvBtn"); if(pvb) pvb.onclick = () => openPreview(s.key === "design");
  const nx = $("#next"); if(nx) nx.onclick = () => { if(checkStep(s.key)) go(S.step + 1); };
  const tr = $("#toReview"); if(tr) tr.onclick = () => {
    if(!checkStep(s.key)) return;
    for(const [k, step] of [["names", 0], ["hall", 1], ["design", 2]]){
      if(!validFor(k)){ go(step); setTimeout(() => checkStep(k), 50); return; }
    }
    go(STEPS.length - 1);
  };
  AFTER[s.key] && AFTER[s.key]();
}

// 칸을 고치면 바로 저장하고 미리 보기를 다시 그려요
function bindInputs(){
  $$("[data-k]").forEach(el => {
    const k = el.dataset.k;
    const ev = el.type === "checkbox" || el.tagName === "SELECT" || el.type === "date" || el.type === "time" ? "change" : "input";
    el.addEventListener(ev, () => {
      setPath(S.data, k, el.type === "checkbox" ? el.checked : el.value);
      const f = el.closest(".fld");   // 칸을 채우면 빨간 안내도 바로 지워요
      if(f && f.classList.contains("bad")){ f.classList.remove("bad"); const er = f.querySelector(".err"); if(er) er.textContent = ""; }
      saveDraft(); refresh(el.dataset.scroll || undefined);
      if(el.dataset.redraw) drawStep();
      const cnt = el.parentElement.querySelector(".cnt"); if(cnt) cnt.textContent = `${el.value.length} / ${el.maxLength}`;
    });
  });
}

function fld(label, input, o = {}){
  return `<div class="fld${o.cls ? " " + o.cls : ""}" ${o.id ? `id="f-${o.id}"` : ""}>
    <label${o.for ? ` for="${o.for}"` : ""}>${esc(label)}${o.req ? ' <em class="req">꼭</em>' : o.opt ? ' <em class="opt">선택</em>' : ""}</label>
    ${input}
    ${o.hint ? `<p class="hint-s">${o.hint}</p>` : ""}
    <p class="err" aria-live="polite"></p>
  </div>`;
}
const inp = (k, o = {}) => `<input id="${o.id || "i-" + k.replace(/\./g, "-")}" data-k="${k}" type="${o.type || "text"}" value="${esc(val(k))}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ""}${o.max ? ` maxlength="${o.max}"` : ""}${o.attrs || ""}${o.scroll ? ` data-scroll="${o.scroll}"` : ""} autocomplete="off">`;
const area = (k, o = {}) => `<textarea id="${o.id || "i-" + k.replace(/\./g, "-")}" data-k="${k}" rows="${o.rows || 4}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ""}${o.max ? ` maxlength="${o.max}"` : ""}${o.scroll ? ` data-scroll="${o.scroll}"` : ""}>${esc(val(k))}</textarea>${o.max ? `<span class="cnt">${String(val(k)).length} / ${o.max}</span>` : ""}`;
const sel = (k, opts, o = {}) => `<select id="${o.id || "i-" + k.replace(/\./g, "-")}" data-k="${k}"${o.scroll ? ` data-scroll="${o.scroll}"` : ""}>${opts.map(x => `<option${val(k) === x ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>`;

const FORMS = {
  names(){
    const d = S.data;
    return `
      <div class="row2">
        ${fld("신랑 이름", inp("groom", { max: 12, ph: "김진호", scroll: ".cv" }), { req: true, for: "i-groom", id: "groom" })}
        ${fld("신부 이름", inp("bride", { max: 12, ph: "이나은", scroll: ".cv" }), { req: true, for: "i-bride", id: "bride" })}
      </div>
      ${fld("누구 이름을 먼저 쓸까요?", `<div class="chips" role="radiogroup" aria-label="이름 순서">
        <button type="button" role="radio" class="chip${d.first !== "bride" ? " on" : ""}" aria-checked="${d.first !== "bride"}" data-first="groom">신랑 먼저</button>
        <button type="button" role="radio" class="chip${d.first === "bride" ? " on" : ""}" aria-checked="${d.first === "bride"}" data-first="bride">신부 먼저</button></div>`)}
      <div class="row2">
        ${fld("예식 날짜", inp("date", { type: "date", attrs: ` min="${today()}" max="${plusYears(2)}"`, scroll: ".sec-when" }), { req: true, for: "i-date", id: "date" })}
        ${fld("예식 시간", inp("time", { type: "time", attrs: ' step="600"', scroll: ".sec-when" }), { req: true, for: "i-time", id: "time" })}
      </div>
      <p class="when-line" id="whenLine">${esc(whenKo(d))}</p>`;
  },
  hall(){
    return `
      ${fld("예식장 이름", inp("hall", { max: 40, ph: "예: 더채플앳청담", scroll: ".sec-where" }), { req: true, for: "i-hall", id: "hall", hint: "지도 앱에서 이 이름으로 찾아요. 간판 이름 그대로 적어 주세요." })}
      ${fld("홀 · 층", inp("room", { max: 40, ph: "예: 3층 커티지홀", scroll: ".sec-where" }), { opt: true, for: "i-room" })}
      ${fld("주소", inp("addr", { max: 80, ph: "예: 서울 강남구 선릉로 757", scroll: ".sec-where" }), { opt: true, for: "i-addr", hint: "하객이 주소를 복사해서 내비에 붙여 넣을 수 있어요." })}
      ${fld("예식장 전화", inp("tel", { type: "tel", max: 20, ph: "예: 02-000-0000", scroll: ".sec-where" }), { opt: true, for: "i-tel" })}
      ${fld("오시는 방법 · 주차", area("way", { rows: 4, max: 500, ph: "예:\n지하철 7호선 강남구청역 3번 출구에서 걸어서 5분\n주차: 건물 지하 주차장 2시간 무료", scroll: ".sec-where" }), { opt: true, for: "i-way" })}`;
  },
  design(){
    const d = S.data, th = T[d.theme], isPaper = d.theme === "paper";
    const cover = photoUrl(d.cover);
    return `
      <div class="cover-pick${isPaper ? " is-paper" : ""}" id="f-cover">
        <button type="button" class="cover-tile${cover ? " has" : ""}" id="coverBtn">
          ${cover ? `<img src="${esc(cover)}" alt="고른 대표 사진">` : `<span class="plus" aria-hidden="true">+</span>`}
          <span class="cover-txt"><b>${cover ? "대표 사진 바꾸기" : "대표 사진 넣기"}</b><small>${isPaper ? "종이 디자인은 사진 없이도 돼요" : "청첩장 첫 화면과 카톡 미리보기에 나와요"}</small></span>
        </button>
        <input type="file" id="coverFile" accept="image/*" class="vh" tabindex="-1" aria-hidden="true">
        <p class="err" aria-live="polite"></p>
        <p class="trust">사진은 이 폰에서 크기를 줄이고 촬영 위치 같은 정보를 지운 뒤 올라가요.</p>
      </div>
      <h3 class="sub-h">디자인</h3>
      <div class="themes" id="themes" role="radiogroup" aria-label="디자인 고르기">
        ${Object.entries(T).map(([k, t]) => `<button type="button" role="radio" aria-checked="${d.theme === k}" class="theme${d.theme === k ? " on" : ""}" data-theme="${k}">
          <span class="th-swatch">${["a", "b", "c"].map(p => `<i class="sw sw-${k}-${p}"></i>`).join("")}</span>
          <b>${esc(t.name)}</b><small>${esc(t.desc)}</small></button>`).join("")}
      </div>
      <h3 class="sub-h">색</h3>
      <div class="chips" role="radiogroup" aria-label="색 고르기">${Object.entries(th.palettes).map(([k, n]) => `<button type="button" role="radio" aria-checked="${d.palette === k}" class="chip${d.palette === k ? " on" : ""}" data-pal="${k}"><i class="sw sw-${d.theme}-${k}"></i>${esc(n)}</button>`).join("")}</div>
      <h3 class="sub-h">표지 문구</h3>
      <div class="chips" role="radiogroup" aria-label="표지 문구">${th.words.map((w, i) => { const on = (d.coverText || th.words[0]) === w; return `<button type="button" role="radio" aria-checked="${on}" class="chip${on ? " on" : ""}" data-word="${esc(w)}">${esc(w)}</button>`; }).join("")}</div>
      ${fld("직접 쓰기", inp("coverText", { max: 40, ph: "비워 두면 위에서 고른 문구가 들어가요", scroll: ".cv" }), { opt: true, for: "i-coverText" })}
      <button type="button" class="btn ghost wide-btn" id="bigPv">고른 디자인 크게 보기</button>`;
  },
  greet(){
    const p = S.data.parents;
    const nameRow = (k, lateK, label) => `<div class="pfld">
      <label for="i-parents-${k}">${esc(label)}</label>
      ${inp("parents." + k, { max: 12, scroll: ".sec-greet" })}
      <label class="late"><input type="checkbox" data-k="parents.${lateK}" data-scroll=".sec-greet"${val("parents." + lateK) ? " checked" : ""}><span>고인</span></label>
    </div>`;
    return `
      <div class="chips wrap-chips" role="group" aria-label="인사말 고르기">${GREETS.map((g, i) => `<button type="button" class="chip${S.data.greet === g.body ? " on" : ""}" data-greet="${i}">${esc(g.name)}</button>`).join("")}</div>
      ${fld("제목", inp("greetTitle", { max: 40, scroll: ".sec-greet" }), { for: "i-greetTitle" })}
      ${fld("인사말", area("greet", { rows: 8, max: 700, scroll: ".sec-greet" }), { for: "i-greet" })}
      <label class="switch"><input type="checkbox" data-k="parents.show" data-redraw="1" data-scroll=".sec-greet"${p.show ? " checked" : ""}><span class="sw-ui" aria-hidden="true"></span><span>부모님 성함 넣기</span></label>
      ${p.show ? `<div class="parents-f">
        <p class="pgrp">신랑 쪽</p>
        ${nameRow("gf", "gfLate", "아버지")}${nameRow("gm", "gmLate", "어머니")}
        <div class="pfld rel"><label for="i-parents-gRel">신랑은</label>${sel("parents.gRel", REL_G, { scroll: ".sec-greet" })}</div>
        <p class="pgrp">신부 쪽</p>
        ${nameRow("bf", "bfLate", "아버지")}${nameRow("bm", "bmLate", "어머니")}
        <div class="pfld rel"><label for="i-parents-bRel">신부는</label>${sel("parents.bRel", REL_B, { scroll: ".sec-greet" })}</div>
        <p class="hint-s">'고인'을 켜면 성함 앞에 故가 붙어요. 비워 둔 칸은 빼고 보여요.<br>부모님 성함은 넣기 전에 먼저 여쭤 봐 주세요.</p>
      </div>` : ""}`;
  },
  gallery(){
    const ph = S.data.photos;
    return `
      <div class="gal" id="gal">
        ${ph.map((pid, i) => `<div class="gal-it"><img src="${esc(photoUrl(pid))}" alt="사진 ${i + 1}"><span class="no">${i + 1}</span>
          <div class="gal-act">${i > 0 ? `<button type="button" class="ic" data-up="${i}" aria-label="${i + 1}번 사진 앞으로">←</button>` : ""}<button type="button" class="ic" data-del="${i}" aria-label="${i + 1}번 사진 빼기">×</button></div></div>`).join("")}
        ${ph.length < MAX_GALLERY ? `<button type="button" class="gal-add" id="galAdd"><span aria-hidden="true">+</span><small>사진 넣기</small></button>` : ""}
      </div>
      <input type="file" id="galFile" accept="image/*" multiple class="vh" tabindex="-1" aria-hidden="true">
      <p class="gal-count">${ph.length} / ${MAX_GALLERY}장 · 넣은 순서대로 보여요. ← 를 누르면 앞으로 가요.</p>
      <p class="err" id="galErr" aria-live="polite"></p>
      <p class="trust">비우면 청첩장에 사진첩이 안 보여요.</p>
      <h3 class="sub-h">배경음악 <em class="opt">선택</em></h3>
      <p class="hint-s">누르면 골라지고 바로 들려요. 청첩장에서는 하객이 오른쪽 아래 '음악' 버튼을 눌러야 소리가 나요.</p>
      <div class="music" id="music" role="radiogroup" aria-label="배경음악 고르기">
        ${[["", { name: "음악 없이", desc: "조용한 청첩장" }], ...Object.entries(INVITE.MUSIC)].map(([k, m]) => `<button type="button" role="radio" class="mu" data-music="${k}" aria-checked="false"><i class="mu-dot" aria-hidden="true"></i><span class="mu-t"><b>${esc(m.name)}</b><small>${esc(m.desc)}</small></span>${k ? `<span class="mu-st">듣기</span>` : ""}</button>`).join("")}
        ${S.data.musicFile ? `<button type="button" role="radio" class="mu" data-music="file" aria-checked="false"><i class="mu-dot" aria-hidden="true"></i><span class="mu-t"><b>${esc(S.data.musicName || "내 음악")}</b><small>직접 넣은 음악</small></span><span class="mu-st">듣기</span></button>` : ""}
      </div>
      <div class="mu-own">
        <button type="button" class="btn ghost" id="songAdd">${S.data.musicFile ? "다른 파일로 바꾸기" : "내 음악 파일 넣기"}</button>
        ${S.data.musicFile ? `<button type="button" class="text-btn" id="songDel">내 음악 빼기</button>` : ""}
        <input type="file" id="songFile" accept=".mp3,.m4a" class="vh" tabindex="-1" aria-hidden="true">
        <p class="err" id="songErr" aria-live="polite"></p>
        <p class="hint-s">폰에 저장된 mp3 · m4a 파일, 12MB까지 돼요. 멜론 · 유튜브에서 듣는 곡은 파일이 아니라서 안 돼요.<br>가요나 팝은 저작권자의 허락이 필요할 수 있어요. 써도 되는 음악인지 확인하고 넣어 주세요.</p>
        ${igAndroid() ? `<p class="hint-s mu-ig"><b>사진첩만 열리나요?</b> 인스타그램 안에서 열어서 그래요. 청첩장을 먼저 만든 뒤, '고치기 링크'를 크롬에서 열면 음악 파일을 넣을 수 있어요.</p>` : ""}
      </div>`;
  },
  extra(){
    const a = S.data.accounts;
    const rows = (side, roles) => {
      const list = a[side];
      return `<div class="acc-f"><p class="pgrp">${side === "groom" ? "신랑 쪽" : "신부 쪽"}</p>
        ${list.map((x, i) => `<div class="acc-row">
          <select data-acc="${side}.${i}.role" aria-label="누구 계좌">${roles.map(r => `<option${x.role === r ? " selected" : ""}>${esc(r)}</option>`).join("")}</select>
          <input data-acc="${side}.${i}.name" value="${esc(x.name)}" maxlength="12" placeholder="예금주" aria-label="예금주">
          <input data-acc="${side}.${i}.bank" value="${esc(x.bank)}" maxlength="16" placeholder="은행" aria-label="은행">
          <input data-acc="${side}.${i}.num" value="${esc(x.num)}" maxlength="30" placeholder="계좌번호" inputmode="numeric" aria-label="계좌번호">
          <button type="button" class="ic del" data-accdel="${side}.${i}" aria-label="이 계좌 빼기">×</button>
        </div>`).join("")}
        ${list.length < 3 ? `<button type="button" class="add-line" data-accadd="${side}">+ ${side === "groom" ? "신랑" : "신부"} 쪽 계좌 넣기</button>` : ""}
      </div>`;
    };
    return `
      <label class="switch"><input type="checkbox" data-k="accounts.show" data-redraw="1" data-scroll=".sec-account"${a.show ? " checked" : ""}><span class="sw-ui" aria-hidden="true"></span><span>마음 전하실 곳(계좌) 넣기</span></label>
      ${a.show ? `${rows("groom", ROLE_G)}${rows("bride", ROLE_B)}<p class="hint-s">하객 화면에서는 접혀 있다가, 누르면 펼쳐져요. 복사 버튼이 붙어요.<br>부모님 계좌는 넣기 전에 먼저 여쭤 봐 주세요.</p>` : ""}
      <h3 class="sub-h">안내 <em class="opt">선택</em></h3>
      ${fld("안내 제목", inp("notice.title", { max: 30, ph: "예: 식사 안내", scroll: ".sec-notice" }), { for: "i-notice-title" })}
      ${fld("안내 내용", area("notice.body", { rows: 4, max: 400, ph: "예: 예식 후 2층 연회장에서 식사가 준비되어 있어요.", scroll: ".sec-notice" }), { for: "i-notice-body" })}`;
  },
  review(){
    const d = S.data, edit = S.mode === "edit";
    const rowsum = (label, text, step, miss) => `<li${miss ? ' class="miss"' : ""}><span class="k">${esc(label)}</span><span class="v">${esc(text || "비어 있어요")}</span><button type="button" class="text-btn" data-goto="${step}">고치기</button></li>`;
    const nAcc = d.accounts.show ? d.accounts.groom.length + d.accounts.bride.length : 0;
    return `
      <ul class="sum">
        ${rowsum("이름", [d.groom, d.bride].filter(Boolean).join(" ♥ "), 0, !d.groom || !d.bride)}
        ${rowsum("일시", whenKo(d), 0, !d.date || !d.time)}
        ${rowsum("예식장", [d.hall, d.room].filter(Boolean).join(" "), 1, !d.hall)}
        ${rowsum("디자인", `${T[d.theme].name} · ${T[d.theme].palettes[d.palette]}${d.cover ? " · 대표 사진 있음" : ""}`, 2, d.theme !== "paper" && !d.cover)}
        ${rowsum("인사말", d.greetTitle, 3)}
        ${rowsum("사진첩", d.photos.length ? `${d.photos.length}장` : "없음", 4)}
        ${rowsum("배경음악", songName(d), 4)}
        ${rowsum("계좌 · 안내", [nAcc ? `계좌 ${nAcc}개` : "", d.notice.body ? "안내 있음" : ""].filter(Boolean).join(" · ") || "없음", 5)}
      </ul>
      <button type="button" class="btn ghost wide-btn" id="fullPv">청첩장 전체 미리 보기</button>
      <div class="promise">
        <p><b>보는 사람</b> 청첩장 주소를 받은 사람만 볼 수 있어요. 검색에는 나오지 않아요.</p>
        <p><b>지우는 날</b> 예식일 ${KEEP_DAYS}일 뒤에 사진과 글이 모두 자동으로 지워져요.</p>
        <p><b>고치기</b> 만든 뒤에도 '고치기 링크'로 언제든 고칠 수 있어요.</p>
        <p class="pp"><a href="privacy.html" target="_blank" rel="noopener">개인정보 처리방침</a></p>
      </div>
      ${edit ? "" : `<label class="agree" id="f-agree"><input type="checkbox" id="agree"><span><b>개인정보 처리방침에 동의해요.</b> 글과 사진, 음악은 미국 Cloudflare 서버에 보관되고, 예식일 ${KEEP_DAYS}일 뒤 지워져요.</span></label>`}
      <p class="err big-err" id="pubErr" role="alert"></p>
      <button type="button" class="btn main big" id="publish">${edit ? "고친 내용 저장하기" : "청첩장 만들기"}</button>
      ${edit ? `<div class="edit-links">
        <button type="button" class="btn ghost" id="openView">내 청첩장 열어 보기</button>
        <button type="button" class="btn ghost" id="copyView">청첩장 주소 복사</button>
        <button type="button" class="text-btn danger" id="delInv">청첩장 지우기</button>
      </div>` : ""}`;
  },
};

// 단계별 버튼 연결
const AFTER = {
  names(){
    $$("[data-first]").forEach(b => b.onclick = () => { S.data.first = b.dataset.first; saveDraft(); refresh(".cv"); $$("[data-first]").forEach(x => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-checked", on); }); });
    ["#i-date", "#i-time"].forEach(s => $(s).addEventListener("change", () => { $("#whenLine").textContent = whenKo(S.data); }));
  },
  design(){
    const file = $("#coverFile");
    $("#coverBtn").onclick = () => file.click();
    file.onchange = async () => {
      const f = file.files[0]; file.value = ""; if(!f) return;
      const box = $("#f-cover"), err = box.querySelector(".err");
      err.textContent = "사진을 준비하는 중…"; err.classList.add("busy");
      try {
        const pid = await addPhoto(f);
        const old = S.data.cover, oldOg = S.data.og;
        S.data.cover = pid;
        try { S.data.og = await makeOg(PH[pid].blob); } catch { S.data.og = ""; }
        if(old && old[0] === "L" && !S.data.photos.includes(old)) idb.del(old);
        if(oldOg && oldOg[0] === "L") idb.del(oldOg);
        saveDraft(); drawStep(); refresh(".cv");
      } catch { err.classList.remove("busy"); err.textContent = "이 사진은 열 수 없어요. 다른 사진을 골라 주세요. (아이폰 HEIC 사진은 '사진' 앱에서 고르면 돼요)"; }
    };
    // 넓은 화면은 옆 미리 보기가 바로 바뀌어요. 폰은 옆이 없으니, 누르면 내 사진에 입힌 모습을 크게 열어 보여 줘요.
    const show = () => { drawStep(); if(matchMedia("(min-width: 960px)").matches) refresh(".cv"); else openPreview(true); };
    $$("[data-theme]").forEach(b => b.onclick = () => { setTheme(b.dataset.theme); show(); });
    $$("[data-pal]").forEach(b => b.onclick = () => { S.data.palette = b.dataset.pal; saveDraft(); show(); });
    $$("[data-word]").forEach(b => b.onclick = () => { S.data.coverText = b.dataset.word === T[S.data.theme].words[0] ? "" : b.dataset.word; saveDraft(); show(); });
    $("#bigPv").onclick = () => openPreview(true);
  },
  greet(){
    $$("[data-greet]").forEach(b => b.onclick = () => {
      const g = GREETS[+b.dataset.greet];
      const typed = S.data.greet && !GREETS.some(x => x.body === S.data.greet);
      if(typed && !b.dataset.sure){ b.dataset.sure = "1"; flash("직접 쓴 인사말이 바뀌어요. 한 번 더 누르면 바꿔요"); return; }
      S.data.greet = g.body; S.data.greetTitle = g.title; saveDraft(); drawStep(); refresh(".sec-greet");
    });
  },
  gallery(){
    $$("[data-music]").forEach(b => b.onclick = () => pickMusic(b.dataset.music));
    drawTry();
    const sf = $("#songFile"), sd = $("#songDel");
    $("#songAdd").onclick = () => { stopTry(); sf.click(); };
    if(sd) sd.onclick = () => { stopTry(); dropSong(); saveDraft(); drawStep(); refresh(); };
    sf.onchange = async () => {
      const f = sf.files[0]; sf.value = ""; if(!f) return;
      const er = $("#songErr"), data = S.data;
      er.textContent = "음악을 준비하는 중…"; er.classList.add("busy"); $("#songAdd").disabled = true;
      try {
        const id = await addSong(f);
        if(S.data !== data) return;
        dropSong();
        Object.assign(S.data, { music: "file", musicFile: id, musicName: f.name.replace(/\.[^.]+$/, "").normalize("NFC").slice(0, 60) });
        saveDraft(); refresh();
        if(STEPS[S.step].key !== "gallery" || S.done) return;
        drawStep(); flash("음악을 넣었어요. '듣기'로 확인해 보세요");
        const row = $('[data-music="file"]'); if(row) row.scrollIntoView({ block: "center" });
      } catch(e){
        er.classList.remove("busy"); er.textContent = e && e.say ? e.message : "이 파일은 열 수 없어요. 다른 파일을 골라 주세요."; $("#songAdd").disabled = false;
      }
    };
    const file = $("#galFile"), err = $("#galErr");
    const add = $("#galAdd"); if(add) add.onclick = () => file.click();
    file.onchange = async () => {
      const files = [...file.files]; file.value = "";
      const room = MAX_GALLERY - S.data.photos.length;
      let bad = 0, n = 0;
      for(const f of files.slice(0, room)){
        err.textContent = `사진 준비하는 중… ${++n} / ${Math.min(files.length, room)}`; err.classList.add("busy");
        try { S.data.photos.push(await addPhoto(f)); } catch { bad++; }
      }
      saveDraft(); drawStep(); refresh(".sec-gallery");
      const msgs = [];
      if(files.length > room) msgs.push(`${MAX_GALLERY}장까지만 넣었어요.`);
      if(bad) msgs.push(`${bad}장은 열 수 없어서 뺐어요.`);
      $("#galErr").textContent = msgs.join(" ");
    };
    $$("[data-del]").forEach(b => b.onclick = () => {
      const i = +b.dataset.del, pid = S.data.photos[i];
      S.data.photos.splice(i, 1);
      if(pid[0] === "L" && pid !== S.data.cover) idb.del(pid);
      saveDraft(); drawStep(); refresh(".sec-gallery");
    });
    $$("[data-up]").forEach(b => b.onclick = () => {
      const i = +b.dataset.up, a = S.data.photos;
      [a[i - 1], a[i]] = [a[i], a[i - 1]];
      saveDraft(); drawStep(); refresh(".sec-gallery");
    });
  },
  extra(){
    $$("[data-acc]").forEach(el => el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => {
      const [side, i, f] = el.dataset.acc.split(".");
      S.data.accounts[side][+i][f] = el.value; saveDraft(); refresh(".sec-account");
    }));
    $$("[data-accadd]").forEach(b => b.onclick = () => {
      const side = b.dataset.accadd, list = S.data.accounts[side];
      const roles = side === "groom" ? ROLE_G : ROLE_B;
      const nextRole = roles.find(r => !list.some(x => x.role === r)) || roles[0];
      list.push({ role: nextRole, name: list.length === 0 ? (side === "groom" ? S.data.groom : S.data.bride) : "", bank: "", num: "" });
      saveDraft(); drawStep(); refresh(".sec-account");
      const rowsEls = $$(`[data-acc^="${side}.${list.length - 1}.num"]`); if(rowsEls[0]) rowsEls[0].focus();
    });
    $$("[data-accdel]").forEach(b => b.onclick = () => {
      const [side, i] = b.dataset.accdel.split(".");
      S.data.accounts[side].splice(+i, 1); saveDraft(); drawStep(); refresh(".sec-account");
    });
  },
  review(){
    $$("[data-goto]").forEach(b => b.onclick = () => go(+b.dataset.goto));
    $("#fullPv").onclick = () => openPreview(false);
    $("#publish").onclick = publish;
    if(S.mode === "edit"){
      $("#openView").onclick = () => window.open(viewLink(), "_blank", "noopener");
      $("#copyView").onclick = () => copy(viewLink(), "청첩장 주소를 복사했어요");
      const del = $("#delInv");
      del.onclick = async () => {
        if(!del.dataset.sure){ del.dataset.sure = "1"; del.textContent = "정말 지울까요? 한 번 더 누르면 사진과 글이 모두 지워져요"; return; }
        del.disabled = true; del.textContent = "지우는 중…";
        try {
          await api(`/api/invites/${S.id}`, { method: "DELETE", key: S.key });
          localStorage.removeItem(DRAFT); localStorage.removeItem(MINE); await idb.clear();
          Object.assign(S, { mode: "new", code: "", id: "", key: "", step: 0, data: blankData() });
          flash("청첩장을 지웠어요"); history.replaceState(null, "", pageBase()); home();
        } catch(err){ del.disabled = false; del.textContent = "청첩장 지우기"; delete del.dataset.sure; $("#pubErr").textContent = err.message; }
      };
    }
  },
};

// 다음으로 넘어가기 전에 꼭 필요한 칸 확인
function checkStep(key){
  const d = S.data, miss = [];
  if(key === "names"){
    if(!d.groom.trim()) miss.push(["groom", "신랑 이름을 넣어 주세요."]);
    if(!d.bride.trim()) miss.push(["bride", "신부 이름을 넣어 주세요."]);
    if(!d.date) miss.push(["date", "예식 날짜를 골라 주세요."]);
    else if(d.date < today()) miss.push(["date", "지난 날짜예요. 예식 날짜를 다시 골라 주세요."]);
    if(!d.time) miss.push(["time", "예식 시간을 골라 주세요."]);
  }
  if(key === "hall" && !d.hall.trim()) miss.push(["hall", "예식장 이름을 넣어 주세요."]);
  if(key === "design" && d.theme !== "paper" && !d.cover) miss.push(["cover", "대표 사진을 넣어 주세요. (사진 없이 하려면 '종이' 디자인을 고르세요)"]);
  $$(".fld.bad, .cover-pick.bad").forEach(f => { f.classList.remove("bad"); const e = f.querySelector(".err"); if(e) e.textContent = ""; });
  miss.forEach(([id, m]) => { const f = $("#f-" + id); if(f){ f.classList.add("bad"); f.querySelector(".err").textContent = m; } });
  if(miss.length){
    const f = $("#f-" + miss[0][0]);
    if(f){ f.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" }); const i = f.querySelector("input, button"); if(i) setTimeout(() => i.focus({ preventScroll: true }), 250); }
    return false;
  }
  return true;
}

// ===== 만들기 · 저장 =====
let busy = false;
async function publish(){
  if(busy) return;
  for(const [k, step] of [["names", 0], ["hall", 1], ["design", 2]]){
    if(!validFor(k)){ go(step); setTimeout(() => checkStep(k), 50); return; }
  }
  const agree = $("#agree");
  if(agree && !agree.checked){
    $("#pubErr").textContent = "개인정보 처리방침 동의에 체크해 주세요.";
    $("#f-agree").classList.add("bad"); $("#f-agree").scrollIntoView({ block: "center" });
    agree.addEventListener("change", () => { $("#f-agree").classList.remove("bad"); $("#pubErr").textContent = ""; }, { once: true });
    return;
  }
  busy = true;
  const btn = $("#publish"), err = $("#pubErr");
  err.textContent = "";
  const label = btn.textContent;
  const say = t => { btn.textContent = t; };
  btn.disabled = true;
  try {
    if(!S.id){
      say("청첩장 자리를 만드는 중…");
      const r = await api("/api/invites", { method: "POST", json: { code: S.code, data: Object.assign({}, S.data, { cover: "", og: "", photos: [] }) } });
      S.id = r.id; S.key = r.key; S.mode = "edit"; saveDraft();
      setMine({ id: S.id, key: S.key, title: [S.data.groom, S.data.bride].join(" ♥ ") });
    }
    const used = [S.data.cover, S.data.og, ...S.data.photos].filter((p, i, a) => p && a.indexOf(p) === i);
    const locals = used.filter(p => PH[p] && PH[p].blob);
    let n = 0;
    for(const lp of locals){
      say(`사진 올리는 중… ${++n} / ${locals.length}`);
      const r = await api(`/api/invites/${S.id}/photos`, { method: "POST", type: "image/jpeg", body: PH[lp].blob, key: S.key });
      PH[r.pid] = { url: remoteUrl(r.pid), remote: true };
      if(S.data.cover === lp) S.data.cover = r.pid;
      if(S.data.og === lp) S.data.og = r.pid;
      S.data.photos = S.data.photos.map(p => p === lp ? r.pid : p);
      URL.revokeObjectURL(PH[lp].url); delete PH[lp]; idb.del(lp);
      saveDraft();
    }
    // 직접 넣은 음악: 고른 때만 올려요 (기본 곡으로 바꿨으면 빼요)
    if(S.data.music !== "file" && S.data.musicFile) dropSong();
    const lf = S.data.musicFile;
    if(lf && MU[lf] && MU[lf].blob){
      say("음악 올리는 중…");
      const r = await api(`/api/invites/${S.id}/music`, { method: "POST", type: MU[lf].blob.type, body: MU[lf].blob, key: S.key });
      MU[r.file] = { url: songRemote(r.file), remote: true };
      S.data.musicFile = r.file;
      URL.revokeObjectURL(MU[lf].url); delete MU[lf]; idb.del(lf);
      saveDraft();
    }
    say("마무리하는 중…");
    await api(`/api/invites/${S.id}`, { method: "PUT", key: S.key, json: { data: S.data } });
    setMine({ id: S.id, key: S.key, title: [S.data.groom, S.data.bride].join(" ♥ ") });
    const first = !!S.code;
    S.code = "";
    // 저장이 끝나면 이 폰의 임시 저장(계좌 등)은 지워요. 다시 고칠 때는 서버에서 불러와요.
    try { localStorage.removeItem(DRAFT); } catch {}
    busy = false;
    done(first);
  } catch(e){
    busy = false;
    btn.disabled = false; btn.textContent = label;
    err.textContent = (e.code === "bad_key" ? "고치기 링크가 맞지 않아요. 받은 고치기 링크로 다시 들어와 주세요." : e.message) + (S.id ? " 다시 누르면 이어서 저장해요." : "");
  }
}
function validFor(key){
  const d = S.data;
  if(key === "names") return d.groom.trim() && d.bride.trim() && d.date && d.time && d.date >= today();
  if(key === "hall") return !!d.hall.trim();
  if(key === "design") return d.theme === "paper" || !!d.cover;
  return true;
}

// ===== 완성 =====
function done(first){
  closePreview(true);
  S.done = true;
  document.body.classList.remove("in-steps");
  app.className = "wrap done";
  const d = S.data;
  const inquiry = `예식 일시: ${whenKo(d)}\n예식장: ${[d.hall, d.room].filter(Boolean).join(" ")}\n사회 일정이 되는지 궁금해요.`;
  const names = d.first === "bride" ? [d.bride, d.groom] : [d.groom, d.bride];
  // 처음 만들었을 때: 다시 못 찾는 고치기 링크를 먼저 저장 → 그다음 하객에게 보내기 (읽는 순서 = 할 순서)
  const viewBox = `<div class="link-box">
      <p class="lb-k">${first ? '<span class="lb-n">2</span>하객에게 보내기' : "청첩장 주소"}</p>
      <p class="lb-v" id="viewUrl">${esc(viewLink())}</p>
      <p class="lb-d">카톡으로 보내면 대표 사진과 두 분 이름이 미리보기로 보여요.</p>
      <div class="btn2">
        <button class="btn main" id="shareView">카톡으로 보내기</button>
        <button class="btn ghost" id="copyView">주소 복사</button>
      </div>
      <a class="text-btn" href="${esc(viewLink())}" target="_blank" rel="noopener">내 청첩장 열어 보기</a>
    </div>`;
  const editBox = `<div class="link-box${first ? " warn" : ""}">
      <p class="lb-k">${first ? '<span class="lb-n">1</span>고치기 링크 저장 <em>꼭</em>' : "고치기 링크"}</p>
      <p class="lb-d">${first ? "나중에 고치거나 지울 때 이 링크가 있어야 해요. 카톡 '나와의 채팅'에 보내 두세요." : "다음에 또 고칠 때도 이 링크로 들어오세요."} 다른 사람에게는 보내지 마세요.</p>
      <div class="btn2">
        <button class="btn ${first ? "main" : "ghost"}" id="shareEdit">나에게 보내기</button>
        <button class="btn ghost" id="copyEdit">링크 복사</button>
      </div>
    </div>`;
  app.innerHTML = `
    <div class="top"><span>모바일 청첩장</span><span class="count">완성</span></div>
    <h2 class="st">${first ? "청첩장이 완성됐어요" : "고친 내용을 저장했어요"}</h2>
    <p class="st-lead">${first ? "두 가지만 하면 끝나요. 고치기 링크를 먼저 저장하고, 청첩장 주소를 하객에게 보내 주세요." : "같은 주소에서 바로 바뀌어요. 이미 보낸 카톡 미리보기 그림은 바뀌는 데 시간이 걸릴 수 있어요."}</p>
    ${first ? editBox + viewBox : viewBox + editBox}
    <button class="btn ghost" id="again">계속 고치기</button>
    <section class="mc">
      <p class="mc-k">결혼식 사회자 이상운</p>
      <h3>사회자는 정하셨나요?</h3>
      <p>준비는 무료 사이트로, 당일은 사회자와 함께 완성하세요. 예식 일시와 예식장은 방금 적어 주신 그대로 복사돼요. 붙여 넣기만 하면 그날 제 일정을 확인해 드릴게요.</p>
      <pre class="mc-msg">${esc(inquiry)}</pre>
      <a class="btn insta" id="ask" href="${esc(INQUIRY)}" target="_blank" rel="noopener">복사하고 카톡으로 물어보기</a>
      <p class="mc-s">이미 정하셨다면 지나치셔도 돼요. 행복한 결혼식 되세요.</p>
    </section>
    ${sign()}
    ${foot()}`;
  const share = async (url, title, text) => {
    if(navigator.share){ try { await navigator.share({ title, text, url }); return; } catch(e){ if(e && e.name === "AbortError") return; } }
    copy(url, "복사했어요. 카톡에 붙여 넣어 보내 주세요");
  };
  $("#shareView").onclick = () => share(viewLink(), `${names[0]} ♥ ${names[1]} 결혼합니다`);
  $("#copyView").onclick = () => copy(viewLink(), "청첩장 주소를 복사했어요");
  $("#shareEdit").onclick = () => share(editLink(), "내 청첩장 고치기 링크", "모바일 청첩장 고치기 링크 (다른 사람에게 보내지 마세요)");
  $("#copyEdit").onclick = () => copy(editLink(), "고치기 링크를 복사했어요");
  $("#again").onclick = () => { S.done = false; go(STEPS.length - 1); };
  // 링크로 열어야 인앱 브라우저가 막지 않아요 (복사는 누르는 순간 시작)
  $("#ask").onclick = () => { copy(inquiry, "복사했어요. 카톡 창에 붙여 넣어 주세요"); };
  history.pushState({ done: 1 }, "", location.pathname + location.search);   // 뒤로 = 확인 단계
  window.scrollTo(0, 0);
}

// ===== 곧 공개 =====
function soon(){
  document.body.classList.add("is-cover");
  app.className = "wrap cover";
  app.innerHTML = `${brandLogo()}<p class="for">곧 공개돼요</p><h1>모바일<br>청첩장</h1><div class="bar"></div><p class="lead">인스타에서 먼저 소식을 알려 드릴게요.</p><a class="soon-insta" href="${INSTA}" target="_blank" rel="noopener">인스타 @wed_voice.su</a>${foot()}`;
}

// ===== 시작 =====
(async function start(){
  const q = (location.search + location.hash).toLowerCase();
  let preview = q.includes("preview");
  try { if(preview) sessionStorage.setItem("std-preview", "1"); else preview = sessionStorage.getItem("std-preview") === "1"; } catch {}
  const m = /#edit=([A-Za-z0-9]{10})\.([A-Za-z0-9]{32})/.exec(location.hash);
  if(!OPEN && !preview && !m){ soon(); return; }
  if(m && API){
    history.replaceState(null, "", location.pathname + location.search);   // 열쇠가 주소창에 남지 않게
    openEdit(m[1], m[2]);
    return;
  }
  home();
})();
