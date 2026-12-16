// 식전영상 템플릿: 장면마다 어떻게 그릴지. 그리기 도구는 engine.js의 Movie.kit
// 고른 근거: docs/식전영상/조사-디자인.md (2026-11-04) — 많이 쓰이는 순서로 러브 스토리 · 시네마 · 미니멀 · 무빙포스터
//
// 템플릿 하나 = {
//   key, name, desc, photos: [추천 최소, 최대]장,
//   bg 바탕색, edge 처음·끝 페이드 색, xf 장면이 겹치는 초, trans 'fade'(겹쳐 넘기기)·'dip'(색으로 사라졌다 나타나기)·'slide',
//   loop: true면 처음·끝에 검은 화면 없이 반복 재생용, fill: true면 곡이 끝날 때까지 사진을 다시 돌림,
//   keepXf: true면 박자에 맞춰 넘길 때도 겹치는 시간(xf)을 줄이지 않음 (보통은 한 박으로 짧아져요, 2차 업데이트),
//   time { open, parents, thanks, close: 장면 초, min·max: 사진 한 장 초,
//          fast: 음악에서 고른 구간에 맞추려고 빠르게 넘길 때 글 없는 사진 한 장의 가장 짧은 초, short: 그때 여는·인사·닫는 장면의 가장 짧은 초 (2차 업데이트) },
//   openPhoto·thanksPhoto·closePhoto: 그 장면에 사진을 깔지 (closePhoto 'first'는 1번 사진),
//   duo(M, lay): 한 장면에 사진 두 장일 때의 틀 { box, gap, lay 기본 배치('lr' 좌우·'tb' 위아래·'pip' 큰+작은), corner 작은 사진 자리 } (11/9),
//   duoBg: 두 장 장면에 프레임(둥근 사각·원·하트·아치)을 골랐을 때 틀 안 바탕색 후보 [{ c 색, name 이름 }] — 템플릿 분위기에 맞는 색, 첫 번째가 기본 (11/11),
//   fonts: 미리 받을 글꼴, open·photo·parents·thanks·close(ctx, M, s, u): 그리기
// }
// 그리기 함수에서 M.W·M.H 화면 크기, M.d 글 데이터, s 장면(s.caption 이야기 문구, s.ch 몇 번째 이야기, s.intro 신랑·신부 소개, s.text 인사 문장,
// s.j가 있으면 두 장 장면: s.i 앞 칸 사진, s.j 뒤 칸 사진, s.intro2 뒤 칸 소개 — 두 칸은 K.duo가 그려요),
// u 장면 안에서 지난 초(겹쳐 들어올 땐 음수).
// 글자는 화면 가장자리에서 떨어진 안쪽(가로·세로 6% 안)에만 둬요 — 식장 스크린은 가장자리가 잘릴 수 있어요.

// ===== 날짜·이름 표기 =====
const DAYS_EN = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"], DAYS_KO = ["일", "월", "화", "수", "목", "금", "토"];
const two = n => String(n).padStart(2, "0");
function dparts(d){
  if (!d.date) return null;
  const [y, m, dd] = d.date.split("-").map(Number);
  return { y, m, d: dd, w: new Date(y, m - 1, dd).getDay() };
}
function dateDot(d){ const p = dparts(d); return p ? `${p.y}. ${two(p.m)}. ${two(p.d)}` : ""; }        // 2026. 11. 21 (실제 영상에서 쓰는 표기)
function dateKo(d){ const p = dparts(d); return p ? `${p.y}년 ${p.m}월 ${p.d}일 ${DAYS_KO[p.w]}요일` : ""; }
function dateEn(d){ const p = dparts(d); return p ? `${p.y}.${two(p.m)}.${two(p.d)} ${DAYS_EN[p.w]}` : ""; }
const nameKo = (d, join = " · ") => `${d.groom || "신랑"}${join}${d.bride || "신부"}`;
const nameEn = (d, join = "  .  ") => d.groomEn && d.brideEn ? `${d.groomEn}${join}${d.brideEn}` : "";
const latin = s => !!s && /^[\x20-\x7E…’‘“”]+$/.test(s.replace(/\n/g, " "));   // 영어로만 쓴 문장

const TEMPLATES = [];

(() => {
  const K = Movie.kit;
  const F = {
    sans: '"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif',
    serif: '"Gowun Batang","AppleMyungjo","Nanum Myeongjo",serif',
    en: '"Cormorant Garamond","Times New Roman",serif',
    caps: '"Cinzel","Cormorant Garamond",serif'
  };
  const mm = M => Math.min(M.W, M.H);
  const tall = M => M.H > M.W;
  const fadeOut = (u, s, lead = 1.1) => 1 - K.rise(u, s.dur - lead, .8);   // 장면 끝나기 전에 글자 먼저 사라지기
  const ph = (M, s) => s.i != null ? M.bank.get(s.i) : null;

  // 큰 제목: 영어 문장이면 영문 글꼴, 한국어면 명조
  function title(ctx, M, str, x, y, a, o = {}){
    const m = mm(M), en = latin(str);
    K.block(ctx, str, x, y, { family: en ? (o.enFamily || F.en) : F.serif, weight: en ? (o.enWeight || 500) : 700,
      size: m * (en ? (o.enSize || .1) : (o.size || .074)), color: o.color || "#fff", alpha: a, maxW: M.W * .86, lh: 1.3,
      spacing: en && o.caps ? m * .012 : 0, shadow: o.shadow, rise: m * .02, reveal: o.reveal });
  }
  // 이름 줄: 영문 이름을 넣었으면 영문, 아니면 한글
  function names(ctx, M, x, y, a, o = {}){
    const m = mm(M), en = nameEn(M.d);
    K.text(ctx, en || nameKo(M.d), x, y, { family: en ? (o.enFamily || F.caps) : F.sans, weight: en ? 500 : (o.weight || 500),
      size: m * (o.size || .036), color: o.color || "rgba(255,255,255,.9)", spacing: m * (en ? .012 : .006), alpha: a, align: o.align });
  }
  // 사진 위 이야기 자막: 아래쪽을 어둡게 깔고 큰 글씨 (밝은 사진 위 흰 글자가 안 보이는 문제)
  function caption(ctx, M, s, u, o = {}){
    const m = mm(M), a = K.rise(u, .5, .9) * fadeOut(u, s);
    if (a <= 0) return;
    K.scrim(ctx, M, tall(M) ? .55 : .5, .66 * a);
    const opt = { family: F.serif, weight: 400, size: m * .05, color: "#fff", maxW: M.W * .84, lh: 1.45,
      rise: m * .014, shadow: "rgba(0,0,0,.45)", alpha: a, reveal: i => K.rise(u, .5 + i * .35, .9) };
    const half = K.wrap(ctx, s.caption, opt.maxW, opt).length * opt.size * opt.lh / 2;
    const y = Math.min(M.H * (tall(M) ? .8 : .82), (o.bottom != null ? o.bottom : M.H) - m * .06 - half);   // 줄이 많아도 아래 칸 안에
    if (o.chapter && s.ch) K.text(ctx, `CHAPTER ${["I", "II", "III", "IV", "V", "VI", "VII", "VIII"][s.ch - 1] || s.ch}`, M.W / 2, y - half - m * .035, { family: F.caps, weight: 500, size: m * .028, spacing: m * .012, color: o.chapter, alpha: a });
    K.block(ctx, s.caption, M.W / 2, y, opt);
  }
  // 신랑·신부 소개: 왼쪽 아래 이름표 + 해시태그 (sc: 두 장 장면에서 칸이 좁을 때 글씨를 줄이는 비율)
  function nameTag(ctx, M, u, it, x, y, a, o = {}, sc = 1){
    const m = mm(M) * sc;
    K.text(ctx, it.en ? (it.who === "신랑" ? "GROOM" : "BRIDE") : it.who, x, y, { family: it.en ? F.caps : F.sans, weight: 500, size: m * .03, spacing: m * .012, color: o.accent || "#F2C9D2", align: "left", alpha: a * K.rise(u, .3, .7) });
    if (it.name) K.text(ctx, it.name, x, y + m * .085, { family: F.serif, weight: 700, size: m * .085, color: "#fff", align: "left", alpha: a * K.rise(u, .6, .8), shadow: "rgba(0,0,0,.35)" });
    if (it.tags) K.text(ctx, it.tags, x, y + m * (it.name ? .17 : .085), { family: F.sans, weight: 500, size: m * .038, color: "rgba(255,255,255,.92)", align: "left", alpha: a * K.rise(u, 1.1, .8) });
  }
  function intro(ctx, M, s, u, o = {}){
    const a = fadeOut(u, s);
    if (a <= 0) return;
    K.scrim(ctx, M, .45, .7 * a);
    const y = o.y != null ? o.y : M.H * (tall(M) ? .78 : .74);
    nameTag(ctx, M, u, s.intro, M.W * .08, y, a, o);
  }
  // 두 장 장면의 소개: 칸마다 그 칸 왼쪽 아래에 이름표 (칸 아래쪽만 어둡게)
  function introDuo(ctx, M, s, u, boxes, o = {}){
    const a = fadeOut(u, s), m = mm(M);
    if (a <= 0) return;
    [[s.intro, boxes[0]], [s.intro2, boxes[1]]].forEach(([it, b]) => {
      if (!it) return;
      const sc = Math.max(.45, Math.min(1, b[2] / (M.W * .72), b[3] / (M.H * .6)));
      K.scrim(ctx, M, .45, .7 * a, b);
      nameTag(ctx, M, u, it, b[0] + m * .04, b[1] + b[3] - m * sc * .27, a, o, sc);
    });
  }
  // 프레임 장면의 글 (11/11): 사진이 모양 안에 들어가 바탕색이 보이니, 아래 가운데에 어두운 둥근 바탕 + 흰 글씨 — 바탕색이 밝아도 어두워도 읽혀요
  // 소개 장면이면 "신랑 민준 · 신부 서연" 한 줄 + 해시태그 한 줄, 아니면 이야기 문구
  function pillText(ctx, M, s, u, o = {}){
    const m = mm(M), a = K.rise(u, .5, .9) * fadeOut(u, s), its = [s.intro, s.intro2].filter(Boolean);
    const str = its.length ? [its.map(it => `${it.who} ${it.name || ""}`.trim()).join("  ·  "), its.map(it => it.tags).filter(Boolean).join("   ")].filter(Boolean).join("\n") : s.caption;
    if (a <= 0 || !str) return;
    const opt = { family: F.serif, weight: its.length ? 700 : 400, size: m * .044, color: "#fff", maxW: M.W * .8, lh: 1.45, alpha: a };
    const rows = K.wrap(ctx, str, opt.maxW, opt), hh = rows.length * opt.size * opt.lh, px = m * .04, py = m * .018;
    ctx.save(); ctx.font = `${opt.weight} ${Math.round(opt.size)}px ${opt.family}`;
    const tw = Math.max(...rows.map(r => ctx.measureText(r).width)); ctx.restore();
    const y = Math.min(M.H * .86, (o.bottom != null ? o.bottom : M.H) - m * .05 - py - hh / 2);
    ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = "rgba(0,0,0,.52)"; ctx.beginPath();
    K.rr(ctx, M.W / 2 - tw / 2 - px, y - hh / 2 - py, tw + 2 * px, hh + 2 * py, Math.min(m * .03, (hh + 2 * py) / 2)); ctx.fill(); ctx.restore();
    K.block(ctx, str, M.W / 2, y, opt);
  }
  // 인사 장면: 흐린 사진 위에 문장이 한 줄씩
  function message(ctx, M, s, u, o = {}){
    const m = mm(M), p = ph(M, s);
    if (p) { K.cover(ctx, p.bg, 0, 0, M.W, M.H, 1.1); K.veil(ctx, M.W, M.H, o.dim || "#000", .5); }
    K.block(ctx, s.text, M.W / 2, M.H / 2, { family: F.serif, weight: 400, size: m * .056, color: o.color || "#fff", maxW: M.W * .8, lh: 1.65,
      rise: m * .012, alpha: fadeOut(u, s, .9), reveal: i => K.rise(u, .5 + i * .5, 1) });
  }

  // ===== 1. 러브 스토리: 곡 하나에 연애부터 웨딩까지 (가장 흔한 형식) =====
  TEMPLATES.push({
    key: "story", name: "러브 스토리", desc: "곡 하나에 연애부터 웨딩까지 이어지는 이야기", photos: [30, 50],
    box: M => [0, 0, M.W, M.H], autoFit: true,
    bg: "#000", xf: 1.2, trans: "fade",
    time: { open: 7, parents: 7, thanks: 7, close: 8, min: 3.5, max: 6, fast: 1.2, short: { open: 4.5, parents: 4, thanks: 4, close: 4.5 } },
    openPhoto: true, thanksPhoto: true, closePhoto: true,
    duo: M => ({ box: [0, 0, M.W, M.H], gap: mm(M) * .008, lay: tall(M) ? "tb" : "lr", corner: "tr" }),   // 두 장: 화면을 반으로 (작은 사진은 자막을 피해 오른쪽 위)
    duoBg: [{ c: "#F3D5D8", name: "연분홍" }, { c: "#F4EBE1", name: "크림" }, { c: "#C9828C", name: "로즈" }, { c: "#4A1C28", name: "와인" }, { c: "#1D2A44", name: "네이비" }, { c: "#000000", name: "검정" }],
    fonts: [`700 40px ${F.serif}`, `400 40px ${F.serif}`, `500 40px ${F.en}`, `500 40px ${F.caps}`, `500 40px ${F.sans}`],
    open(ctx, M, s, u){
      const p = ph(M, s), m = mm(M);
      if (p) { K.photo(ctx, M, p, s, u, { zoom: .05 }); K.veil(ctx, M.W, M.H, "#000", .5); }
      const a = K.rise(u, .5, 1.3), b = K.rise(u, 1.6, 1.2), y = M.H * .45;
      title(ctx, M, M.d.open[0], M.W / 2, y, a, { shadow: "rgba(0,0,0,.35)" });
      ctx.save(); ctx.globalAlpha *= b; ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.fillRect(M.W / 2 - m * .04, y + m * .1, m * .08, Math.max(2, m * .003)); ctx.restore();
      names(ctx, M, M.W / 2, y + m * .17, b);
      K.text(ctx, dateDot(M.d), M.W / 2, y + m * .23, { family: F.en, weight: 500, size: m * .034, color: "rgba(255,255,255,.8)", spacing: m * .006, alpha: b });
    },
    photo(ctx, M, s, u){
      if (s.j != null) {   // 두 장 장면
        const R = K.duo(ctx, M, s, u);
        if (R.fr || R.cut) pillText(ctx, M, s, u);   // R.cut: 인물만 오려 낸 사진이 있으면 바탕색이 보이니 프레임 장면과 같은 글 모양으로 (11/25)
        else if (s.intro || s.intro2) introDuo(ctx, M, s, u, R.boxes); else if (s.caption) caption(ctx, M, s, u);
        return;
      }
      const p = ph(M, s);
      if (K.solo(ctx, M, s, u)) { pillText(ctx, M, s, u); return; }   // 한 장 장면에 프레임을 골랐을 때 (11/11 3판) — 사진을 아직 못 불러왔어도 바탕색은 칠해요
      if (p) K.photo(ctx, M, p, s, u);
      if (p && p.cut) pillText(ctx, M, s, u);   // 인물만 오려 낸 사진 (11/25): 바탕색 위라서 프레임 장면과 같은 글 모양
      else if (s.intro) intro(ctx, M, s, u); else if (s.caption) caption(ctx, M, s, u);
    },
    parents(ctx, M, s, u){ message(ctx, M, s, u); },
    thanks(ctx, M, s, u){ message(ctx, M, s, u); },
    close(ctx, M, s, u){
      const p = ph(M, s), m = mm(M);
      if (p) { K.photo(ctx, M, p, s, u, { zoom: .05 }); K.veil(ctx, M.W, M.H, "#000", .52); }
      const a = K.rise(u, .5, 1.2), b = K.rise(u, 1.8, 1.2);
      title(ctx, M, M.d.close, M.W / 2, M.H * .46, a, { size: .066, enSize: .085, shadow: "rgba(0,0,0,.35)" });
      names(ctx, M, M.W / 2, M.H * .46 + m * .16, b);
      K.text(ctx, dateDot(M.d), M.W / 2, M.H * .46 + m * .22, { family: F.en, weight: 500, size: m * .032, color: "rgba(255,255,255,.78)", spacing: m * .006, alpha: b });
    }
  });

  // ===== 2. 시네마: 영화 예고편처럼 (위아래 검은 띠, 카운트다운, 챕터 자막) =====
  const area = M => {   // 영화 화면 비율 2.39:1 (세로 영상은 4:5)
    const h = tall(M) ? Math.min(M.H, M.W * 1.25) : Math.min(M.H, M.W / 2.39);
    return [0, (M.H - h) / 2, M.W, h];
  };
  TEMPLATES.push({
    key: "cinema", name: "시네마", desc: "영화 예고편처럼. 위아래 검은 띠와 챕터 자막", photos: [25, 45], thumbAt: 5.6,
    box: M => area(M), autoFit: true,
    bg: "#000", xf: .9, trans: "dip", dip: "#000",
    time: { open: 9, parents: 7, thanks: 7, close: 9, min: 3.5, max: 5.5, fast: 1.2, short: { open: 6.5, parents: 4, thanks: 4, close: 5 } },   // 여는 장면은 카운트다운 2.7초 + 제목
    openPhoto: false, thanksPhoto: true, closePhoto: true,
    duo: M => ({ box: area(M), gap: mm(M) * .006, lay: tall(M) ? "tb" : "lr", corner: "tr" }),   // 두 장: 검은 띠 안을 반으로
    duoBg: [{ c: "#000000", name: "검정" }, { c: "#1B1A18", name: "차콜" }, { c: "#141C2B", name: "네이비" }, { c: "#3A1620", name: "버건디" }, { c: "#2A2B1E", name: "올리브" }, { c: "#CDBE9F", name: "샌드" }],
    fonts: [`500 40px ${F.caps}`, `700 40px ${F.caps}`, `700 40px ${F.serif}`, `400 40px ${F.serif}`, `500 40px ${F.en}`, `500 40px ${F.sans}`],
    open(ctx, M, s, u){
      const m = mm(M), cx = M.W / 2, cy = M.H / 2;
      if (u < 2.7) {   // 필름 카운트다운 3 · 2 · 1
        const n = 3 - Math.floor(Math.max(0, u) / .9), f = (Math.max(0, u) % .9) / .9, r = m * .3;
        ctx.save();
        ctx.fillStyle = "#1b1a18"; ctx.fillRect(0, 0, M.W, M.H);
        ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = Math.max(2, m * .004);
        ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(M.W, cy); ctx.moveTo(cx, 0); ctx.lineTo(cx, M.H); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, r * .82, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r * .82, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.closePath(); ctx.fill();
        ctx.restore();
        K.text(ctx, String(Math.max(1, n)), cx, cy + m * .01, { family: F.caps, weight: 700, size: m * .3, color: "rgba(255,255,255,.9)" });
        return;
      }
      const v = u - 2.7, a = K.rise(v, .2, 1.1), b = K.rise(v, 1.3, 1.1), y = M.H * .44;
      title(ctx, M, M.d.open[0], cx, y, a, { enFamily: F.caps, enWeight: 500, enSize: .085, caps: true });
      names(ctx, M, cx, y + m * .15, b, { size: .034 });
      K.text(ctx, dateDot(M.d), cx, y + m * .21, { family: F.caps, weight: 500, size: m * .028, color: "rgba(255,255,255,.7)", spacing: m * .01, alpha: b });
    },
    photo(ctx, M, s, u){
      const box = area(M);
      if (s.j != null) {   // 두 장 장면
        const R = K.duo(ctx, M, s, u, { zoom: .06 });
        if (R.fr || R.cut) pillText(ctx, M, s, u, { bottom: box[1] + box[3] });   // R.cut: 인물만 오려 낸 사진이 있는 장면 (11/25)
        else if (s.intro || s.intro2) introDuo(ctx, M, s, u, R.boxes, { accent: "#D9C08C" }); else if (s.caption) caption(ctx, M, s, u, { chapter: "#D9C08C", bottom: box[1] + box[3] });
        return;
      }
      const p = ph(M, s);
      if (K.solo(ctx, M, s, u, { zoom: .06 })) { pillText(ctx, M, s, u, { bottom: box[1] + box[3] }); return; }   // 한 장 장면 프레임
      if (p) K.photo(ctx, M, p, s, u, { box, zoom: .06 });
      if (p && p.cut) pillText(ctx, M, s, u, { bottom: box[1] + box[3] });   // 인물만 오려 낸 사진 (11/25)
      else if (s.intro) intro(ctx, M, s, u, { accent: "#D9C08C", y: box[1] + box[3] - mm(M) * .26 }); else if (s.caption) caption(ctx, M, s, u, { chapter: "#D9C08C", bottom: box[1] + box[3] });
    },
    parents(ctx, M, s, u){ message(ctx, M, s, u); },
    thanks(ctx, M, s, u){ message(ctx, M, s, u); },
    close(ctx, M, s, u){
      const p = ph(M, s), m = mm(M), cx = M.W / 2;
      if (p) { K.photo(ctx, M, p, s, u, { box: area(M), zoom: .04 }); K.veil(ctx, M.W, M.H, "#000", .6); }
      const a = K.rise(u, .5, 1.2), b = K.rise(u, 2, 1.2);
      title(ctx, M, M.d.close, cx, M.H * .42, a, { size: .062, enFamily: F.caps, enWeight: 500, enSize: .07, caps: true });
      // 엔딩 크레딧
      const rows = [[nameEn(M.d) ? "GROOM" : "신랑", M.d.groomEn || M.d.groom || ""], [nameEn(M.d) ? "BRIDE" : "신부", M.d.brideEn || M.d.bride || ""]].filter(([, v]) => v);   // 이름을 안 쓰면 크레딧 줄은 빼요
      rows.forEach(([k, v], i) => {
        const y = M.H * .42 + m * (.15 + i * .065);
        K.text(ctx, k, cx - m * .03, y, { family: nameEn(M.d) ? F.caps : F.sans, weight: 500, size: m * .026, spacing: m * .008, color: "#D9C08C", align: "right", alpha: b });
        K.text(ctx, v, cx + m * .03, y, { family: nameEn(M.d) ? F.caps : F.serif, weight: nameEn(M.d) ? 500 : 700, size: m * .036, spacing: nameEn(M.d) ? m * .008 : 0, color: "#fff", align: "left", alpha: b });
      });
      K.text(ctx, [dateDot(M.d), M.d.venue].filter(Boolean).join("   ·   "), cx, M.H * .42 + m * .32, { family: F.sans, weight: 400, size: m * .026, color: "rgba(255,255,255,.65)", alpha: b });
    },
    over(ctx, M, t){
      const [, y, , h] = area(M);
      K.grain(ctx, M, t, .05);
      K.vignette(ctx, M, .35);
      ctx.save(); ctx.fillStyle = "#000"; ctx.fillRect(0, 0, M.W, Math.ceil(y)); ctx.fillRect(0, Math.floor(y + h), M.W, M.H - Math.floor(y + h)); ctx.restore();
    }
  });

  // ===== 3. 미니멀: 밝은 바탕에 사진과 글자만 =====
  const INK = "#2A2622", PAPER = "#F3EEE6";
  const mbox = (M, p) => {   // 사진 칸: 사진 비율에 맞춰 (가로 사진 3:2, 세로 사진 4:5)
    const ar = p ? Math.max(.8, Math.min(1.5, p.w / p.h)) : 1.5;
    if (tall(M)) { const w = M.W * .84, h = Math.min(M.H * .6, w / ar); return [(M.W - w) / 2, M.H * .4 - h / 2, w, h]; }
    const h = M.H * .66, w = Math.min(M.W * .8, h * ar); return [(M.W - w) / 2, M.H * .09, w, h];
  };
  const mduo = (M, lay) => {   // 두 장의 틀: 좌우면 넓게, 위아래면 세로로 길게 (그림자는 칸마다 따로)
    const m = mm(M);
    if (tall(M)) { const w = M.W * .86, h = lay === "lr" ? M.H * .42 : M.H * .58; return { box: [(M.W - w) / 2, M.H * .4 - h / 2, w, h], gap: m * .03, lay: "tb", corner: "br" }; }
    const h = M.H * .64, w = lay === "tb" ? h * .9 : M.W * .84; return { box: [(M.W - w) / 2, M.H * .09, w, h], gap: m * .03, lay: "lr", corner: "br" };
  };
  TEMPLATES.push({
    key: "minimal", name: "미니멀", desc: "밝은 바탕에 사진과 글자만. 짧고 깔끔하게", photos: [10, 25],
    box: (M, p) => mbox(M, p), duo: mduo,
    duoBg: [{ c: PAPER, name: "종이" }, { c: "#FFFFFF", name: "화이트" }, { c: "#F1DADB", name: "연분홍" }, { c: "#DCE3D5", name: "세이지" }, { c: "#D9E4EC", name: "하늘" }, { c: INK, name: "먹색" }],
    bg: PAPER, edge: PAPER, xf: 1, trans: "fade", cutFlat: true,   // cutFlat: 인물만 오려 낸 사진의 바탕을 색 한 가지로만 (종이 바탕과 이어지게, 11/25)
    time: { open: 6, parents: 6, thanks: 6, close: 7, min: 3.5, max: 8, fast: 1.6, short: { open: 4.2, parents: 4, thanks: 4, close: 4.5 } },   // 슬라이드형 템플릿은 사진 11~27장, 장당 약 8초까지
    openPhoto: false, thanksPhoto: false, closePhoto: false,
    fonts: [`500 40px ${F.en}`, `italic 500 40px ${F.en}`, `700 40px ${F.serif}`, `400 40px ${F.serif}`, `400 40px ${F.sans}`, `500 40px ${F.caps}`],
    open(ctx, M, s, u){
      const m = mm(M), a = K.rise(u, .4, 1.2), b = K.rise(u, 1.4, 1.2), y = M.H * .44;
      ctx.fillStyle = PAPER; ctx.fillRect(0, 0, M.W, M.H);
      title(ctx, M, M.d.open[0], M.W / 2, y, a, { color: INK, enSize: .095 });
      ctx.save(); ctx.globalAlpha *= b; ctx.fillStyle = INK; ctx.fillRect(M.W / 2 - m * .035, y + m * .1, m * .07, Math.max(2, m * .0025)); ctx.restore();
      names(ctx, M, M.W / 2, y + m * .17, b, { color: INK, enFamily: F.caps, size: .034 });
      K.text(ctx, dateDot(M.d), M.W / 2, y + m * .23, { family: F.en, weight: 500, size: m * .032, color: "rgba(42,38,34,.7)", spacing: m * .006, alpha: b });
    },
    photo(ctx, M, s, u){
      const p = ph(M, s), m = mm(M);
      ctx.fillStyle = PAPER; ctx.fillRect(0, 0, M.W, M.H);
      const shade = b => { ctx.save(); ctx.fillStyle = "rgba(0,0,0,.06)"; ctx.fillRect(b[0] + m * .006, b[1] + m * .008, b[2], b[3]); ctx.restore(); };
      const whole = i => ((M.bank.meta && M.bank.meta(i)) || {}).fit === "whole" ? "contain" : "cover";
      // 사진 아래 글: 소개(두 장 장면이면 "신랑 민준 · 신부 서연")나 이야기 문구
      const under = by => {
        const a = K.rise(u, .5, .9) * fadeOut(u, s), its = [s.intro, s.intro2].filter(Boolean);
        if (its.length) {
          K.text(ctx, its.map(it => `${it.who} ${it.name || ""}`.trim()).join("  ·  "), M.W / 2, by + m * .07, { family: F.serif, weight: 700, size: m * .046, color: INK, alpha: a });
          const tags = its.map(it => it.tags).filter(Boolean).join("   ");
          if (tags) K.text(ctx, tags, M.W / 2, by + m * .135, { family: F.sans, weight: 400, size: m * .034, color: "rgba(42,38,34,.75)", alpha: K.rise(u, 1, .8) * fadeOut(u, s) });
        } else if (s.caption) {
          K.block(ctx, s.caption, M.W / 2, by + m * (s.caption.includes("\n") ? .1 : .075), { family: F.serif, weight: 400, size: m * .044, color: INK, maxW: M.W * .84, lh: 1.45, alpha: a,
            reveal: i => K.rise(u, .5 + i * .35, .9) });
        }
      };
      if (s.j != null) {   // 두 장 장면
        const R = K.duo(ctx, M, s, u, { zoom: .04, fit: whole, under: (b, idx) => { if (!K.isCut(M, idx)) shade(b); } });   // 인물만 오려 낸 사진(11/25)은 네모가 아니라서 네모 그림자를 안 깔아요
        under(R.D.box[1] + R.D.box[3]);
        return;
      }
      if (p) {
        const R = K.solo(ctx, M, s, u, { zoom: .04, fit: whole });   // 한 장 장면 프레임: 두 장 틀 자리에 모양 하나, 글은 그 아래
        if (R) { under(R.D.box[1] + R.D.box[3]); return; }
        const box = mbox(M, p);
        if (!p.cut) shade(box);
        K.photo(ctx, M, p, s, u, { box, fit: whole(s.i), zoom: .04 });
        under(box[1] + box[3]);
      }
    },
    parents(ctx, M, s, u){ ctx.fillStyle = PAPER; ctx.fillRect(0, 0, M.W, M.H); message(ctx, M, s, u, { color: INK }); },
    thanks(ctx, M, s, u){ ctx.fillStyle = PAPER; ctx.fillRect(0, 0, M.W, M.H); message(ctx, M, s, u, { color: INK }); },
    close(ctx, M, s, u){
      const m = mm(M), a = K.rise(u, .4, 1.2), b = K.rise(u, 1.6, 1.2);
      ctx.fillStyle = PAPER; ctx.fillRect(0, 0, M.W, M.H);
      title(ctx, M, M.d.close, M.W / 2, M.H * .45, a, { color: INK, size: .062, enSize: .085 });
      names(ctx, M, M.W / 2, M.H * .45 + m * .15, b, { color: INK, enFamily: F.caps, size: .032 });
      K.text(ctx, dateDot(M.d), M.W / 2, M.H * .45 + m * .21, { family: F.en, weight: 500, size: m * .03, color: "rgba(42,38,34,.7)", spacing: m * .006, alpha: b });
    }
  });

  // ===== 4. 무빙포스터: 포스터 한 장이 천천히 움직여요 (사진 1~10장, 하객 입장 동안 반복 재생) =====
  const POSTER = "#15120F", GOLD = "#D8C3A0";
  const pbox = M => tall(M) ? [M.W * .08, M.H * .07, M.W * .84, M.H * .6] : [M.W * .06, M.H * .08, M.W * .5, M.H * .84];
  function poster(ctx, M, s, u, line){
    const m = mm(M), box = pbox(M);
    ctx.fillStyle = POSTER; ctx.fillRect(0, 0, M.W, M.H);
    // 처음·끝 장면은 같은 크기(1배)에서 시작·끝나서 반복해도 이음새가 안 보여요
    const life = Math.max(0, Math.min(1, (u + M.tpl.xf) / (s.dur + M.tpl.xf)));
    const z = s.kind === "close" ? 1.05 - .05 * K.ease(life) : 1 + .05 * K.ease(life);
    const one = (idx, b, path) => {   // 칸 b에 idx번 사진 (path: 프레임 모양으로 자를 때)
      const p = M.bank.get(idx); if (!p) return;
      const meta = (M.bank.meta && M.bank.meta(idx)) || {};
      ctx.save(); ctx.beginPath(); if (path) path(ctx); else ctx.rect(b[0], b[1], b[2], b[3]); ctx.clip();
      if (p.cut && s.kind === "photo") {   // 인물만 오려 낸 사진 (11/25): 포스터 틀 안에 바탕색 + 사람만. '사진 전체'면 사람을 틀에 맞춰 세워요
        K.backdrop(ctx, M, b, K.backOf(M, s.i), !!path);
        if (meta.fit === "whole") K.person(ctx, p, b, "stand", z); else K.person(ctx, p, b, "cover", (meta.z || 1) * z, meta.cx ?? .5, meta.cy ?? .5);
      }
      else {
        // 입체로 움직이기 (12/15): 포스터 틀 안에서 천천히 다가가며 입체로. 못 그리거나 꺼져 있으면 아래 원래 줄 그대로
        const D = K.deepOn && K.deepOn(p, s) ? { t: K.ease(life) - .5, dir: [0, 0], zin: true, z: .05 } : null;
        if (meta.fit === "whole") { const k = Math.min(b[2] / p.w, b[3] / p.h) * z, dw = p.w * k, dh = p.h * k; if (!(D && Parallax.draw(ctx, p, [b[0] + (b[2] - dw) / 2, b[1] + (b[3] - dh) / 2, dw, dh], b, D, K.depthOpt(D)))) ctx.drawImage(p.img, b[0] + (b[2] - dw) / 2, b[1] + (b[3] - dh) / 2, dw, dh); }
        else if (!(D && K.deep(ctx, p, b, (meta.z || 1) * z, meta.cx ?? .5, meta.cy ?? .5, D))) K.framed(ctx, p.img, b[0], b[1], b[2], b[3], (meta.z || 1) * z, meta.cx ?? .5, meta.cy ?? .5);
      }
      ctx.restore();
    };
    if (s.j != null) {   // 두 장 장면: 포스터 틀 안을 나눠요
      const R = K.duoBoxes(M, M.tpl, M.bank.duo && M.bank.duo(s.i));
      if (R.fr) {   // 프레임: 포스터 틀 안에 바탕색 + 모양으로 자른 두 장
        K.duoBack(ctx, M, R);
        K.duoShade(ctx, M, R, 0); one(s.i, R.boxes[0], c => R.path(c, 0));
        K.duoShade(ctx, M, R, 1, R.lay === "pip" ? "#fff" : null); one(s.j, R.boxes[1], c => R.path(c, 1));
      } else {
        one(s.i, R.boxes[0]);
        if (R.lay === "pip") K.rim(ctx, R.boxes[1], "#fff", Math.max(2, m * .006));
        one(s.j, R.boxes[1]);
      }
    } else if (s.i != null) {
      const R = s.kind === "photo" ? K.soloBox(M, M.tpl, M.bank.duo && M.bank.duo(s.i)) : null;   // 한 장 장면 프레임 (여는·닫는 장면의 사진에는 안 써요)
      if (R) { K.duoBack(ctx, M, R); K.duoShade(ctx, M, R, 0); one(s.i, R.boxes[0], c => R.path(c, 0)); }
      else one(s.i, box);
    }
    ctx.save(); ctx.strokeStyle = "rgba(216,195,160,.55)"; ctx.lineWidth = Math.max(1.5, m * .002);
    ctx.strokeRect(box[0] - m * .012, box[1] - m * .012, box[2] + m * .024, box[3] + m * .024); ctx.restore();
    const en = nameEn(M.d);
    const cx = tall(M) ? M.W / 2 : M.W * .78, ny = tall(M) ? M.H * .76 : M.H * .4;
    if (en) {
      K.text(ctx, M.d.groomEn, cx, ny, { family: F.caps, weight: 500, size: m * .07, spacing: m * .01, color: "#fff" });
      K.text(ctx, "&", cx, ny + m * .085, { family: F.en, weight: 500, size: m * .06, color: GOLD });
      K.text(ctx, M.d.brideEn, cx, ny + m * .17, { family: F.caps, weight: 500, size: m * .07, spacing: m * .01, color: "#fff" });
    } else {
      K.text(ctx, M.d.groom || "신랑", cx, ny, { family: F.serif, weight: 700, size: m * .08, color: "#fff" });
      K.text(ctx, "&", cx, ny + m * .085, { family: F.en, weight: 500, size: m * .06, color: GOLD });
      K.text(ctx, M.d.bride || "신부", cx, ny + m * .17, { family: F.serif, weight: 700, size: m * .08, color: "#fff" });
    }
    K.text(ctx, dateDot(M.d), cx, ny + m * .26, { family: F.caps, weight: 500, size: m * .03, spacing: m * .01, color: GOLD });
    if (M.d.venue) K.text(ctx, M.d.venue, cx, ny + m * .31, { family: F.sans, weight: 400, size: m * .026, color: "rgba(255,255,255,.6)" });
    if (line) {
      const a = K.rise(u, .8, 1) * fadeOut(u, s, 1.4);
      K.block(ctx, line, cx, tall(M) ? M.H * .7 : M.H * .2, { family: latin(line) ? F.en : F.serif, weight: 400, size: m * (latin(line) ? .046 : .038),
        color: "rgba(255,255,255,.85)", maxW: tall(M) ? M.W * .84 : M.W * .36, lh: 1.45, alpha: a });
    }
  }
  TEMPLATES.push({
    key: "poster", name: "무빙포스터", desc: "포스터 한 장이 천천히 움직여요. 사진 1~10장, 반복 재생용", photos: [1, 10],
    box: M => pbox(M), duo: M => ({ box: pbox(M), gap: mm(M) * .012, lay: tall(M) ? "tb" : "lr", corner: "br" }),
    duoBg: [{ c: POSTER, name: "검정" }, { c: GOLD, name: "골드" }, { c: "#3B1820", name: "버건디" }, { c: "#1F2E27", name: "딥 그린" }, { c: "#18233A", name: "네이비" }, { c: "#EFE6D6", name: "아이보리" }],
    bg: POSTER, xf: 1.6, trans: "fade", loop: true, fill: true, keepXf: true, cutFlat: true,   // keepXf: 박자에 맞출 때도 천천히 겹쳐 넘어가게 (2차 업데이트) · cutFlat: 오려 낸 사진의 바탕은 색 한 가지로 (11/25)
    time: { open: 6, parents: 6, thanks: 6, close: 6, min: 5, max: 9, fast: 2.5, short: { open: 4, parents: 4, thanks: 4, close: 4 } },
    openPhoto: true, thanksPhoto: true, closePhoto: "first",
    fonts: [`500 40px ${F.caps}`, `700 40px ${F.serif}`, `400 40px ${F.serif}`, `500 40px ${F.en}`, `400 40px ${F.sans}`],
    open(ctx, M, s, u){ poster(ctx, M, s, u, M.d.open[0]); },
    photo(ctx, M, s, u){ poster(ctx, M, s, u, s.intro ? `${s.intro.who} ${s.intro.name || ""}  ${s.intro.tags || ""}`.trim() : s.caption); },
    parents(ctx, M, s, u){ poster(ctx, M, s, u, s.text); },
    thanks(ctx, M, s, u){ poster(ctx, M, s, u, s.text); },
    close(ctx, M, s, u){ poster(ctx, M, s, u, M.d.close); }
  });

  // 고르는 화면 순서: 첫 줄에 러브 스토리·미니멀 (필메이커 구매 표기: 스토리형 전체가 가장 많고, 1종당은 짧은 슬라이드형이 약 2배 — 조사-검증.md D1)
  const ORDER = ["story", "minimal", "cinema", "poster"];
  TEMPLATES.sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
})();
