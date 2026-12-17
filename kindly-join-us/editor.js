// 꾸미기 · 식권 편집기: 눌러서 고르고, 끌어서 옮기고, 두 손가락(또는 파란 손잡이)으로 크기 바꾸기
// 그림은 render.js drawPage 하나로 그려요 (인쇄 파일과 같은 그림). 상태 D · 저장은 app.js.

// ===== 도움 함수 (app.js도 같이 써요) =====
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
const fm = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o && o[k] != null ? o[k] : ""));
const br = s => esc(s).replace(/\n/g, "<br>");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = v => Math.round(v * 100) / 100;
const vib = () => { try { navigator.vibrate && navigator.vibrate(8); } catch(e){} };

// 아이콘 (선 그림)
const ICON = (() => {
  const s = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  return {
    undo: s('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>'),
    redo: s('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>'),
    palette: s('<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.3" fill="currentColor"/><circle cx="12" cy="7.5" r="1.3" fill="currentColor"/><circle cx="16" cy="10" r="1.3" fill="currentColor"/><path d="M12 21a2.5 2.5 0 010-5h2a3 3 0 003-3"/>'),
    font: s('<path d="M4 20L10 4h1l6 16"/><path d="M6.5 14h8"/><path d="M17 20h3"/>'),
    text: s('<path d="M5 6V4h14v2"/><path d="M12 4v16"/><path d="M9 20h6"/>'),
    art: s('<path d="M12 20c-4-4-8-7-8-11a4 4 0 018-1 4 4 0 018 1c0 4-4 7-8 11z"/>'),
    hidden: s('<path d="M3 3l18 18"/><path d="M10.6 6.1A9.8 9.8 0 0112 6c5 0 9 6 9 6a15 15 0 01-3 3.6M6.6 6.6C4.3 8.1 3 12 3 12s4 6 9 6a8.8 8.8 0 004.3-1.1"/>'),
    edit: s('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
    size: s('<path d="M4 9V4h5"/><path d="M20 15v5h-5"/><path d="M4 4l7 7"/><path d="M20 20l-7-7"/>'),
    color: s('<path d="M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z"/>'),
    align: s('<path d="M4 6h16"/><path d="M7 10h10"/><path d="M4 14h16"/><path d="M7 18h10"/>'),
    remove: s('<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>'),
    shape: s('<rect x="4" y="4" width="7" height="7" rx="1"/><circle cx="16.5" cy="16.5" r="3.5"/><path d="M14 4l6 6"/>'),
    photo: s('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/>'),
    move: s('<path d="M12 3v18M3 12h18"/><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>'),
    side: s('<rect x="3" y="6" width="8" height="12" rx="1.5"/><rect x="13" y="6" width="8" height="12" rx="1.5"/>'),
    stack: s('<path d="M4 6h16M4 12h16M4 18h16"/><path d="M12 3v3M12 9v3M12 15v3"/>'),
    eye: s('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>')
  };
})();

// 글꼴 조합 (한꺼번에 바꾸기)
const FONT_PAIRS = [
  { n: "부드러운 바탕", f: { title: "gowun", body: "gowun", en: "cormorant", script: "pinyon" } },
  { n: "반듯한 명조", f: { title: "noto-serif", body: "noto-serif", en: "cormorant", script: "pinyon" } },
  { n: "붓맛 명조", f: { title: "song", body: "nanum-my", en: "cormorant", script: "parisienne" } },
  { n: "모던 세리프", f: { title: "hahmlet", body: "hahmlet", en: "italiana", script: "vibes" } },
  { n: "깔끔한 고딕", f: { title: "plex", body: "plex", en: "playfair", script: "vibes" } },
  { n: "둥근 고딕", f: { title: "gowun-d", body: "gowun-d", en: "cormorant", script: "birthstone" } },
  { n: "귀여운 손글씨", f: { title: "jua", body: "gowun-d", en: "caveat", script: "melody" } },
  { n: "레트로", f: { title: "dohyeon", body: "noto-sans", en: "dmserif", script: "vibes" } }
];
// 넣을 수 있는 장식과 기본 크기 (mm)
const ADD_ARTS = [
  ["sprig", 34, 24], ["wreath", 50, 50], ["blossom", 10, 10], ["tulip", 14, 22], ["bow", 22, 16],
  ["heart", 10, 9], ["sparkle", 12, 10], ["rings", 18, 10], ["wax", 22, 22], ["sun", 30, 16],
  ["divider", 34, 2.6], ["line", 24, 1], ["dots", 12, 2], ["frame", 80, 120], ["arch", 60, 80],
  ["oval", 56, 74], ["scallop", 82, 132], ["seal", 18, 18], ["gingham", 0, 0], ["polka", 0, 0]
];
const FILL_OK = ["sprig", "wreath", "tulip", "bow", "heart", "arch", "scallop", "oval", "blossom", "sun"];

// ===== 편집기 상태 =====
const ED = { page: "front", side: "g", sel: null, pane: "", guides: true, photoMove: false, boxes: {}, cssW: 300, gd: null };
const FONT_OK = new Set();

const isTicket = () => ED.page === "ticket";
const pageEls = () => D.pages[ED.page];
const selEl = () => ED.sel && pageEls().find(e => e.id === ED.sel);
const curP = () => DOC.page(D, ED.page);
const curO = () => DOC.drawOpts(D, ED.page, isTicket() ? ED.side : null, IMGS);
const SAFE_MM = () => isTicket() ? TICKET_SAFE : SAFE;

// ===== 되돌리기 =====
const HIST = { list: [], i: -1 };
const snap = () => JSON.stringify({ pages: D.pages, pal: D.pal, palIdx: D.palIdx, fonts: D.fonts, manual: D.manual, sideG: D.sideG, sideB: D.sideB });
function pushHist(){
  const s = snap();
  if(HIST.list[HIST.i] === s) return;
  HIST.list = HIST.list.slice(0, HIST.i + 1); HIST.list.push(s);
  HIST.pg = (HIST.pg || []).slice(0, HIST.i + 1); HIST.pg.push(ED.page);
  if(HIST.list.length > 80){ HIST.list.shift(); HIST.pg.shift(); }
  HIST.i = HIST.list.length - 1;
}
// 되돌리면 그 일을 한 면(앞 · 뒤)으로 넘어가서 무엇이 바뀌었는지 보여요
function applyHist(s, pg){
  Object.assign(D, JSON.parse(s));
  if(pg && pg !== ED.page && (pg === "ticket") === isTicket()){
    ED.page = pg; D.edPage = pg; ED.sel = null; closePane();
    $$(".edtop .seg button").forEach(x => x.classList.toggle("on", x.dataset.v === ED.page));
  }
  if(ED.sel && !selEl()) ED.sel = null; save(); edRefresh();
}
function edCommit(){ D.touched = true; pushHist(); save(); edRefresh(); }

// ===== 화면 =====
function editorHTML(){
  const tk = isTicket();
  const seg = tk
    ? `<div class="seg" role="group"><button class="${ED.side === "g" ? "on" : ""}" data-a="edSide" data-v="g">${esc(D.sideG || T.sideG)}</button><button class="${ED.side === "b" ? "on" : ""}" data-a="edSide" data-v="b">${esc(D.sideB || T.sideB)}</button></div>`
    : `<div class="seg" role="group"><button class="${ED.page === "front" ? "on" : ""}" data-a="edPage" data-v="front">${T.sideFront}</button><button class="${ED.page === "back" ? "on" : ""}" data-a="edPage" data-v="back">${T.sideBack}</button></div>`;
  return `
    <div class="ed-grid">
      <div>
        <div class="edtop">
          ${seg}
          <button class="ib" data-a="undo" id="bUndo" aria-label="${T.undo}">${ICON.undo}</button>
          <button class="ib" data-a="redo" id="bRedo" aria-label="${T.redo}">${ICON.redo}</button>
          <button class="ib ${ED.guides ? "on" : ""}" data-a="guides" aria-pressed="${ED.guides}">${T.guides}</button>
        </div>
        <div class="stage-wrap"><div class="stage" id="stage"><canvas id="cv"></canvas><div id="ov"></div></div></div>
        <p class="edhint" id="edhint" role="status"></p>
        <div class="pad" id="edRow" style="padding-top:0;display:flex;gap:8px">
          <button class="btn ghost" data-a="mock" style="flex:1">${ICON.eye.replace("<svg", '<svg style="width:18px;height:18px;vertical-align:-4px;margin-right:4px"')}${T.previewShort}</button>
          <button class="btn main" data-a="next" style="flex:1">${esc(fm(T.nextTo, { step: T.steps[STEP + 1] }))} ›</button>
        </div>
        ${tk ? `<button class="tkother" data-a="edSide" data-v="${ED.side === "g" ? "b" : "g"}" id="tkOther"><canvas id="cv2"></canvas><span id="tkOtherL"></span></button>` : ""}
      </div>
      <div class="tools"><div class="in"><div id="pane"></div><div class="tbar" id="tbar"></div></div></div>
    </div>`;
}

function edMount(){
  HIST.list = []; HIST.pg = []; HIST.i = -1; ED.over = 0;
  pushHist();
  const st = $("#stage");
  st.addEventListener("pointerdown", onDown);
  st.addEventListener("pointermove", onMove);
  st.addEventListener("pointerup", onUp);
  st.addEventListener("pointercancel", onUp);
  st.addEventListener("lostpointercapture", onUp);
  edRefresh();
}

// 화면 크기에 맞춰 무대 크기 정하기 (도구 창이 열려도 카드 전체가 보이게)
function fitStage(){
  const P = curP();
  const wide = innerWidth >= 900;
  const tools = $(".tools"), sw = $(".stage-wrap");
  const open = !!ED.pane && !wide;
  const row = $("#edRow"); if(row) row.hidden = open;
  const tko = $("#tkOther"); if(tko) tko.hidden = open;
  const top = sw ? sw.getBoundingClientRect().top + scrollY + 6 : 130;
  const below = open ? 30 : 10 + 40 + 66;   // 안내(두 줄까지) + 아래 버튼 줄
  const usedBottom = wide ? 20 : (tools ? tools.offsetHeight : 70);
  const maxH = Math.max(140, innerHeight - top - below - usedBottom);
  const maxW = Math.min(wide ? 560 : innerWidth - 28, 520);
  ED.cssW = Math.floor(Math.min(maxW, maxH * P.w / P.h));
}

function edRefresh(){
  if(!$("#stage")) return;
  renderTools();
  fitStage();
  paintStage();
  const u = $("#bUndo"), r = $("#bRedo");
  if(u) u.disabled = HIST.i <= 0;
  if(r) r.disabled = HIST.i >= HIST.list.length - 1;
}

function paintStage(){
  const cv = $("#cv"); if(!cv) return;
  const P = curP(), o = curO();
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = ED.cssW, h = w * P.h / P.w;
  cv.style.width = w + "px"; cv.style.height = h + "px";
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  ED.boxes = tighten(P, o, PAPER.drawPage(cv.getContext("2d"), P, { ...o, s: cv.width / P.w }));
  overlay();
  // 식권: 다른 편 식권도 아래에 작게 (누르면 그쪽을 고쳐요)
  const c2 = $("#cv2");
  if(c2){
    const other = ED.side === "g" ? "b" : "g", o2 = DOC.drawOpts(D, "ticket", other, IMGS), w2 = Math.min(ED.cssW * .62, 240);
    c2.style.width = w2 + "px"; c2.style.height = (w2 * P.h / P.w) + "px";
    c2.width = Math.round(w2 * dpr); c2.height = Math.round(w2 * dpr * P.h / P.w);
    PAPER.drawPage(c2.getContext("2d"), P, { ...o2, s: c2.width / P.w });
    $("#tkOther").dataset.v = other;
    $("#tkOtherL").textContent = fm(T.tkOther, { side: other === "b" ? (D.sideB || T.sideB) : (D.sideG || T.sideG) });
  }
  // 아직 안 불러온 글꼴이 있으면 불러온 뒤 다시 그려요
  const pairs = DOC.fontPairs(P, o).filter(p => !FONT_OK.has(p.join("|")));
  if(pairs.length){
    fontsReady(P, o).then(() => { pairs.forEach(p => FONT_OK.add(p.join("|"))); paintStage(); });
  }
}

// 글 상자를 실제 글자 폭에 맞게 좁혀요 (고르기 · 재단선 검사가 정확해져요)
function tightBox(e, t){
  const L = PAPER.layoutText(e, t, 4), mw = Math.max(0, ...L.widths) / 4;
  const dx = e.align === "center" ? (L.w - mw) / 2 : e.align === "right" ? L.w - mw : 0;
  return { x: e.x + dx, y: e.y, w: mw, h: L.h };
}
function tighten(P, o, boxes){
  for(const e of P.els){
    if(e.type !== "text" || e.off || !boxes[e.id] || boxes[e.id].empty) continue;
    const t = o.text(e); if(t) boxes[e.id] = tightBox(e, t);
  }
  return boxes;
}

// 선택 상자 · 재단선 · 가운데 맞춤선
function overlay(){
  const ov = $("#ov"); if(!ov) return;
  const P = curP(), k = ED.cssW / P.w, sm = SAFE_MM();
  const stg = $("#stage"); if(stg) stg.classList.toggle("small", ED.cssW < 250);
  let h = "";
  if(ED.guides) h += `<div class="safe" style="left:${sm * k}px;top:${sm * k}px;width:${(P.w - 2 * sm) * k}px;height:${(P.h - 2 * sm) * k}px"></div>`;
  const el = selEl(), b = el && ED.boxes[el.id];
  let warn = ED.page === "back" && !D.manual.back && ED.over > .5 ? T.backOver : "";
  if(ED.guides) for(const e of P.els){
    if(e.type !== "text" || e.off || (el && e.id === el.id)) continue;
    const bb = ED.boxes[e.id]; if(!bb || bb.empty || !outSafe(bb, P, sm)) continue;
    h += `<div class="sel out" style="left:${(bb.x - 1) * k}px;top:${(bb.y - 1) * k}px;width:${(bb.w + 2) * k}px;height:${(bb.h + 2) * k}px"></div>`;
    warn = warn || T.outSafe;
  }
  if(el && b){
    const out = el.type === "text" && outSafe(b, P, sm);
    if(out) warn = T.outSafe;
    const pad = 1.2;
    h += `<div class="sel ${out ? "out" : ""}" style="left:${(b.x - pad) * k}px;top:${(b.y - pad) * k}px;width:${(b.w + 2 * pad) * k}px;height:${(b.h + 2 * pad) * k}px"><div class="rh ${(b.x + b.w + pad) * k + 30 > ED.cssW + 12 ? "lft" : ""}" data-rh="1" aria-label="크기"></div></div>`;
  }
  // 사진 · 약도 칸이 비어 있으면 '사진 넣기' 버튼
  for(const e of P.els){
    if(e.type !== "img" || e.off || IMGS[e.src]) continue;
    const rad = e.shape === "arch" ? `${e.w * k / 2}px ${e.w * k / 2}px 3px 3px` : e.shape === "circle" ? "50%" : "3px";
    h += `<label class="addph" data-addimg="1" style="left:${e.x * k}px;top:${e.y * k}px;width:${e.w * k}px;height:${e.h * k}px;border-radius:${rad}"><span>＋ ${e.src === "map" ? T.mapPick : T.photoPick}</span><input type="file" accept="image/*" class="vh" data-file="${e.src}"></label>`;
  }
  if(ED.gd){
    if(ED.gd.v) h += `<div class="gd v" style="left:${P.w / 2 * k}px"></div>`;
    if(ED.gd.h) h += `<div class="gd h" style="top:${P.h / 2 * k}px"></div>`;
  }
  ov.innerHTML = h;
  const hint = $("#edhint");
  if(hint){
    hint.className = "edhint" + (warn ? " warn" : "");
    hint.textContent = warn || (ED.photoMove ? T.photoMoveHint : el ? (el.type === "text" ? T.hintText : T.hintArt) : T.s3Hint);
    hint.hidden = !!ED.pane && innerWidth < 900 && !warn;
  }
}
const outSafe = (b, P, sm) => b.x < sm - .2 || b.y < sm - .2 || b.x + b.w > P.w - sm + .2 || b.y + b.h > P.h - sm + .2;

// ===== 손가락 · 마우스 =====
const PTR = new Map();
let G = null;   // 지금 하는 동작 { mode: drag|resize|pinch|photo, ... }
function toMM(e){
  const r = $("#cv").getBoundingClientRect(), P = curP();
  return { x: (e.clientX - r.left) / r.width * P.w, y: (e.clientY - r.top) / r.height * P.h };
}
// 손가락으로 고르기: 정확히 안에 있으면 가장 작은 것, 아니면 화면에서 36px 둘레 안의 가장 가까운 것
function hit(p){
  const els = pageEls(), k = ED.cssW / curP().w;
  let best = null, area = Infinity, near = null, dist = Infinity;
  for(const el of els){
    if(el.off || el.full || el.lock) continue;
    const b = ED.boxes[el.id]; if(!b || b.empty) continue;
    if(p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h){
      const a = b.w * b.h; if(a < area){ area = a; best = el; }
      continue;
    }
    const pad = Math.max(.6, (36 / k - Math.min(b.w, b.h)) / 2);
    if(p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad){
      const dx = Math.max(b.x - p.x, 0, p.x - b.x - b.w), dy = Math.max(b.y - p.y, 0, p.y - b.y - b.h), d = Math.hypot(dx, dy);
      if(d < dist){ dist = d; near = el; }
    }
  }
  if(best && near && area > 400 && dist * k < 10) return near;   // 큰 그림 위의 작은 글은 글을 먼저
  return best || near;
}
function onDown(e){
  if(e.target.closest && e.target.closest("[data-addimg]")) return;
  const st = $("#stage");
  st.setPointerCapture && st.setPointerCapture(e.pointerId);
  PTR.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const el = selEl();
  if(PTR.size === 2 && el){
    const [a, b] = [...PTR.values()];
    G = { mode: "pinch", d0: Math.hypot(a.x - b.x, a.y - b.y), start: { ...el }, moved: true };
    return;
  }
  if(PTR.size > 1) return;
  const p = toMM(e), c0 = { x: e.clientX, y: e.clientY, tol: e.pointerType === "mouse" ? 4 : 10 };
  if(e.target.dataset.rh && el){
    const bx = ED.boxes[el.id], lft = e.target.classList.contains("lft");
    G = { mode: "resize", p0: p, c0: { ...c0, tol: 2 }, start: { ...el }, box: { ...bx }, anchor: lft ? { x: bx.x + bx.w, y: bx.y } : { x: bx.x, y: bx.y }, moved: false };
    return;
  }
  if(ED.photoMove && el && el.type === "img"){
    G = { mode: "photo", p0: p, c0, start: { ...el }, moved: false };
    return;
  }
  const h = hit(p);
  const was = ED.sel;
  if(h){
    if(h.id !== ED.sel){ ED.sel = h.id; ED.photoMove = false; closePane(); vib(); renderTools(); }
    G = { mode: "drag", p0: p, c0, start: { ...h }, box: { ...ED.boxes[h.id] }, moved: false, again: was === h.id };
  } else {
    // 빈 곳: 손을 뗄 때 고른 것을 풀어요 (그 사이 두 번째 손가락이 오면 크기 바꾸기)
    G = { mode: "blank", p0: p, c0, moved: false };
  }
  overlay();
}
let raf = 0;
function onMove(e){
  if(!PTR.has(e.pointerId) || !G) return;
  PTR.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if(G.mode === "blank"){ if(Math.hypot(e.clientX - G.c0.x, e.clientY - G.c0.y) > G.c0.tol) G.moved = true; return; }
  const el = selEl(); if(!el) return;
  const P = curP();
  if(G.mode === "pinch" && PTR.size >= 2){
    const [a, b] = [...PTR.values()];
    scaleEl(el, G.start, Math.hypot(a.x - b.x, a.y - b.y) / (G.d0 || 1));
  } else {
    if(G.mode === "pinch") return;
    if(!G.moved){
      if(Math.hypot(e.clientX - G.c0.x, e.clientY - G.c0.y) < G.c0.tol) return;   // 손가락 떨림은 탭으로
      G.moved = true;   // 처음 누른 자리 기준 그대로: 글이 손가락 밑에 붙어 따라와요
    }
    const p = toMM(e), dx = p.x - G.p0.x, dy = p.y - G.p0.y;
    if(G.mode === "drag"){
      let x = G.start.x + dx, y = G.start.y + dy;
      const ox = G.box.x - G.start.x, oy = G.box.y - G.start.y;
      const cx = x + ox + G.box.w / 2, cy = y + oy + G.box.h / 2;
      const was = ED.gd && ED.gd.v;
      ED.gd = { v: Math.abs(cx - P.w / 2) < 1.2, h: Math.abs(cy - P.h / 2) < 1.2 };
      if(ED.gd.v){ if(!was) vib(); x = P.w / 2 - G.box.w / 2 - ox; }
      if(ED.gd.h) y = P.h / 2 - G.box.h / 2 - oy;
      el.x = r2(x); el.y = r2(y);
    } else if(G.mode === "resize"){
      const a = G.anchor, d0 = Math.hypot(G.p0.x - a.x, G.p0.y - a.y) || 1;
      scaleEl(el, G.start, Math.hypot(p.x - a.x, p.y - a.y) / d0);
    } else if(G.mode === "photo"){
      const img = IMGS[el.src]; if(!img) return;
      const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      const k = Math.max(el.w / iw, el.h / ih) * (el.z || 1);
      el.cx = r2(clamp((G.start.cx != null ? G.start.cx : .5) - dx / (iw * k), 0, 1) * 1000) / 1000;
      el.cy = r2(clamp((G.start.cy != null ? G.start.cy : .5) - dy / (ih * k), 0, 1) * 1000) / 1000;
    }
  }
  if(!raf) raf = requestAnimationFrame(() => { raf = 0; paintStage(); });
}
function onUp(e){
  PTR.delete(e.pointerId);
  if(PTR.size) return;
  const g = G; G = null; ED.gd = null;
  if(!g){ overlay(); return; }
  if(g.mode === "blank"){
    if(!g.moved && ED.sel){ ED.sel = null; closePane(true); ED.photoMove = false; renderTools(); }
    overlay(); return;
  }
  const el = selEl();
  if(g.moved && g.mode !== "pinch" || g.mode === "pinch"){
    if(el && el.st && !isTicket()) D.manual[ED.page] = true;
    edCommit();
  } else if(g.mode === "drag" && g.again && el && el.type === "text"){
    openTextSheet(el);
  } else overlay();
}
// 크기 바꾸기 (손잡이 · 두 손가락 · 슬라이더 공통)
function scaleEl(el, s0, f){
  f = clamp(f, .2, 6);
  if(el.type === "text"){ el.size = r2(clamp(s0.size * f, 4, 90)); return; }
  const P = curP();
  const w = clamp(s0.w * f, 3, P.w * 1.6), k = w / s0.w;
  const cx = s0.x + s0.w / 2, cy = s0.y + (s0.h || s0.w) / 2;
  el.w = r2(w); if(el.h != null) el.h = r2(s0.h * k);
  el.x = r2(cx - el.w / 2); el.y = r2(cy - (el.h != null ? el.h : el.w) / 2);
}

// 키보드 (컴퓨터)
document.addEventListener("keydown", e => {
  if(!$("#stage") || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || "") || $(".sheet-bg")) return;
  const mod = e.metaKey || e.ctrlKey;
  if(mod && e.key.toLowerCase() === "z"){ e.preventDefault(); e.shiftKey ? ACT.redo() : ACT.undo(); return; }
  const el = selEl(); if(!el) return;
  const st = e.shiftKey ? 2 : .5;
  const mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
  if(mv){ e.preventDefault(); el.x = r2(el.x + mv[0]); el.y = r2(el.y + mv[1]); if(el.st && !isTicket()) D.manual[ED.page] = true; clearTimeout(onKeyT); onKeyT = setTimeout(edCommit, 350); paintStage(); }
  else if(e.key === "Delete" || e.key === "Backspace"){ e.preventDefault(); ACT.rm(); }
  else if(e.key === "Escape"){ ED.sel = null; closePane(); edRefresh(); }
});
let onKeyT = 0;

// ===== 도구 줄 =====
function toolsFor(el){
  if(!el){
    const t = [["palette", T.tPalette, ICON.palette], ["fontsAll", T.tFonts, ICON.font], ["addText", T.tAddText, ICON.text], ["addArt", T.tAddArt, ICON.art]];
    if(isTicket()) t.splice(1, 0, ["sides", T.sideColors, ICON.side]);
    if(ED.page === "back" && D.manual.back) t.push(["restack", "자동 정렬", ICON.stack]);
    t.push(["hidden", T.tHidden, ICON.hidden]);
    return t;
  }
  if(el.type === "text") return [["edit", T.tEdit, ICON.edit], ["font", T.tFont, ICON.font], ["size", T.tSize, ICON.size], ["color", T.tColor, ICON.color], ["align", T.tAlign, ICON.align], ["rm", T.tRemove, ICON.remove]];
  if(el.type === "img") return [["photo", el.src === "map" ? "약도" : T.tPhoto, ICON.photo], ["photoMove", T.tPhotoMove, ICON.move], ["size", T.tSize, ICON.size], ["shape", T.tShape, ICON.shape], ["rm", T.tRemove, ICON.remove]];
  if(el.type === "qr") return [["size", T.tSize, ICON.size], ["color", T.tColor, ICON.color], ["rm", T.tRemove, ICON.remove]];
  if(el.type === "rect") return [["size", T.tSize, ICON.size], ["color", T.tColor, ICON.color], ["rm", T.tRemove, ICON.remove]];
  return [["size", T.tSize, ICON.size], ["color", T.tColor, ICON.color], ["shape", T.tShape, ICON.shape], ["rm", T.tRemove, ICON.remove]];
}
function renderTools(){
  const bar = $("#tbar"); if(!bar) return;
  const el = selEl();
  const list = toolsFor(el);
  bar.innerHTML = list.map(([k, l, ic]) => `<button data-a="tool" data-v="${k}" class="${ED.pane === k ? "on" : ""} ${k === "rm" ? "danger" : ""}">${ic}<span>${esc(l)}</span></button>`).join("");
  const pane = $("#pane");
  pane.innerHTML = ED.pane ? `<div class="pane">${paneHTML(ED.pane, el)}</div>` : "";
  drawArtButtons();
}

function rng(label, key, val, min, max, step, unit){
  return `<div class="rng"><label>${esc(label)}</label><button class="pm" data-a="step" data-k="${key}" data-d="-${step}">−</button><input type="range" data-i="${key}" min="${min}" max="${max}" step="${step}" value="${val}"><button class="pm" data-a="step" data-k="${key}" data-d="${step}">+</button><span class="v">${(+val).toFixed(step < 1 ? 1 : 0)}${unit || ""}</span></div>`;
}
const ROLE_KEYS = ["ink", "sub", "accent", "line", "bg"];

function paneHTML(k, el){
  const P = curP();
  const head = t => `<div class="ptitle"><span>${esc(t)}</span><button class="text-btn" data-a="paneClose">${T.close}</button></div>`;
  if(k === "palette"){
    const t = DOC.tplOf(D.tpl);
    const all = [...t.pals.map((p, i) => ({ p, i, own: true }))];
    const seen = new Set(t.pals.map(p => p.bg + p.accent + p.ink));
    TPL.forEach(o => { if(o.id !== t.id) o.pals.forEach(p => { const key = p.bg + p.accent + p.ink; if(seen.has(key)) return; seen.add(key); all.push({ p, own: false, from: o.name }); }); });
    const cards = all.slice(0, 18).map((x, n) => {
      const on = x.own && D.palIdx === x.i && !D.palCustom;
      return `<button class="palcard ${on ? "on" : ""}" data-a="pal" data-n="${n}"><span class="dots3"><i style="background:${x.p.bg}"></i><i style="background:${x.p.accent}"></i><i style="background:${x.p.ink}"></i></span>${esc(x.p.name)}${x.from ? `<small>${esc(x.from)}</small>` : ""}</button>`;
    }).join("");
    ED.palList = all.slice(0, 18).map(x => x.p);
    const roles = (isTicket() ? ROLE_KEYS.concat(["side", "side2"]) : ROLE_KEYS).map(r => `<label class="swl"><input type="color" data-i="pal:${r}" value="${D.pal[r]}"><span>${esc(r === "side" ? D.sideG || T.sideG : r === "side2" ? D.sideB || T.sideB : T.colorRoles[r])}</span></label>`).join("");
    return head(T.tPalette) + `<div class="palcards">${cards}</div><p class="lbl">${T.palCustom}</p><div class="sw-row" style="gap:12px">${roles}</div>`;
  }
  if(k === "fontsAll"){
    return head(T.fontPairs) + `<div class="fonts">${FONT_PAIRS.map((p, i) => {
      const on = Object.keys(p.f).every(r => D.fonts[r] === p.f[r]);
      const nm = (curO().V.groomG || "가나").slice(0, 3);
      return `<button class="${on ? "on" : ""}" data-a="fontPair" data-n="${i}"><b style="font-family:${PAPER.FONTS[p.f.title].css}">${esc(nm)} <span style="font-family:${PAPER.FONTS[p.f.en].css}">Aa</span></b><small>${esc(p.n)}</small></button>`;
    }).join("")}</div>`;
  }
  if(k === "sides"){
    const pairs = [["#4F7BAE", "#C8657E"], ["#2F4C7E", "#6B1E2E"], ["#6F8460", "#C2673F"], ["#2B2B2B", "#8C8C8C"], ["#6EA3D6", "#E2849B"], ["#2747A0", "#D7322E"]];
    return head(T.sideColors) + `<div class="sw-row" style="gap:10px;margin-bottom:12px">${pairs.map((p, i) => `<button class="sw ${D.pal.side === p[0] && D.pal.side2 === p[1] ? "on" : ""}" data-a="sidePair" data-n="${i}" style="background:linear-gradient(90deg,${p[0]} 50%,${p[1]} 50%)" aria-label="색 ${i + 1}"></button>`).join("")}
      <label class="swl"><input type="color" data-i="pal:side" value="${D.pal.side}"><span>${esc(D.sideG || T.sideG)}</span></label>
      <label class="swl"><input type="color" data-i="pal:side2" value="${D.pal.side2 || D.pal.side}"><span>${esc(D.sideB || T.sideB)}</span></label></div>
      <p class="lbl">${T.sideNames}</p><div class="row2"><label class="fld"><input data-i="sideG" value="${esc(D.sideG || T.sideG)}" maxlength="12"></label><label class="fld"><input data-i="sideB" value="${esc(D.sideB || T.sideB)}" maxlength="12"></label></div>
      <p class="note">${T.ticketStamp}</p>`;
  }
  if(k === "addText") return "";
  if(k === "addArt"){
    const pat = pageEls().find(e => e.full && e.type === "art" && !e.off);
    return head(T.tAddArt) + (pat ? `<div class="btnrow" style="margin-bottom:10px"><button class="chip" data-a="rmPattern">${esc(fm(T.rmPattern, { name: PAPER.ART_NAMES[pat.art] || "무늬" }))}</button></div>` : "") + `<div class="arts">${ADD_ARTS.map(([a]) => `<button data-a="addArt" data-v="${a}"><canvas data-art="${a}" width="80" height="80"></canvas>${esc(PAPER.ART_NAMES[a] || a)}</button>`).join("")}</div>`;
  }
  if(k === "hidden"){
    const off = pageEls().filter(e => e.off);
    if(!off.length) return head(T.tHidden) + `<p class="note">${T.hiddenNone}</p>`;
    const o = curO();
    return head(T.tHidden) + off.map(e => `<div class="toggle" style="border-bottom:1px solid var(--line)"><span>${esc(e.type === "text" ? (o.text(e) || e.t).split("\n")[0].slice(0, 24) : e.type === "art" ? PAPER.ART_NAMES[e.art] || e.art : e.type === "qr" ? "지도 QR" : e.src === "photo" ? "사진" : "그림")}</span><button class="chip" data-a="unhide" data-id="${e.id}">${T.hiddenBack}</button></div>`).join("");
  }
  if(!el) return "";
  if(k === "font"){
    const groups = {};
    Object.entries(PAPER.FONTS).forEach(([id, f]) => { (groups[f.kind] = groups[f.kind] || []).push([id, f]); });
    const cur = DOC.eff(el, D.fonts).font;
    const kinds = Object.keys(groups);
    if(!ED.fontKind || !groups[ED.fontKind]) ED.fontKind = (PAPER.FONTS[cur] || {}).kind || kinds[0];
    const txt = (curO().text(el) || "").replace(/\s+/g, " ").trim();
    const sample = kind => /영문|필기체/.test(kind) ? (/[A-Za-z]/.test(txt) ? txt.slice(0, 7) : "Aa Bb") : (/[가-힣]/.test(txt) ? txt.slice(0, 5) : "가나다");
    return head(T.tFont) + `<div class="chips">${kinds.map(kd => `<button class="chip ${kd === ED.fontKind ? "on" : ""}" data-a="fontKind" data-v="${esc(kd)}">${esc(T.fontKinds[kd] || kd)}</button>`).join("")}</div>`
      + `<div class="fonts">${groups[ED.fontKind].map(([id, f]) => `<button class="${cur === id ? "on" : ""}" data-a="font" data-v="${id}"><b style="font-family:${f.css}">${esc(sample(ED.fontKind))}</b><small>${esc(f.name)}</small></button>`).join("")}</div>`;
  }
  if(k === "size"){
    let h = head(T.tSize);
    if(el.type === "text") h += rng(T.sizeLabel, "size", el.size, 4, 72, .5, "pt");
    else {
      h += rng(T.artSize, "w", el.w, 3, Math.round(P.w * 1.5), 1, "mm");
      if(el.type === "art" && !el.full) h += rng("선 굵기", "lw", el.lw || .28, .1, 1.5, .05, "");
    }
    h += `<p class="lbl">${T.moveLabel}</p><div style="display:flex;gap:14px;align-items:center;justify-content:center"><div class="nudge">
      <span></span><button data-a="nudge" data-v="0,-1" aria-label="위">↑</button><span></span>
      <button data-a="nudge" data-v="-1,0" aria-label="왼쪽">←</button><button data-a="nudge" data-v="0,1" aria-label="아래">↓</button><button data-a="nudge" data-v="1,0" aria-label="오른쪽">→</button></div>
      <div style="display:flex;flex-direction:column;gap:6px"><button class="chip" data-a="center">${T.center}</button></div></div>
      <p class="lbl">${T.zLabel}</p><div class="btnrow"><button class="chip" data-a="z" data-v="99">${T.front}</button><button class="chip" data-a="z" data-v="-1">${T.backward}</button></div>`;
    return h;
  }
  if(k === "color"){
    const keys = (isTicket() ? ["side"] : []).concat(ROLE_KEYS);
    const cur = el.type === "qr" ? (el.color || "ink") : (el.color || (el.type === "text" ? "ink" : "accent"));
    const pal = curO().pal;
    return head(T.tColor) + `<div class="sw-row" style="gap:12px">${keys.map(r => `<button class="swl" data-a="color" data-v="${r}"><span class="sw ${cur === r ? "on" : ""}" style="background:${pal[r]};display:block"></span>${esc(r === "side" ? "구분 색" : T.colorRoles[r])}</button>`).join("")}
      <label class="swl"><input type="color" data-i="elColor" value="${/^#/.test(cur) ? cur : pal[cur] || "#333333"}"><span>직접</span></label></div>`
      + (el.type === "qr" ? `<p class="note">${T.qrEditNote} 진한 색이어야 잘 찍혀요.</p>` : "");
  }
  if(k === "align"){
    return head(T.tAlign) + `<div class="btnrow">${[["left", T.alignL], ["center", T.alignC], ["right", T.alignR]].map(([v, l]) => `<button class="chip ${(el.align || "left") === v ? "on" : ""}" data-a="align" data-v="${v}">${l}</button>`).join("")}<button class="chip ${(el.wt || 400) >= 600 ? "on" : ""}" data-a="bold">${T.bold}</button></div>`
      + rng(T.tracking, "ls", el.ls || 0, -50, 600, 10, "") + rng(T.leading, "lh", el.lh || 1.5, .9, 2.6, .05, "");
  }
  if(k === "shape"){
    if(el.type === "img"){
      return head(T.tShape) + `<div class="btnrow">${[["", "네모"], ["arch", "아치"], ["circle", "타원"]].map(([v, l]) => `<button class="chip ${(el.shape || "") === v ? "on" : ""}" data-a="imgShape" data-v="${v}">${l}</button>`).join("")}</div>`
        + (el.src === "photo" ? `<div class="toggle"><span>${T.photoGray}</span><input type="checkbox" data-i="gray" ${el.gray ? "checked" : ""}></div>` : "");
    }
    let h = head(T.tShape) + `<div class="btnrow">`;
    if(FILL_OK.includes(el.art)) h += `<button class="chip ${el.style !== "fill" ? "on" : ""}" data-a="artStyle" data-v="line">선</button><button class="chip ${el.style === "fill" ? "on" : ""}" data-a="artStyle" data-v="fill">채움</button>`;
    h += `<button class="chip" data-a="flip" data-v="x">좌우 뒤집기</button><button class="chip" data-a="flip" data-v="y">위아래 뒤집기</button></div>`;
    h += rng("돌리기", "rot", el.rot || 0, -180, 180, 5, "°") + rng("진하기", "op", el.op != null ? el.op : 1, .1, 1, .05, "");
    return h;
  }
  if(k === "photo"){
    const img = IMGS[el.src];
    let low = "";
    if(img){ const dpi = Math.round(Math.min((img.naturalWidth || img.width) / (el.w / 25.4), (img.naturalHeight || img.height) / (el.h / 25.4)) / (el.z || 1)); if(dpi < 200) low = `<p class="note warn">${fm(T.photoLow, { dpi })}</p>`; }
    return head(el.src === "map" ? "약도 그림" : T.tPhoto) + `<label class="filebtn">${ICON.photo}<span>${img ? (el.src === "map" ? T.mapChange : T.photoChange) : (el.src === "map" ? T.mapPick : T.photoPick)}</span><input type="file" accept="image/*" class="vh" data-file="${el.src}"></label>${low}<p class="note">${T.photoNote}</p>`;
  }
  if(k === "photoMove"){
    return head(T.tPhotoMove) + `<p class="note" style="margin:0 0 10px">${T.photoMoveHint}</p>` + rng(T.photoZoom, "z", el.z || 1, 1, 4, .05, "×");
  }
  return "";
}

// 장식 고르기 칸의 작은 그림
function drawArtButtons(){
  $$("canvas[data-art]").forEach(c => {
    const a = c.dataset.art, ctx = c.getContext("2d"), pal = curO().pal;
    ctx.clearRect(0, 0, 80, 80);
    const def = ADD_ARTS.find(x => x[0] === a) || [a, 20, 20];
    let w = def[1] || 30, h = def[2] || 30; const k = 64 / Math.max(w, h); w *= k; h *= k;
    PAPER.drawPage(ctx, { w: 80, h: 80, els: [{ id: "x", type: "art", art: a, x: (80 - w) / 2, y: (80 - h) / 2, w, h, lw: 1.6, d: a === "gingham" ? 8 : a === "polka" ? 16 : undefined }] }, { s: 1, pal: { ...pal, bg: "rgba(0,0,0,0)" } });
  });
}

// 글 고치기 창 위: 고치는 글 둘레만 크게 (창이 카드를 가려도 바뀌는 게 보이게)
function paintTxPrev(){
  const c = $("#txPrev"); if(!c || !ED.txt) return;
  const P = curP(), o = curO(), e = P.els.find(x => x.id === ED.txt.id); if(!e) return;
  const t = o.text(e); const b = t ? tightBox(e, t) : { x: e.x, y: e.y, w: e.w || 20, h: 6 };
  const m = 4, rx = Math.max(0, b.x - m), ry = Math.max(0, b.y - m), rw = Math.min(P.w - rx, b.w + 2 * m), rh = Math.min(P.h - ry, b.h + 2 * m);
  const box = c.parentElement.clientWidth || 320, cssW = Math.min(box, 120 * rw / rh), cssH = cssW * rh / rw;
  const dpr = Math.min(3, devicePixelRatio || 1), s = cssW * dpr / rw;
  c.style.width = cssW + "px"; c.style.height = cssH + "px"; c.width = Math.round(cssW * dpr); c.height = Math.round(cssH * dpr);
  const ctx = c.getContext("2d"); ctx.save(); ctx.translate(-rx * s, -ry * s);
  PAPER.drawPage(ctx, P, { ...o, s }); ctx.restore();
}
// 도구 창: 열면 휴대폰 '뒤로'가 창을 닫게 기록을 하나 남겨요
function openPane(k){
  if(!ED.pane && innerWidth < 900) history.pushState(Object.assign({}, history.state, { pane: true }), "");
  ED.pane = k;
}
function closePane(){
  if(!ED.pane) return;
  ED.pane = "";
  if(history.state && history.state.pane && !history.state.sheet){ ED.skipPop = true; history.back(); }
}

// ===== 글 고치기 창 =====
const LINK_LABEL = { groom: "신랑 이름", groomG: "신랑 이름", bride: "신부 이름", brideG: "신부 이름", greet: "인사말", traffic: "교통 안내", addr: "주소", place: "예식장", hall: "예식장", room: "홀 이름", parentsG: "혼주 성함", parentsB: "혼주 성함" };
const DIRECT = ["greet", "traffic", "addr", "groom", "bride", "hall", "room"];
function openTextSheet(el){
  const keys = FIELDS.keys(el.t0 || el.t);
  const direct = !el.lit && keys.length === 1 && el.t.trim() === "{" + keys[0] + "}" && DIRECT.includes(keys[0]) ? keys[0] : "";
  const V = curO().V;
  const val = direct ? (D.info[direct] || "") : (el.lit ? el.t : FIELDS.fill(el.t, V));
  const what = [...new Set(keys.map(k => LINK_LABEL[k] || (/date|day|month|year|dow|mm|dd|time/i.test(k) ? "날짜·시간" : "내용")))].join(", ");
  ED.txt = { id: el.id, direct, t0: el.t0 || el.t, hadTokens: keys.length > 0 };
  openSheet(`<h3>${T.editTitle}</h3><div class="txprev"><canvas id="txPrev"></canvas></div>
    ${keys.length && !direct && !el.lit ? `<p class="note" style="margin:0 0 8px">${esc(fm(T.editLinked, { what }))}</p>` : ""}
    ${direct ? `<p class="note" style="margin:0 0 8px">'내용'의 ${esc(LINK_LABEL[direct])}과 같이 바뀌어요.</p>` : ""}
    <label class="fld"><textarea id="edtx" rows="${Math.min(8, Math.max(2, val.split("\n").length + 1))}">${esc(val)}</textarea></label>
    ${el.lit && el.t0 ? `<button class="btn ghost" data-a="relink" style="margin-bottom:8px">${T.editRelink}</button>` : ""}
    <button class="btn main" data-a="txDone">${T.editDone}</button>`, { onClose: () => edCommit() });
  const ta = $("#edtx");
  ta.addEventListener("input", () => {
    const e2 = pageEls().find(x => x.id === ED.txt.id); if(!e2) return;
    if(ED.txt.direct){ D.info[ED.txt.direct] = ta.value; }
    else if(ED.txt.hadTokens){ if(!e2.lit){ e2.t0 = e2.t; } e2.t = ta.value; e2.lit = true; }
    else e2.t = ta.value;
    if(ED.page === "back" && !D.manual.back) ED.over = DOC.restack(D, "back");
    paintStage(); paintTxPrev(); save();
  });
  paintTxPrev();
  setTimeout(() => { ta.focus(); if(el.t === T.addTextDefault) ta.select(); }, 250);
}

// ===== 편집기 동작 (app.js의 ACT에 합쳐져요) =====
const ED_ACT = {
  edPage(b){ ED.page = b.dataset.v; D.edPage = ED.page; save(); ED.sel = null; ED.over = 0; closePane(); ED.photoMove = false; $$(".edtop .seg button").forEach(x => x.classList.toggle("on", x.dataset.v === ED.page)); edRefresh(); },
  edSide(b){ ED.side = b.dataset.v; $$(".edtop .seg button").forEach(x => x.classList.toggle("on", x.dataset.v === ED.side)); paintStage(); },
  undo(){ if(HIST.i > 0){ const pg = HIST.pg[HIST.i]; HIST.i--; applyHist(HIST.list[HIST.i], pg); } },
  redo(){ if(HIST.i < HIST.list.length - 1){ HIST.i++; applyHist(HIST.list[HIST.i], HIST.pg[HIST.i]); } },
  guides(b){ ED.guides = !ED.guides; b.classList.toggle("on", ED.guides); b.setAttribute("aria-pressed", ED.guides); overlay(); },
  tool(b){
    const k = b.dataset.v;
    if(k === "rm") return ED_ACT.rm();
    if(k === "edit") return openTextSheet(selEl());
    if(k === "addText") return ED_ACT.addText();
    if(k === "restack"){ D.manual.back = false; DOC.restack(D, "back"); toast("뒷면 글을 다시 가지런히 놓았어요."); return edCommit(); }
    if(ED.pane === k){ ED.photoMove = false; closePane(); edRefresh(); return; }
    ED.photoMove = k === "photoMove";
    openPane(k);
    edRefresh();
  },
  paneClose(){ ED.photoMove = false; closePane(); edRefresh(); },
  fontKind(b){ ED.fontKind = b.dataset.v; renderTools(); },
  rm(){
    const el = selEl(); if(!el) return;
    el.off = true; ED.sel = null; closePane(true); ED.photoMove = false; edCommit();
    toast(T.removed, () => { el.off = false; ED.sel = el.id; edCommit(); });
  },
  unhide(b){ const el = pageEls().find(e => e.id === b.dataset.id); if(el){ el.off = false; ED.sel = el.full ? null : el.id; closePane(); edCommit(); } },
  pal(b){ const p = ED.palList[+b.dataset.n]; if(!p) return; const t = DOC.tplOf(D.tpl); const i = t.pals.indexOf(p); D.pal = DOC.clone(p); D.palIdx = i; D.palCustom = i < 0; edCommit(); },
  fontPair(b){ const p = FONT_PAIRS[+b.dataset.n]; D.fonts = { ...p.f }; Object.values(D.pages).forEach(list => list.forEach(e => { if(e.fontUser){ delete e.font; delete e.fontUser; } })); edCommit(); },
  sidePair(b){ const p = [["#4F7BAE", "#C8657E"], ["#2F4C7E", "#6B1E2E"], ["#6F8460", "#C2673F"], ["#2B2B2B", "#8C8C8C"], ["#6EA3D6", "#E2849B"], ["#2747A0", "#D7322E"]][+b.dataset.n]; D.pal.side = p[0]; D.pal.side2 = p[1]; edCommit(); },
  font(b){ const el = selEl(); if(!el) return; el.font = b.dataset.v; el.fontUser = true; edCommit(); },
  color(b){ const el = selEl(); if(!el) return; el.color = b.dataset.v; edCommit(); },
  align(b){ const el = selEl(); if(!el) return; el.align = b.dataset.v; edCommit(); },
  bold(){ const el = selEl(); if(!el) return; el.wt = (el.wt || 400) >= 600 ? 400 : 700; edCommit(); },
  artStyle(b){ const el = selEl(); if(!el) return; el.style = b.dataset.v === "fill" ? "fill" : ""; edCommit(); },
  flip(b){ const el = selEl(); if(!el) return; if(b.dataset.v === "x") el.flip = !el.flip; else el.flipY = !el.flipY; edCommit(); },
  imgShape(b){ const el = selEl(); if(!el) return; el.shape = b.dataset.v || undefined; edCommit(); },
  nudge(b){ const el = selEl(); if(!el) return; const [dx, dy] = b.dataset.v.split(",").map(Number); el.x = r2(el.x + dx); el.y = r2(el.y + dy); if(el.st && !isTicket()) D.manual[ED.page] = true; edCommit(); },
  center(){ const el = selEl(), b = el && ED.boxes[el.id]; if(!b) return; el.x = r2(curP().w / 2 - b.w / 2 - (b.x - el.x)); edCommit(); },
  z(b){ const list = pageEls(), i = list.findIndex(e => e.id === ED.sel); if(i < 0) return; const j = clamp(i + +b.dataset.v, 0, list.length - 1); const [x] = list.splice(i, 1); list.splice(j, 0, x); edCommit(); },
  step(b){ const el = selEl(), k = b.dataset.k; if(!el) return; const inp = $(`input[data-i="${k}"]`); const v = clamp((+inp.value) + parseFloat(b.dataset.d), +inp.min, +inp.max); inp.value = v; setVal(el, k, v); edCommit(); },
  addText(){
    const P = curP(), tk = isTicket();
    const el = { id: "u" + Date.now().toString(36), type: "text", t: T.addTextDefault, role: "body", size: tk ? 7 : 9, align: "center", color: "ink", lh: 1.5, x: tk ? 9 : 9, y: P.h / 2 - 3, w: P.w - (tk ? 18 : 18) };
    pageEls().push(el); ED.sel = el.id; ED.pane = ""; edCommit(); openTextSheet(el);
  },
  rmPattern(){
    pageEls().forEach(e => { if(e.full && e.type === "art" && !e.off) e.off = true; });
    closePane(); edCommit(); toast(T.rmPatternDone);
  },
  addArt(b){
    const a = b.dataset.v, P = curP(), def = ADD_ARTS.find(x => x[0] === a);
    if(a === "gingham" || a === "polka"){
      const same = pageEls().find(e => e.full && e.art === a && !e.off);
      if(same) return ED_ACT.rmPattern();
      pageEls().forEach(e => { if(e.full && e.type === "art" && !e.off) e.off = true; });   // 무늬는 한 장에 하나
    }
    let el;
    if(a === "gingham" || a === "polka") el = { id: "u" + Date.now().toString(36), type: "art", art: a, full: true, x: 0, y: 0, w: P.w, h: P.h, color: "line", op: .35, d: a === "gingham" ? 5 : 8 };
    else { const w = Math.min(def[1], P.w - 10), h = def[2] * w / def[1]; el = { id: "u" + Date.now().toString(36), type: "art", art: a, x: r2((P.w - w) / 2), y: r2((P.h - h) / 2), w, h, color: "accent", lw: .28 }; }
    if(el.full) pageEls().unshift(el); else pageEls().push(el);
    ED.sel = el.full ? null : el.id;
    if(el.full) closePane(); else ED.pane = "size";
    edCommit();
  },
  relink(){ const el = pageEls().find(x => x.id === (ED.txt || {}).id); if(el && el.t0){ el.t = el.t0; delete el.lit; delete el.t0; } closeSheet(); }
  ,txDone(){ closeSheet(); }
};

// 슬라이더 · 색 · 글 입력
function setVal(el, k, v){
  if(k === "size") el.size = r2(v);
  else if(k === "w"){ const s0 = { ...el }; scaleEl(el, s0, v / s0.w); }
  else if(k === "lw") el.lw = r2(v);
  else if(k === "ls") el.ls = Math.round(v);
  else if(k === "lh") el.lh = r2(v);
  else if(k === "rot") el.rot = Math.round(v);
  else if(k === "op") el.op = r2(v);
  else if(k === "z") el.z = r2(v);
  const out = $(`input[data-i="${k}"]`); if(out && out.nextElementSibling && out.nextElementSibling.nextElementSibling) out.nextElementSibling.nextElementSibling.textContent = (+v).toFixed(String(out.step).includes(".") ? 1 : 0) + (k === "size" ? "pt" : k === "w" ? "mm" : k === "rot" ? "°" : k === "z" ? "×" : "");
}
let inT = 0;
function edInput(t){
  const k = t.dataset.i, el = selEl();
  if(k.startsWith("pal:")){ D.pal[k.slice(4)] = t.value; D.palCustom = true; D.touched = true; paintStage(); clearTimeout(inT); inT = setTimeout(() => { pushHist(); save(); }, 400); return true; }
  if(k === "sideG" || k === "sideB"){ D[k] = t.value.trim() || (k === "sideG" ? T.sideG : T.sideB); D.touched = true; paintStage(); const segs = $$(".edtop .seg button"); if(segs.length === 2) segs[k === "sideG" ? 0 : 1].textContent = D[k]; clearTimeout(inT); inT = setTimeout(() => { pushHist(); save(); }, 400); return true; }
  if(!el) return false;
  if(k === "elColor"){ el.color = t.value; paintStage(); clearTimeout(inT); inT = setTimeout(() => { pushHist(); save(); }, 400); return true; }
  if(k === "gray"){ el.gray = t.checked; edCommit(); return true; }
  if(["size", "w", "lw", "ls", "lh", "rot", "op", "z"].includes(k)){ setVal(el, k, +t.value); paintStage(); clearTimeout(inT); inT = setTimeout(() => { pushHist(); save(); }, 350); return true; }
  return false;
}

window.addEventListener("resize", () => { if($("#stage")){ fitStage(); paintStage(); } });
