// 청첩장 · 식권 그리기 엔진: 디자인(mm 단위) → 캔버스
// 화면 미리보기와 인쇄 파일이 같은 함수(drawPage)를 써서, 보이는 그대로 인쇄돼요.
// 단위: 위치·크기 = mm, 글자 크기 = pt (1pt = 0.3528mm). 원점 = 재단선(완성 크기) 왼쪽 위.
// 재단 여백(bleed)은 원점 바깥으로 배경만 더 칠해요.

const PT = 0.3528;

// ===== 글꼴 =====
// id → 캔버스에 쓰는 이름. 전부 구글 폰트(OFL 무료 · 인쇄 사용 가능). 근거: docs/청첩장-식권/조사/
const FONTS = {
  "gowun":     { css: "'Gowun Batang'",        name: "고운바탕",     kind: "명조", g: "Gowun+Batang:wght@400;700" },
  "nanum-my":  { css: "'Nanum Myeongjo'",      name: "나눔명조",     kind: "명조", g: "Nanum+Myeongjo:wght@400;700;800" },
  "hahmlet":   { css: "'Hahmlet'",             name: "함렛",         kind: "명조", g: "Hahmlet:wght@300;400;600" },
  "noto-serif":{ css: "'Noto Serif KR'",       name: "본명조",       kind: "명조", g: "Noto+Serif+KR:wght@300;400;600" },
  "song":      { css: "'Song Myung'",          name: "송명",         kind: "명조", g: "Song+Myung" },
  "flora":     { css: "'Grandiflora One'",     name: "그랜디플로라", kind: "장식", g: "Grandiflora+One" },
  "gowun-d":   { css: "'Gowun Dodum'",         name: "고운돋움",     kind: "고딕", g: "Gowun+Dodum" },
  "noto-sans": { css: "'Noto Sans KR'",        name: "본고딕",       kind: "고딕", g: "Noto+Sans+KR:wght@300;400;500;700" },
  "plex":      { css: "'IBM Plex Sans KR'",    name: "플렉스",       kind: "고딕", g: "IBM+Plex+Sans+KR:wght@300;400;500" },
  "pen":       { css: "'Nanum Pen Script'",    name: "나눔펜",       kind: "손글씨", g: "Nanum+Pen+Script" },
  "gaegu":     { css: "'Gaegu'",               name: "개구",         kind: "손글씨", g: "Gaegu:wght@400;700" },
  "melody":    { css: "'Hi Melody'",           name: "하이멜로디",   kind: "손글씨", g: "Hi+Melody" },
  // 영문
  "cormorant": { css: "'Cormorant Garamond'",  name: "Cormorant",    kind: "영문", g: "Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500" },
  "playfair":  { css: "'Playfair Display'",    name: "Playfair",     kind: "영문", g: "Playfair+Display:ital,wght@0,400;0,600;1,400" },
  "cinzel":    { css: "'Cinzel'",              name: "Cinzel",       kind: "영문", g: "Cinzel:wght@400;600" },
  "instrument":{ css: "'Instrument Serif'",    name: "Instrument",   kind: "영문", g: "Instrument+Serif:ital@0;1" },
  "gloock":    { css: "'Gloock'",              name: "Gloock",       kind: "영문", g: "Gloock" },
  "montserrat":{ css: "'Montserrat'",          name: "Montserrat",   kind: "영문", g: "Montserrat:wght@300;400;500;600" },
  "vibes":     { css: "'Great Vibes'",         name: "Great Vibes",  kind: "필기체", g: "Great+Vibes" },
  "pinyon":    { css: "'Pinyon Script'",       name: "Pinyon",       kind: "필기체", g: "Pinyon+Script" },
  "parisienne":{ css: "'Parisienne'",          name: "Parisienne",   kind: "필기체", g: "Parisienne" },
  "caveat":    { css: "'Caveat'",              name: "Caveat",       kind: "필기체", g: "Caveat:wght@400;600" },
  "italiana":  { css: "'Italiana'",            name: "Italiana",     kind: "영문", g: "Italiana" },
  "lora":      { css: "'Lora'",                name: "Lora",         kind: "영문", g: "Lora:ital,wght@0,400;0,600;1,400" },
  "dmserif":   { css: "'DM Serif Display'",    name: "DM Serif",     kind: "영문", g: "DM+Serif+Display:ital@0;1" },
  "marcellus": { css: "'Marcellus'",           name: "Marcellus",    kind: "영문", g: "Marcellus" },
  "bodoni":    { css: "'Bodoni Moda'",         name: "Bodoni Moda",  kind: "영문", g: "Bodoni+Moda:ital,wght@0,400;0,500;0,600;1,400" },
  "birthstone":{ css: "'Birthstone'",          name: "Birthstone",   kind: "필기체", g: "Birthstone" },
  "diphylleia":{ css: "'Diphylleia'",          name: "디필레이아",   kind: "명조", g: "Diphylleia" },
  "jua":       { css: "'Jua'",                 name: "주아",         kind: "둥근", g: "Jua" },
  "dohyeon":   { css: "'Do Hyeon'",            name: "도현",         kind: "굵은", g: "Do+Hyeon" }
};
const FONT_FALLBACK = ", 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
function fontCss(el, s){
  const f = FONTS[el.font] || FONTS["noto-sans"];
  return `${el.it ? "italic " : ""}${el.wt || 400} ${Math.max(.5, el.size * PT * s)}px ${f.css}${FONT_FALLBACK}`;
}
// 구글 폰트 CSS 주소 (쓰는 글꼴만)
function fontHref(ids){
  const fam = [...new Set(ids)].filter(id => FONTS[id]).map(id => "family=" + FONTS[id].g);
  return "https://fonts.googleapis.com/css2?" + fam.join("&") + "&display=block";
}
// 그리기 전에 그 글자에 필요한 글꼴 조각을 불러와요 (한글 글꼴은 글자 범위별로 나뉘어 있어요)
function loadFonts(pairs){
  if(!document.fonts || !document.fonts.load) return Promise.resolve();
  const seen = new Set(), jobs = [];
  for(const [font, wt, it, text] of pairs){
    const f = FONTS[font]; if(!f) continue;
    const k = font + wt + it + text; if(seen.has(k)) continue; seen.add(k);
    jobs.push(document.fonts.load(`${it ? "italic " : ""}${wt || 400} 20px ${f.css}`, text || "가A").catch(() => null));
  }
  return Promise.all(jobs);
}

// ===== 색 =====
// 글자·장식 색은 "역할"로 적어요: bg(바탕) ink(글자) sub(작은 글자) accent(포인트) line(선). 색 조합을 바꾸면 한꺼번에 바뀌어요.
function colorOf(c, pal){ return (pal && pal[c]) || c || "#222"; }

// ===== 글자 배치 =====
const _mc = document.createElement("canvas").getContext("2d");
function measure(ctx, text, ls, fs){
  if(!ls) return ctx.measureText(text).width;
  let w = 0; for(const ch of text) w += ctx.measureText(ch).width + ls * fs;
  return Math.max(0, w - ls * fs);
}
// 줄 나누기: 사용자가 넣은 줄바꿈은 그대로, 너비를 넘으면 띄어쓰기 기준으로 (단어는 안 쪼개요. 한 단어가 너무 길면 글자 단위)
function wrapLines(ctx, text, maxW, ls, fs){
  const out = [];
  for(const para of String(text).split("\n")){
    if(!maxW){ out.push(para); continue; }
    const words = para.split(" ");
    let cur = "";
    for(const w of words){
      const t = cur ? cur + " " + w : w;
      if(measure(ctx, t, ls, fs) <= maxW || !cur){
        if(!cur && measure(ctx, w, ls, fs) > maxW){
          // 한 단어가 너무 김 → 글자 단위
          let piece = "";
          for(const ch of w){
            if(measure(ctx, piece + ch, ls, fs) > maxW && piece){ out.push(piece); piece = ch; }
            else piece += ch;
          }
          cur = piece;
        } else cur = t;
      } else { out.push(cur); cur = w; }
    }
    out.push(cur);
  }
  return out;
}
// 글 상자 계산 (mm 단위로 돌려줘요)
function layoutText(el, text, s){
  const ctx = _mc;
  ctx.font = fontCss(el, s);
  const fs = el.size * PT * s;
  const ls = (el.ls || 0) / 1000;
  const t = el.upper ? String(text).toUpperCase() : String(text);
  const maxW = el.w ? el.w * s : 0;
  const lines = wrapLines(ctx, t, maxW, ls, fs);
  const lh = fs * (el.lh || 1.5);
  const widths = lines.map(l => measure(ctx, l, ls, fs));
  const w = el.w ? el.w * s : Math.max(1, ...widths);
  return { lines, widths, lh, fs, ls, w: w / s, h: Math.max(lh, lh * lines.length) / s };
}

function drawText(ctx, el, text, s, pal){
  const L = layoutText(el, text, s);
  ctx.save();
  ctx.font = fontCss(el, s);
  ctx.fillStyle = colorOf(el.color || "ink", pal);
  ctx.textBaseline = "middle";
  if(el.op != null) ctx.globalAlpha = el.op;
  const x0 = el.x * s, y0 = el.y * s, W = L.w * s;
  L.lines.forEach((line, i) => {
    const lw = L.widths[i];
    let x = x0;
    if(el.align === "center") x = x0 + (W - lw) / 2;
    else if(el.align === "right") x = x0 + W - lw;
    const y = y0 + L.lh * (i + .5);
    if(!L.ls){ ctx.textAlign = "left"; ctx.fillText(line, x, y); }
    else {
      ctx.textAlign = "left";
      for(const ch of line){ ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + L.ls * L.fs; }
    }
  });
  ctx.restore();
  return { x: el.x, y: el.y, w: L.w, h: L.h };
}

// ===== 장식 그림 (손으로 그린 듯한 선 장식을 계산으로 만들어요) =====
// 모든 장식은 (x, y, w, h) 상자 안에 맞춰 그려요. style: "line"(선) | "fill"(채움)
// 잎 한 장: 밑동(0,0) → 끝(len,0). 밑동 쪽이 통통하고 끝이 뾰족한 잎 (wid ≈ 잎 폭)
function leaf(ctx, cx, cy, len, wid, ang, fill){
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * .16, -wid * .68, len * .6, -wid * .62, len, 0);
  ctx.bezierCurveTo(len * .64, wid * .56, len * .2, wid * .6, 0, 0);
  ctx.closePath();
  if(fill) ctx.fill(); else ctx.stroke();
  if(!fill && len > wid * 3){ ctx.beginPath(); ctx.moveTo(len * .1, 0); ctx.quadraticCurveTo(len * .4, -wid * .05, len * .7, -wid * .02); ctx.globalAlpha *= .55; ctx.stroke(); }
  ctx.restore();
}
// 점선 (o.dash): 도장 자리 · 절취선처럼 '비워 둔 칸'을 보여 줄 때
function artDash(ctx, o){ if(o && o.dash){ const k = Math.max(.6, ctx.lineWidth); ctx.setLineDash([k * 2.8, k * 2.3]); } }
const ART = {
  // 잎 가지: 아래 왼쪽 → 위 오른쪽으로 휘는 줄기에 잎이 엇갈려 달려요
  sprig(ctx, w, h, o){
    const n = o.n || 7, fill = o.style === "fill";
    // 줄기: 아래 왼쪽 → 위 오른쪽으로 부드럽게 휘어요. 잎은 끝으로 갈수록 작아져요
    const p0 = [w * .06, h * .96], p1 = [w * .2, h * .52], p2 = [w * .5, h * .22], p3 = [w * .86, h * .12];
    const P = t => { const a = 1 - t; return [0, 1].map(k => a * a * a * p0[k] + 3 * a * a * t * p1[k] + 3 * a * t * t * p2[k] + t * t * t * p3[k]); };
    ctx.beginPath(); for(let i = 0; i <= 40; i++){ const [x, y] = P(i / 40); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
    const L = Math.hypot(w, h) * .19;
    for(let i = 0; i < n; i++){
      const t = .1 + .8 * i / Math.max(1, n - 1), [x, y] = P(t), [x2, y2] = P(Math.min(1, t + .01));
      const dir = Math.atan2(y2 - y, x2 - x), side = i % 2 ? 1 : -1, k = 1 - t * .5;
      leaf(ctx, x, y, L * k, L * .5 * k, dir + side * .72, fill);
    }
    const [ex, ey] = P(1), [px, py] = P(.97);
    leaf(ctx, ex, ey, L * .42, L * .22, Math.atan2(ey - py, ex - px), fill);
  },
  // 리스: 아래에서 두 가지가 살짝 엇갈려 올라가 위쪽 가운데만 비워요. 잎은 엇갈려 나고 끝으로 갈수록 작아요
  // o.berry = 작은 열매 몇 알, o.gap = 위쪽 빈자리(라디안)
  wreath(ctx, w, h, o){
    const cx = w / 2, cy = h / 2, r = Math.min(w, h) * .4, fill = o.style === "fill";
    const n = o.n || 18, gap = o.gap != null ? o.gap : .6, L0 = r * .29;
    for(const dir of [1, -1]){
      const a0 = Math.PI / 2 - dir * .22, a1 = Math.PI / 2 + dir * (Math.PI - gap / 2);
      const at = t => { const a = a0 + (a1 - a0) * t; return [cx + r * Math.cos(a), cy + r * Math.sin(a), a + dir * Math.PI / 2, a]; };
      ctx.beginPath(); for(let i = 0; i <= 60; i++){ const [x, y] = at(i / 60); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
      for(let i = 0; i < n; i++){
        const t = .1 + .84 * i / (n - 1), [x, y, th, a] = at(t), k = 1 - t * .38;
        const out = i % 2 === 0 ? -dir : dir;          // 바깥쪽 · 안쪽 번갈아
        leaf(ctx, x, y, L0 * k, L0 * .46 * k, th + out * .55, fill);
        if(o.berry && i % 5 === 2){
          // 잎 반대편에 열매 세 알
          const nx = Math.cos(a) * (out === -dir ? -1 : 1), ny = Math.sin(a) * (out === -dir ? -1 : 1), tx = Math.cos(th), ty = Math.sin(th), br = r * .024;
          for(const [u, v] of [[.07, .03], [.12, .075], [.135, .005]]){
            ctx.beginPath(); ctx.arc(x + (nx * u + tx * v) * r, y + (ny * u + ty * v) * r, br, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
      const [ex, ey, eth] = at(1); leaf(ctx, ex, ey, L0 * .5, L0 * .28, eth, fill);
    }
  },
  // 아치 틀
  arch(ctx, w, h, o){
    const r = w / 2, dbl = o.double;
    const path = (inset) => { ctx.beginPath(); ctx.moveTo(inset, h - inset); ctx.lineTo(inset, r); ctx.arc(w / 2, r, r - inset, Math.PI, 0); ctx.lineTo(w - inset, h - inset); ctx.closePath(); };
    if(o.style === "fill"){ path(0); ctx.fill(); return; }
    artDash(ctx, o);
    path(0); ctx.stroke(); if(dbl){ path(Math.min(w, h) * .03); ctx.stroke(); }
  },
  // 네모 틀 (double = 두 줄, notch = 모서리 안으로 파인 모양)
  frame(ctx, w, h, o){
    const k = Math.min(w, h);
    const rect = (i) => {
      ctx.beginPath();
      if(o.notch){
        const n = k * .06 + i;
        ctx.moveTo(i + n, i); ctx.lineTo(w - i - n, i); ctx.arc(w - i, i, n, Math.PI, Math.PI / 2, true);
        ctx.lineTo(w - i, h - i - n); ctx.arc(w - i, h - i, n, -Math.PI / 2, Math.PI, true);
        ctx.lineTo(i + n, h - i); ctx.arc(i, h - i, n, 0, -Math.PI / 2, true);
        ctx.lineTo(i, i + n); ctx.arc(i, i, n, Math.PI / 2, 0, true); ctx.closePath();
      } else if(o.round){ const rr = k * .06; ctx.roundRect ? ctx.roundRect(i, i, w - 2 * i, h - 2 * i, rr) : ctx.rect(i, i, w - 2 * i, h - 2 * i); }
      else ctx.rect(i, i, w - 2 * i, h - 2 * i);
    };
    artDash(ctx, o);
    rect(0); ctx.stroke(); if(o.double){ rect(k * .025); ctx.stroke(); }
  },
  // 물결(스캘럽) 테두리. o.d = 물결 하나의 폭(mm) — 화면과 인쇄에서 같은 크기 (없으면 상자 짧은 변의 5%)
  scallop(ctx, w, h, o){
    const d = o.d || Math.min(w, h) * .05, nx = Math.max(3, Math.round(w / d)), ny = Math.max(3, Math.round(h / d));
    const sx = w / nx, sy = h / ny;
    ctx.beginPath(); ctx.moveTo(0, 0);
    for(let i = 0; i < nx; i++) ctx.quadraticCurveTo(sx * (i + .5), -sx * .55, sx * (i + 1), 0);
    for(let i = 0; i < ny; i++) ctx.quadraticCurveTo(w + sy * .55, sy * (i + .5), w, sy * (i + 1));
    for(let i = nx; i > 0; i--) ctx.quadraticCurveTo(sx * (i - .5), h + sx * .55, sx * (i - 1), h);
    for(let i = ny; i > 0; i--) ctx.quadraticCurveTo(-sy * .55, sy * (i - .5), 0, sy * (i - 1));
    ctx.closePath(); o.style === "fill" ? ctx.fill() : ctx.stroke();
  },
  // 가운데 마름모가 있는 가로선
  divider(ctx, w, h, o){
    const y = h / 2, d = Math.min(h * .5, w * .04);
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w / 2 - d * 2, y); ctx.moveTo(w / 2 + d * 2, y); ctx.lineTo(w, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w / 2, y - d); ctx.lineTo(w / 2 + d, y); ctx.lineTo(w / 2, y + d); ctx.lineTo(w / 2 - d, y); ctx.closePath(); ctx.fill();
  },
  line(ctx, w, h, o){ artDash(ctx, o); ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke(); },
  vline(ctx, w, h, o){ artDash(ctx, o); ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke(); },
  dots(ctx, w, h, o){ const n = o.n || 3, r = Math.min(h / 2, w / (n * 4)); for(let i = 0; i < n; i++){ ctx.beginPath(); ctx.arc(w / 2 + (i - (n - 1) / 2) * r * 4, h / 2, r, 0, Math.PI * 2); ctx.fill(); } },
  // 하트: 둥근 두 봉우리 + 뾰족한 아래 (style "line" = 선, dash = 점선)
  heart(ctx, w, h, o){
    const X = v => v * w, Y = v => v * h;
    ctx.beginPath(); ctx.moveTo(X(.5), Y(.22));
    ctx.bezierCurveTo(X(.47), Y(.08), X(.37), Y(0), X(.25), Y(0));
    ctx.bezierCurveTo(X(.1), Y(0), X(0), Y(.13), X(0), Y(.3));
    ctx.bezierCurveTo(X(0), Y(.55), X(.28), Y(.73), X(.5), Y(1));
    ctx.bezierCurveTo(X(.72), Y(.73), X(1), Y(.55), X(1), Y(.3));
    ctx.bezierCurveTo(X(1), Y(.13), X(.9), Y(0), X(.75), Y(0));
    ctx.bezierCurveTo(X(.63), Y(0), X(.53), Y(.08), X(.5), Y(.22));
    ctx.closePath();
    if(o.style === "line"){ artDash(ctx, o); ctx.stroke(); } else ctx.fill();
  },
  // 반지 두 개
  rings(ctx, w, h){ const r = Math.min(w / 3.2, h / 2.1); ctx.beginPath(); ctx.arc(w / 2 - r * .55, h / 2, r, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(w / 2 + r * .55, h / 2, r, 0, Math.PI * 2); ctx.stroke(); },
  // 반짝이 별 (네 갈래)
  sparkle(ctx, w, h, o){
    const one = (cx, cy, r) => { ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.quadraticCurveTo(cx, cy, cx + r, cy); ctx.quadraticCurveTo(cx, cy, cx, cy + r); ctx.quadraticCurveTo(cx, cy, cx - r, cy); ctx.quadraticCurveTo(cx, cy, cx, cy - r); ctx.fill(); };
    const r = Math.min(w, h) / 2; one(w * .42, h * .55, r * .8); if(o.n !== 1){ one(w * .82, h * .2, r * .32); one(w * .15, h * .15, r * .22); }
  },
  // 튤립 한 송이 (선)
  tulip(ctx, w, h, o){
    const cx = w / 2, fill = o.style === "fill";
    ctx.beginPath(); ctx.moveTo(cx, h); ctx.quadraticCurveTo(cx - w * .04, h * .62, cx, h * .42); ctx.stroke();
    leaf(ctx, cx - w * .01, h * .9, h * .38, h * .09, -Math.PI / 2 - .55, fill);
    leaf(ctx, cx + w * .01, h * .8, h * .3, h * .08, -Math.PI / 2 + .6, fill);
    const bw = Math.min(w * .3, h * .2), top = h * .06, bot = h * .44;
    ctx.beginPath();
    ctx.moveTo(cx - bw, top + (bot - top) * .25);
    ctx.quadraticCurveTo(cx - bw * 1.05, bot, cx, bot);
    ctx.quadraticCurveTo(cx + bw * 1.05, bot, cx + bw, top + (bot - top) * .25);
    ctx.lineTo(cx + bw * .45, top + (bot - top) * .45); ctx.lineTo(cx, top); ctx.lineTo(cx - bw * .45, top + (bot - top) * .45); ctx.closePath();
    fill ? ctx.fill() : ctx.stroke();
  },
  // 리본 매듭: 양쪽 고리 + 가운데 매듭 + 끝이 V자로 파인 두 꼬리 (style "fill" = 채움)
  bow(ctx, w, h, o){
    const cx = w / 2, cy = h * .34, fill = o.style === "fill";
    for(const sd of [-1, 1]){
      const X = v => cx + sd * v * w, Y = v => cy + v * h;
      // 고리
      ctx.beginPath(); ctx.moveTo(X(.03), Y(-.06));
      ctx.bezierCurveTo(X(.15), Y(-.44), X(.5), Y(-.42), X(.47), Y(-.1));
      ctx.bezierCurveTo(X(.45), Y(.1), X(.22), Y(.12), X(.03), Y(.06));
      ctx.closePath(); fill ? ctx.fill() : ctx.stroke();
      // 고리 안 주름 (선 모양일 때)
      if(!fill){ ctx.beginPath(); ctx.moveTo(X(.06), Y(0)); ctx.quadraticCurveTo(X(.2), Y(-.05), X(.3), Y(-.2)); ctx.stroke(); }
      // 꼬리
      ctx.beginPath(); ctx.moveTo(X(-.005), Y(.05));
      ctx.quadraticCurveTo(X(.05), Y(.36), X(.15), Y(.64));
      ctx.lineTo(X(.2), Y(.55)); ctx.lineTo(X(.27), Y(.61));
      ctx.quadraticCurveTo(X(.14), Y(.32), X(.06), Y(.03));
      ctx.closePath(); fill ? ctx.fill() : ctx.stroke();
    }
    // 가운데 매듭
    ctx.beginPath(); ctx.ellipse(cx, cy, w * .055, h * .09, 0, 0, Math.PI * 2); ctx.fill();
  },
  // 해(빛줄기) — 반쪽 태양
  sun(ctx, w, h, o){
    const cx = w / 2, cy = h * .95, r = Math.min(w * .22, h * .45), n = o.n || 13;
    ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 0); o.style === "fill" ? ctx.fill() : ctx.stroke();
    for(let i = 0; i < n; i++){ const a = Math.PI + Math.PI * (i + .5) / n; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r * 1.25, cy + Math.sin(a) * r * 1.25); ctx.lineTo(cx + Math.cos(a) * r * (i % 2 ? 1.7 : 1.95), cy + Math.sin(a) * r * (i % 2 ? 1.7 : 1.95)); ctx.stroke(); }
  },
  // 체크무늬 (깅엄) — 바탕 무늬로 써요
  gingham(ctx, w, h, o){
    const d = o.d || 6, a = ctx.globalAlpha;
    ctx.globalAlpha = a * .5;
    for(let x = 0; x < w; x += d * 2) ctx.fillRect(x, 0, d, h);
    for(let y = 0; y < h; y += d * 2) ctx.fillRect(0, y, w, d);
    ctx.globalAlpha = a;
  },
  // 꽃잎 다섯 장 작은 꽃
  // 꽃잎은 끝이 살짝 파인 벚꽃 모양, 가운데는 꽃술 점 (구멍을 뚫지 않아요 — 인쇄 파일에서 검은 점이 되지 않게)
  blossom(ctx, w, h, o){
    const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2, fill = o.style !== "line", n = o.n || 5;
    for(let i = 0; i < n; i++){
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-Math.PI / 2 + i * Math.PI * 2 / n);
      ctx.beginPath(); ctx.moveTo(r * .2, 0);
      ctx.bezierCurveTo(r * .28, -r * .46, r * .94, -r * .52, r * .97, -r * .12);
      ctx.lineTo(r * .84, 0); ctx.lineTo(r * .97, r * .12);
      ctx.bezierCurveTo(r * .94, r * .52, r * .28, r * .46, r * .2, 0);
      ctx.closePath(); fill ? ctx.fill() : ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(cx, cy, r * .11, 0, Math.PI * 2); ctx.fill();
  },
  // 우표 종이: 가장자리를 작은 반원으로 톡톡 뜯은 모양. o.d = 뜯긴 자리 간격(mm)
  postage(ctx, w, h, o){
    const d = o.d || Math.min(w, h) * .06, nx = Math.max(4, Math.round(w / d)), ny = Math.max(4, Math.round(h / d));
    const sx = w / nx, sy = h / ny, r = Math.min(sx, sy) * .3;
    ctx.beginPath(); ctx.moveTo(0, 0);
    for(let i = 0; i < nx; i++) ctx.arc(sx * (i + .5), 0, r, Math.PI, 0, true);
    ctx.lineTo(w, 0);
    for(let i = 0; i < ny; i++) ctx.arc(w, sy * (i + .5), r, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(w, h);
    for(let i = nx; i > 0; i--) ctx.arc(sx * (i - .5), h, r, 0, Math.PI, true);
    ctx.lineTo(0, h);
    for(let i = ny; i > 0; i--) ctx.arc(0, sy * (i - .5), r, Math.PI / 2, -Math.PI / 2, true);
    ctx.closePath(); o.style === "line" ? ctx.stroke() : ctx.fill();
  },
  // 우체국 소인: 동그라미 두 줄 + 오른쪽으로 흐르는 물결 네 줄
  postmark(ctx, w, h, o){
    const r = h / 2, x0 = h * 1.02, L = w - x0, n = Math.max(2, Math.round(L / (h * .42)));
    ctx.beginPath(); ctx.arc(r, r, r - ctx.lineWidth, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(r, r, r * .74, 0, Math.PI * 2); ctx.stroke();
    for(let k = 0; k < 4; k++){
      const y = h * (.23 + k * .18), a = h * .07, sx = L / n;
      ctx.beginPath(); ctx.moveTo(x0, y);
      for(let i = 0; i < n; i++) ctx.bezierCurveTo(x0 + sx * (i + .33), y - a * 1.6, x0 + sx * (i + .67), y + a * 1.6, x0 + sx * (i + 1), y);
      ctx.stroke();
    }
  },
  // 타원 틀
  oval(ctx, w, h, o){ artDash(ctx, o); ctx.beginPath(); ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); o.style === "fill" ? ctx.fill() : ctx.stroke(); if(o.double){ ctx.beginPath(); ctx.ellipse(w / 2, h / 2, w / 2 - Math.min(w, h) * .03, h / 2 - Math.min(w, h) * .03, 0, 0, Math.PI * 2); ctx.stroke(); } },
  // 실링 왁스 (울퉁불퉁한 가장자리 + 안쪽 동그라미)
  wax(ctx, w, h){
    const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2, n = 22;
    ctx.beginPath();
    for(let i = 0; i <= n * 4; i++){ const a = i / (n * 4) * Math.PI * 2, k = 1 - .05 * (1 + Math.sin(a * n)) / 2 - .03 * Math.sin(a * 3 + 1); const x = cx + Math.cos(a) * r * k, y = cy + Math.sin(a) * r * k; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.closePath(); ctx.fill();
    ctx.save(); ctx.globalAlpha *= .35; ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = Math.max(.5, r * .04);
    ctx.beginPath(); ctx.arc(cx, cy, r * .72, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  },
  // 물방울 무늬 (바탕)
  polka(ctx, w, h, o){
    const d = o.d || 8, r = d * .14;
    for(let y = d / 2, row = 0; y < h + d; y += d * .87, row++) for(let x = (row % 2 ? d / 2 : 0); x < w + d; x += d){ ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
  },
  // 동그란 도장 테두리 (점선)
  seal(ctx, w, h, o){
    const r = Math.min(w, h) / 2 - .3, cx = w / 2, cy = h / 2;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    if(o.dash){ ctx.save(); ctx.setLineDash([r * .08, r * .08]); ctx.beginPath(); ctx.arc(cx, cy, r * .86, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
  },
  // 도장 자리: 점선 동그라미 (식권 접수대에서 도장 찍는 빈칸)
  stamp(ctx, w, h){
    const k = ctx.lineWidth, r = Math.min(w, h) / 2 - k;
    ctx.setLineDash([k * 2.6, k * 2.4]); ctx.beginPath(); ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2); ctx.stroke();
  },
  // 절취선: 작은 점을 줄지어 (세로로 긴 상자면 세로, 가로로 긴 상자면 가로)
  perf(ctx, w, h){
    const v = h >= w, L = v ? h : w, r = Math.max(.3, ctx.lineWidth * .55), step = r * 5;
    const n = Math.max(2, Math.floor(L / step) + 1), off = (L - (n - 1) * step) / 2;
    for(let i = 0; i < n; i++){ const p = off + i * step; ctx.beginPath(); ctx.arc(v ? w / 2 : p, v ? p : h / 2, r, 0, Math.PI * 2); ctx.fill(); }
  },
  // 잎 구분선: 가운데 작은 점 + 양쪽으로 뻗는 가는 잎 줄기
  vine(ctx, w, h, o){
    const cx = w / 2, cy = h / 2, fill = o.style !== "line", L = Math.min(h * .78, w * .12);
    ctx.beginPath(); ctx.arc(cx, cy, Math.min(h * .1, w * .016), 0, Math.PI * 2); ctx.fill();
    for(const sd of [-1, 1]){
      const x0 = cx + sd * w * .07, x1 = cx + sd * w * .47, base = sd > 0 ? 0 : Math.PI;
      ctx.beginPath(); ctx.moveTo(x0, cy); ctx.lineTo(x1, cy); ctx.stroke();
      for(let i = 0; i < 3; i++){
        const t = .12 + i * .28, x = x0 + (x1 - x0) * t, up = i % 2 === 0, k = 1 - t * .35;
        leaf(ctx, x, cy, L * k, L * .46 * k, base + (up ? -1 : 1) * sd * .55, fill);
      }
      leaf(ctx, x1, cy, L * .6, L * .3, base, fill);
    }
  }
};
const ART_NAMES = { postage: "우표", postmark: "소인", oval: "타원 틀", wax: "실링", polka: "물방울", sprig: "잎 가지", wreath: "리스", arch: "아치", frame: "네모 틀", scallop: "물결 테두리", divider: "가운데 선", line: "가로선", vline: "세로선", dots: "점 세 개", heart: "하트", rings: "반지", sparkle: "반짝이", tulip: "튤립", bow: "리본", sun: "햇살", gingham: "체크무늬", blossom: "작은 꽃", seal: "동그라미", stamp: "도장 자리", perf: "절취선", vine: "잎 구분선" };

function drawArt(ctx, el, s, pal){
  const fn = ART[el.art]; if(!fn) return;
  ctx.save();
  const w = el.w * s, h = el.h * s;
  ctx.translate(el.x * s, el.y * s);
  if(el.flip){ ctx.translate(w, 0); ctx.scale(-1, 1); }
  if(el.flipY){ ctx.translate(0, h); ctx.scale(1, -1); }
  if(el.rot){ ctx.translate(w / 2, h / 2); ctx.rotate(el.rot * Math.PI / 180); ctx.translate(-w / 2, -h / 2); }
  const c = colorOf(el.color || "accent", pal);
  ctx.strokeStyle = c; ctx.fillStyle = c;
  ctx.lineWidth = Math.max(.2, (el.lw || .3) * s);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  if(el.op != null) ctx.globalAlpha = el.op;
  fn(ctx, w, h, { ...el, d: el.d ? el.d * s : undefined });
  ctx.restore();
}

// ===== QR =====
// qrcode-generator(MIT) 라이브러리로 칸을 만든 뒤 직접 그려요. 인쇄에서 읽히려면 15mm 이상, 진한 색이 좋아요.
function qrMatrix(text){
  if(typeof qrcode !== "function" || !text) return null;
  try { const q = qrcode(0, "M"); q.addData(unescape(encodeURIComponent(text)), "Byte"); q.make(); const n = q.getModuleCount(); const m = []; for(let r = 0; r < n; r++){ m.push([]); for(let c = 0; c < n; c++) m[r].push(q.isDark(r, c)); } return m; }
  catch(e){ return null; }
}
// 색 밝기 (0 = 검정, 1 = 흰색). #rgb · #rrggbb만
function lum(hex){
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || "").trim()); if(!m) return 1;
  let h = m[1]; if(h.length === 3) h = h.split("").map(c => c + c).join("");
  const v = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4));
  return .2126 * v[0] + .7152 * v[1] + .0722 * v[2];
}
function drawQR(ctx, el, s, pal, text){
  const m = qrMatrix(text);
  const x = el.x * s, y = el.y * s, w = el.w * s;
  ctx.save();
  if(!m){
    // 링크가 없을 때: 자리만 보여 줘요 (인쇄 파일에는 안 들어가요)
    if(!drawQR.print){ ctx.strokeStyle = colorOf("sub", pal); ctx.setLineDash([w * .05, w * .05]); ctx.lineWidth = Math.max(.5, .25 * s); ctx.strokeRect(x, y, w, w); }
    ctx.restore(); return;
  }
  // QR은 늘 '밝은 바탕 + 진한 칸'이어야 잘 찍혀요. 바탕이 어두운 색 조합이면 흰 칸을 깔고, 칸 색이 밝으면 먹색으로 바꿔요.
  const n = m.length, q = 2, cell = w / (n + q * 2);
  const bg = colorOf(el.bgc || "bg", pal), fg = colorOf(el.color || "ink", pal);
  const lightBg = lum(bg) > .72, darkFg = lum(fg) < .35;
  ctx.fillStyle = lightBg ? bg : "#FFFFFF";
  if(lightBg) ctx.fillRect(x, y, w, w);
  else { const r = cell * 1.2; ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + w, r); ctx.arcTo(x + w, y + w, x, y + w, r); ctx.arcTo(x, y + w, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = darkFg ? fg : "#1A1A1A";
  for(let r = 0; r < n; r++) for(let c = 0; c < n; c++) if(m[r][c]) ctx.fillRect(x + (c + q) * cell - .02, y + (r + q) * cell - .02, cell + .04, cell + .04);
  ctx.restore();
}

// ===== 사진 · 약도 그림 =====
// img: 불러온 이미지, el.fit: "cover"(칸 채우기) | "contain"(전체 보이기), el.cx·cy·z = 가운데·확대
function drawImg(ctx, el, s, img, pal){
  const x = el.x * s, y = el.y * s, w = el.w * s, h = el.h * s;
  ctx.save();
  if(el.shape === "arch"){ const r = w / 2; ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + r); ctx.arc(x + r, y + r, r, Math.PI, 0); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.clip(); }
  else if(el.shape === "circle"){ ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.clip(); }
  else { ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); }
  if(!img){
    if(!drawImg.print){ ctx.fillStyle = colorOf("line", pal); ctx.globalAlpha = .35; ctx.fillRect(x, y, w, h); }
    ctx.restore(); return;
  }
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const k = (el.fit === "contain" ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih)) * (el.z || 1);
  const dw = iw * k, dh = ih * k;
  const cx = el.cx != null ? el.cx : .5, cy = el.cy != null ? el.cy : .5;
  let dx = x + w / 2 - dw * cx, dy = y + h / 2 - dh * cy;
  if(el.fit !== "contain"){ dx = Math.min(x, Math.max(x + w - dw, dx)); dy = Math.min(y, Math.max(y + h - dh, dy)); }
  // 흑백: 아이폰 사파리는 ctx.filter를 몰라서, 흑백 사본을 한 번 만들어 두고 그려요
  ctx.drawImage(el.gray ? grayOf(img) : img, dx, dy, dw, dh);
  ctx.restore();
}

const GRAY = new WeakMap();
function grayOf(img){
  if(GRAY.has(img)) return GRAY.get(img);
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const c = document.createElement("canvas"); c.width = iw; c.height = ih;
  const g = c.getContext("2d"); g.drawImage(img, 0, 0);
  try {
    const d = g.getImageData(0, 0, iw, ih), a = d.data;
    for(let i = 0; i < a.length; i += 4){ const y = .2126 * a[i] + .7152 * a[i + 1] + .0722 * a[i + 2]; a[i] = a[i + 1] = a[i + 2] = y; }
    g.putImageData(d, 0, 0);
  } catch(e){ return img; }
  GRAY.set(img, c);
  return c;
}

// 재단선에 닿은 사진·색면은 재단 여백(bleed)까지 늘려서, 잘릴 때 흰 줄이 안 생기게
function toBleed(el, P, b){
  if(!b) return el;
  let { x, y, w, h } = el;
  if(x <= .01){ x -= b; w += b; }
  if(y <= .01){ y -= b; h += b; }
  if(x + w >= P.w - .01) w += b;
  if(y + h >= P.h - .01) h += b;
  return { ...el, x, y, w, h };
}

// ===== 한 면 그리기 =====
// P = { w, h, els: [...] }  (w·h = 완성 크기 mm)
// o = { s: mm당 픽셀, bleed: mm, pal, text(el) → 글, img(el) → 이미지, qr(el) → 링크, print: 인쇄용이면 true, hide: 숨길 id }
// 돌려주는 값: 요소마다 상자 (mm) — 손가락으로 집을 때 써요
function drawPage(ctx, P, o){
  const s = o.s, b = o.bleed || 0, pal = o.pal || {};
  drawQR.print = drawImg.print = !!o.print;
  ctx.save();
  ctx.fillStyle = colorOf("bg", pal);
  ctx.fillRect(0, 0, (P.w + 2 * b) * s, (P.h + 2 * b) * s);
  ctx.translate(b * s, b * s);
  const boxes = {};
  for(const el of P.els){
    if(el.off || (o.hide && o.hide === el.id)) continue;
    if(el.type === "text"){
      const t = o.text ? o.text(el) : el.t;
      if(t == null || t === "") { boxes[el.id] = { x: el.x, y: el.y, w: el.w || 10, h: el.size * PT * (el.lh || 1.5), empty: true }; continue; }
      boxes[el.id] = drawText(ctx, el, t, s, pal);
    } else if(el.type === "art"){
      // 바탕 무늬(gingham 등)는 재단 여백까지 칠해요
      if(el.full){ drawArt(ctx, { ...el, x: -b, y: -b, w: P.w + 2 * b, h: P.h + 2 * b }, s, pal); }
      else drawArt(ctx, el, s, pal);
      boxes[el.id] = { x: el.x, y: el.y, w: el.w, h: el.h };
    } else if(el.type === "qr"){
      drawQR(ctx, el, s, pal, o.qr ? o.qr(el) : "");
      boxes[el.id] = { x: el.x, y: el.y, w: el.w, h: el.w };
    } else if(el.type === "img"){
      drawImg(ctx, el.shape ? el : toBleed(el, P, b), s, o.img ? o.img(el) : null, pal);
      boxes[el.id] = { x: el.x, y: el.y, w: el.w, h: el.h };
    } else if(el.type === "rect"){
      ctx.save(); ctx.fillStyle = colorOf(el.color || "accent", pal); if(el.op != null) ctx.globalAlpha = el.op;
      const r = toBleed(el, P, b); ctx.fillRect(r.x * s, r.y * s, r.w * s, r.h * s);
      ctx.restore();
      boxes[el.id] = { x: el.x, y: el.y, w: el.w, h: el.h };
    }
  }
  ctx.restore();
  return boxes;
}

window.PAPER = { PT, FONTS, fontHref, loadFonts, colorOf, layoutText, drawPage, ART, ART_NAMES, qrMatrix };
