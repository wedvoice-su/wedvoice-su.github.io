// 모바일 청첩장 화면 그리기 — 하객이 보는 청첩장과 만들기 화면의 미리 보기가 이 파일 하나를 같이 써요.
// 하객 화면: 서버(Cloudflare Worker)가 내용(JSON)을 페이지에 넣고 INVITE.boot()를 불러요.
// 미리 보기: 만들기 화면이 INVITE.mount(요소, 내용, { photo: pid => 주소 })를 불러요.
// 디자인 근거: docs/모바일-청첩장/디자인-레퍼런스.md (레퍼런스 108개 → 테마 6개) · 모양은 invite.css
(function(){
"use strict";

// ===== 테마 =====
// fonts: 구글 폰트(전부 OFL 무료) · palettes: 색 3가지 · words: 표지 문구 고르기(첫 번째 = 기본)
const THEMES = {
  editorial: {
    name: "에디토리얼", desc: "사진 꽉 차게 + 필기체",
    fonts: "family=Gowun+Batang:wght@400;700&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=Mrs+Saint+Delafield",
    palettes: { a: "웜화이트", b: "블랙", c: "세이지" },
    words: ["Getting Married", "and happily ever after", "Our Wedding Day", "Save the Date"],
  },
  classic: {
    name: "아이보리 클래식", desc: "날짜 위 · 사진 · 이름",
    fonts: "family=Noto+Serif+KR:wght@300;400;600&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400",
    palettes: { a: "아이보리", b: "화이트", c: "버건디" },
    words: ["THE NEW BEGINNING", "WEDDING INVITATION", "SAVE THE DATE", "OUR WEDDING DAY"],
  },
  arch: {
    name: "아치", desc: "아치 사진 + 옅은 색",
    fonts: "family=Gowun+Batang:wght@400;700&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=Pinyon+Script",
    palettes: { a: "베이지", b: "하늘", c: "세이지" },
    words: ["The Marriage of", "Wedding Day", "With Love", "Our Story"],
  },
  poster: {
    name: "포스터", desc: "큰 글자 사이로 사진",
    fonts: "family=Noto+Serif+KR:wght@400;600&family=Gloock&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400",
    palettes: { a: "흑백", b: "피치", c: "네이비" },
    words: ["INVITÉ", "BLISS", "FOREVER", "TWO OF US"],
  },
  film: {
    name: "필름", desc: "네컷 필름 + 손글씨",
    fonts: "family=Gowun+Dodum&family=Nanum+Pen+Script&family=IBM+Plex+Mono:wght@400;500",
    palettes: { a: "흑백 필름", b: "올리브", c: "블루" },
    words: ["결혼합니다", "우리 결혼해요", "Save the date!", "Just us two"],
  },
  paper: {
    name: "종이", desc: "사진 없이 글자만",
    fonts: "family=Noto+Serif+KR:wght@300;400;600&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400",
    palettes: { a: "화이트", b: "하늘빛", c: "연두" },
    words: ["WEDDING INVITATION", "THE MARRIAGE OF", "SAVE THE DATE", "WITH JOY"],
  },
};

const GREETS = [
  { name: "한 식탁", title: "초대합니다", body: "맛있는 걸 먹으면\n가장 먼저 생각나는 사람과\n평생 한 식탁에 앉기로 했습니다.\n\n그 첫날, 따뜻한 밥 한 끼 나누며\n축하해 주시면 기쁘겠습니다." },
  { name: "감사한 마음", title: "감사한 마음으로 모십니다", body: "저희가 여기까지 올 수 있었던 건\n늘 곁을 지켜 주신 분들 덕분입니다.\n\n두 사람이 한 가정을 이루는 날,\n그 고마움을 직접 전하고 싶습니다.\n귀한 걸음으로 함께해 주세요." },
  { name: "한 팀", title: "한 팀이 되는 날", body: "누구보다 서로를 잘 아는 두 사람이\n이제 한 팀이 되려 합니다.\n\n든든한 응원이 필요한 첫 경기,\n가까이에서 지켜봐 주세요." },
  { name: "나란히", title: "저희, 결혼합니다", body: "처음 만난 날엔 몰랐습니다.\n이 사람의 이름을\n청첩장에 나란히 적게 될 줄은요.\n\n두 이름이 나란히 놓이는 날,\n함께 축하해 주세요." },
  { name: "한 집의 불빛", title: "초대합니다", body: "각자의 집에서 보내던 저녁이\n이제 한 집의 불빛이 됩니다.\n\n서로를 기다려 주는 사람으로\n오래 다정하게 살겠습니다.\n그 시작을 곁에서 축복해 주세요." },
  { name: "좋은 소식", title: "좋은 소식을 전합니다", body: "좋은 사람을 만나\n결혼합니다.\n\n축하해 주시는 마음\n오래 간직하겠습니다." },
];

// ===== 작은 도구 =====
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nl = s => esc(s).replace(/\n/g, "<br>");
const p2 = n => String(n).padStart(2, "0");
const HANGUL = /[\u3131-\u318e\uac00-\ud7a3]/;
const LATIN = /[A-Za-z]/;
const TWO = ["남궁", "제갈", "선우", "독고", "황보", "사공", "서문", "동방", "어금", "망절", "강전", "소봉", "장곡", "황목"];
// 이름만(성 빼고). 영문 이름은 첫 단어 그대로.
function given(full){
  const raw = String(full || "").trim();
  if(LATIN.test(raw)) return raw.split(/\s+/)[0];
  const n = raw.replace(/\s+/g, "");
  if(n.length <= 2) return n;
  if(n.length >= 4 && TWO.includes(n.slice(0, 2))) return n.slice(2);
  return n.slice(1);
}
// 한글 이름은 글자 사이를 띄워서 (김 진 호), 영문은 그대로
const spaced = s => {
  const raw = String(s || "").trim();
  if(LATIN.test(raw)) return esc(raw);
  return esc(raw.replace(/\s+/g, "").split("").join(" "));
};
const DOW = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];
const DOW_EN = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
const DOW3 = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MON_EN = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
const MON3 = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const ord = n => n + (n % 10 === 1 && n !== 11 ? "ST" : n % 10 === 2 && n !== 12 ? "ND" : n % 10 === 3 && n !== 13 ? "RD" : "TH");
function parseDate(s){
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); if(!m) return null;
  return { y: +m[1], m: +m[2], d: +m[3], dow: new Date(+m[1], +m[2] - 1, +m[3]).getDay() };
}
function parseTime(s){ const m = /^(\d{2}):(\d{2})$/.exec(s || ""); return m ? { h: +m[1], m: +m[2] } : null; }
function timeKo(t){
  if(!t) return "";
  const ap = t.h < 12 ? "오전" : t.h < 13 ? "낮" : "오후";
  const h = t.h % 12 === 0 ? 12 : t.h % 12;
  return `${ap} ${h}시${t.m ? " " + t.m + "분" : ""}`;
}
function timeEn(t){
  if(!t) return "";
  const h = t.h % 12 === 0 ? 12 : t.h % 12;
  return `${h}:${p2(t.m)} ${t.h < 12 ? "AM" : "PM"}`;
}

// 내용 → 화면에 쓰기 좋은 값
function prep(d, cfg){
  d = d || {};
  cfg = cfg || {};
  const date = parseDate(d.date), time = parseTime(d.time);
  const gFirst = d.first !== "bride";
  const g = d.groom || "신랑", b = d.bride || "신부";
  const names = gFirst ? [g, b] : [b, g];
  const theme = THEMES[d.theme] ? d.theme : "classic";
  const photoFn = typeof cfg.photo === "function" ? cfg.photo : (pid => pid);
  const photo = pid => pid ? photoFn(pid) : "";
  const word = String(d.coverText || THEMES[theme].words[0]);
  return {
    d, theme, pal: ["a", "b", "c"].includes(d.palette) ? d.palette : "a",
    date, time, names, given: names.map(given),
    word, wordKo: HANGUL.test(word),
    longName: names.some(n => String(n).replace(/\s+/g, "").length > 5),
    whenKo: date ? `${date.y}년 ${date.m}월 ${date.d}일 ${DOW[date.dow]}${time ? " " + timeKo(time) : ""}` : "날짜를 넣어 주세요",
    dot: date ? `${date.y}. ${p2(date.m)}. ${p2(date.d)}` : "0000. 00. 00",
    slash: date ? `${date.y} / ${p2(date.m)} / ${p2(date.d)}` : "0000 / 00 / 00",
    short: date ? `${String(date.y).slice(2)}.${p2(date.m)}.${p2(date.d)}` : "00.00.00",
    md: date ? `${date.m}.${p2(date.d)}` : "",
    enLong: date ? `${DOW_EN[date.dow]}, ${MON_EN[date.m - 1]} ${date.d}, ${date.y}` : "",
    dowEn: date ? DOW_EN[date.dow] : "",
    dow3: date ? DOW3[date.dow] : "",
    timeEn: timeEn(time),
    place: [d.hall, d.room].filter(Boolean).join(" "),
    cover: photo(d.cover),
    photos: (d.photos || []).map(photo).filter(Boolean),
    cfg,
  };
}

// ===== 그림 (직접 그린 선 그림) =====
const SPRIG = `<svg class="sprig" viewBox="0 0 120 200" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">
<path d="M60 196 C58 160 62 120 56 80 C52 52 58 30 70 12"/>
<path d="M58 150 C40 140 26 120 24 98 C40 104 54 122 58 150Z"/>
<path d="M59 120 C76 112 90 94 92 72 C76 78 62 96 59 120Z"/>
<path d="M56 86 C44 78 38 64 40 50 C50 58 56 70 56 86Z"/>
<path d="M70 12 C76 16 78 22 74 26 C70 22 68 18 70 12Z"/>
<path d="M64 34 C70 34 74 38 72 44 C66 44 63 40 64 34Z"/>
<path d="M58 56 C64 54 69 57 68 63 C62 64 58 61 58 56Z"/>
<circle cx="80" cy="30" r="5"/><path d="M76 34 C78 37 82 37 84 34"/>
<circle cx="86" cy="52" r="5.5"/><path d="M81.5 56 C84 59.5 88 59.5 90.5 56"/>
<circle cx="44" cy="40" r="4.5"/><path d="M40.5 43.5 C42.5 46.5 45.5 46.5 47.5 43.5"/>
</svg>`;
// 가는 잎 가지 (아치 표지 귀퉁이)
const BRANCH = `<svg class="branch" viewBox="0 0 140 160" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">
<path d="M6 154 C30 120 52 92 74 66 C92 44 112 26 134 8"/>
<path d="M28 124 C16 116 10 102 12 88 C24 96 30 110 28 124Z"/>
<path d="M30 122 C42 124 54 118 62 108 C50 104 38 110 30 122Z"/>
<path d="M50 96 C40 86 38 72 42 60 C52 70 54 84 50 96Z"/>
<path d="M52 94 C64 96 76 90 82 80 C70 76 58 82 52 94Z"/>
<path d="M76 66 C68 56 68 42 74 32 C82 42 82 56 76 66Z"/>
<path d="M78 64 C90 64 100 58 106 48 C94 46 84 52 78 64Z"/>
<path d="M102 38 C98 28 100 18 106 10 C112 20 110 30 102 38Z"/>
<path d="M104 36 C114 36 122 30 126 22 C116 20 108 26 104 36Z"/>
</svg>`;
// 별 스티커 (필름 표지)
const STAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5c.6 4.6 2.4 7.6 7.6 8.9-5.2 1.3-7 4.3-7.6 12.1-.6-7.8-2.4-10.8-7.6-12.1 5.2-1.3 7-4.3 7.6-8.9z" fill="currentColor"/></svg>`;
const ICON = {
  copy: `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="6.5" y="6.5" width="10" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M13.5 4.5v-.5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 4v7A1.5 1.5 0 0 0 5 12.5h.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`,
  share: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 13V3M6 6.5 10 2.5l4 4M4 10.5V16a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 16 16v-5.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  link: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8.5 11.5a3.5 3.5 0 0 0 5 0l2.5-2.5a3.5 3.5 0 0 0-5-5l-1 1M11.5 8.5a3.5 3.5 0 0 0-5 0L4 11a3.5 3.5 0 0 0 5 5l1-1" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  down: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  close: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  left: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  right: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  phone: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6.5 2.5h-2A1.5 1.5 0 0 0 3 4c0 7 6 13 13 13a1.5 1.5 0 0 0 1.5-1.5v-2l-3.5-1.5-1.5 1.5c-2-1-4-3-5-5L9 7 7.5 3.5z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>`,
  pin: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 18s-5.5-5.2-5.5-9.5a5.5 5.5 0 0 1 11 0C15.5 12.8 10 18 10 18z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><circle cx="10" cy="8.5" r="2" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>`,
  note: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 14.5V4.5l8-1.5v10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="5.5" cy="14.5" r="2" fill="currentColor"/><circle cx="13.5" cy="13" r="2" fill="currentColor"/></svg>`,
  heart: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 16.5S3 12.3 3 7.6A3.6 3.6 0 0 1 10 6a3.6 3.6 0 0 1 7 1.6c0 4.7-7 8.9-7 8.9z" fill="currentColor"/></svg>`,
};

// ===== 배경음악 =====
// 저작권이 풀린 녹음만 (출처: music/CREDITS.txt). 곡을 넣고 빼면 서버 index.js의 MUSIC도 같이 고쳐요.
const MUSIC = {
  canon: { name: "캐논", desc: "파헬벨 · 현악 합주" },
  air: { name: "G선상의 아리아", desc: "바흐 · 현악 합주" },
  prelude: { name: "프렐류드 1번", desc: "바흐 · 맑은 피아노" },
  gymnopedie: { name: "짐노페디 1번", desc: "사티 · 느린 피아노" },
  traumerei: { name: "트로이메라이", desc: "슈만 · 포근한 피아노" },
  nocturne: { name: "녹턴 2번", desc: "쇼팽 · 우아한 피아노" },
};
const BASE = (document.currentScript && document.currentScript.src || location.href).replace(/[^/]*$/, "");
const musicUrl = k => `${BASE}music/${k}.mp3`;
const hasMusic = k => Object.prototype.hasOwnProperty.call(MUSIC, k);
// 들려줄 곡 주소: 기본 6곡 · 직접 넣은 파일(music = "file")은 cfg.song이 주소를 알려 줘요. 없으면 "" = 버튼 없음
function songUrl(d, cfg){
  if(d.music === "file") return d.musicFile && typeof cfg.song === "function" ? cfg.song(d.musicFile) || "" : "";
  return hasMusic(d.music) ? musicUrl(d.music) : "";
}
// 폰 브라우저는 저절로 소리 나는 것을 막아요 → 하객이 버튼을 눌렀을 때만 켜고, 그때 처음 내려받아요.
// 미리 보기는 글자를 고칠 때마다 다시 그려져서, 소리는 화면 밖에 하나만 두고 버튼만 다시 이어요.
const BGM = { el: null, url: "", btn: null, on: false, away: false };
function bgmDraw(){
  const b = BGM.btn; if(!b) return;
  b.classList.toggle("on", BGM.on);
  b.setAttribute("aria-label", BGM.on ? "음악 끄기" : "음악 켜기");
}
function bgmStop(){ BGM.on = false; BGM.away = false; if(BGM.el) BGM.el.pause(); bgmDraw(); }
async function bgmPlay(){
  if(!BGM.el){
    BGM.el = new Audio(); BGM.el.loop = true;
    // 전화가 오거나 이어폰을 빼서 폰이 멈췄을 때도 버튼이 맞게
    BGM.el.addEventListener("pause", () => { if(BGM.el.paused && !BGM.away && BGM.on){ BGM.on = false; bgmDraw(); } });
  }
  if(BGM.el.src !== BGM.url) BGM.el.src = BGM.url;
  BGM.on = true; bgmDraw();
  try { await BGM.el.play(); return true; }
  catch(e){ if(e && e.name === "AbortError") return true; BGM.on = false; bgmDraw(); return false; }
}
function bgmWire(root, url){
  if(BGM.url !== url){ bgmStop(); BGM.url = url; }
  BGM.btn = root.querySelector(".bgm");
  if(!BGM.btn) return;
  BGM.btn.onclick = async () => {
    BGM.btn.classList.add("small");
    if(BGM.on){ bgmStop(); return; }
    if(!(await bgmPlay())) toast(root, "음악을 켜지 못했어요. 다시 눌러 주세요");
  };
  if(BGM.on) BGM.btn.classList.add("small");
  bgmDraw();
}
// 다른 앱으로 가면 멈추고, 돌아오면 이어서
document.addEventListener("visibilitychange", () => {
  if(!BGM.el) return;
  if(document.hidden){ if(BGM.on){ BGM.away = true; BGM.el.pause(); } }
  else if(BGM.away){ BGM.away = false; bgmPlay(); }
});

// ===== 표지 =====
// 사진이 없으면: 하객 화면에서는 테마가 글자 표지로 바뀌고, 미리 보기에서만 '대표 사진' 자리를 알려 줘요.
function img(v, src, cls, alt, extra, inner){
  if(src) return `<img class="${cls || ""}" src="${esc(src)}" alt="${esc(alt || "")}" decoding="async"${extra || ""}>`;
  return `<div class="${cls || ""} ph-empty" aria-hidden="true">${inner == null ? SPRIG : inner}${v.cfg.mode === "preview" ? `<span class="ph-hint">대표 사진을 넣으면<br>여기에 보여요</span>` : ""}</div>`;
}
const pearl = `<i class="pearl" aria-hidden="true"></i>`;
const coverAlt = v => `${v.names[0]} ${v.names[1]} 사진`;

// 포스터 큰 글자: 한 줄 10자 안팎으로 나누고, 가장 긴 줄에 맞춰 크기를 정해요.
function posterLines(word){
  const w = String(word).trim();
  if(w.length <= 9 || !/\s/.test(w)) return [w];
  const parts = w.split(/\s+/), lines = [];
  let cur = "";
  parts.forEach(p => { if(cur && (cur + " " + p).length > 9){ lines.push(cur); cur = p; } else cur = cur ? cur + " " + p : p; });
  if(cur) lines.push(cur);
  return lines.slice(0, 4);
}

const COVERS = {
  // 에디토리얼: 사진 꽉 차게 + 큰 필기체 (2·4·104·106·109·113·115·118)
  editorial(v){
    return `<section class="cv cv-editorial${v.cover ? "" : " no-photo"}">
      <div class="cv-photo">${img(v, v.cover, "cv-img", coverAlt(v), ' fetchpriority="high"')}</div>
      <div class="cv-shade" aria-hidden="true"></div>
      <p class="cv-top"><span>WEDDING INVITATION</span></p>
      <h1 class="cv-word${v.wordKo ? " is-ko" : ""}">${esc(v.word)}</h1>
      <div class="cv-foot">
        <p class="cv-names">${esc(v.given[0])}<i aria-hidden="true">&amp;</i>${esc(v.given[1])}</p>
        ${v.date ? `<p class="cv-date3"><span>${ord(v.date.d)}</span><span>${MON3[v.date.m - 1]}</span><span>${v.date.y}</span></p>` : ""}
        <p class="cv-meta">${esc(v.dowEn)}${v.timeEn ? " · " + esc(v.timeEn) : ""}${v.d.hall ? `<br>${esc(v.d.hall)}` : ""}</p>
      </div>
    </section>`;
  },
  // 아이보리 클래식: 날짜 머리 + 스며드는 사진 + 자간 넓은 이름 (1·7·14·22·26·31·33·129)
  classic(v){
    return `<section class="cv cv-classic${v.cover ? "" : " no-photo"}">
      <div class="cv-head"><p class="cv-slash">${esc(v.slash)}</p><p class="cv-dow">${esc(v.dowEn)}</p></div>
      <div class="cv-photo">${img(v, v.cover, "cv-img", coverAlt(v), ' fetchpriority="high"')}</div>
      <div class="cv-body">
        <h1 class="cv-kick${v.wordKo ? " is-ko" : ""}">${esc(v.word)}</h1>
        <p class="cv-names"><span>${spaced(v.names[0])}</span>${pearl}<span>${spaced(v.names[1])}</span></p>
        <p class="cv-when">${esc(v.whenKo)}</p>
        ${v.place ? `<p class="cv-where">${esc(v.place)}</p>` : ""}
      </div>
    </section>`;
  },
  // 아치: 아치 사진 + 둥근 날짜 글자 + 사진에 걸친 필기체 (14·117·119·124·126·127·130·131)
  arch(v){
    const arc = v.date ? `${v.dowEn} · ${MON_EN[v.date.m - 1]} ${v.date.d} · ${v.date.y}` : "WEDDING INVITATION";
    return `<section class="cv cv-arch${v.cover ? "" : " no-photo"}">
      ${BRANCH.replace('class="branch"', 'class="branch b1"')}${BRANCH.replace('class="branch"', 'class="branch b2"')}
      <div class="arch">
        <svg class="arc-text" viewBox="0 0 360 200" aria-hidden="true"><defs><path id="arcp" d="M18 196 A162 162 0 0 1 342 196"/></defs><text><textPath href="#arcp" xlink:href="#arcp" startOffset="50%" text-anchor="middle">${esc(arc)}</textPath></text></svg>
        <div class="cv-photo">${img(v, v.cover, "cv-img", coverAlt(v), ' fetchpriority="high"')}</div>
        <h1 class="cv-script${v.wordKo ? " is-ko" : ""}">${esc(v.word)}</h1>
      </div>
      <p class="cv-names"><span>${esc(v.names[0])}</span>${pearl}<span>${esc(v.names[1])}</span></p>
      <p class="cv-when">${esc(v.whenKo)}</p>
      ${v.place ? `<p class="cv-where">${esc(v.place)}</p>` : ""}
    </section>`;
  },
  // 포스터: 큰 글자 뒤로 사진이 끼어듦 + 돌아가는 도장 (5·10·12·18·32·36·73)
  poster(v){
    const lines = posterLines(v.word);
    const longest = Math.max(...lines.map(l => l.length), 1);
    const per = v.wordKo ? 1.02 : 0.7;
    const fit = Math.max(8, Math.min(27, 90 / (longest * per)));
    const stamp = `SAVE THE DATE · ${v.short} · SAVE THE DATE · ${v.short} · `;
    const rep = `<span class="rep">${[0, 1, 2, 3].map(() => `<span>${esc(lines.join(" "))}</span>`).join("")}</span>`;
    return `<section class="cv cv-poster${v.cover ? "" : " no-photo"}${v.wordKo ? " ko-word" : ""}" style="--fit:${fit.toFixed(2)}">
      <p class="cv-top"><span>THE WEDDING OF</span><span>${esc(v.short)}</span></p>
      <h1 class="cv-big${v.wordKo ? " is-ko" : ""}">${lines.map(esc).join("<br>")}</h1>
      <div class="cv-photo">${img(v, v.cover, "cv-img", coverAlt(v), ' fetchpriority="high"', rep)}
        <svg class="stamp" viewBox="0 0 100 100" aria-hidden="true"><circle class="stamp-bg" cx="50" cy="50" r="49"/><defs><path id="stp" d="M50 50 m-38 0 a38 38 0 1 1 76 0 a38 38 0 1 1 -76 0"/></defs><text><textPath href="#stp" xlink:href="#stp">${esc(stamp)}</textPath></text><g class="stamp-heart" transform="translate(41 41) scale(.9)"><path d="M10 16.5S3 12.3 3 7.6A3.6 3.6 0 0 1 10 6a3.6 3.6 0 0 1 7 1.6c0 4.7-7 8.9-7 8.9z"/></g></svg>
      </div>
      <div class="cv-row"><p class="cv-names">${esc(v.given[0])}<i aria-hidden="true">—</i>${esc(v.given[1])}</p>${v.date ? `<p class="cv-md">${p2(v.date.m)}<i aria-hidden="true">/</i>${p2(v.date.d)}</p>` : ""}</div>
      <p class="cv-sub">${esc(v.whenKo)}${v.place ? `<br>${esc(v.place)}` : ""}</p>
    </section>`;
  },
  // 필름: 사진 1장 = 폴라로이드 · 2장 이상 = 필름 띠 + 테이프 + 별 + 손글씨 (9·19·67·68·69·79·81·82)
  film(v){
    const srcs = [v.cover, ...v.photos].filter(Boolean).filter((s, i, a) => a.indexOf(s) === i);
    const n = srcs.length;
    let pics;
    if(n >= 2){
      const k = Math.min(n, 3);
      const frames = srcs.slice(0, k).map((s, i) => `<div class="fr"><img src="${esc(s)}" alt="${i === 0 ? esc(coverAlt(v)) : ""}" decoding="async"${i === 0 ? ' fetchpriority="high"' : ""}></div>`).join("");
      pics = `<div class="strip k${k}"><span class="edge" aria-hidden="true">${esc(v.short)}&nbsp;&nbsp;KODAK 400&nbsp;&nbsp;▸ ${k}A</span>${frames}</div><span class="tape t1" aria-hidden="true"></span><span class="tape t2" aria-hidden="true"></span>`;
    } else {
      pics = `<div class="polaroid">${img(v, srcs[0], "pol-img", coverAlt(v), ' fetchpriority="high"')}<span class="pol-cap">${esc(v.short)}</span></div><span class="tape t1" aria-hidden="true"></span>`;
    }
    return `<section class="cv cv-film ${n >= 2 ? "is-strip" : "is-pol"}${n ? "" : " no-photo"}">
      <p class="cv-kick"><span>SAVE THE DATE</span><span>${esc(v.short)}</span></p>
      <div class="pics">${pics}
        <span class="star s1">${STAR}</span><span class="star s2">${STAR}</span><span class="star s3">${STAR}</span><span class="star s4">${STAR}</span>
      </div>
      <h1 class="cv-hand${v.wordKo ? "" : " is-en"}">${esc(v.word)}</h1>
      <p class="cv-names">${esc(v.names[0])} <i aria-hidden="true">${ICON.heart}</i> ${esc(v.names[1])}</p>
      <p class="cv-mono">${esc(v.dot)} ${esc(v.dow3)}${v.timeEn ? " " + esc(v.timeEn) : ""}${v.d.hall ? `<br>${esc(v.d.hall)}` : ""}</p>
    </section>`;
  },
  // 종이: 사진 없이, 눌러 찍은 꽃 + 얇은 테두리 (25·64·72·74·75·76·125·128)
  paper(v){
    return `<section class="cv cv-paper">
      <div class="sheet">
        <h1 class="cv-kick${v.wordKo ? " is-ko" : ""}">${esc(v.word)}</h1>
        ${v.md ? `<p class="cv-md">${esc(v.md)}</p>` : ""}
        <div class="emboss">${SPRIG}</div>
        <div class="cv-namebox">
          <p class="cv-names">${spaced(v.names[0])}</p>
          <p class="cv-and">and</p>
          <p class="cv-names">${spaced(v.names[1])}</p>
        </div>
        <p class="cv-when">${esc(v.whenKo)}</p>
        ${v.place ? `<p class="cv-where">${esc(v.place)}</p>` : ""}
      </div>
    </section>`;
  },
};

// ===== 본문 =====
function label(en){ return `<p class="lb">${esc(en)}</p>`; }

function greetSec(v){
  const d = v.d, p = d.parents || {};
  const line = (who) => {
    const isG = who === "g";
    const f = isG ? p.gf : p.bf, m = isG ? p.gm : p.bm;
    const fl = isG ? p.gfLate : p.bfLate, ml = isG ? p.gmLate : p.bmLate;
    const rel = (isG ? p.gRel : p.bRel) || (isG ? "아들" : "딸");
    const child = given(isG ? (d.groom || "신랑") : (d.bride || "신부"));
    const one = (name, late) => `<span class="pp">${late ? '<span class="late" title="고인">故</span>' : ""}${esc(name)}</span>`;
    const ps = [f && one(f, fl), m && one(m, ml)].filter(Boolean);
    if(!ps.length) return "";
    return `<p class="pr"><span class="pn">${ps.join('<i aria-hidden="true">·</i>')}</span><span class="rel">의 ${esc(rel)}</span><b>${esc(child)}</b></p>`;
  };
  const order = d.first === "bride" ? ["b", "g"] : ["g", "b"];
  const parents = p.show ? order.map(line).filter(Boolean).join("") : "";
  return `<section class="sec sec-greet rv">
    ${label("INVITATION")}
    <h2 class="tt">${esc(d.greetTitle || "초대합니다")}</h2>
    <p class="body">${nl(d.greet || GREETS[0].body)}</p>
    ${parents ? `<div class="parents">${parents}</div>` : ""}
  </section>`;
}

function whenSec(v){
  if(!v.date) return "";
  const { y, m, d } = v.date;
  const first = new Date(y, m - 1, 1).getDay(), days = new Date(y, m, 0).getDate();
  let cells = "";
  for(let i = 0; i < first; i++) cells += `<span></span>`;
  for(let i = 1; i <= days; i++){
    const dow = (first + i - 1) % 7;
    cells += `<span class="${i === d ? "on" : ""}${dow === 0 ? " sun" : ""}${dow === 6 ? " sat" : ""}">${i}</span>`;
  }
  return `<section class="sec sec-when rv">
    ${label("WEDDING DAY")}
    <p class="big">${esc(v.dot)}</p>
    <p class="sub">${esc(DOW[v.date.dow])}${v.time ? " " + esc(timeKo(v.time)) : ""}</p>
    <div class="cal" role="img" aria-label="${esc(v.whenKo)}">
      <p class="cal-m"><b>${m}</b><span>${esc(MON_EN[m - 1])} ${y}</span></p>
      <div class="cal-g" aria-hidden="true"><b class="sun">일</b><b>월</b><b>화</b><b>수</b><b>목</b><b>금</b><b class="sat">토</b>${cells}</div>
    </div>
    <div class="dday" data-date="${esc(v.d.date)}" data-time="${esc(v.d.time || "12:00")}">
      <div class="cd"><span><b data-k="d">0</b><small>DAYS</small></span><span><b data-k="h">00</b><small>HOURS</small></span><span><b data-k="m">00</b><small>MIN</small></span><span><b data-k="s">00</b><small>SEC</small></span></div>
      <p class="dd-msg" data-names="${esc(v.given[0] + " ♥ " + v.given[1])}"></p>
    </div>
  </section>`;
}

// 사진 수에 맞춰 빈칸 없이 채우기: 9장까지 먼저 보이고, '더 보기'로 나머지
function galleryLayout(n){
  const shown = Math.min(n, 9);
  const span = {};
  if(shown >= 5){
    const r = shown % 3;
    if(r === 2) span[0] = "w2";
    if(r === 1) span[0] = "w3";
  }
  if(n > 9){
    const r = (n - 9) % 3;
    if(r === 2) span[n - 1] = "w2";
    if(r === 1) span[n - 1] = "w3";
  }
  return { shown, span, cls: n <= 4 ? "n" + n : "n5" };
}
function gallerySec(v){
  if(!v.photos.length) return "";
  const n = v.photos.length, L = galleryLayout(n);
  const items = v.photos.map((s, i) => `<button type="button" class="gi${i >= 9 ? " more" : ""}${L.span[i] ? " " + L.span[i] : ""}" data-i="${i}" aria-label="사진 ${i + 1} 크게 보기"><img src="${esc(s)}" alt="" loading="lazy" decoding="async"></button>`).join("");
  return `<section class="sec sec-gallery rv">
    ${label("GALLERY")}
    <h2 class="tt">우리의 순간</h2>
    <div class="grid ${L.cls}">${items}</div>
    ${n > 9 ? `<button type="button" class="ghost-btn more-btn" aria-expanded="false">사진 더 보기 <span>+${n - 9}</span></button>` : ""}
  </section>`;
}

function mapLinks(v){
  const q = encodeURIComponent(v.d.hall || v.d.addr || "");
  if(!q) return "";
  return `<div class="maps">
    <a href="https://map.naver.com/p/search/${q}" target="_blank" rel="noopener noreferrer"><i class="dot nv" aria-hidden="true"></i>네이버 지도</a>
    <a href="https://map.kakao.com/link/search/${q}" target="_blank" rel="noopener noreferrer"><i class="dot kk" aria-hidden="true"></i>카카오맵</a>
  </div>`;
}
function whereSec(v){
  const d = v.d;
  if(!d.hall && !d.addr) return "";
  return `<section class="sec sec-where rv">
    ${label("LOCATION")}
    <h2 class="tt">오시는 길</h2>
    <div class="place-card">
      <span class="pin">${ICON.pin}</span>
      ${d.hall ? `<p class="hall">${esc(d.hall)}</p>` : ""}
      ${d.room ? `<p class="room">${esc(d.room)}</p>` : ""}
      ${d.addr ? `<p class="addr">${esc(d.addr)}</p>` : ""}
      <div class="place-acts">
        ${d.addr ? `<button type="button" class="mini copy" data-copy="${esc(d.addr)}" aria-label="주소 복사">${ICON.copy}<span>주소 복사</span></button>` : ""}
        ${d.tel ? `<a class="mini" href="tel:${esc(String(d.tel).replace(/[^0-9+]/g, ""))}" aria-label="예식장 전화 ${esc(d.tel)}">${ICON.phone}<span>${esc(d.tel)}</span></a>` : ""}
      </div>
    </div>
    ${mapLinks(v)}
    ${d.way ? `<div class="way"><p class="way-h">교통 · 주차 안내</p><p>${nl(d.way)}</p></div>` : ""}
  </section>`;
}

function noticeSec(v){
  const n = v.d.notice || {};
  if(!n.body) return "";
  return `<section class="sec sec-notice rv">
    ${label("NOTICE")}
    <div class="note-card"><h3>${esc(n.title || "안내 말씀")}</h3><p>${nl(n.body)}</p></div>
  </section>`;
}

function accountSec(v){
  const a = v.d.accounts || {};
  const gl = (a.groom || []).filter(x => x && (x.num || x.name)), bl = (a.bride || []).filter(x => x && (x.num || x.name));
  if(!a.show || (!gl.length && !bl.length)) return "";
  const box = (title, list) => !list.length ? "" : `<details class="acc">
    <summary><span>${esc(title)}</span>${ICON.down}</summary>
    <ul>${list.map(x => `<li><div class="who">${x.role ? `<small>${esc(x.role)}</small>` : ""}<b>${esc(x.name)}</b></div><div class="num"><span><em>${esc(x.bank)}</em> <i class="an">${esc(x.num)}</i></span><button type="button" class="mini copy" data-copy="${esc([x.bank, x.num, x.name].filter(Boolean).join(" "))}" aria-label="${esc(x.name)} 계좌 복사">${ICON.copy}<span>복사</span></button></div></li>`).join("")}</ul>
  </details>`;
  const order = v.d.first === "bride" ? [["신부측에 마음 전하기", bl], ["신랑측에 마음 전하기", gl]] : [["신랑측에 마음 전하기", gl], ["신부측에 마음 전하기", bl]];
  return `<section class="sec sec-account rv">
    ${label("ACCOUNT")}
    <h2 class="tt">마음 전하실 곳</h2>
    <p class="body small">참석이 어려우신 분들을 위해<br>조심스럽게 적어 둡니다.<br>축하의 마음만으로도 충분히 감사합니다.</p>
    <div class="accs">${order.map(([t, l]) => box(t, l)).join("")}</div>
  </section>`;
}

function endSec(v){
  const cfg = v.cfg;
  return `<section class="sec sec-end rv">
    <p class="lb">THANK YOU</p>
    <p class="end-msg">끝까지 읽어 주셔서 고맙습니다.<br>그날 반갑게 뵙겠습니다.</p>
    <p class="thanks">${esc(v.names[0])}<span aria-hidden="true">${pearl}</span>${esc(v.names[1])}</p>
    <div class="share">
      <button type="button" class="ghost-btn share-btn">${ICON.share}<span>청첩장 보내기</span></button>
      <button type="button" class="ghost-btn copy" data-copy-link="1">${ICON.link}<span>링크 복사</span></button>
    </div>
    ${cfg.credit ? `<p class="credit"><a href="https://www.instagram.com/wed_voice.su/" target="_blank" rel="noopener noreferrer">결혼식 사회자 이상운이 선물한 청첩장</a></p>` : ""}
  </section>`;
}

function html(v){
  const cls = `t-${v.theme} p-${v.pal}${v.cover ? "" : " no-cover"}${v.longName ? " long-name" : ""}`;
  return `<div class="inv-out ${cls}"><div class="inv ${cls}">
    ${COVERS[v.theme](v)}
    ${greetSec(v)}
    ${whenSec(v)}
    ${gallerySec(v)}
    ${whereSec(v)}
    ${noticeSec(v)}
    ${accountSec(v)}
    ${endSec(v)}
    <div class="toast" role="status" aria-live="polite"></div>
  </div>${songUrl(v.d, v.cfg) ? `<button type="button" class="bgm" aria-label="음악 켜기">${ICON.note}<span>음악</span></button>` : ""}</div>`;
}

// ===== 글꼴 =====
function loadFonts(theme){
  const id = "inv-font-" + theme;
  if(document.getElementById(id)) return;
  const l = document.createElement("link");
  l.id = id; l.rel = "stylesheet";
  l.href = `https://fonts.googleapis.com/css2?${THEMES[theme].fonts}&display=swap`;
  document.head.appendChild(l);
}

// ===== 움직임 · 기능 =====
function toast(root, text){
  const t = root.querySelector(".toast"); if(!t) return;
  t.textContent = text; t.classList.add("on");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 1900);
}
async function copyText(text){
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch {} ta.remove(); return ok;
  }
}

function startDday(root){
  const el = root.querySelector(".dday"); if(!el) return () => {};
  const [y, m, d] = el.dataset.date.split("-").map(Number);
  const [hh, mm] = (el.dataset.time || "12:00").split(":").map(Number);
  const target = new Date(y, m - 1, d, hh, mm).getTime();
  const msg = el.querySelector(".dd-msg"), names = msg.dataset.names;
  const set = (k, n) => { const b = el.querySelector(`[data-k="${k}"]`); if(b && b.textContent !== String(n)) b.textContent = n; };
  let last = "";
  function tick(){
    const now = Date.now(), diff = target - now;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const days = Math.round((new Date(y, m - 1, d).getTime() - today.getTime()) / 864e5);
    let html;
    if(diff > 0){
      const s = Math.floor(diff / 1000);
      set("d", Math.floor(s / 86400)); set("h", p2(Math.floor(s % 86400 / 3600))); set("m", p2(Math.floor(s % 3600 / 60))); set("s", p2(s % 60));
      html = days === 0 ? `<b>${esc(names)}</b>, 오늘 결혼합니다`
        : days === 1 ? `<b>${esc(names)}</b>, 드디어 <em>내일</em> 결혼합니다`
        : `<b>${esc(names)}</b>, 결혼식까지 <em>${days}일</em> 남았습니다`;
    } else {
      el.querySelector(".cd").hidden = true;
      html = days === 0 ? `<b>${esc(names)}</b>, 오늘 결혼합니다` : `축하해 주셔서 고맙습니다. 잘 살겠습니다.`;
    }
    if(html !== last){ msg.innerHTML = html; last = html; }
  }
  tick();
  const h = setInterval(tick, 1000);
  return () => clearInterval(h);
}

function reveal(root, animate){
  const els = root.querySelectorAll(".rv");
  if(!animate || !("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches){ els.forEach(e => e.classList.add("in")); return () => {}; }
  const io = new IntersectionObserver(es => es.forEach(e => { if(e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });
  els.forEach(e => io.observe(e));
  return () => io.disconnect();
}

function lightbox(root, srcs, start, opener){
  let i = start;
  const box = document.createElement("div");
  box.className = "lbx"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "사진 크게 보기");
  box.innerHTML = `<div class="lbx-stage"><img alt=""></div>
    <button type="button" class="lbx-x" aria-label="닫기">${ICON.close}</button>
    ${srcs.length > 1 ? `<button type="button" class="lbx-p" aria-label="이전 사진">${ICON.left}</button><button type="button" class="lbx-n" aria-label="다음 사진">${ICON.right}</button>` : ""}
    <p class="lbx-c" aria-live="polite"></p>`;
  const im = box.querySelector("img"), c = box.querySelector(".lbx-c");
  const show = () => {
    im.classList.remove("on"); im.src = srcs[i]; im.alt = `사진 ${i + 1}`;
    const done = () => im.classList.add("on");
    if(im.complete) done(); else im.onload = done;
    c.textContent = `${i + 1} / ${srcs.length}`;
    [srcs[(i + 1) % srcs.length], srcs[(i - 1 + srcs.length) % srcs.length]].forEach(s => { const p = new Image(); p.src = s; });
  };
  const go = k => { if(srcs.length < 2) return; i = (i + k + srcs.length) % srcs.length; show(); };
  let closed = false;
  const finish = () => {
    if(closed) return; closed = true;
    box.remove(); document.removeEventListener("keydown", key); document.documentElement.classList.remove("lbx-open");
    if(opener && opener.isConnected) opener.focus({ preventScroll: true });
  };
  const close = () => { const had = history.state && history.state.lbx; finish(); if(had) history.back(); };
  const key = e => {
    if(e.key === "Escape") close();
    else if(e.key === "ArrowLeft") go(-1);
    else if(e.key === "ArrowRight") go(1);
    else if(e.key === "Tab"){ // 사진 창 안에서만 돌기
      const f = [...box.querySelectorAll("button")]; if(!f.length) return;
      const a = f.indexOf(document.activeElement);
      if(e.shiftKey && a <= 0){ e.preventDefault(); f[f.length - 1].focus(); }
      else if(!e.shiftKey && a === f.length - 1){ e.preventDefault(); f[0].focus(); }
    }
  };
  box.querySelector(".lbx-x").onclick = close;
  const bp = box.querySelector(".lbx-p"), bn = box.querySelector(".lbx-n");
  if(bp) bp.onclick = () => go(-1);
  if(bn) bn.onclick = () => go(1);
  box.addEventListener("click", e => { if(e.target === box || e.target.classList.contains("lbx-stage")) close(); });
  let x0 = null, y0 = null;
  box.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  box.addEventListener("touchend", e => {
    if(x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if(Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
    else if(dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.5) close(); // 아래로 쓸어내리면 닫기
    x0 = y0 = null;
  });
  document.addEventListener("keydown", key);
  // 폰 '뒤로'를 누르면 사진만 닫히게
  if(root.dataset.mode === "live"){
    history.pushState({ lbx: 1 }, "");
    const pop = () => { finish(); window.removeEventListener("popstate", pop); };
    window.addEventListener("popstate", pop);
  }
  document.documentElement.classList.add("lbx-open");
  (root.querySelector(".inv-out") || root).appendChild(box);
  show();
  box.querySelector(".lbx-x").focus({ preventScroll: true });
}

function wire(root, v){
  const inv = root.querySelector(".inv");
  // 만들기 화면 미리 보기에는 아직 하객 주소가 없어요 → 미리 보기 주소를 보내지 않게 안내만
  const noLink = v.cfg.mode === "preview" && !v.cfg.link;
  inv.addEventListener("click", async e => {
    if(noLink && e.target.closest(".share-btn, [data-copy-link]")){ toast(inv, "청첩장을 만든 뒤에 하객에게 보낼 수 있어요"); return; }
    const cp = e.target.closest(".copy");
    if(cp){
      const text = cp.dataset.copyLink ? (v.cfg.link || location.href.split("#")[0]) : cp.dataset.copy;
      toast(inv, (await copyText(text)) ? (cp.dataset.copyLink ? "링크를 복사했어요" : "복사했어요") : "복사하지 못했어요");
      return;
    }
    const gi = e.target.closest(".gi");
    if(gi){ lightbox(root, v.photos, +gi.dataset.i, gi); return; }
    const more = e.target.closest(".more-btn");
    if(more){
      const grid = inv.querySelector(".grid"); grid.classList.add("all");
      const next = grid.querySelector(".gi.more"); more.remove();
      if(next) next.focus({ preventScroll: true });
      return;
    }
    if(e.target.closest(".share-btn")){
      const url = v.cfg.link || location.href.split("#")[0];
      const title = `${v.names[0]} ♥ ${v.names[1]} 결혼합니다`;
      if(navigator.share){ try { await navigator.share({ title, url }); } catch {} }
      else toast(inv, (await copyText(url)) ? "링크를 복사했어요. 카톡에 붙여 넣어 보내 주세요" : "복사하지 못했어요");
    }
  });
}

// ===== 바깥으로 내보내기 =====
// mount는 만들기 화면에서 글자 하나 바꿀 때마다 다시 불려요 → 요소마다 정리, 표지 등장 효과는 테마·색·표지가 바뀔 때만.
const state = new WeakMap();
function mount(el, data, cfg){
  const prev = state.get(el);
  if(prev) prev.cleanup.forEach(f => f());
  cfg = Object.assign({ photo: pid => pid, credit: true, mode: "preview" }, cfg || {});
  const v = prep(data, cfg);
  loadFonts(v.theme);
  const sig = [v.theme, v.pal, v.cover].join("|");
  const fresh = !prev || prev.sig !== sig;
  el.dataset.mode = cfg.mode;
  el.innerHTML = html(v);
  const inv = el.querySelector(".inv");
  if(fresh && !matchMedia("(prefers-reduced-motion: reduce)").matches) inv.classList.add("enter");
  wire(el, v);
  bgmWire(el, songUrl(v.d, v.cfg));
  const cleanup = [startDday(el), reveal(el, fresh)];
  state.set(el, { sig, cleanup });
  return v;
}
const PAGE_BG = {
  editorial: { a: "#f8f5f0", b: "#151413", c: "#f1f2ec" }, classic: { a: "#f7f2e9", b: "#ffffff", c: "#5b1e27" },
  arch: { a: "#f3ebe0", b: "#e8eef5", c: "#e9ece3" }, poster: { a: "#f3f2ef", b: "#fcf1ea", c: "#1c2740" },
  film: { a: "#f2f0eb", b: "#545836", c: "#4b6c9f" }, paper: { a: "#f6f5f1", b: "#d9e8ec", c: "#e8eacb" },
};
function boot(){
  const data = JSON.parse(document.getElementById("inv-data").textContent);
  const cfg = JSON.parse(document.getElementById("inv-config").textContent);
  const el = document.getElementById("inv");
  const v = mount(el, data, { photo: pid => cfg.photoBase + pid + ".jpg", song: f => cfg.songBase ? cfg.songBase + f : "", credit: cfg.credit, mode: "live", link: location.origin + "/" + cfg.id });
  document.body.classList.add("t-" + v.theme, "p-" + v.pal);
  const tc = document.querySelector('meta[name="theme-color"]');
  if(tc) tc.setAttribute("content", PAGE_BG[v.theme][v.pal]);
}
window.INVITE = { THEMES, GREETS, MUSIC, musicUrl, hush: bgmStop, mount, boot, prep, given };
})();
