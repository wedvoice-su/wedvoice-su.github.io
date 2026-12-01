// 하객 사진 받기 57: 결혼식 날 하객이 찍은 사진을 QR 하나로 신랑신부 구글 드라이브에 모아요.
// 화면이 둘이에요. 주소에 ?to=… 가 있으면 하객이 사진을 올리는 화면, 없으면 신랑신부가 설정하고 QR을 만드는 화면.
// 사진은 하객 폰에서 신랑신부 구글 계정의 프로그램(gs/Code.js)으로 바로 가요. 이 사이트로는 아무것도 오지 않아요.
// 글 text.js · QR 그리기 qr.js · 공통 기능 shared/common.js · 기획 docs/하객-사진-QR/기획.md

// ===== 공개 설정 ==========================================
// 공개 전에는 false. 미리 보려면 주소 뒤에 ?preview 를 붙여요. (예: …/share-the-love/?preview)
// 하객 화면(?to=…)은 이 스위치와 상관없이 언제나 열려요. QR을 받은 하객은 들어와야 하니까요.
const OPEN = false;
// 원본 스프레드시트의 번호(주소의 /d/ 뒤 글자). 비어 있으면 "내 구글에 복사하기"가 꺼져 있어요.
// 사회자용 계정의 "하객 사진 받기" (프로그램 1판이 붙어 있음 · 링크가 있는 모든 사용자 · 뷰어). 지우거나 공유를 끄면 모두의 복사 버튼이 멈춰요. (2026-12-01)
const TEMPLATE = "1vsJff7mS6NUV98xdxzf2DorfY6eOQ6WPwwBiF1p8BiI";
// =========================================================

const KEY = "share-the-love.v1";
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
const fm = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o && o[k] != null ? o[k] : ""));
const br = (s) => esc(s).replace(/\n/g, "<br>");
const bold = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
const qs = new URLSearchParams(location.search);
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);       // 내 컴퓨터에서 시험할 때만 참
const PREVIEW = (location.search + location.hash).toLowerCase().includes("preview");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mb = (n) => n < 1048576 ? (n > 0 ? Math.max(1, Math.round(n / 1024)) : 0) + "KB" : (n >= 10485760 ? Math.round(n / 1048576) : Math.round(n / 104857.6) / 10) + "MB";
const DRIVE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 9.2 4.5 4.5 0 0 0 7 18z"/><path d="M12 11v4M10 13h4"/></svg>';
const LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

// 이름은 QR이 촘촘해지지 않게 짧은 글자로 바꿔서 주소에 넣어요 (한글 그대로 넣으면 세 배쯤 길어져요)
const b64 = {
  enc: (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  dec: (s) => { try { return new TextDecoder().decode(Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))); } catch (e) { return ""; } }
};

// ===== 받는 프로그램과 말하기 =====
function apiFromId(id) { return "https://script.google.com/macros/s/" + id + "/exec"; }
async function call(url, opt, ms) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms || 30000);
  try {
    const r = await fetch(url, Object.assign({ redirect: "follow", credentials: "omit", signal: ac.signal }, opt));
    const text = await r.text();
    try { return JSON.parse(text); } catch (e) { throw new Error("글자가 아닌 답 (" + r.status + ")"); }
  } catch (e) {
    if (e && e.name === "AbortError") throw new Error("시간 초과");
    throw e;
  } finally { clearTimeout(timer); }
}
// 머리말을 더 붙이면 브라우저가 "먼저 물어보기"를 하는데 구글 쪽이 거기에 답하지 않아요. 그래서 글자 그대로만 보내요.
const apiGet = (api, params, ms) => call(api + "?" + new URLSearchParams(Object.assign({ t: Date.now() }, params)), { method: "GET" }, ms);
const apiPost = (api, params, body, ms) => call(api + "?" + new URLSearchParams(params), { method: "POST", body, headers: { "Content-Type": "text/plain;charset=utf-8" } }, ms);

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) {
    const box = document.createElement("textarea");
    box.className = "vh"; document.body.appendChild(box);
    box.value = text; box.focus(); box.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e2) { ok = false; }
    box.remove();
    return ok;
  }
}
// 휴대폰은 공유 창(사진 앱에 저장 · 카톡으로 보내기), 컴퓨터는 파일로 내려받기
async function saveFile(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (e) { if (e && e.name === "AbortError") return false; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}

// ═════════ 신랑신부 화면 ═════════

function load() { try { const d = JSON.parse(localStorage.getItem(KEY)); return d && typeof d === "object" ? d : {}; } catch (e) { return {}; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 저장 못 해도 화면은 돼요 */ } }
let S = load();
const tplId = () => TEMPLATE || (PREVIEW ? (S.template || "") : "");
const style = () => (QR.STYLES[S.style] ? S.style : "square");
function guestLink() {
  const n = (S.names || "").trim();
  return location.origin + location.pathname + "?to=" + encodeURIComponent(S.id) + (S.id === "local" ? "&api=" + encodeURIComponent(S.api) : "") + (n ? "&n=" + b64.enc(n) : "");
}

let screen = "";
function go(sc) { history.pushState({ sc }, ""); render(sc); }
function render(sc) {
  if (sc === "qr" && !S.id) sc = "home";
  screen = sc;
  ({ home, how, s1, s2, s3, qr })[sc]();
  window.scrollTo(0, 0);
}
window.addEventListener("popstate", (e) => { if (!guestMode) render(e.state && e.state.sc ? e.state.sc : "home"); });
function topBar(step) {
  return `<div class="top"><button class="top-btn" id="back">${esc(T.back)}</button><span class="count">${step ? esc(fm(T.stepOf, { i: step })) : esc(T.name)}</span></div>`;
}
function bindBack() { $("#back").onclick = () => history.back(); }
function shot(img, w, h, alt) {
  return `<a class="shot" href="guide/${img}.webp" target="_blank" rel="noopener"><img src="guide/${img}.webp" width="${w}" height="${h}" loading="lazy" alt="${esc(alt)}"></a>`;
}

function home() {
  document.body.classList.add("is-cover");
  app.className = "wrap cover";
  const done = !!S.id;
  app.innerHTML = `
    ${brandLogo()}
    <p class="for">${esc(T.kicker)}</p>
    <h1>${br(T.title)}</h1>
    <div class="bar"></div>
    <p class="lead">${esc(T.lead)}</p>
    <div class="pick">
      ${done ? `<button id="resume"><span>${esc(T.resume)}</span><span class="q">${esc(T.resumeQ)}</span></button>`
             : `<button id="start"><span>${esc(T.start)}</span><span class="q">${esc(T.startQ)}</span></button>`}
    </div>
    <p class="note">${esc(T.note)}</p>
    ${done ? `<div class="reset"><button class="text-btn cover-link" id="reset">${esc(T.restart)}</button>
      <div class="reset-ask" id="resetAsk" hidden><p>${esc(T.restartAsk)}</p>
      <div class="reset-btns"><button class="chip-btn" id="resetYes">${esc(T.restartYes)}</button><button class="chip-btn" id="resetNo">${esc(T.restartNo)}</button></div></div></div>` : ""}
    ${foot()}`;
  if (done) {
    $("#resume").onclick = () => go("qr");
    $("#reset").onclick = () => { $("#resetAsk").hidden = false; $("#reset").hidden = true; $("#resetYes").focus(); };
    $("#resetNo").onclick = () => { $("#resetAsk").hidden = true; $("#reset").hidden = false; };
    $("#resetYes").onclick = () => { S = S.template ? { template: S.template } : {}; save(); render("home"); };
  } else $("#start").onclick = () => go("how");
}

function how() {
  document.body.classList.remove("is-cover");
  app.className = "wrap step";
  const phone = matchMedia("(pointer: coarse)").matches && screen_w() < 760;
  const self = location.origin + location.pathname + (PREVIEW ? "?preview" : "");
  app.innerHTML = `
    ${topBar(0)}
    <h2 class="question">${br(T.howTitle)}</h2>
    <div class="store" role="note">
      <b>${DRIVE}<span>${esc(T.storeTitle)}</span></b>
      <p>${esc(T.storeText)}</p>
      <p class="strong">${esc(T.storeNew)}</p>
      <a class="btn line" href="https://drive.google.com/settings/storage" target="_blank" rel="noopener">${esc(T.storeBtn)}</a>
      <p class="small">${esc(T.storeTip)}</p>
    </div>
    ${phone ? `<div class="warn first"><b>${esc(T.phoneTitle)}</b><p>${esc(T.phoneText)}</p></div>` : ""}
    <ol class="flow">${T.how.map(([h, p], i) => `<li><b>${i + 1}</b><div><strong>${esc(h)}</strong><span>${esc(p)}</span></div></li>`).join("")}</ol>
    <div class="sec"><h3>${esc(T.needTitle)}</h3><ul class="need">${T.need.map((n) => `<li>${esc(n)}</li>`).join("")}</ul><p class="hint2 after">${esc(T.howLead)}</p></div>
    <div class="dock">${phone
      ? `<button class="btn main" id="selfCopy">${esc(T.phoneCopy)}</button><p class="msg" id="selfMsg" role="status"></p>`
      : `<button class="btn main" id="next">${esc(T.howGo)}</button>`}</div>
    ${phone ? `<button class="text-btn btn-link" id="next">${esc(T.phoneGo)}</button>` : ""}
    <button class="text-btn btn-link" id="have">${esc(T.haveLink)}</button>`;
  bindBack();
  $("#next").onclick = () => go("s1");
  $("#have").onclick = () => go("s3");
  if (phone) $("#selfCopy").onclick = async () => {
    if (navigator.share) {                               // 공유 창: 카톡 "나와의 채팅" 등으로 보내기
      try { await navigator.share({ title: T.name, url: self }); return; }
      catch (e) { if (e && e.name === "AbortError") return; }
    }
    $("#selfMsg").textContent = (await copyText(self)) ? T.phoneCopied : self;
  };
}
function screen_w() { return window.innerWidth || document.documentElement.clientWidth || 0; }

function s1() {
  document.body.classList.remove("is-cover");
  app.className = "wrap step";
  const id = tplId();
  app.innerHTML = `
    ${topBar(1)}
    <h2 class="question">${br(T.s1Title)}</h2>
    <p class="lead2">${esc(T.s1Lead)}</p>
    <p class="safe">${LOCK}<span>${esc(T.s1Safe)}</span></p>
    <div class="sec">
      ${id ? `<a class="btn main" id="copyBtn" href="https://docs.google.com/spreadsheets/d/${esc(id)}/copy" target="_blank" rel="noopener">${esc(T.copyBtn)}</a>`
           : `<button class="btn main" disabled>${esc(T.copyBtn)}</button><p class="hint2 after">${esc(T.s1NoTpl)}</p>`}
      <p class="hint2 after">${esc(T.s1After)}</p>
      ${shot("1-copy", 1000, 400, T.s1Alt)}
      <p class="hint2 after">${esc(T.s1Vessel)}</p>
    </div>
    ${!TEMPLATE && PREVIEW ? `<div class="warn mc"><b>${esc(T.mcTitle)}</b><p>${esc(T.mcText)}</p>
      <input class="field" id="tplIn" inputmode="url" autocomplete="off" spellcheck="false" placeholder="${esc(T.mcPh)}">
      <button class="btn line" id="tplSave">${esc(T.mcSave)}</button><p class="msg" id="tplMsg" role="status"></p></div>` : ""}
    <div class="dock"><button class="btn main" id="next">${esc(T.s1Next)}</button></div>`;
  bindBack();
  $("#next").onclick = () => go("s2");
  const ts = $("#tplSave");
  if (ts) ts.onclick = () => {
    const m = /docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,})/.exec($("#tplIn").value);
    if (!m) { $("#tplMsg").textContent = T.mcBad; return; }
    S.template = m[1]; save(); render("s1");
  };
}

function s2() {
  document.body.classList.remove("is-cover");
  app.className = "wrap step";
  app.innerHTML = `
    ${topBar(2)}
    <h2 class="question">${br(T.s2Title)}</h2>
    <p class="lead2">${esc(T.s2Lead)}</p>
    <p class="note2">${esc(T.s2Keep)}</p>
    <ol class="steps">${T.deploy.map((d) => `<li><p>${bold(d.t)}</p>${shot(d.img, d.w, d.h, d.alt)}${d.s ? `<small>${esc(d.s)}</small>` : ""}</li>`).join("")}</ol>
    <details class="fold"><summary>${esc(T.troubleTitle)}</summary>
      ${T.trouble.map(([h, p]) => `<div class="tr"><b>${esc(h)}</b><p>${esc(p)}</p></div>`).join("")}</details>
    <div class="dock"><button class="btn main" id="next">${esc(T.s2Next)}</button></div>`;
  bindBack();
  $("#next").onclick = () => go("s3");
}

// 붙여 넣은 글에서 받는 곳을 알아내요. 웹 앱 주소도, 우리 하객 링크도 받아요.
function readTarget(text) {
  const s = String(text || "").trim();
  if (!s) return { why: T.eEmpty };
  if (LOCAL && /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(s) && s.indexOf("/macros/") > 0) return { id: "local", api: s.split("?")[0] };
  const to = /[?&]to=([\w-]{30,200})(?:&|$)/.exec(s);
  if (to) return { id: to[1], api: apiFromId(to[1]) };
  if (/\/dev(\?|$)/.test(s)) return { why: T.eDev };
  if (/docs\.google\.com\/spreadsheets/.test(s)) return { why: T.eSheet };
  if (/script\.google\.com\/.*(\/edit|\/projects\/)/.test(s)) return { why: T.eEdit };
  const m = /\/s\/([\w-]{30,200})(?:\/|$)/.exec(s) || /^([\w-]{30,200})$/.exec(s);
  if (!m) return { why: T.eShape };
  return { id: m[1], api: apiFromId(m[1]) };
}

function s3() {
  document.body.classList.remove("is-cover");
  app.className = "wrap step";
  app.innerHTML = `
    ${topBar(3)}
    <h2 class="question">${br(T.s3Title)}</h2>
    <p class="lead2">${esc(T.s3Lead)}</p>
    <div class="sec">
      <input class="field" id="urlIn" inputmode="url" autocomplete="off" spellcheck="false" aria-label="${esc(T.s3Title.replace(/\n/g, " "))}" placeholder="${esc(T.urlPh)}">
      <button class="btn main" id="connect">${esc(T.connect)}</button>
      <div class="err" id="cErr" role="alert" hidden></div>
    </div>
    <div class="sec okbox" id="okBox" hidden><div class="mark">✓</div><h3>${esc(T.okTitle)}</h3><p id="okText"></p>
      <button class="btn main" id="toQr">${esc(T.toQr)}</button></div>`;
  bindBack();
  const fail = (msg, small) => {
    const el = $("#cErr"); el.hidden = false; el.innerHTML = "";
    const b = document.createElement("b"); b.textContent = msg; el.append(b);
    if (small) { const p = document.createElement("p"); p.textContent = small; el.append(p); }
  };
  async function connect() {
    const t = readTarget($("#urlIn").value);
    if (!t.api) return fail(t.why);
    const btn = $("#connect");
    btn.disabled = true; btn.textContent = T.connecting; $("#cErr").hidden = true;
    try {
      const r = await apiGet(t.api, { check: 1 }, 40000);
      if (r && r.ok && r.app === "guest-photos") {
        S.id = t.id; S.api = t.api; S.max = r.maxFileMb || 35; save();
        $("#okText").textContent = fm(T.okText, { folder: r.folder || "결혼식 하객 사진" });
        $("#okBox").hidden = false;
        $("#okBox").scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
        $("#toQr").focus({ preventScroll: true });
      } else if (r && r.ok === false) fail(T.eDrive, String(r.msg || ""));
      else fail(T.eOther);
    } catch (e) { fail(T.eNet, T.eNetHint + " (" + String((e && e.message) || e) + ")"); }
    finally { btn.disabled = false; btn.textContent = T.connect; }
  }
  $("#connect").onclick = connect;
  $("#urlIn").addEventListener("keydown", (e) => { if (e.key === "Enter") connect(); });
  $("#toQr").onclick = () => go("qr");
}

function cardText() {
  const names = (S.names || "").trim();
  return { names: names ? fm(T.wedding, { names }) : "", title: T.cardTitle, sub: T.cardSub, foot: T.cardFoot, credit: T.credit };
}
function posterText() {
  const names = (S.names || "").trim();
  return { names: names ? fm(T.wedding, { names }) : "", title: T.posterTitle, sub: T.posterSub, steps: T.posterSteps, foot: T.posterFoot, credit: T.credit };
}

function qr() {
  document.body.classList.remove("is-cover");
  app.className = "wrap res";
  app.innerHTML = `
    <div class="top"><button class="top-btn" id="back">${esc(T.home)}</button><span class="count">${esc(T.ready)}</span></div>
    <h2 class="question">${br(T.qrTitle)}</h2>
    <p class="lead2">${esc(T.qrLead)}</p>

    <div class="sec">
      <h3><label for="names">${esc(T.namesTitle)}</label></h3>
      <input class="field" id="names" maxlength="24" autocomplete="off" placeholder="${esc(T.namesPh)}">
      <p class="hint2 after">${esc(T.namesHint)}</p>
    </div>

    <div class="sec">
      <h3>${esc(T.styleTitle)}</h3>
      <div class="styles" role="group" aria-label="${esc(T.styleTitle)}">
        ${Object.keys(QR.STYLES).map((k) => `<button data-k="${k}" aria-pressed="false"><canvas width="132" height="132" aria-hidden="true"></canvas><span>${esc(T.styles[k])}</span></button>`).join("")}
      </div>
      <div class="qr-big"><canvas id="qr" width="10" height="10" role="img" aria-label="QR"></canvas></div>
      <p class="hint2 center">${esc(T.styleHint)}</p>
    </div>

    <div class="sec">
      <h3>${esc(T.saveTitle)}</h3>
      <button class="btn main" id="saveCard">${esc(T.saveCard)}</button><p class="hint2 use">${esc(T.saveCardHint)}</p>
      <button class="btn main" id="savePdf">${esc(T.savePdf)}</button><p class="hint2 use">${esc(T.savePdfHint)}</p>
      <button class="btn line" id="copyLink">${esc(T.copyLink)}</button><p class="hint2 use">${esc(T.copyLinkHint)}</p>
      <p class="msg" id="msg" role="status"></p>
      <a class="btn ghost2" id="openGuest" target="_blank" rel="noopener">${esc(T.openGuest)}</a>
    </div>

    <div class="sec">
      <h3>${esc(T.gotTitle)}</h3>
      <div class="got"><span id="got">${esc(T.gotWait)}</span><button id="refresh">${esc(T.refresh)}</button></div>
      <a class="btn line" href="https://drive.google.com/drive/my-drive" target="_blank" rel="noopener">${esc(T.openDrive)}</a>
      <p class="hint2 after">${esc(T.gotHint)}</p>
    </div>

    <details class="fold"><summary>${esc(T.endTitle)}</summary>
      <ol class="end">${T.end.map((e) => `<li>${esc(e)}</li>`).join("")}</ol><p class="hint2">${esc(T.endHint)}</p></details>

    <div class="tip"><b>${esc(T.tipTitle)}</b><p>${esc(T.tip)}</p></div>

    <div class="btns after">
      ${siteLink("thanks", "btn ghost", esc(T.other))}
      <a class="btn insta" href="${INSTA}" target="_blank" rel="noopener">${esc(T.insta)}</a>
      <button class="text-btn btn-link" id="relink">${esc(T.relink)}</button>
    </div>
    ${foot()}`;
  $("#back").onclick = () => go("home");
  $("#relink").onclick = () => go("s3");
  $("#names").value = S.names || "";

  function drawAll() {
    const link = guestLink(), big = $("#qr");
    big.width = big.height = 920;
    QR.draw(big.getContext("2d"), 0, 0, 920, link, style());
    $$(".styles button").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.k === style()));
      QR.draw($("canvas", b).getContext("2d"), 0, 0, 132, T.name, b.dataset.k);      // 작은 그림은 모양만 보여 줘요 (짧은 글자로)
    });
    $("#openGuest").href = link;
  }
  $$(".styles button").forEach((b) => { b.onclick = () => { S.style = b.dataset.k; save(); drawAll(); }; });
  $("#names").oninput = () => { S.names = $("#names").value; save(); drawAll(); };

  const msg = $("#msg");
  const busy = async (btn, fn) => {
    const old = btn.textContent;
    btn.disabled = true; btn.textContent = T.making; msg.textContent = "";
    try { await (document.fonts ? document.fonts.ready : null); if (await fn()) msg.textContent = T.saved; }
    catch (e) { msg.textContent = String((e && e.message) || e); }
    finally { btn.disabled = false; btn.textContent = old; }
  };
  $("#saveCard").onclick = () => busy($("#saveCard"), async () => {
    const cv = QR.card(guestLink(), style(), cardText());
    return saveFile(await new Promise((res) => cv.toBlob(res, "image/png")), T.fileCard + ".png");
  });
  $("#savePdf").onclick = () => busy($("#savePdf"), async () => saveFile(await QR.pdf(QR.poster(guestLink(), style(), posterText())), T.filePdf + ".pdf"));
  $("#copyLink").onclick = async () => { msg.textContent = (await copyText(guestLink())) ? T.copied : T.copyFail + "\n" + guestLink(); };

  async function refresh() {
    $("#got").textContent = T.gotWait;
    try {
      const r = await apiGet(S.api, {}, 20000);
      $("#got").textContent = r && r.ok ? fm(r.bytes ? T.gotCountSize : T.gotCount, { n: r.count || 0, size: mb(r.bytes || 0) }) : T.gotFail;
    } catch (e) { $("#got").textContent = T.gotFail; }
  }
  $("#refresh").onclick = refresh;
  drawAll(); refresh();
}

function soon() {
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
      ${siteLink("ready", "go", `<span>${esc(T.soonOther)}</span>`)}
    </div>
    ${foot()}`;
}

// ═════════ 하객 화면 ═════════

let guestMode = false;
function guest(toId, localApi) {
  guestMode = true;
  document.body.classList.remove("is-cover");
  document.title = T.gTitle.replace(/\n/g, " ");
  app.className = "wrap guest";
  const PARALLEL = 2;                                   // 한 번에 보내는 개수
  const RETRY_WAIT = LOCAL && qs.has("fast") ? [40, 40, 40] : [2000, 5000, 10000];
  const TIMEOUT = 180000, THUMBS = 60;
  const FINAL = { type: 1, big: 1, full: 1, empty: 1 }; // 다시 보내도 안 되는 까닭들
  const okId = /^[\w-]{30,200}$/.test(toId);
  const G = { api: localApi || (okId ? apiFromId(toId) : ""), items: [], seq: 0, sending: false, phase: "ready", maxMb: 35, alive: null, wake: null, thumbBusy: false };
  const EXT = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", heic: "image/heic", heif: "image/heic", avif: "image/avif",
                dng: "image/tiff", tif: "image/tiff", tiff: "image/tiff", mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", avi: "video/x-msvideo", "3gp": "video/3gpp" };
  const VIDEO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/></svg>';
  const PHOTO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4 4 3 3-2 4 3"/></svg>';
  const names = b64.dec(qs.get("n") || "").trim().slice(0, 24);

  app.innerHTML = `
    ${names ? `<p class="g-names">${esc(fm(T.wedding, { names }))}</p>` : ""}
    <h1 class="g-title">${br(T.gTitle)}</h1>
    <p class="lead2">${esc(T.gLead)}</p>
    <p class="safe">${LOCK}<span>${esc(T.gSafe)}</span></p>
    <div class="warn" id="gBad" hidden><b id="gBadT"></b><p id="gBadP"></p></div>
    <div class="sec" id="gCard">
      <input id="gFile" class="vh" type="file" accept="image/*,video/*" multiple tabindex="-1" aria-hidden="true">
      <div id="gStart">
        <button class="btn main" id="gPick">${esc(T.gPick)}</button>
        <p class="hint2 after" id="gPickHint"></p>
      </div>
      <div id="gPicked" hidden>
        <p class="sum" id="gSum"></p>
        <div id="gGoing" hidden><div class="prog"><i id="gBar"></i></div><p class="state" id="gState"></p></div>
        <div id="gEnd" hidden>
          <div class="big"><div class="mark" id="gMark">✓</div><b id="gEndT"></b><p id="gEndP"></p></div>
          <button class="btn main" id="gRetry" hidden></button>
          <button class="btn line" id="gAgain">${esc(T.gAgain)}</button>
        </div>
        <input class="field" id="gWho" maxlength="20" autocomplete="name" aria-label="${esc(T.gWhoPh)}" placeholder="${esc(T.gWhoPh)}">
        <div class="grid" id="gGrid"></div>
        <div class="stick" id="gReady">
          <button class="btn line" id="gMore">${esc(T.gMore)}</button>
          <button class="btn main" id="gSend"></button>
        </div>
      </div>
    </div>
    <p class="g-made">${esc(T.gMade)}</p>
    ${foot()}`;

  const hint = () => { $("#gPickHint").textContent = fm(T.gPickHint, { max: G.maxMb }); };
  hint();
  function bad(title, text) { $("#gBad").hidden = false; $("#gBadT").textContent = title; $("#gBadP").textContent = text; }
  if (!G.api) { bad(T.gBadLink, T.gBadLinkText); $("#gPick").disabled = true; }
  else apiGet(G.api, {}, 20000).then((r) => {
    if (r && r.ok && r.app === "guest-photos") { G.alive = true; if (r.maxFileMb > 0) { G.maxMb = r.maxFileMb; hint(); recheck(); } }
    else { G.alive = false; bad(T.gClosed, T.gClosedText); }
  }).catch(() => { G.alive = false; bad(T.gAway, T.gAwayText); });

  function kindOf(f) {
    const t = (f.type || "").toLowerCase();
    if (/^(image|video)\//.test(t)) return t;
    return EXT[(f.name.split(".").pop() || "").toLowerCase()] || "";
  }
  function mark(it) {                          // 보낼 수 있는지 따져서 표시
    if (it.state !== "wait" && it.state !== "skip") return;
    const why = !it.type ? T.gSkipType : it.size > G.maxMb * 1048576 ? T.gSkipBig : !it.size ? T.gSkipEmpty : "";
    it.big = why === T.gSkipBig; it.why = why; it.state = why ? "skip" : "wait";
  }
  function recheck() { G.items.forEach((it) => { mark(it); paint(it); }); draw(); }

  $("#gPick").onclick = $("#gMore").onclick = () => $("#gFile").click();
  $("#gFile").onchange = () => {
    const have = new Set(G.items.map((it) => it.sig));
    Array.from($("#gFile").files || []).forEach((f) => {
      const sig = f.name + "|" + f.size + "|" + f.lastModified;
      if (have.has(sig)) return;
      have.add(sig);
      const it = { id: ++G.seq, file: f, sig, name: f.name || "사진", size: f.size, type: kindOf(f), state: "wait", tries: 0, ms: 0, code: "", err: "", el: null, thumb: undefined,
                   key: Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10) };
      mark(it);
      G.items.push(it);
    });
    $("#gFile").value = "";
    draw(); thumbs();
  };

  function tile(it) {
    if (it.el) return it.el;
    const el = document.createElement("div");
    el.className = "tile";
    const video = it.type.indexOf("video/") === 0;
    el.innerHTML = '<span class="ic">' + (video ? VIDEO : PHOTO) + '<span></span></span><span class="badge"></span><button class="x" type="button"><i>×</i></button>';
    $(".ic span", el).textContent = (video ? T.gVideo + " · " : "") + mb(it.size);
    $(".x", el).setAttribute("aria-label", T.gRemove);
    $(".x", el).onclick = () => {
      if (G.phase !== "ready") return;
      G.items = G.items.filter((x) => x !== it);
      if (it.thumb) URL.revokeObjectURL(it.thumb);
      el.remove(); draw();
    };
    it.el = el;
    return el;
  }
  function paint(it) {
    const el = tile(it);
    el.className = "tile " + (it.state === "wait" ? "" : it.state);
    $(".badge", el).textContent = it.state === "ok" ? "✓" : it.state === "skip" ? it.why : it.state === "fail" ? T.gTileFail : "";
    if (it.thumb && !$("img", el)) { const img = document.createElement("img"); img.alt = ""; img.src = it.thumb; el.insertBefore(img, el.firstChild); }
    $(".x", el).hidden = G.phase !== "ready";
  }
  async function makeThumb(file) {
    if (!window.createImageBitmap) return null;
    const bmp = await createImageBitmap(file);
    const s = 220 / Math.min(bmp.width, bmp.height);
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s));
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    if (bmp.close) bmp.close();
    return await new Promise((res) => c.toBlob((b) => res(b ? URL.createObjectURL(b) : null), "image/jpeg", 0.72));
  }
  async function thumbs() {                    // 한 장씩 차례로 (한꺼번에 하면 폰이 힘들어해요)
    if (G.thumbBusy) return;
    G.thumbBusy = true;
    try {
      for (let i = 0; i < G.items.length && i < THUMBS; i++) {
        const it = G.items[i];
        if (G.sending) break;
        if (it.thumb !== undefined || it.type.indexOf("image/") !== 0) continue;
        it.thumb = await makeThumb(it.file).catch(() => null);
        if (G.items.indexOf(it) >= 0) paint(it);
      }
    } finally { G.thumbBusy = false; }
  }

  function draw() {
    const all = G.items, can = all.filter((it) => it.state !== "skip"), skip = all.length - can.length;
    $("#gStart").hidden = all.length > 0;
    $("#gPicked").hidden = all.length === 0;
    if (!all.length) return;
    const grid = $("#gGrid");
    all.forEach((it) => { paint(it); if (it.el.parentNode !== grid) grid.appendChild(it.el); });
    const sum = $("#gSum");
    sum.textContent = fm(T.gSum, { n: can.length, size: mb(can.reduce((a, it) => a + it.size, 0)) });
    if (skip) {
      const s = document.createElement("small");
      s.textContent = " " + fm(all.some((it) => it.state === "skip" && it.big) ? T.gSumSkipBig : T.gSumSkip, { n: skip, max: G.maxMb });
      sum.append(s);
    }
    const left = all.filter((it) => it.state === "wait").length;
    $("#gSend").textContent = fm(T.gSend, { n: left });
    $("#gSend").disabled = left === 0;
    $("#gReady").hidden = $("#gWho").hidden = G.phase !== "ready";
    $("#gGoing").hidden = G.phase !== "going";
    $("#gEnd").hidden = G.phase !== "end";
  }

  function readB64(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => { const s = String(fr.result); res(s.slice(s.indexOf(",") + 1)); };
      fr.onerror = () => rej(fr.error || new Error("읽기 실패"));
      fr.readAsDataURL(file);
    });
  }
  async function sendOne(it) {
    it.state = "send"; it.code = ""; it.err = ""; paint(it);
    const t0 = performance.now();
    let data;
    try { data = await readB64(it.file); }
    catch (e) { it.state = "fail"; it.code = "read"; it.err = String((e && e.message) || e); it.ms = Math.round(performance.now() - t0); paint(it); return; }
    const who = $("#gWho").value.trim();
    for (let k = 0; ; k++) {
      it.tries++;
      try {
        const r = await apiPost(G.api, { name: it.name, type: it.type, size: it.size, who, key: it.key }, data, TIMEOUT);
        if (r && r.ok) { it.state = "ok"; it.code = ""; it.err = ""; break; }
        it.code = (r && r.code) || "server"; it.err = (r && r.msg) || "";
        if (FINAL[it.code]) { it.state = "fail"; break; }
      } catch (e) { it.code = "net"; it.err = String((e && e.message) || e); }
      if (k >= RETRY_WAIT.length) { it.state = "fail"; break; }
      await sleep(RETRY_WAIT[k] + Math.random() * (LOCAL ? 10 : 1200));
    }
    data = null;
    it.ms = Math.round(performance.now() - t0);
    paint(it);
  }
  const toTop = () => $("#gCard").scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  async function run(list) {
    if (G.sending || !list.length) return;
    G.sending = true; G.phase = "going";
    draw(); toTop();
    let next = 0, done = 0;
    const show = () => {
      $("#gBar").style.width = Math.round((done / list.length) * 100) + "%";
      const st = $("#gState"); st.textContent = fm(T.gGoing, { i: done, n: list.length });
      const s = document.createElement("small"); s.textContent = T.gGoingHint; st.append(s);
    };
    show();
    try { if (navigator.wakeLock) G.wake = await navigator.wakeLock.request("screen"); } catch (e) { /* 화면 켜 두기: 안 되는 폰이어도 보내기는 돼요 */ }
    const worker = async () => { while (next < list.length) { const it = list[next++]; await sendOne(it); done++; show(); } };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, list.length) }, worker));
    try { if (G.wake) { await G.wake.release(); G.wake = null; } } catch (e) { /* 괜찮아요 */ }
    G.sending = false;
    finish();
  }
  function finish() {
    const ok = G.items.filter((it) => it.state === "ok").length;
    const failed = G.items.filter((it) => it.state === "fail");
    const again = failed.filter((it) => !FINAL[it.code]);
    G.phase = "end";
    draw(); toTop();
    const sign = $("#gMark");
    if (!failed.length) {
      sign.textContent = "✓"; sign.className = "mark";
      $("#gEndT").textContent = fm(T.gDone, { n: ok });
      $("#gEndP").textContent = T.gDoneText;
    } else {
      sign.textContent = "!"; sign.className = "mark bad";
      $("#gEndT").textContent = fm(ok ? T.gPart : T.gFailAll, { ok, fail: failed.length });
      $("#gEndP").textContent = failed.some((it) => it.code === "full") ? T.gFailFull : again.length ? T.gFailNet : T.gFailType;
    }
    $("#gRetry").hidden = again.length === 0;
    $("#gRetry").textContent = fm(T.gRetry, { n: again.length });
  }
  $("#gSend").onclick = () => run(G.items.filter((it) => it.state === "wait"));
  $("#gRetry").onclick = () => run(G.items.filter((it) => it.state === "fail" && !FINAL[it.code]));
  $("#gAgain").onclick = () => {
    G.items.forEach((it) => { if (it.thumb) URL.revokeObjectURL(it.thumb); });
    G.items = []; $("#gGrid").innerHTML = ""; G.phase = "ready";
    $("#gEnd").hidden = true; $("#gGoing").hidden = true;
    draw(); $("#gFile").click();
  };
  window.addEventListener("beforeunload", (e) => { if (G.sending) { e.preventDefault(); e.returnValue = ""; } });
  window.__sl = { G };                         // 화면 흐름 시험용
  draw();
}

// ═════════ 시작 ═════════
(function route() {
  const toId = (qs.get("to") || "").trim();
  const localApi = LOCAL ? (qs.get("api") || "") : "";
  if (toId || localApi) { guest(toId, localApi); return; }
  if (!OPEN && !PREVIEW) { soon(); return; }
  history.replaceState({ sc: "home" }, "");
  render("home");
  window.__sl = { get S() { return S; }, guestLink, readTarget };   // 화면 흐름 시험용
})();
