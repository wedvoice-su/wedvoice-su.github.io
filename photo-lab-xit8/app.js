"use strict";
// 하객 사진 받기 시험 페이지.
// 화면이 둘이에요. 주소에 ?to=… 가 있으면 하객이 사진을 올리는 화면, 없으면 신랑신부(지금은 사회자님)가 설정하는 화면.
// 사진은 하객 폰에서 신랑신부 구글 계정의 프로그램(gs/Code.js)으로 바로 가요. 이 사이트로는 아무것도 오지 않아요.
(function () {
  const $ = (id) => document.getElementById(id);
  const qs = new URLSearchParams(location.search);
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);   // 내 컴퓨터에서 시험할 때만 참

  // 원본 스프레드시트의 번호(사회자님 구글 계정). 채우면 ①의 "내 구글에 복사하기"가 누구에게나 바로 켜져요.
  const TEMPLATE = "";

  const LS_KEY = "photo-lab.v1";
  const PARALLEL = 2;                                   // 한 번에 보내는 개수
  const RETRY_WAIT = LOCAL && qs.has("fast") ? [40, 40, 40] : [2000, 5000, 10000];
  const TIMEOUT = 180000;                               // 한 개에 3분까지 기다려요
  const THUMBS = 60;                                    // 작은 그림은 여기까지만 만들어요 (폰 메모리)
  const FINAL = { type: 1, big: 1, full: 1, empty: 1 }; // 다시 보내도 안 되는 까닭들

  /* ───────── 함께 쓰는 것 ───────── */

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const mb = (n) => n < 1048576 ? (n > 0 ? Math.max(1, Math.round(n / 1024)) : 0) + "KB" : (n >= 10485760 ? Math.round(n / 1048576) : Math.round(n / 104857.6) / 10) + "MB";
  function apiFromId(id) { return "https://script.google.com/macros/s/" + id + "/exec"; }

  async function call(url, opt, ms) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), ms || 30000);
    try {
      const r = await fetch(url, Object.assign({ redirect: "follow", credentials: "omit", signal: ac.signal }, opt));
      const text = await r.text();
      try { return JSON.parse(text); }
      catch (e) { throw new Error("글자가 아닌 답 (" + r.status + ")"); }
    } catch (e) {
      if (e && e.name === "AbortError") throw new Error("시간 초과");
      throw e;
    } finally { clearTimeout(timer); }
  }
  // 머리말을 더 붙이면 브라우저가 "먼저 물어보기(preflight)"를 하는데 구글 쪽이 거기에 답하지 않아요. 그래서 글자 그대로만 보내요.
  const apiGet = (api, params, ms) => call(api + "?" + new URLSearchParams(Object.assign({ t: Date.now() }, params)), { method: "GET" }, ms);
  const apiPost = (api, params, body, ms) => call(api + "?" + new URLSearchParams(params), { method: "POST", body, headers: { "Content-Type": "text/plain;charset=utf-8" } }, ms);

  async function copyText(text, dumpEl) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (e) {                                          // 앱 안 브라우저처럼 위 방법이 막힌 곳: 글 상자를 골라 놓고 복사
      const box = dumpEl || document.createElement("textarea");
      if (dumpEl) dumpEl.hidden = false; else { box.className = "vh"; document.body.appendChild(box); }
      box.value = text; box.focus(); box.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (e2) { ok = false; }
      if (!dumpEl) box.remove();
      return ok;
    }
  }
  function flash(btn, text) {
    const old = btn.dataset.label || (btn.dataset.label = btn.textContent);
    btn.textContent = text;
    setTimeout(() => { btn.textContent = old; }, 2200);
  }
  function inApp() {
    const ua = navigator.userAgent;
    if (/KAKAOTALK/i.test(ua)) return "카카오톡";
    if (/Instagram/i.test(ua)) return "인스타그램";
    if (/NAVER\(/i.test(ua)) return "네이버";
    if (/\bLine\//i.test(ua)) return "라인";
    return "아님";
  }
  function now() {
    const d = new Date(), p = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  /* ───────── 어느 화면인지 ───────── */

  const toId = (qs.get("to") || "").trim();
  const localApi = LOCAL ? (qs.get("api") || "") : "";
  if (toId || localApi) guest(); else couple();

  /* ═════════ 하객 화면 ═════════ */

  function guest() {
    document.title = "결혼식 사진 보내기";
    $("guest").hidden = false;
    const okId = /^[\w-]{30,200}$/.test(toId);
    const G = { api: localApi || (okId ? apiFromId(toId) : ""), items: [], seq: 0, sending: false, phase: "ready", maxMb: 35, alive: null, wake: null, thumbBusy: false };
    const EXT = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", heic: "image/heic", heif: "image/heic", avif: "image/avif",
                  dng: "image/tiff", tif: "image/tiff", tiff: "image/tiff", mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", avi: "video/x-msvideo", "3gp": "video/3gpp" };
    const VIDEO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/></svg>';
    const PHOTO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4 4 3 3-2 4 3"/></svg>';

    const names = (qs.get("n") || "").trim().slice(0, 24);
    if (names) { $("gNames").hidden = false; $("gNames").textContent = names + " 결혼식"; }

    function bad(title, text) { $("gBad").hidden = false; $("gBadT").textContent = title; $("gBadP").textContent = text; }
    if (!G.api) {
      bad("주소가 올바르지 않아요", "QR을 다시 찍거나, 받은 링크를 다시 눌러 주세요.");
      $("gPick").disabled = true;
    } else {
      apiGet(G.api, {}, 20000).then((r) => {
        if (r && r.ok && r.app === "guest-photos") {
          G.alive = true;
          if (r.maxFileMb > 0) { G.maxMb = r.maxFileMb; document.querySelectorAll(".gMax").forEach((el) => { el.textContent = G.maxMb; }); recheck(); }
        } else { G.alive = false; bad("지금은 사진을 받을 수 없어요", "받는 곳 주소가 바뀐 것 같아요. 신랑신부에게 알려 주세요."); }
      }).catch(() => {
        G.alive = false;
        bad("받는 곳에 닿지 않아요", "인터넷이 약하거나, 신랑신부가 받기를 꺼 둔 것 같아요. 그래도 보내 볼 수는 있어요.");
      });
    }

    function kindOf(f) {
      const t = (f.type || "").toLowerCase();
      if (/^(image|video)\//.test(t)) return t;
      return EXT[(f.name.split(".").pop() || "").toLowerCase()] || "";
    }
    function judge(it) {                       // 보낼 수 없으면 [칸에 적을 짧은 말, 기록에 적을 말]
      if (!it.type) return ["사진 · 영상만", "사진 · 영상이 아님"];
      if (it.size > G.maxMb * 1048576) return ["너무 커요", "너무 커요 (" + G.maxMb + "MB까지)"];
      if (!it.size) return ["빈 파일", "빈 파일"];
      return null;
    }
    function mark(it) {
      if (it.state !== "wait" && it.state !== "skip") return;
      const j = judge(it);
      it.big = !!j && j[0] === "너무 커요";
      it.why = j ? j[0] : ""; it.whyLong = j ? j[1] : "";
      it.state = j ? "skip" : "wait";
    }
    function recheck() {                       // 받는 쪽 한도를 알게 된 뒤 다시 따져 보기
      G.items.forEach((it) => { mark(it); paint(it); });
      draw();
    }

    $("gPick").onclick = $("gMore").onclick = () => $("gFile").click();
    $("gFile").onchange = () => {
      const have = new Set(G.items.map((it) => it.sig));
      Array.from($("gFile").files || []).forEach((f) => {
        const sig = f.name + "|" + f.size + "|" + f.lastModified;
        if (have.has(sig)) return;
        have.add(sig);
        const it = { id: ++G.seq, file: f, sig, name: f.name || "사진", size: f.size, type: kindOf(f), state: "wait", tries: 0, ms: 0, code: "", err: "", el: null, thumb: undefined,
                     key: Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10) };
        mark(it);
        G.items.push(it);
      });
      $("gFile").value = "";
      draw();
      thumbs();
    };

    function tile(it) {
      if (it.el) return it.el;
      const el = document.createElement("div");
      el.className = "tile";
      const video = it.type.indexOf("video/") === 0;
      el.innerHTML = '<span class="ic">' + (video ? VIDEO : PHOTO) + '<span></span></span><span class="badge"></span><button class="x" type="button" aria-label="빼기"><i>×</i></button>';
      el.querySelector(".ic span").textContent = (video ? "영상 · " : "") + mb(it.size);
      el.querySelector(".x").onclick = () => {
        if (G.phase !== "ready") return;
        G.items = G.items.filter((x) => x !== it);
        if (it.thumb) URL.revokeObjectURL(it.thumb);
        el.remove();
        draw();
      };
      it.el = el;
      return el;
    }
    function paint(it) {
      const el = tile(it);
      el.className = "tile " + (it.state === "wait" ? "" : it.state);
      const b = el.querySelector(".badge");
      b.textContent = it.state === "ok" ? "✓" : it.state === "skip" ? it.why : it.state === "fail" ? "못 보냈어요" : "";
      if (it.thumb && !el.querySelector("img")) {
        const img = document.createElement("img");
        img.alt = ""; img.src = it.thumb;
        el.insertBefore(img, el.firstChild);
      }
      el.querySelector(".x").hidden = G.phase !== "ready";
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
    async function thumbs() {                  // 한 장씩 차례로 (한꺼번에 하면 폰이 힘들어해요)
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
      $("gStart").hidden = all.length > 0;
      $("gPicked").hidden = all.length === 0;
      if (!all.length) return;
      const grid = $("gGrid");
      all.forEach((it) => { paint(it); if (it.el.parentNode !== grid) grid.appendChild(it.el); });
      const total = can.reduce((a, it) => a + it.size, 0);
      $("gSum").innerHTML = "";
      $("gSum").append("고른 것 " + can.length + "개 · " + mb(total));
      if (skip) {
        const s = document.createElement("small");
        s.textContent = " (" + skip + "개는 보낼 수 없어요" + (all.some((it) => it.state === "skip" && it.big) ? " · 한 개 " + G.maxMb + "MB까지" : "") + ")";
        $("gSum").append(s);
      }
      const left = all.filter((it) => it.state === "wait").length;
      $("gSend").textContent = left + "개 보내기";
      $("gSend").disabled = left === 0;
      $("gReady").hidden = $("gWho").hidden = G.phase !== "ready";
      $("gGoing").hidden = G.phase !== "going";
      $("gEnd").hidden = G.phase !== "end";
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
      let b64;
      try { b64 = await readB64(it.file); }
      catch (e) { it.state = "fail"; it.code = "read"; it.err = String((e && e.message) || e); it.ms = Math.round(performance.now() - t0); paint(it); return; }
      const who = $("gWho").value.trim();
      for (let k = 0; ; k++) {
        it.tries++;
        try {
          const r = await apiPost(G.api, { name: it.name, type: it.type, size: it.size, who, key: it.key }, b64, TIMEOUT);
          if (r && r.ok) { it.state = "ok"; it.code = ""; it.err = ""; break; }
          it.code = (r && r.code) || "server"; it.err = (r && r.msg) || "";
          if (FINAL[it.code]) { it.state = "fail"; break; }
        } catch (e) { it.code = "net"; it.err = String((e && e.message) || e); }
        if (k >= RETRY_WAIT.length) { it.state = "fail"; break; }
        await sleep(RETRY_WAIT[k] + Math.random() * (LOCAL ? 10 : 1200));
      }
      b64 = null;
      it.ms = Math.round(performance.now() - t0);
      paint(it);
    }

    async function run(list) {
      if (G.sending || !list.length) return;
      G.sending = true; G.phase = "going";
      draw();
      $("gCard").scrollIntoView({ block: "start", behavior: "smooth" });
      let next = 0, done = 0;
      const show = () => {
        $("gBar").style.width = Math.round((done / list.length) * 100) + "%";
        $("gState").innerHTML = "";
        $("gState").append("보내는 중 " + done + " / " + list.length);
        const s = document.createElement("small");
        s.textContent = "다 될 때까지 이 화면을 켜 두세요. 다른 앱으로 가면 멈출 수 있어요.";
        $("gState").append(s);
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
      draw();
      $("gCard").scrollIntoView({ block: "start", behavior: "smooth" });
      const sign = $("gMark");
      if (!failed.length) {
        sign.textContent = "✓"; sign.style.cssText = "";
        $("gEndT").textContent = ok + "개를 모두 보냈어요";
        $("gEndP").textContent = "고맙습니다! 신랑신부가 화질 그대로 받아요.";
      } else {
        sign.textContent = "!"; sign.style.cssText = "background:var(--badbg);color:var(--bad)";
        $("gEndT").textContent = (ok ? ok + "개를 보냈고, " : "") + failed.length + "개는 못 보냈어요";
        $("gEndP").textContent = failed.some((it) => it.code === "full") ? "신랑신부가 받을 수 있는 양이 다 찼어요. 신랑신부에게 알려 주세요."
          : again.length ? "인터넷이 약한 것 같아요. 잘 되는 곳에서 아래 버튼을 다시 눌러 주세요."
          : "이 파일들은 받을 수 없는 종류예요.";
      }
      $("gRetry").hidden = again.length === 0;
      $("gRetry").textContent = "못 보낸 " + again.length + "개 다시 보내기";
    }

    $("gSend").onclick = () => run(G.items.filter((it) => it.state === "wait"));
    $("gRetry").onclick = () => run(G.items.filter((it) => it.state === "fail" && !FINAL[it.code]));
    $("gAgain").onclick = () => {
      G.items.forEach((it) => { if (it.thumb) URL.revokeObjectURL(it.thumb); });
      G.items = [];
      $("gGrid").innerHTML = "";
      G.phase = "ready";
      $("gEnd").hidden = true; $("gGoing").hidden = true;
      draw();
      $("gFile").click();
    };
    window.addEventListener("beforeunload", (e) => { if (G.sending) { e.preventDefault(); e.returnValue = ""; } });

    $("gCopy").onclick = async () => {
      const L = [];
      const cnt = (s) => G.items.filter((it) => it.state === s).length;
      L.push("[하객 사진 받기 시험 — 보내기 기록]");
      L.push("때: " + now());
      L.push("기기: " + navigator.userAgent);
      L.push("앱 안 브라우저: " + inApp());
      L.push("받는 곳: " + (G.alive === true ? "닿음" : G.alive === false ? "안 닿음" : "확인 중") + " · 한 개 " + G.maxMb + "MB까지");
      L.push("고른 것 " + G.items.length + "개 · 보냄 " + cnt("ok") + " · 못 보냄 " + cnt("fail") + " · 못 보내는 것 " + cnt("skip") + " · 아직 " + cnt("wait"));
      G.items.forEach((it, i) => {
        const ext = (it.name.split(".").pop() || "").toLowerCase();
        const res = it.state === "ok" ? "성공" : it.state === "fail" ? "실패(" + it.code + (it.err ? ": " + it.err : "") + ")" : it.state === "skip" ? "못 보냄(" + it.whyLong + ")" : "아직";
        L.push((i + 1) + ". " + (it.file.type || "(종류 없음)") + " · ." + ext + " · " + mb(it.size) + (it.ms ? " · " + (it.ms / 1000).toFixed(1) + "초" : "") + (it.tries ? " · " + it.tries + "번" : "") + " · " + res);
      });
      const done = await copyText(L.join("\n"), $("gDump"));
      flash($("gCopy"), done ? "복사했어요" : "아래 글을 길게 눌러 복사해 주세요");
    };

    draw();
  }

  /* ═════════ 신랑신부(사회자님) 설정 화면 ═════════ */

  function couple() {
    $("couple").hidden = false;
    let C = {};
    try { C = JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch (e) { C = {}; }
    const save = () => { try { localStorage.setItem(LS_KEY, JSON.stringify(C)); } catch (e) { /* 저장 못 해도 화면은 돼요 */ } };
    const CHECKS = [
      ["qr", "폰 카메라로 QR을 찍어서 사진 1장 보내기"],
      ["many", "사진 20장을 한 번에 보내기"],
      ["video", "영상 보내기 (짧은 것 하나, 긴 것 하나)"],
      ["kakao", "링크를 카톡으로 보내서, 카톡 안에서 열어 보내기"],
      ["insta", "링크를 인스타 DM으로 보내서, 인스타 안에서 열어 보내기"],
      ["drive", "내 드라이브 폴더에 들어온 사진의 크기 · 화질 보기"],
      ["phone", "(해 볼 수 있으면) ①②③을 폰으로만 해 보기"]
    ];
    let lastErr = "";

    /* ① 복사 */
    function tplId() { return TEMPLATE || C.template || ""; }
    function drawTpl() {
      const id = tplId();
      $("s1Ready").hidden = !id; $("s1Empty").hidden = !!id;
      if (id) $("copyBtn").href = "https://docs.google.com/spreadsheets/d/" + id + "/copy";
      else $("tpl").open = true;
      $("d1").hidden = !C.t0;
      $("tpl").hidden = !!TEMPLATE;
    }
    $("copyBtn").onclick = () => { if (!C.t0) { C.t0 = Date.now(); save(); } $("d1").hidden = false; drawTook(); };

    const src = { code: "", manifest: "" };   // 누르는 순간 바로 복사하려고 미리 받아 둬요
    fetch("gs/Code.js").then((r) => r.text()).then((t) => { src.code = t; }).catch(() => {});
    fetch("gs/appsscript.json").then((r) => r.text()).then((t) => { src.manifest = t; }).catch(() => {});
    $("cpCode").onclick = async () => flash($("cpCode"), src.code && (await copyText(src.code)) ? "복사했어요" : "복사하지 못했어요");
    $("cpManifest").onclick = async () => flash($("cpManifest"), src.manifest && (await copyText(src.manifest)) ? "복사했어요" : "복사하지 못했어요");

    $("tplSave").onclick = () => {
      const m = /docs\.google\.com\/spreadsheets\/d\/([\w-]{20,})/.exec($("tplIn").value);
      $("tplErr").hidden = !!m; $("tplOk").hidden = !m;
      if (!m) { $("tplErr").textContent = "구글 스프레드시트 주소가 아니에요. docs.google.com/spreadsheets/d/ 로 시작하는 주소를 넣어 주세요."; return; }
      C.template = m[1]; save();
      $("tplOk").textContent = "원본으로 정했어요. 위에 “내 구글에 복사하기” 버튼이 켜졌어요.";
      drawTpl();
    };

    /* ③ 연결 */
    function readTarget(text) {
      const s = String(text || "").trim();
      if (!s) return { why: "②의 6에서 복사한 주소를 붙여 넣어 주세요." };
      if (LOCAL && /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(s)) return { id: "local", api: s.split("?")[0] };
      if (/\/dev(\?|$)/.test(s)) return { why: "“테스트 배포” 주소예요. “새 배포”에서 받은, /exec 로 끝나는 주소를 넣어 주세요." };
      if (/docs\.google\.com\/spreadsheets/.test(s)) return { why: "이건 스프레드시트 주소예요. ②의 6에서 복사한 주소(/exec 로 끝나요)를 넣어 주세요." };
      if (/script\.google\.com\/.*(\/edit|\/projects\/)/.test(s)) return { why: "이건 편집 화면 주소예요. 배포한 뒤에 나오는 “웹 앱” 주소(/exec 로 끝나요)를 넣어 주세요." };
      const m = /\/s\/([\w-]{30,200})(?:\/|$)/.exec(s) || /^([\w-]{30,200})$/.exec(s);
      if (!m) return { why: "주소를 알아볼 수 없어요. https://script.google.com/macros/s/ 로 시작하고 /exec 로 끝나는 주소예요." };
      return { id: m[1], api: apiFromId(m[1]) };
    }
    function guestLink() {
      const base = location.origin + location.pathname;
      const n = (C.names || "").trim();
      return base + "?to=" + encodeURIComponent(C.id) + (C.id === "local" ? "&api=" + encodeURIComponent(C.api) : "") + (n ? "&n=" + encodeURIComponent(n) : "");
    }
    function err3(msg, small) {
      lastErr = msg + (small ? " / " + small : "");
      $("cOk").hidden = true; $("cErr").hidden = false; $("cErr").textContent = msg;
      if (small) { const s = document.createElement("small"); s.textContent = small; $("cErr").append(s); }
    }
    async function connect() {
      const t = readTarget($("urlIn").value);
      if (!t.api) return err3(t.why);
      const btn = $("connect");
      btn.disabled = true; btn.textContent = "확인하는 중…";
      $("cErr").hidden = true;
      try {
        const r = await apiGet(t.api, { check: 1 }, 40000);
        if (r && r.ok && r.app === "guest-photos") {
          C.id = t.id; C.api = t.api; C.v = r.v;
          if (C.t0 && !C.t1) C.t1 = Date.now();
          lastErr = ""; save();
          $("cOk").hidden = false; $("cOk").textContent = "연결됐어요.";
          const s = document.createElement("small");
          s.textContent = "내 드라이브에 “" + (r.folder || "결혼식 하객 사진") + "” 폴더가 생겼어요. 아래 QR로 올린 사진이 그 폴더에 쌓여요.";
          $("cOk").append(s);
          drawLinked(r);
        } else if (r && r.ok === false) {
          const m = String(r.msg || "");
          if (/Drive is not defined/i.test(m)) err3("프로그램이 드라이브를 쓰지 못해요.", "원본의 설정 파일(appsscript.json)이 빠진 것 같아요. “원본 만들기” 4 · 5번을 다시 봐 주세요. (" + m + ")");
          else err3("프로그램이 드라이브에 폴더를 만들지 못했어요.", m);
        } else err3("다른 프로그램의 주소 같아요.", "②의 6에서 복사한 주소가 맞는지 봐 주세요.");
      } catch (e) {
        err3("연결하지 못했어요.", "가장 흔한 까닭은 ②의 4에서 “모든 사용자”가 아닌 다른 것으로 된 경우예요. 배포 → 배포 관리 → 연필 모양 → “모든 사용자”로 바꾸고 → 배포를 누른 뒤 다시 해 보세요. (" + String((e && e.message) || e) + ")");
      } finally { btn.disabled = false; btn.textContent = "연결 확인"; }
    }
    $("connect").onclick = connect;
    $("urlIn").addEventListener("keydown", (e) => { if (e.key === "Enter") connect(); });

    /* ④ QR · 링크 */
    function drawQr() {
      const q = qrcode(0, "M");
      q.addData(guestLink());
      q.make();
      const n = q.getModuleCount(), quiet = 4, cell = Math.max(4, Math.floor(900 / (n + quiet * 2)));
      const c = $("qr"), size = cell * (n + quiet * 2);
      c.width = c.height = size;
      const x = c.getContext("2d");
      x.fillStyle = "#fff"; x.fillRect(0, 0, size, size);
      x.fillStyle = "#000";
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect((k + quiet) * cell, (r + quiet) * cell, cell, cell);
      $("openGuest").href = guestLink();
    }
    function showGot(r) { $("got").textContent = "지금까지 받은 것: " + (r.count || 0) + "개" + (r.bytes ? " · " + mb(r.bytes) : ""); }
    async function refresh() {
      $("got").textContent = "받은 것을 세는 중…";
      try { const r = await apiGet(C.api, {}, 20000); if (r && r.ok) showGot(r); else $("got").textContent = "세지 못했어요. 잠시 뒤에 다시 눌러 주세요."; }
      catch (e) { $("got").textContent = "세지 못했어요. 잠시 뒤에 다시 눌러 주세요."; }
    }
    function drawLinked(r) {
      $("d3").hidden = false;
      $("s4").hidden = false; $("s5").hidden = false;
      $("urlIn").value = C.api;
      $("names").value = C.names || "";
      drawQr();
      if (r) showGot(r); else refresh();
      drawTook();
    }
    $("refresh").onclick = refresh;
    $("names").oninput = () => { C.names = $("names").value; save(); drawQr(); };
    $("linkCopy").onclick = async () => flash($("linkCopy"), (await copyText(guestLink())) ? "복사했어요" : "복사하지 못했어요");
    $("qrSave").onclick = () => {
      $("qr").toBlob((b) => {
        if (!b) return;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b); a.download = "하객사진-QR.png";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        flash($("qrSave"), "저장했어요");
      }, "image/png");
    };

    /* ⑤ 해 볼 것 */
    C.checks = C.checks || {};
    CHECKS.forEach(([k, text]) => {
      const lab = document.createElement("label");
      lab.className = "check";
      const box = document.createElement("input");
      box.type = "checkbox"; box.checked = !!C.checks[k];
      box.onchange = () => { C.checks[k] = box.checked; save(); };
      lab.append(box, document.createTextNode(text));
      $("checks").appendChild(lab);
    });

    /* ⑥ 기록 */
    function tookText() {
      if (!C.t0) return "";
      if (!C.t1) return "재는 중 (①의 버튼을 누른 때부터)";
      const s = Math.max(0, Math.round((C.t1 - C.t0) / 1000));
      return Math.floor(s / 60) + "분 " + (s % 60) + "초";
    }
    function drawTook() { $("took").textContent = tookText() || "아직 재지 못했어요"; }
    function drawWarn() { $("warnSeg").querySelectorAll("button").forEach((b) => { b.classList.toggle("on", b.dataset.v === C.warn); b.setAttribute("aria-pressed", String(b.dataset.v === C.warn)); }); }
    $("warnSeg").querySelectorAll("button").forEach((b) => { b.onclick = () => { C.warn = C.warn === b.dataset.v ? "" : b.dataset.v; save(); drawWarn(); }; });
    $("memo").value = C.memo || "";
    $("memo").oninput = () => { C.memo = $("memo").value; save(); };
    $("recCopy").onclick = async () => {
      let got = "";
      if (C.api) { try { const r = await apiGet(C.api, {}, 15000); if (r && r.ok) got = (r.count || 0) + "개 · " + mb(r.bytes || 0); } catch (e) { got = "세지 못함"; } }
      const W = { yes: "나왔어요", no: "안 나왔어요", unknown: "모르겠어요" };
      const L = [];
      L.push("[하객 사진 받기 시험 — 설정 기록]");
      L.push("때: " + now());
      L.push("기기: " + navigator.userAgent);
      L.push("설정 시간: " + (tookText() || "재지 못함") + " (①의 버튼 → ③ 연결)");
      L.push("확인되지 않은 앱 화면: " + (W[C.warn] || "(안 고름)"));
      L.push("연결: " + (C.id ? "됨 (프로그램 " + (C.v || "?") + "판)" : "안 됨") + (lastErr ? " · 마지막 오류: " + lastErr : ""));
      if (got) L.push("받은 것: " + got);
      L.push("해 본 것: " + (CHECKS.filter(([k]) => C.checks[k]).map(([, t]) => t).join(" / ") || "(표시 없음)"));
      L.push("안 해 본 것: " + (CHECKS.filter(([k]) => !C.checks[k]).map(([, t]) => t).join(" / ") || "(없음)"));
      L.push("메모: " + ((C.memo || "").trim() || "(없음)"));
      const done = await copyText(L.join("\n"), $("recDump"));
      flash($("recCopy"), done ? "복사했어요" : "아래 글을 복사해 주세요");
    };
    $("reset").onclick = () => {
      if (!window.confirm("연결과 기록을 지우고 처음부터 다시 할까요?\n(구글 드라이브에 받은 사진은 그대로 있어요)")) return;
      C = { template: C.template }; save();
      location.reload();
    };

    drawTpl(); drawWarn(); drawTook();
    if (C.id && C.api) drawLinked(null);
  }
})();
