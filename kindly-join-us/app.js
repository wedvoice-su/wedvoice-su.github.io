// 청첩장 · 식권 만들기 — 화면 흐름: 첫 화면 → ① 디자인 → ② 내용 → ③ 꾸미기 → ④ 식권 → ⑤ 인쇄 파일 받기
// 적은 내용은 이 휴대폰(localStorage)에, 사진은 IndexedDB에만 저장해요. 서버로 보내는 것 없음.

const OPEN = false;   // 공개하면 true (그 전엔 주소 뒤에 ?preview 를 붙여야 열려요)
const KEY = "kindly-join-us.v1";
const ANDROID = /Android/i.test(navigator.userAgent || "");
const DPI_PDF = 600, DPI_JPG = 600;   // 인쇄 파일 해상도: 600 (300이면 6pt 글자 가장자리가 번져요 — docs/청첩장-식권/인쇄파일-검증.md). 휴대폰 메모리가 모자라면 export.js가 알아서 낮춰요
const TICKET_SAFE = 3;

document.addEventListener("touchstart", () => {}, { passive: true });   // 아이폰에서 버튼 눌림 효과(:active)가 보이게
let D = null;          // 지금 만드는 청첩장 한 벌
let IMGS = {};         // { photo, map } 불러온 그림
let STEP = 0;

// ===== 저장 =====
function load(){
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if(s && s.tpl && s.pages){
      if(!s.mig1){ (s.pages.back || []).forEach(e => { if(e.grp === "wayImg") e.off = false; }); s.mig1 = true; }
      return s;
    }
  } catch(e){}
  return null;
}
let saveT = 0;
function save(){ clearTimeout(saveT); saveT = setTimeout(saveNow, 250); }
function saveNow(){ clearTimeout(saveT); saveT = 0; if(!D) return; try { localStorage.setItem(KEY, JSON.stringify(D)); } catch(e){} }
addEventListener("pagehide", saveNow);
document.addEventListener("visibilitychange", () => { if(document.hidden) saveNow(); });

// 사진 · 약도 그림 (IndexedDB)
const IDB = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    if(!window.indexedDB){ rej(new Error("no idb")); return; }
    const r = indexedDB.open("kindly-join-us", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("img");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = (mode, f) => open().then(db => new Promise((res, rej) => { const t = db.transaction("img", mode), st = t.objectStore("img"); const q = f(st); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }));
  return { get: k => tx("readonly", st => st.get(k)), put: (k, v) => tx("readwrite", st => st.put(v, k)), del: k => tx("readwrite", st => st.delete(k)) };
})();
function blobToImg(blob){
  return new Promise((res, rej) => { const u = URL.createObjectURL(blob), im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = u; });
}
async function loadImgs(){
  for(const k of ["photo", "map"]){
    try { const b = await IDB.get(k); if(b) IMGS[k] = await blobToImg(b); } catch(e){}
  }
}
// 큰 사진은 긴 변 3200px로 줄여서 저장 (인쇄에 충분하고 휴대폰 메모리를 아껴요)
async function takeImage(file, key){
  const im = await blobToImg(file);
  const iw = im.naturalWidth, ih = im.naturalHeight, MAX = 3200;
  let blob = file;
  if(Math.max(iw, ih) > MAX || !/jpe?g|png|webp/i.test(file.type || "")){
    const k = Math.min(1, MAX / Math.max(iw, ih)), c = document.createElement("canvas");
    c.width = Math.round(iw * k); c.height = Math.round(ih * k);
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    blob = await new Promise(r => c.toBlob(r, key === "map" ? "image/png" : "image/jpeg", .92));
    c.width = c.height = 1;
  }
  try { await IDB.put(key, blob); } catch(e){}
  IMGS[key] = await blobToImg(blob);
}

// ===== 글꼴 (쓰는 글꼴만 그때그때 불러와요) =====
const CSS_DONE = new Map();
function ensureCss(ids){
  const jobs = [];
  for(const id of new Set(ids)){
    if(!PAPER.FONTS[id]) continue;
    if(!CSS_DONE.has(id)){
      CSS_DONE.set(id, new Promise(res => {
        const l = document.createElement("link"); l.rel = "stylesheet"; l.href = PAPER.fontHref([id]);
        l.onload = l.onerror = () => res(); document.head.appendChild(l);
        setTimeout(res, 6000);
      }));
    }
    jobs.push(CSS_DONE.get(id));
  }
  return Promise.all(jobs);
}
function fontsReady(P, o){
  const ids = P.els.filter(e => e.type === "text" && !e.off).map(e => e.font);
  return ensureCss(ids).then(() => PAPER.loadFonts(DOC.fontPairs(P, o)));
}

// ===== 작은 도움 =====
function toast(text, undoFn){
  let el = $("#toast");
  if(!el){ el = document.createElement("div"); el.id = "toast"; el.className = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.innerHTML = `<span>${esc(text)}</span>${undoFn ? `<button type="button" id="toastUndo">${esc(T.undoIt)}</button>` : ""}`;
  if(undoFn) $("#toastUndo").onclick = () => { el.classList.remove("on"); undoFn(); };
  const tl = $(".tools"); el.style.bottom = tl && innerWidth < 900 ? (tl.offsetHeight + 12) + "px" : "";
  el.classList.add("on");
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), undoFn ? 5000 : 2600);
}
function busy(text){
  let el = $("#busy");
  if(text == null){ if(el) el.remove(); return; }
  if(!el){ el = document.createElement("div"); el.id = "busy"; el.className = "busy"; el.innerHTML = `<div><div class="spin"></div><span></span></div>`; document.body.appendChild(el); }
  el.querySelector("span").textContent = text;
}
function inApp(){
  const ua = navigator.userAgent || "";
  if(/Instagram/i.test(ua)) return "인스타그램";
  if(/KAKAOTALK/i.test(ua)) return "카카오톡";
  if(/NAVER\(inapp/i.test(ua)) return "네이버";
  if(/FBAN|FBAV/i.test(ua)) return "페이스북";
  if(/ Line\//i.test(ua)) return "라인";
  return "";
}
async function shareOrSave(files, doneText){
  const touch = matchMedia("(pointer:coarse)").matches;
  if(touch && navigator.canShare && navigator.canShare({ files })){
    try { await navigator.share({ files }); return true; }
    catch(e){ if(e && e.name === "AbortError") return false; }
  }
  for(const f of files){
    const url = URL.createObjectURL(f), a = document.createElement("a");
    a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 6000);
    await new Promise(r => setTimeout(r, 300));
  }
  if(doneText) toast(doneText);
  return true;
}
const fileSafe = s => String(s || "").replace(/[\\/:*?"<>|\s]+/g, "").slice(0, 20);

// ===== 화면 이동 (휴대폰 뒤로 가기 = 이전 화면) =====
if("scrollRestoration" in history) history.scrollRestoration = "manual";
function depth(){ return (history.state && history.state.d) || 0; }
function go(sc, arg, how){
  const cur = history.state || {}, rep = how === "replace" || (cur.pane && !cur.sheet);
  if(cur.pane) ED.pane = "";
  const st = { sc, arg: arg == null ? null : arg, d: how === "replace" ? depth() : depth() + 1,
    from: how === "replace" ? cur.from : { sc: cur.sc || "home", arg: cur.arg == null ? null : cur.arg } };
  rep ? history.replaceState(st, "") : history.pushState(st, "");
  show(sc, arg); scrollTo(0, 0);
}
function show(sc, arg){
  closeSheet(true);
  if(sc === "step" && D){ STEP = clamp(+arg || 0, 0, 4); D.step = STEP; save(); renderStep(); }
  else if(sc === "step"){ STEP = 0; renderStep(); }
  else home();
}
let afterPop = null;
addEventListener("popstate", e => {
  if(afterPop){ const f = afterPop; afterPop = null; closeSheet(true); f(); return; }
  if($("#sheet")){ closeSheet(true); return; }
  const st = e.state;
  if(ED.skipPop){ ED.skipPop = false; return; }
  // 꾸미기 도구 창이 열려 있으면 창만 닫아요
  if($("#stage") && st && st.sc === "step" && +st.arg === STEP && !st.pane){
    if(ED.pane){ ED.pane = ""; ED.photoMove = false; edRefresh(); }
    else if(depth() > 0) history.back();   // 창은 이미 닫혀 있으니 한 번 더 뒤로
    return;
  }
  if(st && st.sheet){ history.back(); return; }
  if(!st || !st.sc){ show("home"); return; }
  show(st.sc, st.arg);
});

// 아래에서 올라오는 창
let SHEET_CLOSE = null;
function openSheet(html, opts){
  opts = opts || {};
  const had = !!$("#sheet");
  closeSheet(true);
  if(!had) history.pushState(Object.assign({}, history.state, { sheet: true }), "");
  const bg = document.createElement("div"); bg.className = "sheet-bg"; bg.id = "sheetBg";
  bg.innerHTML = `<div class="sheet" id="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${opts.noClose ? "" : `<button class="x" data-a="closeSheet">${T.close}</button>`}${html}</div>`;
  document.body.appendChild(bg);
  // 연 직후의 클릭은 무시해요: 손가락을 떼면 따라오는 클릭이 새로 깔린 배경에 떨어져 창이 바로 닫히는 것을 막아요
  const t0 = Date.now();
  if(!opts.noClose) bg.addEventListener("click", e => { if(e.target === bg && Date.now() - t0 > 450) closeSheet(); });
  SHEET_CLOSE = opts.onClose || null;
  return $("#sheet");
}
function closeSheet(silent){
  const bg = $("#sheetBg"); if(!bg) return;
  bg.remove();
  const f = SHEET_CLOSE; SHEET_CLOSE = null;
  if(!silent && history.state && history.state.sheet){ afterPop = () => {}; history.back(); }
  if(f) f();
}
function closeThen(f){ if(history.state && history.state.sheet){ afterPop = f; const bg = $("#sheetBg"); if(bg) bg.remove(); const g = SHEET_CLOSE; SHEET_CLOSE = null; if(g) g(); history.back(); } else { closeSheet(true); f(); } }
document.addEventListener("keydown", e => { if(e.key === "Escape" && $("#sheet")) closeSheet(); });

// 인스타 · 카톡 안에서 열었을 때: 파일 저장이 안 될 수 있고 만든 것이 그 안에만 남아서, 사파리 · 크롬에서 열도록 권해요
function inAppSheet(then){
  const ia = inApp();
  if(!ia || inAppSheet.ok){ then(); return; }
  const app2 = ANDROID ? "크롬" : "사파리", kakao = ia === "카카오톡";
  const intent = `intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;package=com.android.chrome;end`;
  openSheet(`<h3>${esc(fm(T.iaTitle, { app: app2 }))}</h3>
    <p style="margin:0 0 14px;line-height:1.6">${esc(fm(T.iaBody, { from: ia, app: app2 }))}</p>
    <div class="btns">
      ${ANDROID ? `<a class="btn main" href="${esc(intent)}">${esc(T.iaOpenChrome)}</a>` : kakao ? `<a class="btn main" href="kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}">${esc(T.iaOpenSafari)}</a>` : ""}
      <button class="btn ${ANDROID || kakao ? "ghost" : "main"}" data-a="iaCopy">${esc(T.iaCopy)}</button>
    </div>
    ${!ANDROID && !kakao ? `<p class="note">${esc(T.iaHow)}</p>` : ""}
    <p class="msg" id="iaMsg" role="status"></p>
    <div style="text-align:center"><button class="text-btn" data-a="iaStay">${esc(T.iaStay)}</button></div>`, { noClose: true });
  inAppSheet.then = then;
}

// ===== 미리보기 그리기 =====
const SAMPLE_PHOTO = (() => {
  const c = document.createElement("canvas"); c.width = 900; c.height = 1200;
  const g = c.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 1200);
  gr.addColorStop(0, "#DCD6CC"); gr.addColorStop(.62, "#B9BDAF"); gr.addColorStop(1, "#8E9887"); g.fillStyle = gr; g.fillRect(0, 0, 900, 1200);
  g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.arc(640, 300, 140, 0, 7); g.fill();
  g.fillStyle = "#3C3A37"; g.beginPath(); g.arc(380, 520, 62, 0, 7); g.fill();
  g.beginPath(); g.moveTo(310, 600); g.quadraticCurveTo(380, 570, 450, 600); g.lineTo(470, 1200); g.lineTo(290, 1200); g.fill();
  g.fillStyle = "#F7F4EF"; g.beginPath(); g.arc(520, 540, 56, 0, 7); g.fill();
  g.beginPath(); g.moveTo(470, 610); g.quadraticCurveTo(520, 590, 570, 610); g.lineTo(700, 1200); g.lineTo(390, 1200); g.fill();
  return c;
})();
const hasNames = () => D && D.info && (D.info.groom || D.info.bride);
function previewDoc(tplId, palIdx){
  const Dx = { ...DOC.fromTemplate(tplId, palIdx), info: hasNames() ? { ...D.info } : { ...SAMPLE }, way: D ? D.way : "text", sideG: D && D.sideG, sideB: D && D.sideB };
  DOC.restack(Dx, "back");
  return Dx;
}
const previewImgs = () => ({ photo: IMGS.photo || SAMPLE_PHOTO, map: IMGS.map });
async function paintCanvas(cv, Dx, key, side, cssW, imgs, print){
  const P = DOC.page(Dx, key), o = DOC.drawOpts(Dx, key, side, imgs || IMGS);
  await fontsReady(P, o);
  const dpr = Math.min(2.5, devicePixelRatio || 1);
  cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssW * dpr * P.h / P.w);
  PAPER.drawPage(cv.getContext("2d"), P, { ...o, s: cv.width / P.w, print: !!print });
}

// ===== 첫 화면 =====
function home(){
  STEP = -1;
  document.body.classList.add("is-cover");
  app.className = "wrap cover";
  const saved = !!D;
  app.innerHTML = `
    <div class="top"><span>${esc(T.name)}</span><span>${T.steps.length}단계</span></div>
    ${brandLogo()}
    <p class="for">${esc(T.kicker)}</p>
    <h1>${br(T.title)}</h1>
    <div class="bar"></div>
    <p class="lead">${esc(T.lead)}</p>
    <div class="pick">
      ${saved ? `<button data-a="resume"><span>${esc(T.resume)}</span><span class="q">${esc(fm(T.resumeQ, { names: [D.info.groom, D.info.bride].filter(Boolean).join(" · ") || DOC.tplOf(D.tpl).name }))}</span></button>` : ""}
      <button data-a="start"><span>${esc(T.start)}</span><span class="q">${esc(T.startQ)}</span></button>
    </div>
    <div class="hero" aria-hidden="true"><canvas id="h1"></canvas><canvas id="h2"></canvas></div>
    <p class="cost-line">${esc(T.homeCost).replace(/약 5~6만 원/, "<b>약 5~6만 원</b>")}</p>
    <p class="note">${esc(T.note)}</p>
    ${matchMedia("(pointer:coarse)").matches ? `<p class="note" style="margin-top:8px">${esc(T.pcHint)}</p>` : ""}
    ${saved ? `<div style="margin-top:14px"><button class="text-btn" style="color:var(--cover-sub)" data-a="restart">${esc(T.restart)}</button></div>` : ""}
    ${foot()}`;
  const w = Math.min(180, (Math.min(innerWidth, 440) - 40) * .44);
  paintCanvas($("#h1"), previewDoc("photoArch", 0), "front", null, w, previewImgs());
  paintCanvas($("#h2"), previewDoc("season", 0), "front", null, w, previewImgs());
}

// ===== 단계 화면 =====
function topBar(){
  return `<div class="tb">
    <button class="bk" data-a="back" aria-label="이전">${T.back}</button>
    <nav class="steps" aria-label="단계">${T.steps.map((s, i) => `<button data-a="jump" data-v="${i}" class="${i === STEP ? "on" : i < STEP ? "done" : ""}" ${!D && i > 0 ? "disabled" : ""} ${i === STEP ? 'aria-current="step"' : ""}><span class="n">${i + 1}</span>${esc(s)}</button>`).join("")}</nav>
  </div>`;
}
function renderStep(){
  document.body.classList.remove("is-cover");
  app.className = "wrap ed";
  const f = [stepDesign, stepInfo, stepEdit, stepTicket, stepPrint][STEP];
  f();
  const on = $(".steps .on"); if(on && on.scrollIntoView) on.scrollIntoView({ inline: "center", block: "nearest" });
}
const cta = (main, ghost) => `<div class="cta"><div class="in">${ghost || ""}${main}</div></div>`;
const nextBtn = () => `<button class="btn main" data-a="next">${esc(fm(T.nextTo, { step: T.steps[STEP + 1] }))} ›</button>`;

// ① 디자인
let TAG = "전체";
function stepDesign(){
  const list = TPL.filter(t => TAG === "전체" || t.tag === TAG);
  app.innerHTML = topBar() + `<div class="pad">
    <h2 class="h2">${br(T.s1Title)}</h2><p class="hint">${esc(T.s1Hint)}</p>
    <div class="chips" role="tablist">${T.tags.map(t => `<button class="chip ${t === TAG ? "on" : ""}" data-a="tag" data-v="${esc(t)}" role="tab" aria-selected="${t === TAG}">${esc(t)}</button>`).join("")}</div>
    <div class="grid">${list.map(t => `<button class="tcard ${D && D.tpl === t.id ? "on" : ""}" data-a="tpl" data-v="${t.id}">
      <canvas data-tc="${t.id}"></canvas><span class="ck">${CHECK}</span>
      <span class="nm">${esc(t.name)}${t.photo ? ` <span class="badge">${T.photoBadge}</span>` : ""}</span>
      <span class="dots3">${t.pals.map(p => `<i style="background:${p.accent}"></i>`).join("")}<small>${esc(fm(T.palCount, { n: t.pals.length }))}</small></span>
      <span class="ds">${esc(t.desc)}</span></button>`).join("")}</div>
  </div>` + (D ? cta(nextBtn()) : "");
  paintGrid();
}
let gridJob = 0;
async function paintGrid(){
  const job = ++gridJob;
  for(const cv of $$("canvas[data-tc]")){
    if(job !== gridJob) return;
    const id = cv.dataset.tc, pi = D && D.tpl === id ? D.palIdx : 0;
    const Dx = previewDoc(id, pi < 0 ? 0 : pi);
    if(D && D.tpl === id){ Dx.pal = D.pal; Dx.fonts = D.fonts; Dx.pages = DOC.clone(D.pages); }
    await paintCanvas(cv, Dx, "front", null, cv.clientWidth || 160, previewImgs());
  }
}
// 디자인 크게 보기
const DS = { id: "", pal: 0, face: "front" };
function openDesign(id){
  DS.id = id; DS.pal = D && D.tpl === id && D.palIdx >= 0 ? D.palIdx : 0; DS.face = "front";
  const t = DOC.tplOf(id);
  openSheet(`<h3>${esc(t.name)}</h3><p class="note" style="margin:-6px 0 10px">${esc(t.desc)}${t.photo ? `<br><b>${esc(T.photoWhere)}</b>` : ""}</p>
    <div class="seg" id="dsFace">${[["front", T.sideFront], ["back", T.sideBack], ["ticket", T.sideTicket]].map(([k, l]) => `<button data-a="dsFace" data-v="${k}" class="${k === "front" ? "on" : ""}">${l}</button>`).join("")}</div>
    <div class="big"><canvas id="dsCv"></canvas></div>
    <p class="lbl" style="margin-top:0">${T.pickColor}</p>
    <div class="pals" id="dsPals">${t.pals.map((p, i) => `<button class="pal ${i === DS.pal ? "on" : ""}" data-a="dsPal" data-v="${i}"><span class="dots3"><i style="background:${p.bg}"></i><i style="background:${p.accent}"></i><i style="background:${p.ink}"></i></span>${esc(p.name)}</button>`).join("")}</div>
    <div class="stick"><button class="btn main" data-a="pickTpl">${esc(D && D.tpl === id ? fm(T.nextTo, { step: T.steps[1] }) : T.pickThis)}</button></div>`);
  paintDesign();
}
function paintDesign(){
  const cv = $("#dsCv"); if(!cv) return;
  const Dx = previewDoc(DS.id, DS.pal);
  if(D && D.tpl === DS.id && D.palIdx === DS.pal){ Dx.pal = D.pal; Dx.fonts = D.fonts; Dx.pages = DOC.clone(D.pages); Dx.manual = D.manual; }
  cv.className = DS.face === "ticket" ? "tk" : "";
  const w = DS.face === "ticket" ? Math.min(innerWidth * .84, 360) : Math.min(innerWidth * .72, 320, (innerHeight * .5) * 102 / 152);
  paintCanvas(cv, Dx, DS.face, "g", w, previewImgs());
}
function useTemplate(id, pal){
  const keep = D ? { info: D.info, way: D.way, sideG: D.sideG, sideB: D.sideB, shop: D.shop } : { info: { greet: T.greetSamples[0].t, parents: true }, way: "text" };
  D = { v: 1, ...DOC.fromTemplate(id, pal), ...keep, touched: false };
  DOC.restack(D, "back");
  HIST.list = []; HIST.i = -1;
  saveNow();
}

// ② 내용
function stepInfo(){
  const I = D.info, V = DOC.values(D);
  const f = (k, label, ph, type, extra) => `<label class="fld"><span>${esc(label)}</span><input data-f="${k}" type="${type || "text"}" value="${esc(I[k] || "")}" placeholder="${esc(ph || "")}" ${extra || ""}></label>`;
  const rels = (side, list) => `<div class="chips" style="padding-bottom:4px">${list.map(r => `<button class="chip ${(I[side + "Rel"] || (side === "g" ? "아들" : "딸")) === r ? "on" : ""}" data-a="rel" data-side="${side}" data-v="${r}">${r}</button>`).join("")}</div>`;
  const over = overflowMM();
  app.innerHTML = topBar() + `
    <div class="minibar"><button data-a="bigPreview" data-v="front"><canvas id="mF"></canvas><span>${T.sideFront} ⤢</span></button><button data-a="bigPreview" data-v="back"><canvas id="mB"></canvas><span>${T.sideBack} ⤢</span></button></div>
    <div class="pad">
      <h2 class="h2">${br(T.s2Title)}</h2><p class="hint">${esc(T.s2Hint)}</p>
      ${DOC.tplOf(D.tpl).photo ? `<div class="sec"><h4>${T.secPhoto}</h4><label class="filebtn">${ICON.photo}<span>${IMGS.photo ? T.photoChange : T.photoPick}</span><input type="file" accept="image/*" class="vh" data-file="photo"></label>${IMGS.photo ? `<img class="thumb" src="${IMGS.photo.src}" alt="">` : ""}<p class="note">${T.photoNote}</p></div>` : ""}
      <div class="sec"><h4>${T.secCouple}</h4>
        <div class="row2">${f("groom", T.groom, T.groomPh, "text", 'autocomplete="off" maxlength="12"')}${f("bride", T.bride, T.bridePh, "text", 'autocomplete="off" maxlength="12"')}</div>
        <p class="note warn" id="nmWarn" hidden>${T.needNames}</p>
        <details class="more" ${I.groomEn || I.brideEn ? "open" : ""}><summary>${T.enNames}</summary>
          <div class="row2">${f("groomEn", T.groomEn, T.groomEnPh, "text", 'autocapitalize="words" maxlength="16"')}${f("brideEn", T.brideEn, T.brideEnPh, "text", 'autocapitalize="words" maxlength="16"')}</div></details>
      </div>
      <div class="sec"><h4>${T.secWhen}</h4>
        <div class="row2">${f("date", T.date, "", "date")}${f("time", T.time, "", "time", 'step="600"')}</div>
        <p class="note" id="dowNote">${V.dateKo ? esc(fm(T.dowAuto, { dow: V.dateTimeKo })) : ""}</p>
      </div>
      <div class="sec"><h4>${T.secWhere}</h4>
        ${f("hall", T.hall, T.hallPh)}${f("room", T.room, T.roomPh)}${f("addr", T.addr, T.addrPh)}
      </div>
      <div class="sec"><h4>${T.secWay}</h4>
        <div class="seg" style="margin-bottom:12px"><button data-a="way" data-v="text" class="${D.way !== "img" ? "on" : ""}">${T.wayText}</button><button data-a="way" data-v="img" class="${D.way === "img" ? "on" : ""}">${T.wayImg}</button></div>
        ${D.way === "img"
          ? `<label class="filebtn">${ICON.photo}<span>${IMGS.map ? T.mapChange : T.mapPick}</span><input type="file" accept="image/*" class="vh" data-file="map"></label>${IMGS.map ? `<img class="thumb" src="${IMGS.map.src}" alt="">` : ""}<p class="note">${T.mapNote}</p>`
          : `<label class="fld"><span>${T.traffic}</span><textarea data-f="traffic" rows="4" placeholder="${esc(T.trafficPh)}">${esc(I.traffic || "")}</textarea></label>`}
        <label class="fld" style="margin-top:12px"><span>${T.qrLabel}</span><input data-f="mapUrl" type="url" inputmode="url" value="${esc(I.mapUrl || "")}" placeholder="${esc(T.qrPh)}"></label>
        <p class="note warn" id="qrWarn" ${I.mapUrl && !DOC.linkOf(I.mapUrl) ? "" : "hidden"}>${T.qrBad}</p>
        <p class="note">${T.qrAuto} <a id="qrTest" href="${esc(DOC.qrLink(D) || "#")}" target="_blank" rel="noopener" ${DOC.qrLink(D) ? "" : "hidden"}>${T.qrTest}</a></p>
      </div>
      <div class="sec"><h4>${T.secGreet}</h4>
        <p class="lbl" style="margin-top:0">${T.greetPick}</p>
        <div class="chips">${T.greetSamples.map((g, i) => `<button class="chip ${I.greet === g.t ? "on" : ""}" data-a="greet" data-n="${i}">${esc(g.k)}</button>`).join("")}</div>
        <label class="fld"><textarea data-f="greet" rows="5" placeholder="${esc(T.greetPh)}">${esc(I.greet || "")}</textarea></label>
        <p class="note warn" id="overWarn" ${over > .5 ? "" : "hidden"}>${esc(fm(T.tooLong, { mm: Math.ceil(over) }))}</p>
      </div>
      <div class="sec"><label class="toggle"><span>${T.parentsOn}</span><input type="checkbox" data-f="parents" ${I.parents !== false ? "checked" : ""}></label>
        <div id="parentsBox" ${I.parents === false ? "hidden" : ""} style="margin-top:10px">
          <div class="row2">${f("gf", T.gf, "")}${f("gm", T.gm, "")}</div>
          <p class="lbl" style="margin-top:0">신랑 ${T.rel}</p>${rels("g", T.gRels)}
          <div class="row2" style="margin-top:10px">${f("bf", T.bf, "")}${f("bm", T.bm, "")}</div>
          <p class="lbl" style="margin-top:0">신부 ${T.rel}</p>${rels("b", T.bRels)}
          <p class="note">${T.parentsNote}</p>
        </div>
      </div>
    </div>` + cta(nextBtn());
  paintMinis();
}
function overflowMM(){ return D.manual.back ? 0 : DOC.restack(D, "back"); }
let miniRaf = 0;
function paintMinis(){
  if(miniRaf) return;
  miniRaf = requestAnimationFrame(() => {
    miniRaf = 0;
    const h = innerHeight <= 700 ? 116 : 150, w = h * 102 / 152;
    const a = $("#mF"), b = $("#mB");
    if(a) paintCanvas(a, D, "front", null, w);
    if(b) paintCanvas(b, D, "back", null, w);
  });
}
function onInfoInput(t){
  const k = t.dataset.f;
  if(k === "parents"){ D.info.parents = t.checked; $("#parentsBox").hidden = !t.checked; }
  else D.info[k] = t.value;
  if(k === "greet") $$('[data-a="greet"]').forEach((b, i) => b.classList.toggle("on", T.greetSamples[i].t === t.value));
  const over = overflowMM(), ow = $("#overWarn");
  if(ow){ ow.hidden = !(over > .5); ow.textContent = fm(T.tooLong, { mm: Math.ceil(over) }); }
  if(k === "groom" || k === "bride"){ const w = $("#nmWarn"); if(w){ if(D.info.groom && D.info.bride) w.hidden = true; else if(!D.info[k]) w.hidden = false; } }   // 적었다 지우면 알려요
  if(k === "date" || k === "time"){ const V = DOC.values(D); $("#dowNote").textContent = V.dateKo ? fm(T.dowAuto, { dow: V.dateTimeKo }) : ""; }
  if(k === "mapUrl" || k === "hall" || k === "addr"){ const q = $("#qrTest"), l = DOC.qrLink(D); if(q){ q.href = l || "#"; q.hidden = !l; } const w = $("#qrWarn"); if(w) w.hidden = !(D.info.mapUrl && !DOC.linkOf(D.info.mapUrl)); }
  paintMinis(); save();
}

// ③ 꾸미기 · ④ 식권 (편집기는 editor.js)
function stepEdit(){
  ED.page = D.edPage === "back" ? "back" : "front";
  ED.sel = null; ED.pane = ""; ED.photoMove = false;
  app.innerHTML = topBar() + editorHTML();
  edMount();
}
function stepTicket(){
  ED.page = "ticket"; ED.sel = null; ED.pane = ""; ED.photoMove = false;
  app.innerHTML = topBar() + `<p class="hint" style="margin:10px 16px 0">${esc(T.s4Hint)}</p>` + editorHTML();
  edMount();
}

// 완성 미리보기 (앞 · 뒤 뒤집기 + 식권 두 장)
function openMock(face){
  openSheet(`<h3>${T.preview}</h3>
    <div class="mock">
      <button class="flip ${face === "back" ? "b" : ""}" id="flip" data-a="flip3d" aria-label="앞뒤 뒤집기"><div class="in"><canvas id="mkF"></canvas><canvas id="mkB" class="bk"></canvas></div></button>
      <p>카드를 누르면 뒤집혀요</p>
      ${["front", "back"].some(k => DOC.page(D, k).els.some(e => e.type === "img" && !e.off && !IMGS[e.src])) ? `<p class="note warn">${T.mockEmpty}</p>` : ""}
      <div class="tks"><canvas id="mkG"></canvas><canvas id="mkBb"></canvas></div>
    </div>`);
  const w = Math.min(innerWidth * .7, 300), tw = Math.min(innerWidth * .42, 170);
  paintCanvas($("#mkF"), D, "front", null, w, null, true);
  paintCanvas($("#mkB"), D, "back", null, w, null, true);
  paintCanvas($("#mkG"), D, "ticket", "g", tw, null, true);
  paintCanvas($("#mkBb"), D, "ticket", "b", tw, null, true);
}

// ⑤ 인쇄 파일 받기
function checks(){
  const I = D.info, V = DOC.values(D), out = [];
  out.push({ ok: !!(I.groom && I.bride), t: T.chkNames, fix: 1 });
  out.push({ ok: !!V.dateKo && !!V.timeKo, t: fm(T.chkDate, { v: V.dateTimeKo || "-" }), fix: 1 });
  out.push({ ok: !!(I.hall && I.addr), t: T.chkPlace, fix: 1 });
  if(D.way === "img") out.push({ ok: !!IMGS.map, t: T.chkMap, sub: IMGS.map ? "" : T.chkMapBad, fix: 1 });
  const ql = DOC.qrLink(D), qrOn = ["front", "back"].some(k => D.pages[k].some(e => e.type === "qr" && !e.off));
  if(qrOn) out.push({ ok: ql ? null : false, t: T.chkQR, link: ql, fix: 1 });
  // 재단선 · 겹침
  let outN = 0, ovN = 0; const outAt = {};
  for(const [key, side] of [["front"], ["back"], ["ticket", "g"], ["ticket", "b"]]){
    const { P, boxes } = DOC.boxesOf(D, key, side);
    const sm = key === "ticket" ? TICKET_SAFE : SAFE;
    const texts = P.els.filter(e => e.type === "text" && !e.off && boxes[e.id] && !boxes[e.id].empty);
    const o = DOC.drawOpts(D, key, side);
    tighten(P, o, boxes);
    texts.forEach(e => { if(outSafe(boxes[e.id], P, sm)){ outN++; outAt[key] = (outAt[key] || 0) + 1; } });
    for(let i = 0; i < texts.length; i++) for(let j = i + 1; j < texts.length; j++){
      const a = boxes[texts[i].id], b = boxes[texts[j].id];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if(ox > 1 && oy > 1) ovN++;
    }
  }
  const where = outAt.front ? "front" : outAt.back ? "back" : outAt.ticket ? "ticket" : "";
  out.push({ ok: outN === 0, t: T.chkSafe, sub: outN ? fm(T.chkSafeBad, { n: outN, where: T.where[where] }) : "", fix: where === "ticket" ? 3 : 2, page: where === "back" ? "back" : "front" });
  const over = overflowMM();
  out.push({ ok: ovN === 0 && over <= .5, t: T.chkOverlap, sub: ovN || over > .5 ? fm(T.chkOverlapBad, { n: ovN || 1 }) : "", fix: over > .5 ? 1 : 2 });
  const photos = ["front", "back"].flatMap(k => D.pages[k].filter(e => e.type === "img" && e.src === "photo" && !e.off));
  if(photos.length){
    const im = IMGS.photo;
    let dpi = 0;
    if(im) dpi = Math.min(...photos.map(e => 25.4 / (Math.max(e.w / im.naturalWidth, e.h / im.naturalHeight) * (e.z || 1))));
    out.push({ ok: !!im && dpi >= 200, t: T.chkPhoto, sub: !im ? T.photoEmpty : dpi < 200 ? fm(T.photoLow, { dpi: Math.round(dpi) }) : "", fix: 2 });
  }
  return out;
}
function stepPrint(){
  const ck = checks(), shop = T.shops.find(s => s.id === D.shop);
  const icon = c => c.ok === true ? "✓" : c.ok === false ? "!" : "?";
  app.innerHTML = topBar() + `<div class="pad">
    <h2 class="h2">${T.s5Title}</h2>
    <div class="sec"><h4>${T.checkTitle}</h4><ul class="chk">${ck.map(c => `<li class="${c.ok === false ? "bad" : c.ok == null ? "ask" : ""}"><span class="ic">${icon(c)}</span><span class="tx">${esc(c.t)}${c.sub ? `<small>${esc(c.sub)}</small>` : ""}</span>
      ${c.link ? `<a class="go" href="${esc(c.link)}" target="_blank" rel="noopener">${T.chkOpen}</a>` : c.ok === false ? `<button class="go" data-a="jump" data-v="${c.fix}" ${c.page ? `data-page="${c.page}"` : ""}>${T.chkFix}</button>` : ""}</li>`).join("")}</ul></div>
    <div class="sec"><h4>${T.shopTitle}</h4><p class="note" style="margin:-4px 0 10px">${esc(T.shopHint)}</p>
      <div class="shops">${T.shops.map(s => `<button class="shop ${D.shop === s.id ? "on" : ""}" data-a="shop" data-v="${s.id}" aria-pressed="${D.shop === s.id}">
        <span class="top2"><span class="rad" aria-hidden="true"></span><b>${esc(s.name)}</b><span class="why">${esc(s.why)}</span></span>
        <span class="pr">${esc(s.price)}</span><span class="pn">${esc(s.priceNote)} · 파일 ${s.file === "pdf" ? "PDF" : "JPG"}</span></button>`).join("")}</div>
      ${shop ? shopFiles(shop) : `<p class="note" style="margin-top:10px">${T.shopNone}</p>`}
    </div>
    <div class="sec"><h4>${T.costTitle}</h4>
      <div class="cost"><div><small>${T.costVendor}</small><b>${T.costVendorV}</b><small>${T.costVendorNote}</small></div><div class="me"><small>${T.costSelf}</small><b>${T.costSelfV}</b><small>${T.costSelfNote}</small></div></div>
      <p class="note">${T.costSrc}</p>
    </div>
    <div class="sec"><h4>${T.envTitle}</h4><p class="note" style="margin:0">${esc(T.envText)}</p></div>
    <div class="film"><h4>${T.filmTitle}</h4><p>${esc(T.filmText)}</p>
      ${siteLink("film", "btn", esc(T.filmBasic))}${siteLink("filmPlus", "btn alt", esc(T.filmPlus))}</div>
    <div class="btns" style="margin-top:14px"><button class="btn ghost" data-a="shareImg">${T.shareImg}</button><button class="btn ghost" data-a="jump" data-v="2">${T.againEdit}</button></div>
    ${foot()}
  </div>`;
}
function shopFiles(s){
  const kind = s.file === "pdf" ? "PDF" : "JPG";
  const files = s.file === "pdf"
    ? [["card", fm(T.fileCard, { kind: "PDF · 2쪽" })], ["tg", fm(T.fileTicketG, { kind })], ["tb", fm(T.fileTicketB, { kind })]]
    : [["front", T.fileFront], ["back", T.fileBack], ["tg", fm(T.fileTicketG, { kind })], ["tb", fm(T.fileTicketB, { kind })]];
  const work = (w, h) => `${w + 2 * s.bleed}×${h + 2 * s.bleed}mm`;
  const got = (D.got || {});
  return `<p class="lbl step" style="margin-top:18px"><span>1</span>${esc(fm(T.filesFor, { name: s.name }))}</p><div class="files">${files.map(([k, l]) => `<button class="btn ${got[s.id + k] ? "ghost done" : "main"}" data-a="file" data-v="${k}"><span>${esc(l)}</span><small>${got[s.id + k] ? T.gotIt : ""}</small></button>`).join("")}</div>
    <p class="note">${s.file === "pdf" ? (EXPORT.canCMYK() ? T.cmykNote : T.rgbNote) : T.jpgNote} ${esc(fm(T.bleedNote, { mm: s.bleed, card: work(CARD.W, CARD.H), tk: work(TICKET.W, TICKET.H) }))}</p>
    <p class="lbl step"><span>2</span>${esc(fm(T.shopOpen, { name: s.name }))}</p>
    <a class="btn ghost" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(fm(T.shopOpen, { name: s.name }))} ↗</a>
    <p class="lbl step"><span>3</span>${T.howTo}</p><ol class="howto">${s.steps.map(x => `<li>${esc(x)}</li>`).join("")}<li>${esc(s.ticket)}</li></ol>
    <div class="caution">${esc(s.caution)}</div>`;
}
async function makeFile(kind){
  const s = T.shops.find(x => x.id === D.shop); if(!s) return;
  const faceOf = (key, side) => ({ P: DOC.page(D, key), o: DOC.drawOpts(D, key, side, IMGS) });
  const map = { card: [faceOf("front"), faceOf("back")], front: [faceOf("front")], back: [faceOf("back")], tg: [faceOf("ticket", "g")], tb: [faceOf("ticket", "b")] };
  const faces = map[kind];
  const who = [fileSafe(D.info.groom), fileSafe(D.info.bride)].filter(Boolean).join("_") || "청첩장";
  const sz = (kind === "tg" || kind === "tb") ? TICKET : CARD;
  const wk = `${sz.W + 2 * s.bleed}x${sz.H + 2 * s.bleed}`;
  const label = { card: "청첩장", front: "청첩장_앞면", back: "청첩장_뒷면", tg: "식권_" + (D.sideG || T.sideG), tb: "식권_" + (D.sideB || T.sideB) }[kind];
  const name = `${fileSafe(label)}_${who}_${s.name}_${wk}`;
  busy(fm(T.making, { i: 1, n: faces.length }));
  let missing = null;
  try {
    for(const f of faces) await fontsReady(f.P, f.o);
    let file;
    if(s.file === "pdf"){
      const r = await EXPORT.makePDF(faces, { bleed: s.bleed }, DPI_PDF, (i, n) => busy(fm(T.making, { i: i + 1, n })));
      file = new File([r.blob], name + ".pdf", { type: "application/pdf" });
      missing = r.fontsMissing;
    } else {
      const blob = await EXPORT.makeJPG(faces[0], { bleed: s.bleed }, DPI_JPG);
      file = new File([blob], name + ".jpg", { type: "image/jpeg" });
      missing = blob.fontsMissing;
    }
    busy(null);
    if(missing && missing.length){ toast(T.fontsMissing); return; }
    const ok = await shareOrSave([file], fm(T.made, { file: file.name }));
    if(ok){ D.got = D.got || {}; D.got[s.id + kind] = true; save(); if(STEP === 4){ const y = scrollY; stepPrint(); scrollTo(0, y); } }
  } catch(e){
    busy(null); console.error(e); toast(T.makeFail);
  }
}
async function shareImage(){
  busy(fm(T.making, { i: 1, n: 2 }));
  try {
    const out = [];
    for(const key of ["front", "back"]){
      const f = { P: DOC.page(D, key), o: DOC.drawOpts(D, key, null, IMGS) };
      await fontsReady(f.P, f.o);
      const blob = await EXPORT.makePreview(f, {}, 1080);
      out.push(new File([blob], `청첩장_${key === "front" ? "앞" : "뒤"}_${fileSafe(D.info.groom)}_${fileSafe(D.info.bride)}.jpg`, { type: "image/jpeg" }));
      busy(fm(T.making, { i: 2, n: 2 }));
    }
    busy(null);
    await shareOrSave(out, T.saved);
  } catch(e){ busy(null); toast(T.makeFail); }
}

// ===== 누르면 =====
const ACT = Object.assign({}, ED_ACT, {
  start(){ inAppSheet(() => go("step", D ? 0 : 0)); },
  // 이어서 만들기: 휴대폰 '뒤로'도 앞 단계로 가게 0 ~ N-1 단계 기록을 먼저 쌓아요
  resume(){ inAppSheet(() => {
    const n = D.step || 0;
    for(let i = 0; i < n; i++){ const cur = history.state || {}; history.pushState({ sc: "step", arg: i, d: depth() + 1, from: { sc: cur.sc || "home", arg: cur.arg == null ? null : cur.arg } }, ""); }
    go("step", n);
  }); },
  restart(){
    openSheet(`<h3>${T.restartAsk}</h3><div class="btns"><button class="btn main" data-a="restartYes">${T.restartYes}</button><button class="btn ghost" data-a="closeSheet">${T.restartNo}</button></div>`);
  },
  restartYes(){ closeThen(() => { D = null; try { localStorage.removeItem(KEY); } catch(e){} IDB.del("photo").catch(() => {}); IDB.del("map").catch(() => {}); IMGS = {}; home(); }); },
  closeSheet(){ closeSheet(); },
  back(){
    const t = STEP > 0 ? { sc: "step", arg: STEP - 1 } : { sc: "home", arg: null };
    const cur = history.state || {}, f = cur.from;
    if(depth() > 0 && f && f.sc === t.sc && (t.sc === "home" || +f.arg === t.arg)) history.go(cur.pane && !cur.sheet ? -2 : -1);
    else go(t.sc, t.arg);
  },
  next(){
    if(STEP === 1 && !(D.info.groom && D.info.bride)){ const w = $("#nmWarn"); if(w){ w.hidden = false; w.scrollIntoView({ block: "center", behavior: "smooth" }); } $('[data-f="groom"]').focus(); return; }
    go("step", STEP + 1);
  },
  jump(b){ const v = +b.dataset.v; if(!D && v > 0) return; if(b.dataset.page){ D.edPage = b.dataset.page; ED.page = b.dataset.page; } if(v === STEP) return; go("step", v); },
  tag(b){ TAG = b.dataset.v; stepDesign(); },
  tpl(b){ openDesign(b.dataset.v); },
  dsFace(b){ DS.face = b.dataset.v; $$("#dsFace button").forEach(x => x.classList.toggle("on", x === b)); paintDesign(); },
  dsPal(b){ DS.pal = +b.dataset.v; $$("#dsPals .pal").forEach(x => x.classList.toggle("on", x === b)); paintDesign(); },
  pickTpl(){
    const same = D && D.tpl === DS.id;
    if(same){
      if(D.palIdx !== DS.pal){ const p = DOC.tplOf(D.tpl).pals[DS.pal]; D.pal = DOC.clone(p); D.palIdx = DS.pal; D.palCustom = false; saveNow(); }
      closeThen(() => go("step", 1)); return;
    }
    if(D && D.touched){
      openSheet(`<h3>디자인을 바꿀까요?</h3><p style="line-height:1.6;margin:0 0 14px">${esc(T.tplSwitchAsk)}</p><div class="btns"><button class="btn main" data-a="pickTplYes">${T.tplSwitchYes}</button><button class="btn ghost" data-a="closeSheet">${T.tplSwitchNo}</button></div>`);
      return;
    }
    ACT.pickTplYes();
  },
  pickTplYes(){ useTemplate(DS.id, DS.pal); closeThen(() => go("step", 1)); },
  bigPreview(b){ openMock(b.dataset.v); },
  mock(){ openMock(ED.page === "back" ? "back" : "front"); },
  flip3d(){ $("#flip").classList.toggle("b"); },
  way(b){ D.way = b.dataset.v; overflowMM(); save(); const y = scrollY; stepInfo(); scrollTo(0, y); },
  greet(b){ const g = T.greetSamples[+b.dataset.n]; D.info.greet = g.t; const ta = $('textarea[data-f="greet"]'); ta.value = g.t; onInfoInput(ta); },
  rel(b){ D.info[b.dataset.side + "Rel"] = b.dataset.v; $$(`[data-a="rel"][data-side="${b.dataset.side}"]`).forEach(x => x.classList.toggle("on", x === b)); overflowMM(); paintMinis(); save(); },
  shop(b){ D.shop = b.dataset.v; save(); const y = scrollY; stepPrint(); scrollTo(0, y); const f = $(".files"); if(f) f.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" }); },
  file(b){ inAppSheet(() => makeFile(b.dataset.v)); },
  shareImg(){ inAppSheet(shareImage); },
  iaCopy(){
    const link = location.href, m = $("#iaMsg");
    (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => { if(m) m.textContent = T.iaCopied; }).catch(() => { if(m) m.textContent = link; });
  },
  iaStay(){ inAppSheet.ok = true; const f = inAppSheet.then; inAppSheet.then = null; closeThen(() => f && f()); }
});

document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]"); if(!b || b.disabled) return;
  const f = ACT[b.dataset.a]; if(!f) return;
  if(b.tagName === "A" && b.getAttribute("href") && !b.getAttribute("href").startsWith("#")) return;
  e.preventDefault(); f(b, e);
});
// 작은 폰에서 키보드가 올라오면 미리보기 · 아래 버튼을 비켜요
// (키보드가 실제로 올라와 보이는 높이가 줄었을 때만. 안드로이드는 키보드를 내려도 칸 선택이 남아 있어요)
const VV = window.visualViewport; let vvMax = 0;
function kbCheck(){
  const h = VV ? VV.height : innerHeight; vvMax = Math.max(vvMax, h);
  const f = document.activeElement, on = !!(f && f.matches && f.matches("[data-f]")) && h < vvMax - 150;
  document.body.classList.toggle("typing", on);
}
document.addEventListener("focusin", () => setTimeout(kbCheck, 350));
document.addEventListener("focusout", () => setTimeout(kbCheck, 50));
if(VV) VV.addEventListener("resize", kbCheck);
addEventListener("orientationchange", () => { vvMax = 0; setTimeout(kbCheck, 400); });
document.addEventListener("input", e => {
  const t = e.target;
  if(t.dataset && t.dataset.f && D){ onInfoInput(t); return; }
  if(t.dataset && t.dataset.i && D) edInput(t);
});
document.addEventListener("change", async e => {
  const t = e.target;
  if(t.dataset && t.dataset.f === "parents"){ onInfoInput(t); return; }
  if(!(t.dataset && t.dataset.file) || !t.files || !t.files[0] || !D) return;
  const key = t.dataset.file;
  busy("사진 불러오는 중…");
  try {
    await takeImage(t.files[0], key);
    if(key === "map") D.way = "img";
    busy(null);
    if(STEP === 1){ const y = scrollY; stepInfo(); scrollTo(0, y); }
    else if($("#stage")){ edCommit(); }
  } catch(err){ busy(null); toast("사진을 열지 못했어요. 다른 사진으로 해 주세요."); }
  t.value = "";
});

// ===== 아직 공개 전 =====
function soon(){
  document.body.classList.add("is-cover");
  app.className = "wrap cover";
  app.innerHTML = `
    <div class="top"><span>${esc(T.name)}</span><span>${esc(T.soonTop)}</span></div>
    ${brandLogo()}
    <p class="for">${esc(T.soonFor)}</p>
    <h1>${br(T.title)}</h1>
    <div class="bar"></div>
    <p class="lead">${esc(T.soonLead)}</p>
    <div class="pick">
      <a class="soon-insta" href="${INSTA}" target="_blank" rel="noopener">${esc(T.soonInsta)}</a>
      ${siteLink("film", "go", `<span>${esc(T.soonOther)}</span>`)}
    </div>
    ${foot()}`;
}

// ===== 시작 =====
function route(){
  const preview = (location.search + location.hash).toLowerCase().includes("preview");
  if(!OPEN && !preview){ soon(); return; }
  D = load();
  history.replaceState({ sc: "home", d: 0 }, "");
  home();
  loadImgs().then(() => {
    if(!Object.keys(IMGS).length) return;
    if(STEP < 0) home(); else if(STEP === 0) paintGrid(); else if(STEP === 1) paintMinis(); else if($("#stage")) paintStage();
  });
}
route();
window.__kj = { get D(){ return D; }, get IMGS(){ return IMGS; }, get STEP(){ return STEP; }, ED, HIST, checks, makeFile, useTemplate, go };   // 화면 흐름 시험용
