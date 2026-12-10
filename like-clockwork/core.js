// 결혼식 당일 타임테이블 ㊽ · 계산만 (화면 없음)
// 시각은 모두 "그날 0시부터 몇 분"으로 셉니다. 예: 13:00 = 780
// 근거: docs/당일-타임테이블/조사/후기-100/종합.md (실제 결혼식 당일 후기, 기본값마다 중앙값)
//      · docs/당일-타임테이블/조사/조사.md (업체 · 웨딩홀 안내) · 사회자님 기준 (예식 30분 · 원판 30분 · 연회장 인사 1시간~ · 리허설 30분 전 · 폐백 없음)
const CORE = (() => {
  // 고칠 수 있는 시간 (분): 기본값 · 최소 · 최대 · 한 번 누를 때
  const KNOBS = {
    "b.ready": { def: 70,  min: 0,  max: 240, step: 10 },  // 신부: 일어나서 집 나서기까지 (후기 57개 중앙 1시간 10분)
    "b.home":  { def: 30,  min: 0,  max: 300, step: 5 },   // 신부: 집 → 헤메샵
    "b.early": { def: 10,  min: 0,  max: 60,  step: 5 },   // 신부: 샵 예약 시각보다 일찍 도착 (후기 76개: 0~10분)
    "b.shop":  { def: 180, min: 60, max: 360, step: 10 },  // 신부: 헤어 · 메이크업 · 드레스 (후기 88개 중앙 3시간)
    // 헤메를 웨딩홀 안에서 할 때 (후기 137개 중 11개 · 사회자님 12/10 "추천대로 진행하라"): 헤메 시작이 예식 몇 분 전
    "b.inStart": { def: 265, min: 120, max: 480, step: 5 }, // 후기 10개 중앙 4시간 25분 (가운데 절반 3시간 50분~4시간 30분)
    // 신랑: 신부와 같이 일어나 같은 헤메샵에 가요 (후기 89개 중 85개 · 사회자님 12/10 '따로'는 뺌)
    "g.gap":   { def: 0,   min: 0,  max: 180, step: 10 },  // 신부 시작 뒤 몇 분에 신랑 시작 (후기 10개 중앙 0분)
    "g.work":  { def: 60,  min: 20, max: 180, step: 10 },  // 신랑 헤어 · 메이크업 (후기: 15분~1시간)
    // 둘이 함께
    "toHall":  { def: 30,  min: 0,  max: 300, step: 5 },   // 헤메샵 → 웨딩홀 (후기 113개 중앙 30분)
    "arrive":  { def: null, min: 20, max: 300, step: 10 }, // 웨딩홀 도착: 예식 몇 분 전 (null = 자동 2시간, 후기 129개 중앙)
    "greet":   { def: 50,  min: 0,  max: 120, step: 5 },   // 하객 맞이 시작: 예식 몇 분 전 (후기 96개 중앙 50분)
    "rehearsal": { def: 30, min: 0, max: 120, step: 5 },   // 리허설: 예식 몇 분 전 (사회자님 기준 · 후기 21개는 30분~1시간)
    "ceremony":{ def: 30,  min: 10, max: 120, step: 5 },   // 예식
    "photo":   { def: 30,  min: 0,  max: 90,  step: 5 },   // 원판 촬영
    "banquet": { def: 60,  min: 0,  max: 240, step: 10 },  // 연회장 인사 (1시간~)
    "after":   { def: 60,  min: 0,  max: 240, step: 10 }   // 연회장 인사 뒤 식사 · 정산 · 짐 정리 (홀 나옴 = 후기 80개 중앙 예식 3시간 뒤)
  };
  const SLOTS = [60, 70, 80, 90, 120];   // 예식 간격(대관 시간)
  const SLOT_DEF = 60;
  const PLACES = ["shop", "hall"];       // 헤메: 헤메샵에서 (→ 웨딩홀로 이동) · 웨딩홀 안에서 (이동 없음)
  const ARRIVE_MIN = 120;               // 웨딩홀 도착 자동 = 예식 2시간 전 (후기 129개 중앙 · 예식 간격 60분 · 90분 이상 모두 2시간 안팎)
  const EARLY_FEE = 6 * 60;             // 이 시각 전 시작이면 얼리 스타트 비용이 붙는 샵이 많아요
  const TOO_EARLY = 5 * 60;             // 이 시각 전에는 진행하지 않는 샵도 있어요
  const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
  const MINS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

  function blankKnobs(){ const k = {}; Object.keys(KNOBS).forEach(x => { k[x] = KNOBS[x].def; }); return k; }
  function blank(){ return { v: 1, date: "", time: "", slot: SLOT_DEF, place: "shop", k: blankKnobs() }; }
  function int(v){ v = parseInt(v, 10); return isNaN(v) ? null : v; }
  function clampKnob(key, v){
    const d = KNOBS[key]; if(!d) return null;
    v = int(v);
    if(v == null) return d.def;
    return Math.max(d.min, Math.min(d.max, v));
  }
  function validTime(t){ const m = /^(\d{1,2}):(\d{2})$/.exec(t || ""); return !!m && +m[1] < 24 && +m[2] < 60; }
  function validDate(d){ return /^\d{4}-\d{2}-\d{2}$/.test(d || ""); }
  function clean(x){
    if(!x || typeof x !== "object" || x.v !== 1) return null;
    const b = blank();
    b.date = validDate(x.date) ? x.date : "";
    b.time = validTime(x.time) ? x.time : "";
    b.slot = SLOTS.includes(x.slot) ? x.slot : (int(x.slot) && int(x.slot) >= 30 && int(x.slot) <= 180 ? int(x.slot) : SLOT_DEF);
    b.place = PLACES.includes(x.place) ? x.place : "shop";   // 12/10 전 저장값은 헤메샵
    // 예전 판의 신랑 방식(groom · together)과 '따로'용 칸(g.shop 등)은 버려요 — 12/10부터 신랑은 신부와 같이 하나
    const k = x.k && typeof x.k === "object" ? x.k : {};
    Object.keys(KNOBS).forEach(key => {
      if(key === "arrive") b.k.arrive = k.arrive == null ? null : clampKnob("arrive", k.arrive);
      else b.k[key] = key in k ? clampKnob(key, k[key]) : KNOBS[key].def;
    });
    return b;
  }

  function parseHM(t){ const m = /^(\d{1,2}):(\d{2})$/.exec(t || ""); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  const pad2 = n => String(n).padStart(2, "0");
  function hm(h, m){ return pad2(h) + ":" + pad2(m); }
  // 06:20 처럼. 0시 전으로 넘어가면 prev = true (전날)
  function clock(m){
    const prev = m < 0, x = ((m % 1440) + 1440) % 1440;
    return { t: pad2(Math.floor(x / 60)) + ":" + pad2(x % 60), prev };
  }
  // "오후 1시 20분"
  function korTime(m){
    const x = ((m % 1440) + 1440) % 1440, h = Math.floor(x / 60), mm = x % 60;
    return `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}시${mm ? ` ${mm}분` : ""}`;
  }
  // "1시간 30분" · "30분" · "0분"
  function dur(n){
    const h = Math.floor(n / 60), m = n % 60;
    if(!h) return m + "분";
    return h + "시간" + (m ? " " + m + "분" : "");
  }
  function korDate(d){
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ""); if(!m) return "";
    const dt = new Date(+m[1], +m[2] - 1, +m[3]), w = "일월화수목금토"[dt.getDay()];
    return `${+m[2]}월 ${+m[3]}일 (${w})`;
  }

  function autoArrive(){ return ARRIVE_MIN; }
  function arriveOf(s){ return s.k.arrive == null ? autoArrive() : s.k.arrive; }

  // 거꾸로 계산: 예식 → 웨딩홀 도착 → 샵 출발 → 샵 시작 → 샵 도착 → 집 출발 → 일어나기
  // 헤메를 웨딩홀 안에서 하면: 예식 → 헤메 시작 → 웨딩홀 도착 → 집 출발 → 일어나기 (샵 → 홀 이동 없음)
  function calc(s){
    const T = parseHM(s.time);
    if(T == null) return null;
    const k = s.k, inHall = s.place === "hall";
    let hall, out, bStart;
    if(inHall){
      bStart = T - k["b.inStart"];
      hall = bStart - k["b.early"];              // 웨딩홀 안 헤메실에 도착
      out = null;                                // 샵 아웃 없음
    } else {
      hall = T - arriveOf(s);
      out = hall - k.toHall;                     // 신부 샵 아웃
      bStart = out - k["b.shop"];
    }
    const arrive = T - hall;
    const bShop = bStart - k["b.early"];         // 헤메샵 도착 (웨딩홀 안이면 = 웨딩홀 도착)
    const bLeave = bShop - k["b.home"];
    const bWake = bLeave - k["b.ready"];
    const room = Math.max(T - s.slot, hall);         // 사진 촬영 · 신부대기실: 앞 예식이 시작할 때부터 (도착보다 이르면 도착 시각)
    // 신랑: 신부와 같이 일어나 같이 나서고, 같은 곳에서 시작해요
    const g = { wake: bWake, leave: bLeave, shop: bShop };
    g.start = bStart + k["g.gap"];
    g.done = g.start + k["g.work"];
    g.until = inHall ? room : out;               // 신랑이 기다리는 끝: 샵 아웃 (웨딩홀 안이면 신부대기실 · 사진 촬영)
    g.wait = Math.max(0, g.until - g.done);
    const greet = Math.max(T - k.greet, hall);       // 하객 맞이
    const rehearsal = Math.max(T - k.rehearsal, hall); // 리허설
    const cerEnd = T + k.ceremony;
    const photoEnd = cerEnd + k.photo;
    const end = photoEnd + k.banquet;               // 연회장 인사 끝
    const bye = end + k.after;                      // 웨딩홀에서 나오기
    const warn = [];
    if(bStart < TOO_EARLY) warn.push("tooEarly");
    else if(bStart < EARLY_FEE) warn.push("earlyFee");
    if(k.ceremony + k.photo > s.slot) warn.push("slotShort");
    if(g.done > g.until) warn.push("groomOver");
    return { T, arrive, hall, out, bStart, bShop, bLeave, bWake, g, room, greet, rehearsal, cerEnd, photoEnd, end, bye, warn, inHall,
      autoArrive: !inHall && s.k.arrive == null };
  }

  return { KNOBS, SLOTS, SLOT_DEF, PLACES, ARRIVE_MIN, EARLY_FEE, TOO_EARLY, HOURS, MINS,
    blank, clean, clampKnob, parseHM, hm, clock, korTime, korDate, dur, autoArrive, arriveOf, calc, validTime, validDate };
})();
if(typeof module !== "undefined") module.exports = CORE;
