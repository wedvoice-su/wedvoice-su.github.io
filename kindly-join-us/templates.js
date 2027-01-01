// 청첩장 · 식권 디자인 템플릿 16개 (사진형 7개를 맨 앞에 — 2027-01-01 사회자님 "보통 청첩장에는 웨딩 사진이 들어가는게 일반적이야")
// 크기: 청첩장 102×152mm(4×6인치, 완성 크기), 식권 90×50mm(명함). 위치는 mm, 글자 크기는 pt.
//   왜 102×152: 조사한 인쇄소가 모두 받는 크기 + 흔한 봉투 115×165에 들어감 (docs/청첩장-식권/조사/인쇄업체-A.md · B.md)
// 디자인 근거: docs/청첩장-식권/조사/디자인-레퍼런스.md 3절 스타일 묶음 K1~K10 (베끼지 않고 경향만: 색·글꼴·배치)
// 글꼴은 역할로 적어요: title(이름·큰 글) body(본문) en(영문) script(필기체). '글꼴 조합'을 바꾸면 한꺼번에 바뀌어요.
// 색도 역할로 적어요: bg ink sub accent line. 식권 구분 색 = side(신랑측) · side2(신부측) — 레퍼런스 표준대로 파랑·분홍 쪽.
// st: 뒷면 글을 위에서부터 차례로 쌓는 순서(gap = 앞 글과의 간격 mm). 글 길이가 바뀌면 겹치지 않게 다시 쌓아요.
// 안전 거리: 중요한 글은 재단선에서 5mm 안쪽. 얇은 테두리는 가장자리에서 7mm 이상 (재단 오차 1~2mm).
// 식권 오른쪽 점선 동그라미 = 도장 자리 (레퍼런스 4절: 도장이 글자와 겹치지 않게 빈칸을 남겨요)

const CARD = { W: 102, H: 152 };
const TICKET = { W: 90, H: 50 };
const SAFE = 5;

const TPL = (() => {
  let n = 0;
  const id = p => p + (++n);
  const PTMM = .3528;
  const T = (t, o) => Object.assign({ id: id("t"), type: "text", t, role: "body", size: 8, align: "center", color: "ink", lh: 1.5 }, o);
  const C = (t, y, o) => T(t, Object.assign({ x: 6, y, w: 90 }, o));          // 가운데 글
  // 한 줄 글을 '글줄 가운데 높이'(cy, mm)로 놓기 — 위아래 간격을 눈으로 맞추기 쉬워요 (저장되는 값은 똑같이 y = 글 상자 위쪽)
  const yOf = (size, lh, cy) => +(cy - size * PTMM * lh / 2).toFixed(2);
  const M = (t, cy, o) => { const e = C(t, 0, o); e.y = yOf(e.size, e.lh, cy); return e; };
  const TM = (t, cy, o) => { const e = T(t, o); e.y = yOf(e.size, e.lh, cy); return e; };
  const A = (art, o) => Object.assign({ id: id("a"), type: "art", art, color: "accent", lw: .28 }, o);
  // cy .36 = 세로 사진이 칸보다 길 때 위쪽을 더 보여 줘요 (웨딩사진은 얼굴이 위쪽에 있어서, 가운데로 맞추면 머리가 잘려요)
  const IMG = o => Object.assign({ id: id("p"), type: "img", src: "photo", fit: "cover", cy: .36 }, o);
  const W = CARD.W, cx = w => (W - w) / 2;
  const X = 9, CW = 84;

  // ===== 뒷면: 인사말 → 혼주 → 일시 · 장소 → 오시는 길 =====
  // 템플릿마다 바뀌는 것: 맨 위 영문 한 줄(label), 가운데 구분 장식(divider = 앞면과 같은 무늬), 포인트 색
  function back(o = {}){
    const dw = o.divW || 34, dh = o.divH || 2.6;
    return [
      T(o.label || "INVITATION", { role: o.labelRole || "en", size: o.labelSize || 6.2, ls: o.labelLs != null ? o.labelLs : 320, color: o.labelColor || "sub", x: X, y: 9, w: CW, st: 1, gap: 0 }),
      T("{greet}", { size: o.greetSize || 7.4, lh: 1.9, x: X, y: 16, w: CW, st: 2, gap: 4.5 }),
      T("{parentsG}\n{parentsB}", { size: 7.4, lh: 1.8, x: X, y: 56, w: CW, st: 3, gap: 5 }),
      A(o.divider || "divider", Object.assign({ x: cx(dw), y: 69, w: dw, h: dh, st: 4, gap: 4.2, lw: .22, color: o.divColor || "accent" }, o.divStyle ? { style: o.divStyle } : {}, o.divN ? { n: o.divN } : {})),
      T("{dateTimeKo}", { role: "title", size: 8.3, wt: o.dateWt || 700, x: X, y: 75, w: CW, st: 5, gap: 4 }),
      T("{place}", { size: 7.8, x: X, y: 81, w: CW, st: 6, gap: .8 }),
      T("{addr}", { size: 6.4, color: "sub", x: X, y: 86.5, w: CW, st: 7, gap: .5 }),
      A("line", { x: X, y: 103.4, w: CW, h: .8, color: "line", lw: .15, grp: "way" }),
      T("오시는 길", { size: 6.3, wt: 700, ls: 200, color: o.wayColor || "accent", x: X, y: 107.2, w: 50, align: "left", grp: "way" }),
      T("{traffic}", { size: 6.2, lh: 1.65, x: X, y: 112.8, w: 60, align: "left", grp: "wayText" }),
      { id: id("m"), type: "img", src: "map", x: X, y: 112.8, w: 60, h: 32, fit: "contain", grp: "wayImg" },
      { id: id("q"), type: "qr", x: 74, y: 109.4, w: 19, color: "ink", grp: "qr" },
      T("지도 보기", { size: 5.8, ls: 100, color: "sub", x: 68.5, y: 129.4, w: 30, grp: "qr" })
    ];
  }

  // ===== 식권 (90×50) — 세 가지 모양, 모두 오른쪽에 도장 자리 =====
  // stub: 얇은 틀 + 절취선(점선) + 오른쪽 도장 칸 (미니멀 · 클래식)
  // big: "신랑측 식사권"을 크게 (셀프 식권 표준 · 귀여운 · 꽃). o.border = 테두리 무늬(없으면 위쪽 색 띠)
  // block: 왼쪽 색 면(네모, o.arch = 아치) 안에 "식권"
  function ticket(kind, o = {}){
    const stamp = (x, y, w, h) => {
      const b = o.stampBox || [x, y, w, h || w];
      return A(o.stamp || "stamp", { x: b[0], y: b[1], w: b[2], h: b[3], color: o.stampColor || "line", lw: .22, dash: true, style: "line" });
    };

    if(kind === "stub"){
      const left = o.align === "left", tx = left ? 12 : 9, tw = left ? 46 : 51, al = left ? "left" : "center";
      const fc = o.frameColor || "side", els = [];
      if(o.frame !== false) els.push(A(o.frame || "frame", Object.assign({ x: 7, y: 7, w: 76, h: 36, color: fc, lw: .25 }, o.double ? { double: true } : {}, o.notch ? { notch: true } : {}, o.d ? { d: o.d } : {})));
      els.push(
        A("perf", { x: 60, y: 9.2, w: 1, h: 31.6, color: o.perfColor || fc, lw: .26 }),
        TM(o.sub || "MEAL TICKET", 12.8, { role: "en", size: 5.6, ls: 300, color: "sub", align: al, x: tx, w: tw }),
        TM(o.title || "식 권", 19.4, { role: o.titleRole || "title", size: o.titleSize || 15, wt: o.titleWt || 600, ls: o.ls != null ? o.ls : 250, color: "side", align: al, x: tx, w: tw }),
        TM("{side}", 26.4, { size: 7, wt: 700, ls: 120, color: "side", align: al, x: tx, w: tw }),
        TM("{namesSide}", 31.8, { size: 6, align: al, x: tx, w: tw }),
        TM("{dateDot}", 35.6, { role: "en", size: 5.6, ls: 60, color: "sub", align: al, x: tx, w: tw }),
        stamp(65.5, 14, 13),
        T(o.thanks || "귀한 걸음\n감사합니다", { size: 5.8, lh: 1.4, color: "sub", x: 61, y: 32.2, w: 22 })
      );
      return els;
    }

    if(kind === "big"){
      const b = o.border, els = [];
      if(b) els.push(A(b, { x: 7, y: 7, w: 76, h: 36, color: "side", lw: .35, d: o.d || 3.2 }));
      else els.push({ id: id("r"), type: "rect", color: "side", x: 0, y: 0, w: 90, h: 4.5 });
      const x = b ? 9.5 : 6, w = b ? 51 : 57, mid = x + w / 2;
      const Y = b ? [15.4, 21.6, 27.8, 32.2, 37.4] : [13.8, 21, 28.2, 32.9, 39.6];
      const aw = o.artW || 4.8, ah = o.artH || 4.2;
      els.push(
        TM("{side} 식사권", Y[0], { role: "title", size: b ? 12.5 : 13.5, wt: o.titleWt || 700, color: "side", x, w }),
        A(o.art || "heart", { x: +(mid - aw / 2).toFixed(2), y: +(Y[1] - ah / 2).toFixed(2), w: aw, h: ah, color: "side", style: "fill" }),
        TM("{namesSide}", Y[2], { size: b ? 6.6 : 7, wt: o.nameWt || 700, x, w }),
        TM("{dateDot}", Y[3], { role: "en", size: 5.8, ls: 100, color: "sub", x, w }),
        TM(o.thanks || "자리를 빛내 주셔서 감사합니다", Y[4], { size: b ? 5 : 5.4, color: "sub", x, w }),
        b ? stamp(64.5, 18, 14, 13) : stamp(67, 19, 16)
      );
      return els;
    }

    // block
    const arch = o.arch, els = [];
    if(arch) els.push(A("arch", { x: 7, y: 6.5, w: 24, h: 37, color: "side", style: "fill" }));
    else els.push({ id: id("r"), type: "rect", color: "side", x: 0, y: 0, w: 30, h: 50 });
    const bx = arch ? 7 : 3, bw = 24, Y = arch ? [24.2, 31.4, 36.8] : [19.6, 27.6, 33.4];
    els.push(
      TM("식권", Y[0], { role: "title", size: arch ? 13.5 : 15, wt: o.titleWt || 700, color: "bg", ls: 100, x: bx, w: bw }),
      TM("{side}", Y[1], { size: 7.2, wt: 700, color: "bg", x: bx, w: bw }),
      TM("MEAL TICKET", Y[2], { role: "en", size: 5.5, ls: 180, color: "bg", x: bx, w: bw }),
      TM("{namesSide}", 14.6, { role: "title", size: 7.6, wt: o.titleWt || 700, align: "left", x: 36, w: 29 }),
      T("{dateKoS}\n{timeKo}", { size: 6.2, lh: 1.6, align: "left", x: 36, y: 18.8, w: 29 }),
      TM(o.thanks || "와 주셔서 감사합니다", 38.6, { size: 5.8, color: "sub", align: "left", x: 36, w: 29 }),
      stamp(68, 17.5, 15)
    );
    return els;
  }

  // 신랑측 파랑 · 신부측 분홍 (레퍼런스 식권 표준). 인쇄(CMYK)에서 탁해지지 않게 너무 쨍하지 않은 값
  const BLUE = "#4D78A8", PINK = "#C4677F";

  // 꽃 리스 위 작은 꽃 자리 (리스 가운데 51,57 · 반지름 29.6mm 위의 각도)
  const onRing = (deg, d, o) => { const a = deg * Math.PI / 180; return A("blossom", Object.assign({ x: +(51 + 29.6 * Math.cos(a) - d / 2).toFixed(2), y: +(57 + 29.6 * Math.sin(a) - d / 2).toFixed(2), w: d, h: d, color: "line" }, o)); };

  // 사진 꽃 리스의 꽃 자리 (리스 가운데 51,54 · 반지름 35.2mm)
  const onWreath = (deg, d) => { const a = deg * Math.PI / 180; return A("blossom", { x: +(51 + 35.2 * Math.cos(a) - d / 2).toFixed(2), y: +(54 + 35.2 * Math.sin(a) - d / 2).toFixed(2), w: d, h: d, color: "line" }); };

  const list = [
    // K4 포토 에디토리얼 ① 아치 사진 + 바깥 가는 아치 선
    { id: "photoArch", name: "사진 아치", tag: "사진", photo: true, desc: "아치 모양 사진과 가는 테두리, 영문 한 줄",
      fonts: { title: "plex", body: "plex", en: "playfair", script: "vibes" },
      pals: [
        { name: "화이트", bg: "#FFFFFF", ink: "#141414", sub: "#777777", accent: "#141414", line: "#CFC9BF", side: BLUE, side2: PINK },
        { name: "웜 그레이", bg: "#F1EEE9", ink: "#2A2622", sub: "#857D73", accent: "#2A2622", line: "#C9C0B3", side: "#5D7690", side2: "#B9788A" },
        { name: "블랙", bg: "#161616", ink: "#F2F2F2", sub: "#A5A5A5", accent: "#F2F2F2", line: "#4A4A4A", side: "#F2F2F2", side2: "#D9B8A8" }
      ],
      front: [
        A("arch", { x: 14, y: 11, w: 74, h: 94, color: "line", lw: .2 }),
        IMG({ x: 17, y: 14, w: 68, h: 88, shape: "arch" }),
        M("WE ARE GETTING MARRIED", 114.6, { role: "en", size: 5.8, ls: 320, color: "sub" }),
        M("{groomG}  ·  {brideG}", 122.6, { role: "title", size: 12.5, wt: 500, ls: 160 }),
        M("{dateDot2}  ·  {timeEn}", 130.6, { role: "en", size: 7, ls: 160 }),
        M("{place}", 136.6, { size: 6.4, color: "sub" })
      ],
      back: back({ divider: "line", divColor: "line", divW: 20, dateWt: 500 }), ticket: ticket("stub", { titleWt: 500 }) },

    // K4 포토 에디토리얼 ④ 앞면 전체가 사진 + 아래쪽 이름표 (세로 웨딩사진 2:3이 거의 안 잘려요)
    //   글은 사진 위에 바로 쓰지 않고 이름표 안에 — 어떤 사진이 와도 읽히게
    { id: "photoCover", name: "사진 커버", tag: "사진", photo: true, desc: "앞면 전체가 사진, 아래쪽에 이름표",
      fonts: { title: "noto-serif", body: "noto-serif", en: "cormorant", script: "pinyon" },
      pals: [
        { name: "화이트", bg: "#FFFFFF", ink: "#1F1F1F", sub: "#757575", accent: "#1F1F1F", line: "#CFCAC2", side: BLUE, side2: PINK },
        { name: "크림", bg: "#F8F3EA", ink: "#3A3129", sub: "#857A6C", accent: "#A5814B", line: "#D6C7AE", side: "#5D7690", side2: "#B9788A" },
        { name: "네이비", bg: "#1F2A44", ink: "#F3F1EC", sub: "#B4BCCB", accent: "#D9C49A", line: "#66748F", side: "#A8C3DF", side2: "#E2A7B4" }
      ],
      front: [
        IMG({ x: 0, y: 0, w: 102, h: 152 }),
        { id: id("r"), type: "rect", color: "bg", x: 12, y: 105, w: 78, h: 37 },
        A("frame", { x: 14, y: 107, w: 74, h: 33, color: "line", lw: .2 }),
        // 글 폭 = 이름표 안쪽 70mm (예식장 이름이 길면 두 줄이 되어도 이름표 안에 들어가요)
        M("WEDDING INVITATION", 112.2, { role: "en", size: 5.8, ls: 320, color: "accent", x: 16, w: 70 }),
        M("{groomG}  ·  {brideG}", 119.6, { role: "title", size: 13, wt: 600, ls: 100, x: 16, w: 70 }),
        M("{dateDot2}  ·  {timeKo}", 127, { size: 6.8, ls: 40, x: 16, w: 70 }),
        M("{place}", 132.2, { size: 6.2, color: "sub", x: 16, w: 70 })
      ],
      back: back({ divider: "line", divColor: "line", divW: 20, dateWt: 600 }), ticket: ticket("stub", { double: true, titleWt: 600 }) },

    // K4 포토 에디토리얼 ② 위쪽 가득 흑백 사진 + 큰 이탤릭 영문
    { id: "photoFull", name: "사진 가득", tag: "사진", photo: true, desc: "위쪽 가득 흑백 사진, 큰 이탤릭 영문 제목",
      fonts: { title: "plex", body: "plex", en: "bodoni", script: "vibes" },
      pals: [
        { name: "화이트", bg: "#FFFFFF", ink: "#111111", sub: "#757575", accent: "#111111", line: "#D9D4CC", side: BLUE, side2: PINK },
        { name: "크림", bg: "#F6F1E8", ink: "#2B261F", sub: "#867C6F", accent: "#2B261F", line: "#D3C8B6", side: "#5D7690", side2: "#B9788A" },
        { name: "버건디", bg: "#F6F1EA", ink: "#3A2326", sub: "#8A6E6F", accent: "#6B1E2E", line: "#D8C6C0", side: "#2B3A5C", side2: "#6B1E2E" }
      ],
      front: [
        IMG({ x: 0, y: 0, w: 102, h: 98, gray: true }),
        M("Save the Date", 111.6, { role: "en", size: 23, it: true, lh: 1.2, color: "accent" }),
        M("{groom}  &  {bride}", 123.6, { size: 8, wt: 500, ls: 220 }),
        M("{dateDot2}  ·  {timeKo}", 130.6, { size: 6.8, ls: 40, color: "sub" }),
        M("{place}", 136.6, { size: 6.6, color: "sub" })
      ],
      back: back({ divider: "line", divColor: "line", divW: 20, label: "WEDDING DAY", dateWt: 500 }), ticket: ticket("block", { titleWt: 500 }) },

    // K4 포토 에디토리얼 ③ 타원 사진 + 필기체
    { id: "photoOval", name: "사진 타원", tag: "사진", photo: true, desc: "타원 사진과 필기체, 부드러운 분위기",
      fonts: { title: "gowun", body: "gowun", en: "cormorant", script: "vibes" },
      pals: [
        { name: "로즈", bg: "#FBF6F4", ink: "#4A3A39", sub: "#97807D", accent: "#B98577", line: "#DEC3B9", side: "#6C88A8", side2: "#B98577" },
        { name: "세이지", bg: "#F6F5F0", ink: "#3C4036", sub: "#858A7C", accent: "#7D8F6B", line: "#C9CFBE", side: "#5D7690", side2: "#B9788A" },
        { name: "화이트", bg: "#FFFFFF", ink: "#222222", sub: "#7E7E7E", accent: "#555555", line: "#CFCFCF", side: BLUE, side2: PINK }
      ],
      front: [
        A("oval", { x: 18, y: 12, w: 66, h: 89, lw: .22 }),
        IMG({ x: 21.5, y: 15.5, w: 59, h: 82, shape: "circle" }),
        M("Our Wedding Day", 112, { role: "script", size: 19, color: "accent", lh: 1.3 }),
        M("{groomG}  그리고  {brideG}", 124, { role: "title", size: 11.5, wt: 700, ls: 60 }),
        M("{dateKo}  {timeKo}", 132, { size: 6.6, color: "sub" }),
        M("{place}", 138, { size: 6.6, color: "sub" })
      ],
      back: back({ divider: "divider", divW: 30 }), ticket: ticket("big", { art: "heart" }) },

    // K4 포토 에디토리얼 ⑤ 네모 액자 + 왼쪽 정렬 글 (전시 도록처럼)
    { id: "photoFrame", name: "사진 액자", tag: "사진", photo: true, desc: "큰 네모 사진, 왼쪽에 맞춘 이름과 날짜",
      fonts: { title: "noto-serif", body: "nanum-my", en: "cormorant", script: "pinyon" },
      pals: [
        { name: "아이보리", bg: "#F9F6F0", ink: "#2B2825", sub: "#7F776C", accent: "#A5814B", line: "#CFC4B2", side: BLUE, side2: PINK },
        { name: "화이트", bg: "#FFFFFF", ink: "#1E1E1E", sub: "#777777", accent: "#1E1E1E", line: "#CFCFCF", side: "#2B2B2B", side2: "#9A7A72" },
        { name: "올리브", bg: "#F3F3EC", ink: "#353A2C", sub: "#7B8070", accent: "#66744E", line: "#C4C9B5", side: "#5D7690", side2: "#B9788A" }
      ],
      front: [
        TM("OUR WEDDING DAY", 12.2, { role: "en", size: 6.2, ls: 300, color: "accent", align: "left", x: 10, w: 56 }),
        TM("{dateDot2}", 12.2, { role: "en", size: 6.6, ls: 160, color: "accent", align: "right", x: 52, w: 40 }),
        IMG({ x: 10, y: 17, w: 82, h: 100 }),
        TM("{groom}  ·  {bride}", 125.6, { role: "title", size: 13.5, wt: 600, ls: 60, align: "left", x: 10, w: 82 }),
        TM("{dateKo}  {timeKo}", 134, { size: 7, align: "left", x: 10, w: 82 }),
        TM("{place}", 139.6, { size: 6.6, color: "sub", align: "left", x: 10, w: 82 })
      ],
      back: back({ divider: "line", divColor: "line", divW: 20, label: "WEDDING DAY", dateWt: 700 }), ticket: ticket("stub", { align: "left", ls: 300 }) },

    // K4 포토 에디토리얼 ⑥ 우표 + 소인 (편지 느낌, 바탕은 옅은 색)
    { id: "photoStamp", name: "사진 우표", tag: "사진", photo: true, desc: "우표 모양 사진과 소인, 편지 같은 느낌",
      fonts: { title: "hahmlet", body: "hahmlet", en: "marcellus", script: "vibes" },
      pals: [
        { name: "하늘", bg: "#DCE8F3", ink: "#24364F", sub: "#5F738D", accent: "#3F6596", line: "#9DB9D6", side: "#3F6596", side2: "#B9627A" },
        { name: "크림", bg: "#F1E7D8", ink: "#46372A", sub: "#85735F", accent: "#9C6B3F", line: "#CDB797", side: "#5D7690", side2: "#B5704F" },
        { name: "연분홍", bg: "#F7E3E3", ink: "#4B2F34", sub: "#8D6C71", accent: "#B4566A", line: "#DDB2B6", side: "#5C7FA6", side2: "#B4566A" }
      ],
      front: [
        A("postage", { x: 17, y: 12, w: 68, h: 94, color: "#FFFFFF", style: "fill", d: 4.4 }),
        IMG({ x: 21.5, y: 16.5, w: 59, h: 76 }),
        TM("OUR WEDDING", 98.6, { role: "en", size: 6.2, ls: 220, color: "accent", align: "left", x: 21.5, w: 38 }),
        TM("{mm}.{dd}", 98.6, { role: "en", size: 9, ls: 60, color: "accent", align: "right", x: 55.5, w: 25 }),
        A("postmark", { x: 64, y: 102.2, w: 31, h: 13, color: "accent", lw: .3, op: .55 }),
        M("{groomG}  ·  {brideG}", 120.6, { role: "title", size: 14, wt: 600, ls: 80 }),
        M("{dateKo}  {timeKo}", 129.4, { size: 7 }),
        M("{place}", 135.6, { size: 6.6, color: "sub" })
      ],
      back: back({ divider: "sparkle", divW: 5, divH: 5, divN: 1, label: "WITH LOVE", dateWt: 600 }), ticket: ticket("stub", { frame: "postage", frameColor: "#FFFFFF", perfColor: "side", d: 3.6 }) },

    // K4 × K6 ⑦ 잎 리스 안에 동그란 사진 (레퍼런스 C089: 리스 가운데 사진)
    { id: "photoWreath", name: "사진 꽃 리스", tag: "사진", photo: true, desc: "잎 리스와 작은 꽃이 감싼 동그란 사진",
      fonts: { title: "gowun-d", body: "gowun-d", en: "cormorant", script: "birthstone" },
      pals: [
        { name: "봄", bg: "#FFFFFF", ink: "#3E3A39", sub: "#8B8583", accent: "#7E9A6E", line: "#EBB2BF", side: BLUE, side2: "#D47F94" },
        { name: "가을", bg: "#FBF7F1", ink: "#4A3B2E", sub: "#8F7F6E", accent: "#A0703F", line: "#D9A066", side: "#5D7690", side2: "#B5704F" },
        { name: "겨울", bg: "#FFFFFF", ink: "#2F4A3A", sub: "#7C8A80", accent: "#2F4A3A", line: "#C5A46D", side: "#2F4A3A", side2: "#B0505E" }
      ],
      front: [
        IMG({ x: 21, y: 24, w: 60, h: 60, shape: "circle" }),
        A("wreath", { x: 7, y: 10, w: 88, h: 88, lw: .22, style: "fill", berry: true, n: 20 }),
        onWreath(143, 10), onWreath(160, 6.2), onWreath(128, 4.8),
        onWreath(-34, 9.2), onWreath(-51, 5.8), onWreath(-19, 4.6),
        M("우리 결혼해요", 108, { role: "title", font: "pen", size: 20, color: "accent", lh: 1.2 }),
        M("{groomG}  ·  {brideG}", 119, { role: "title", size: 14, ls: 60 }),
        M("{dateKoS}  {timeKo}", 128, { size: 7.4 }),
        M("{place}", 134.6, { size: 6.8, color: "sub" })
      ],
      back: back({ divider: "vine", divW: 30, divH: 4.4, dateWt: 400 }), ticket: ticket("big", { art: "blossom", artW: 5.4, artH: 5.4, titleWt: 400, nameWt: 400 }) },

    // K1 흑백 미니멀 타이포 — 위(머리글) · 가운데(이름) · 아래(날짜·장소) 세 덩어리 + 형압 대신 가는 이중 선
    { id: "mono", name: "흑백 미니멀", tag: "미니멀", desc: "이름과 날짜만 크게, 넓은 여백과 가는 이중 선",
      fonts: { title: "noto-serif", body: "noto-serif", en: "cormorant", script: "pinyon" },
      pals: [
        { name: "화이트", bg: "#FFFFFF", ink: "#1E1E1E", sub: "#7A7A7A", accent: "#1E1E1E", line: "#B9B9B9", side: "#2B2B2B", side2: "#9A7A72" },
        { name: "아이보리", bg: "#F8F5EF", ink: "#26231F", sub: "#7F786E", accent: "#26231F", line: "#C2B9AB", side: BLUE, side2: PINK },
        { name: "먹색", bg: "#1E1E1E", ink: "#F2EFEA", sub: "#A6A097", accent: "#F2EFEA", line: "#5E5B57", side: "#F2EFEA", side2: "#CDB49A" }
      ],
      front: [
        A("frame", { x: 8, y: 8, w: 86, h: 136, color: "line", lw: .2, double: true }),
        M("THE WEDDING OF", 25, { role: "en", size: 6, ls: 450, color: "sub" }),
        M("{groom}", 56, { role: "title", size: 19, wt: 400, ls: 180 }),
        M("&", 67.6, { role: "en", size: 15, it: true, color: "sub" }),
        M("{bride}", 79.2, { role: "title", size: 19, wt: 400, ls: 180 }),
        A("line", { x: cx(8), y: 104.6, w: 8, h: .8, color: "line", lw: .2 }),
        M("{dateDot2}", 113, { role: "en", size: 11, ls: 260 }),
        M("{dowEn}  ·  {timeEn}", 120.4, { role: "en", size: 6, ls: 320, upper: true, color: "sub" }),
        M("{place}", 128.4, { size: 6.8, ls: 40, color: "sub" })
      ],
      back: back({ divider: "line", divColor: "line", divW: 24, dateWt: 600 }), ticket: ticket("stub", { double: true }) },

    // K2 화이트 + 골드 클래식 (박 대신 샌드 골드 단색 · 형압 대신 이중 모서리 틀)
    { id: "classic", name: "골드 클래식", tag: "클래식", desc: "이중 모서리 틀 안에 이름, 샌드 골드 포인트",
      fonts: { title: "gowun", body: "gowun", en: "cinzel", script: "pinyon" },
      pals: [
        { name: "샌드 골드", bg: "#FBF9F5", ink: "#3A3735", sub: "#8A8278", accent: "#B08F57", line: "#CDBB97", side: BLUE, side2: PINK },
        { name: "실버", bg: "#FAFAF9", ink: "#333436", sub: "#83878C", accent: "#8E949B", line: "#C3C7CB", side: "#5D7690", side2: "#B9788A" },
        { name: "블러시", bg: "#FBF5F2", ink: "#4A3B37", sub: "#937F78", accent: "#B98577", line: "#DEC3B9", side: "#6C88A8", side2: "#B98577" }
      ],
      front: [
        A("frame", { x: 15, y: 18, w: 72, h: 86, notch: true, double: true, lw: .22 }),
        M("WEDDING INVITATION", 31.5, { role: "en", size: 5.6, ls: 320, color: "accent" }),
        M("{groomG}", 47, { role: "title", size: 21, wt: 700, ls: 100 }),
        M("and", 59.6, { role: "script", size: 19, color: "accent", lh: 1.2 }),
        M("{brideG}", 72.2, { role: "title", size: 21, wt: 700, ls: 100 }),
        A("divider", { x: cx(26), y: 88.4, w: 26, h: 2.6, lw: .2 }),
        M("{dateKo}", 116, { size: 7.8, ls: 30 }),
        M("{timeKo}", 122, { size: 7.8, ls: 30 }),
        M("{place}", 130, { size: 7, color: "sub" })
      ],
      back: back({ divider: "divider", divW: 30 }), ticket: ticket("stub", { notch: true, double: true }) },

    // K3 블루 시리즈 (요즘 신상에서 가장 많은 색) — 파랑은 선·틀·그림에만, 글자는 짙은 남색
    { id: "blue", name: "블루 아치", tag: "클래식", desc: "이중 아치 틀 안에 이름과 날짜, 짙은 남색 글자",
      fonts: { title: "hahmlet", body: "hahmlet", en: "marcellus", script: "vibes" },
      pals: [
        { name: "딥 블루", bg: "#FFFFFF", ink: "#1F2F4D", sub: "#6B7B95", accent: "#2F4C7E", line: "#A8C3DF", side: "#2F4C7E", side2: PINK },
        { name: "하늘", bg: "#F5F8FB", ink: "#24364F", sub: "#71839B", accent: "#6C93BF", line: "#B9CFE4", side: "#4F7BAE", side2: "#C97B8E" },
        { name: "네이비", bg: "#1F2A44", ink: "#F3F1EC", sub: "#AEB7C8", accent: "#A8C3DF", line: "#5B6A88", side: "#A8C3DF", side2: "#E2A7B4" }
      ],
      front: [
        A("arch", { x: 20, y: 19, w: 62, h: 88, double: true, lw: .22 }),
        A("sparkle", { x: cx(6), y: 29.5, w: 6, h: 6, n: 1 }),
        M("OUR WEDDING", 41, { role: "en", size: 6.4, ls: 380, color: "accent" }),
        M("{groomG}", 55.5, { role: "title", size: 17, wt: 600 }),
        M("&", 65.5, { role: "en", size: 12, color: "accent" }),
        M("{brideG}", 75.5, { role: "title", size: 17, wt: 600 }),
        A("line", { x: cx(10), y: 87.6, w: 10, h: .8, color: "line", lw: .22 }),
        M("{dateEnS}", 96, { role: "en", size: 9.5, ls: 120 }),
        M("{dateKo}  {timeKo}", 119, { size: 6.8, color: "sub" }),
        M("{place}", 125.5, { size: 6.8, color: "sub" })
      ],
      back: back({ divider: "sparkle", divW: 5, divH: 5, divN: 1, label: "WITH LOVE", dateWt: 600 }),
      ticket: ticket("stub", { stamp: "arch", stampBox: [66, 13.2, 12, 16] }) },

    // K5 실링 · 리본 로맨틱 — 실링 왁스가 이중 틀 윗변을 봉한 모양 (편지 봉인)
    { id: "seal", name: "실링 로맨틱", tag: "로맨틱", desc: "실링 왁스가 틀을 봉한 모양, 작은 리본",
      fonts: { title: "song", body: "nanum-my", en: "cormorant", script: "parisienne" },
      pals: [
        { name: "버건디", bg: "#F6F1EA", ink: "#3A2326", sub: "#8A6E6F", accent: "#6B1E2E", line: "#C8AEA6", side: "#2B3A5C", side2: "#6B1E2E" },
        { name: "레드", bg: "#FBF7F2", ink: "#3B2422", sub: "#8F7470", accent: "#A12C38", line: "#D6BAB3", side: "#2F4C7E", side2: "#A12C38" },
        { name: "네이비", bg: "#F4F1EA", ink: "#1F2A44", sub: "#6F7891", accent: "#1F2A44", line: "#B5BBCA", side: "#1F2A44", side2: "#A86A78" }
      ],
      front: [
        A("frame", { x: 10, y: 23, w: 82, h: 118, color: "line", lw: .2, double: true }),
        A("wax", { x: 38, y: 10, w: 26, h: 26 }),
        M("{gI}&{bI}", 23, { role: "title", size: 11, color: "bg", lh: 1, ls: 40 }),
        M("Wedding Invitation", 59, { role: "script", size: 19, color: "accent", lh: 1.3 }),
        M("{groomG}  ·  {brideG}", 75, { role: "title", size: 16 }),
        A("bow", { x: cx(13), y: 85.5, w: 13, h: 9.5, style: "fill" }),
        M("{dateKo}", 106, { size: 7.8 }),
        M("{timeKo}", 112, { size: 7.8 }),
        M("{place}", 121, { size: 7, color: "sub" })
      ],
      back: back({ divider: "bow", divW: 9, divH: 6.5, divStyle: "fill", dateWt: 400 }), ticket: ticket("stub", { double: true, titleWt: 400 }) },

    // K6 계절 일러스트 — 잎 리스 + 작은 꽃 두 무리 (봄 · 가을 · 겨울 색)
    { id: "season", name: "꽃 리스", tag: "꽃·잎", desc: "잎 리스와 작은 꽃, 손글씨 한 줄",
      fonts: { title: "gowun-d", body: "gowun-d", en: "cormorant", script: "birthstone" },
      pals: [
        { name: "봄", bg: "#FFFFFF", ink: "#3E3A39", sub: "#8B8583", accent: "#7E9A6E", line: "#EBB2BF", side: BLUE, side2: "#D47F94" },
        { name: "가을", bg: "#FBF7F1", ink: "#4A3B2E", sub: "#8F7F6E", accent: "#A0703F", line: "#D9A066", side: "#5D7690", side2: "#B5704F" },
        { name: "겨울", bg: "#FFFFFF", ink: "#2F4A3A", sub: "#7C8A80", accent: "#2F4A3A", line: "#C5A46D", side: "#2F4A3A", side2: "#B0505E" }
      ],
      front: [
        A("wreath", { x: 14, y: 20, w: 74, h: 74, lw: .22, style: "fill", berry: true }),
        onRing(143, 9), onRing(163, 5.6), onRing(126, 4.2),
        onRing(-30, 8.4), onRing(-50, 5.2), onRing(-12, 4),
        M("{groomG}", 48.5, { role: "title", size: 15 }),
        M("&", 57, { role: "en", size: 13, it: true, color: "accent" }),
        M("{brideG}", 65.5, { role: "title", size: 15 }),
        M("우리 결혼해요", 107, { role: "title", font: "pen", size: 20, color: "accent", lh: 1.2 }),
        M("{dateKoS}  {timeKo}", 118.6, { size: 7.4 }),
        M("{place}", 125.6, { size: 6.8, color: "sub" })
      ],
      back: back({ divider: "vine", divW: 30, divH: 4.4, dateWt: 400 }), ticket: ticket("big", { art: "blossom", artW: 5.4, artH: 5.4, titleWt: 400, nameWt: 400 }) },

    // K7 내추럴 어스톤 — 아치 색면 + 아치에 기댄 잎 가지
    { id: "earth", name: "어스톤 아치", tag: "내추럴", desc: "세이지·테라코타 아치 색면과 잎 가지",
      fonts: { title: "gowun", body: "gowun", en: "lora", script: "vibes" },
      pals: [
        { name: "세이지", bg: "#F4EEE4", ink: "#4A4036", sub: "#8C7F70", accent: "#8A9E78", line: "#D6CBBB", side: "#667C59", side2: "#BD6A45" },
        { name: "테라코타", bg: "#F6EEE6", ink: "#4A3328", sub: "#8F7466", accent: "#BD6A45", line: "#E0C9B8", side: "#5D7690", side2: "#BD6A45" },
        { name: "모카", bg: "#F4EEE4", ink: "#3F322A", sub: "#8A7869", accent: "#A47864", line: "#D9C8B8", side: "#667C59", side2: "#A47864" }
      ],
      front: [
        A("arch", { x: 18, y: 18, w: 66, h: 90, style: "fill" }),
        M("SAVE OUR DATE", 36.5, { role: "en", size: 6, ls: 320, color: "bg" }),
        M("{groomG}", 52, { role: "title", size: 17, wt: 700, color: "bg" }),
        M("&", 62, { role: "en", size: 12, it: true, color: "bg" }),
        M("{brideG}", 72, { role: "title", size: 17, wt: 700, color: "bg" }),
        A("line", { x: cx(8), y: 83.8, w: 8, h: .8, color: "bg", lw: .25 }),
        M("{mm}.{dd}", 93.5, { role: "en", size: 15, ls: 120, color: "bg" }),
        A("sprig", { x: 70.5, y: 95, w: 20, h: 24, color: "sub", style: "fill", flip: true, n: 9, lw: .3 }),
        M("{dateKo}  {timeKo}", 120.5, { size: 7.2 }),
        M("{place}", 127.5, { size: 6.8, color: "sub" })
      ],
      back: back({ divider: "vine", divW: 30, divH: 4.4 }), ticket: ticket("block", { arch: true }) },

    // K8 레터프레스 느낌 (한 색 · 큰 여백 · 왼쪽 정렬)
    { id: "letter", name: "한 색 에디토리얼", tag: "미니멀", desc: "잉크 한 색, 왼쪽 정렬 큰 이름",
      fonts: { title: "noto-serif", body: "nanum-my", en: "cormorant", script: "pinyon" },
      pals: [
        { name: "먹", bg: "#FAF7F0", ink: "#2B2B2B", sub: "#6F6A63", accent: "#2B2B2B", line: "#B9B3AA", side: "#2B2B2B", side2: "#8A6F5E" },
        { name: "민트 잉크", bg: "#FAF7F0", ink: "#2E5A53", sub: "#5E837C", accent: "#2E5A53", line: "#A9C9C1", side: "#2E5A53", side2: "#B5707B" },
        { name: "네이비 잉크", bg: "#FAF8F3", ink: "#22324D", sub: "#5E6B82", accent: "#22324D", line: "#AEB7C7", side: "#22324D", side2: "#A9707C" }
      ],
      front: [
        TM("{year}", 15, { role: "en", size: 9, ls: 300, align: "left", x: 12, w: 40 }),
        TM("WEDDING INVITATION", 15, { role: "en", size: 5.8, ls: 280, color: "sub", align: "right", x: 40, w: 50 }),
        T("{groomG}", { role: "title", size: 27, wt: 600, lh: 1.15, align: "left", x: 11.4, y: 79, w: 80 }),
        T("and", { role: "en", size: 13, it: true, align: "left", color: "sub", x: 13, y: 93.4, w: 40 }),
        T("{brideG}", { role: "title", size: 27, wt: 600, lh: 1.15, align: "left", x: 11.4, y: 101, w: 80 }),
        A("line", { x: 12, y: 123.6, w: 20, h: .8, lw: .25 }),
        T("{dateDot2}  {timeKo}\n{place}", { size: 6.8, lh: 1.7, align: "left", x: 12, y: 128.6, w: 78 })
      ],
      back: back({ divider: "line", divW: 20, dateWt: 600 }), ticket: ticket("stub", { align: "left", ls: 300 }) },

    // K9 셀프 파스텔 두 색 — 물결 테두리, 손글씨 한 줄
    { id: "pastel", name: "파스텔 물결", tag: "귀여운", desc: "물결 테두리와 손글씨, 분홍·하늘",
      fonts: { title: "jua", body: "gowun-d", en: "caveat", script: "melody" },
      pals: [
        { name: "분홍·하늘", bg: "#FFFFFF", ink: "#4A4A4A", sub: "#8F8F8F", accent: "#E8949F", line: "#A6C8E6", side: "#6A9ECF", side2: "#DF8398" },
        { name: "노랑", bg: "#FFFDF6", ink: "#4A4434", sub: "#948C78", accent: "#E2B54C", line: "#A6C8E6", side: "#6A9ECF", side2: "#DF8398" },
        { name: "민트", bg: "#FAFDFB", ink: "#3D4A45", sub: "#86928D", accent: "#78BBA2", line: "#F0B6C4", side: "#5FA0C4", side2: "#DF8398" }
      ],
      front: [
        A("scallop", { x: 10, y: 10, w: 82, h: 132, lw: .45, d: 6.2 }),
        A("sparkle", { x: 64, y: 25, w: 12, h: 10, color: "line" }),
        M("우리 결혼해요!", 52, { role: "script", size: 22, lh: 1.2 }),
        A("heart", { x: 46, y: 62, w: 10, h: 9 }),
        M("{groomG}  ♡  {brideG}", 82, { role: "title", size: 16, lh: 1.3 }),
        T("{dateKoS}\n{timeKo}", { size: 8, lh: 1.6, x: 6, y: 92, w: 90 }),
        M("{place}", 106.5, { size: 7, color: "sub" }),
        A("sparkle", { x: 22, y: 117, w: 9, h: 8, color: "accent", n: 1 }),
        A("heart", { x: 72, y: 121, w: 5.6, h: 5, color: "line", style: "line", lw: .35 })
      ],
      back: back({ divider: "heart", divW: 4.4, divH: 3.9, label: "초대합니다", labelRole: "script", labelSize: 9.5, labelLs: 0, labelColor: "accent", wayColor: "ink", dateWt: 400 }),
      ticket: ticket("big", { border: "scallop", stamp: "heart", titleWt: 400, nameWt: 400 }) },

    // K10 하트 · 팝 · 레트로
    { id: "pop", name: "하트 레트로", tag: "귀여운", desc: "큰 하트 속 날짜, 레트로 색",
      fonts: { title: "dohyeon", body: "noto-sans", en: "dmserif", script: "vibes" },
      pals: [
        { name: "레드", bg: "#FFF8F0", ink: "#2A1A1A", sub: "#8A6A64", accent: "#D2352F", line: "#F0A9B8", side: "#2A4A9C", side2: "#D2352F" },
        { name: "코발트", bg: "#F7F8FC", ink: "#1C2440", sub: "#6A7190", accent: "#2A4A9C", line: "#A9BCEB", side: "#2A4A9C", side2: "#D2352F" },
        { name: "핑크", bg: "#FFF6F7", ink: "#3A1F27", sub: "#8F6B74", accent: "#DD5A7C", line: "#F4C0CC", side: "#3D6BC4", side2: "#DD5A7C" }
      ],
      front: [
        A("heart", { x: 20, y: 20, w: 62, h: 57 }),
        M("{mm}.{dd}", 42.5, { role: "en", size: 31, color: "bg", lh: 1 }),
        M("{dowEn}", 54.5, { role: "en", size: 6.6, ls: 300, upper: true, color: "bg" }),
        M("{groomG} & {brideG}", 92, { role: "title", size: 19, lh: 1.2 }),
        M("WE'RE GETTING MARRIED", 102.5, { role: "en", size: 6.4, ls: 240, color: "accent" }),
        M("{dateKo} {timeKo}", 114, { size: 7 }),
        M("{place}", 120.5, { size: 7, color: "sub" }),
        A("dots", { x: cx(14), y: 130.4, w: 14, h: 2.2, n: 3 })
      ],
      back: back({ divider: "dots", divW: 14, divH: 2.2, dateWt: 400 }), ticket: ticket("big", { art: "heart", stamp: "heart", stampBox: [67.5, 19.5, 15, 13.6], titleWt: 400, thanks: "와 주셔서 고마워요!" }) }
  ];
  return list;
})();

// 미리 보기용 예시 정보 (실제 사람·장소 아님)
const SAMPLE = {
  groom: "김도윤", bride: "이서아", groomEn: "", brideEn: "",
  gf: "김정훈", gm: "박미정", bf: "이상철", bm: "최은영", gRel: "장남", bRel: "장녀", parents: true,
  date: "2027-04-17", time: "12:30",
  hall: "봄날 웨딩홀", room: "2층 가든홀", addr: "서울특별시 ○○구 ○○대로 12",
  traffic: "지하철  ○호선 ○○역 3번 출구, 걸어서 5분\n버스  ○○역 정류장 하차\n주차  건물 지하 1~3층 (2시간 무료)",
  greet: "서로의 계절이 되어 준 두 사람이\n이제 같은 길을 함께 걸으려 합니다.\n귀한 걸음으로 축복해 주시면\n더없는 기쁨으로 간직하겠습니다."
};
