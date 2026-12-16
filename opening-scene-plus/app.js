// 식전영상 만들기: 템플릿 → 사진 → 글 → 음악 → 미리 보고 만들기
// ※ 이 폴더(opening-scene-plus/)는 업그레이드 버전이에요 (사회자님 2026-11-11: 기존 opening-scene/은 간편 버전으로 그대로 두고, 기능을 더한 버전을 따로).
//   같은 주소(wedvoice-su.github.io) 아래라 같은 휴대폰에서는 간편 버전과 만들던 사진·글을 같이 써요 — 간편 버전은 새 값(프레임·영상·구간)을 무시해요.
// 11/9: 한 장면에 사진 두 장 — 사진 목록의 "옆에 한 장 더 넣기", 편집 창의 배치(좌우·위아래·큰+작은)·칸 비율. 자료 구조는 normalize() 위 설명
// 2차 업데이트(11/10): ① 찍은 날짜순 정렬(sortByDate) ② 음악에서 쓸 구간 + 박자에 맞춰 넘기기(cutOf·planNow, 4단계 화면) ③ 짧은 폰 영상 넣기(pickClip·insertClip)
//   새로 저장하는 것: S.cut·S.beat, ph: 기록의 taken·vid, 클립은 cl:<id> — 옛 코드는 모두 무시해서 되돌려도 사진·글은 그대로 읽혀요(영상은 첫 장면 사진으로)
// 영상 엔진은 engine.js, 템플릿 디자인은 templates.js, 기본 음원은 music/tracks.js, 공통 기능은 shared/common.js
// 기술 근거·시험 결과·테스트 항목은 docs/식전영상/ (로컬 문서)

// 공개 전에는 false. 미리 보려면 주소 뒤에 ?preview 를 붙여요. (예: …/opening-scene/?preview)
// 시험할 때 ?debug 를 붙이면 기기 점검 결과와 만든 영상 정보가 보여요. (예: …/opening-scene/?preview&debug)
const OPEN = true;
const QS = new URLSearchParams(location.search);
const DEBUG = QS.has("debug");
// 인물만 오려 내기 (2026-11-25, 사회자님: "인물 오려내기 기능은 첫 번째 식전영상 말고, 업그레이드 식전 영상 사이트에 추가"): 사회자님이 릴스를 올린 뒤 공개하라고 하면 true로.
// false면 주소 뒤에 ?preview 를 붙였을 때만 보여요. (예: …/opening-scene-plus/?preview) — ?preview가 없으면 화면도 만든 영상도 전과 똑같아요
const CUTOUT_OPEN = false;
const CUTOUT_ON = CUTOUT_OPEN || QS.has("preview");
// 입체로 움직이기 (2026-12-15): 사회자님이 공개하라고 하면 true로. false면 주소 뒤에 ?preview 를 붙였을 때만 보여요
//   ?preview가 없으면 parallax.js도 안 불러오고 깊이 지도도 안 읽어서 화면도 만든 영상도 전과 똑같아요 (아래 '입체로 움직이기')
const DEPTH_OPEN = false;
const DEPTH_ON = DEPTH_OPEN || QS.has("preview");
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const SAVE_KEY = "nowShowing.v1";   // 폴더 이름(now-showing → opening-scene, 11/5)이 바뀌어도 저장 이름은 그대로 (만들던 사진·글 유지)
const SAFE = "사진·영상·음악은 이 휴대폰 안에서만 쓰이고, 어디에도 올라가지 않아요.";   // 2차 업데이트: 영상도 넣을 수 있어서 '사진과 음악은' → '사진·영상·음악은' (사회자님 문구 검토 대상)
const MAX_PHOTOS = 60;
const STEPS = 5;
const LIST = TRACKS.filter(t => !t.local || LOCAL);
const LOCK = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.4 7V5.2a2.6 2.6 0 015.2 0V7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
const PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.6v10.8L13 8z" fill="currentColor"/></svg>';
const PAUSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.6h3v10.8H4zM9 2.6h3v10.8H9z" fill="currentColor"/></svg>';
// 화면 손질(11/11, 사회자님: "새 기능이 어떻게 쓰이고 뭐가 좋은지 와닿지 않는다"): 기능마다 작은 그림 + 그 기능이 있는 자리에 NEW 딱지
//   단계 이름이 보이는 위쪽 줄(누르면 그 단계로), 사진·영상 버튼 나누기, 고른 장면 작은 미리 보기 + 두 장 묶기·배치, 영상 길이 고르기, 박자 맛보기, 영상 요약 — 엔진(engine.js)은 그대로
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const IC = {
  photo: svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="10" r="1.6"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/>'),
  clip: svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9.2v5.6l5-2.8z" fill="currentColor" stroke="none"/>'),
  duo: svg('<rect x="3" y="5" width="8" height="14" rx="1.8"/><rect x="13" y="5" width="8" height="14" rx="1.8"/>'),
  sort: svg('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  beat: svg('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'),
  len: svg('<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9.5 3h5"/>'),
  tap: svg('<circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="8"/>'),
  lr: svg('<rect x="3" y="6" width="8" height="12" rx="1.5"/><rect x="13" y="6" width="8" height="12" rx="1.5"/>'),
  tb: svg('<rect x="5" y="3.5" width="14" height="7.5" rx="1.5"/><rect x="5" y="13" width="14" height="7.5" rx="1.5"/>'),
  pip: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12.5" y="7.2" width="6.3" height="5" rx="1" fill="currentColor" stroke="none"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  order: svg('<path d="M4 8h13M14 4.5L17.5 8 14 11.5M20 16H7M10 12.5L6.5 16l3.5 3.5"/>'),
  swap: svg('<path d="M4.5 12a7.5 7.5 0 0112.8-5.3L19.5 9M19.5 4.5V9H15M19.5 12a7.5 7.5 0 01-12.8 5.3L4.5 15M4.5 19.5V15H9"/>'),
  trash: svg('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10 10.5v6M14 10.5v6"/>'),
  cut: svg('<circle cx="6.5" cy="7" r="2.5"/><circle cx="6.5" cy="17" r="2.5"/><path d="M8.6 8.4L20 16.5M8.6 15.6L20 7.5"/>'),
  person: svg('<rect x="3" y="3" width="18" height="18" rx="3.5" stroke-dasharray="2.6 2.9"/><circle cx="12" cy="9.3" r="2.9"/><path d="M6.6 20.6c.5-4 2.7-6 5.4-6s4.9 2 5.4 6"/>'),   // 인물만 오려 내기 (11/25): 점선 = 오려 내는 금
  cube: svg('<path d="M12 3.2l7.6 4.3v9L12 20.8l-7.6-4.3v-9z"/><path d="M4.6 7.6L12 12l7.4-4.4M12 12v8.6"/>'),   // 입체로 움직이기 (12/15)
  clock: svg('<circle cx="12" cy="12.5" r="8"/><path d="M12 8.3v4.4l2.9 1.8"/>'),
  trash16: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4.3h11M6.2 4.3V2.7h3.6v1.6M4 4.3l.7 9.1h6.6l.7-9.1M6.6 6.8v4.3M9.4 6.8v4.3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'   // 'AI 모델 지우기' 버튼 (음원 편집 사이트와 같은 그림)
};
const NEWTAG = '<em class="newtag">NEW</em>';
const NEWOLD = DEPTH_ON ? "" : NEWTAG;   // 예전 기능(영상 넣기·정렬·프레임·두 장·영상 길이·박자)의 NEW: 입체 기능을 미리 보는 동안에는 떼요 — 새 기능이 묻히지 않게 (UX-설계.md 9장 P2-2, 12/15)

// ===== 영상 속 추천 문장 (초안: 사회자님 검토 전, 근거: docs/식전영상/조사-문구.md) =====
// 하객께는 '-습니다' 한 줄(15~25자), 영어는 제목·끝 문장에만. "서로 다른 두 사람", "새로운 시작", "평범한 ~ 특별"은 뺐어요(여러 곳에 반복돼 식상할 위험).
// { t, alt }: t의 {만난해}·{연애}·{일수}는 '사귄 날'로 채워요. 사귄 날을 안 쓰면 alt를 써요.
const WORDS = {
  open: ["우리 결혼합니다", "Our Wedding Day", "오늘의 신랑, 신부를 소개합니다", "함께 웃어온 시간 끝에\n오늘 부부가 됩니다", "We are getting married"],
  story: [
    { t: "{만난해}년, 처음 만난 날", alt: "처음 만난 날" },
    "함께 걸어온 시간",
    "함께 먹고 걷고 여행하며\n추억을 쌓았습니다",
    "웃는 날도 서툰 날도\n서로의 편이 되어 주었습니다",
    { t: "함께한 지 {일수}일째", alt: "함께한 날들" },
    { t: "{연애} 연애의 마침표", alt: "긴 연애의 마침표" },
    "이제 연인에서\n평생의 가족이 되려 합니다",
    "그리고 오늘"
  ],
  thanks: ["귀한 걸음으로 함께해 주신 마음\n잊지 않겠습니다", "저희의 시작을 축복해 주셔서\n감사합니다", "오늘, 함께해 주셔서\n감사합니다"],
  parents: ["사랑으로 키워 주셔서\n감사합니다", "두 분의 사랑으로\n오늘의 저희가 있습니다", "엄마, 아빠\n고맙습니다. 잘 살게요"],
  close: ["앞으로의 모든 계절도\n함께하겠습니다", "서로 아끼며\n행복하게 살겠습니다", "To be continued...", "이제 곧 예식이 시작됩니다"]   // 마지막 줄은 한 번만 틀 때용 (반복 재생이면 시점이 안 맞음)
};
// 완성 화면 안내 (초안, 근거: docs/식전영상/조사-상영실무.md)
const HOWTO = [
  "카톡으로 보낼 땐 + → '파일'로 보내 주세요. '파일'로 보내면 원본 그대로 가요.",
  "카톡 파일은 시간이 지나면 받을 수 없어요. 식장에서 바로 저장해 달라고 해 주세요.",
  "메일은 25MB가 넘으면 링크로 가요. 식장이 미리 내려받았는지 확인해 주세요.",
  "USB에도 한 벌 담아 두세요. 식장에는 예식 1주일 전까지 보내는 게 안전해요."
];

// ===== 상태 (이 휴대폰에 보관해서 새로고침해도 그대로) =====
function fresh(){
  return { step: 0, tpl: TEMPLATES[0].key, groom: "", bride: "", groomEn: "", brideEn: "", date: "", time: "", venue: "", met: "",
    open: 0, openEdit: null,
    story: [[0, true], [1, true], [4, false], [7, true]].map(([pick, on]) => ({ on, pick, edit: null })),
    introOn: false, introGroom: "", introBride: "",
    parentsOn: false, parents: 0, parentsEdit: null,
    thanksOn: true, thanks: 0, thanksEdit: null, close: 0, closeEdit: null,
    track: LIST.length ? LIST[0].id : "", ratio: "16:9", q: "1080",
    cut: null, beat: true };   // cut: 음악에서 쓸 구간 { key, a, b }(없으면 곡 전체), beat: 박자에 맞춰 넘기기 (2차 업데이트)
}
function read(){ try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch (e) { return {}; } }
let S = Object.assign(fresh(), read());
function save(){ try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }

// 사진·내 음악은 크기가 커서 IndexedDB에 보관해요 (이 휴대폰 안에만)
const DB = (() => {
  let job = null;
  const open = () => job || (job = new Promise((res, rej) => {
    const r = indexedDB.open("nowShowing", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => { const db = r.result; db.onclose = () => { job = null; }; db.onversionchange = () => { db.close(); job = null; }; res(db); };
    r.onerror = () => { job = null; rej(r.error); };
  }));
  const run = (mode, fn) => open().then(db => new Promise((res, rej) => {
    let tx;
    try { tx = db.transaction("kv", mode); } catch (e) { job = null; rej(e); return; }   // 연결이 끊겼으면 다음에 다시 열어요
    const rq = fn(tx.objectStore("kv"));
    tx.oncomplete = () => res(rq ? rq.result : undefined);
    tx.onerror = tx.onabort = () => rej(tx.error);
  }));
  const again = (mode, fn) => run(mode, fn).catch(() => run(mode, fn));   // 한 번 끊겨도 다시 열어서 한 번 더
  return {
    get: k => again("readonly", s => s.get(k)).catch(() => undefined),
    set: (k, v) => again("readwrite", s => s.put(v, k)).then(() => true, () => false),   // 저장 공간이 부족하면 false
    del: k => again("readwrite", s => s.delete(k)).catch(() => {}),
    clear: () => again("readwrite", s => s.clear()).catch(() => {}),
    keys: () => again("readonly", s => s.getAllKeys()).catch(() => [])   // 입체로 움직이기(12/15): 주인 없는 깊이 지도 정리용 (?preview일 때만 불러요)
  };
})();

let PH = [];        // 사진 { id, bytes, thumbBytes, w, h, taken, vid, clip, url, meta, caption, pair, duo } — 바이트로 들고 있어요(아이폰에서 오래 들고 있던 Blob을 못 읽는 일이 있었어요)
                    // vid: 짧은 영상이면 { len 초 }, clip: 그 영상 MP4 바이트(cl:<id>에 따로 보관). 이때 bytes·thumbBytes는 영상 첫 장면 (2차 업데이트)
                    // taken: 찍은 날짜(밀리초, 모르면 null) — 넣을 때 원본에서 읽어 ph: 기록에 같이 둬요 (날짜순 정렬, 2차 업데이트)
                    // pair: true면 다음 사진과 한 장면에 두 장(11/9), duo: 그 배치 { lay, r } — 둘 다 앞 사진에만 붙어요
                    // cut: 인물만 오려 내기 표시 { on }, mask: 사람 자리 그림 { w, h, a, box }(cu:<id>에 따로 보관), cutUrl: 오려 낸 작은 그림 (11/25, 아래 '인물만 오려 내기')
let MINE = null;    // 내가 넣은 음악 { name, bytes, type }
let MINE_URL = null;
const mineUrl = () => MINE_URL || (MINE_URL = URL.createObjectURL(new Blob([MINE.bytes], { type: MINE.type })));
const dropMineUrl = () => { if (MINE_URL) URL.revokeObjectURL(MINE_URL); MINE_URL = null; };
let AUD = { key: "", buf: null, beats: null, peaks: null };   // 풀어 둔 음악 (+ 박자 자리, 구간 고르기에 그릴 물결)
let SEL = -1;       // 고른 사진
let PLAYER = null, CUR = null, SAMPLE = null, RESULT = null;
const PREV = new Audio();           // 음원 미리듣기

const jpg = b => new Blob([b], { type: "image/jpeg" });
const bytesOf = async v => { try { return v instanceof ArrayBuffer ? v : v ? await v.arrayBuffer() : null; } catch (e) { return null; } };
let LOST = 0;       // 다시 불러오지 못한 사진 수
let ORDER_OK = false;   // 사진 순서(order)를 읽었는지 (입체로 움직이기 12/15: 못 읽었으면 주인 없는 깊이 지도 정리를 건너뛰어요)
async function restore(){
  const order = await DB.get("order");
  ORDER_OK = Array.isArray(order);
  if (Array.isArray(order)) for (const id of order) {
    const p = await DB.get("ph:" + id), m = await DB.get("pm:" + id);
    if (!p) { LOST++; continue; }
    const bytes = await bytesOf(p.bytes || p.blob), thumbBytes = (await bytesOf(p.thumbBytes || p.thumb)) || bytes;
    if (!bytes) { LOST++; continue; }
    const item = { id, bytes, thumbBytes, w: p.w, h: p.h, taken: p.taken != null ? p.taken : null, meta: (m ? m.meta : p.meta) || null, caption: (m ? m.caption : p.caption) || "", pair: !!(m && m.pair), duo: (m && m.duo) || null };
    if (p.vid) { const cb = await bytesOf(await DB.get("cl:" + id)); if (cb) { item.vid = p.vid; item.clip = cb; } }   // 클립을 못 읽으면 첫 장면 사진으로 남아요
    item.url = URL.createObjectURL(jpg(thumbBytes));
    if (m && m.cut) {   // 인물만 오려 내기 (11/25): 표시는 늘 들고 있다가 그대로 다시 저장하고(지워지지 않게), 사람 자리 그림은 기능이 보일 때만 불러와요
      item.cut = m.cut;
      if (CUTOUT_ON && !item.vid) { const k = await DB.get("cu:" + id), a = k && await bytesOf(k.a); if (a && k.w && k.h) { item.mask = { w: k.w, h: k.h, a, box: k.box }; await cutThumb(item); } }
    }
    if (m && m.dp) item.dp = m.dp;   // 입체로 움직이기 (12/15): 사진 하나에서 고른 것("on"·"off")도 늘 들고 있다가 그대로 다시 저장해요
    if (DEPTH_ON && !item.vid) await dpLoad(item);   // 깊이 지도(dp:)는 기능이 보일 때만 불러와요
    PH.push(item);
    if (!p.bytes) { DB.set("ph:" + id, { id, bytes, thumbBytes, w: p.w, h: p.h }); savePhoto(item); }   // 예전 방식으로 저장된 사진은 새 방식으로 옮겨 둬요
  }
  if (LOST) saveOrder();
  normalize();
  const m = await DB.get("music");
  if (m) { const bytes = await bytesOf(m.bytes || m.blob); if (bytes) { MINE = { name: m.name, bytes, type: m.type || (m.blob && m.blob.type) || "audio/mpeg" }; if (!m.bytes) DB.set("music", MINE); } }
}
const saveOrder = () => DB.set("order", PH.map(p => p.id));

// ===== 한 장면에 사진 두 장 (11/9) =====
// 앞 사진의 pair가 true면 다음 사진과 한 장면이에요. 표시가 마지막 사진에 있거나 이미 뒤 칸이 된 사진에 있으면 지워요 (언제나 한 가지 모양이 되게)
// 표시가 하나도 없으면 11/9 전과 똑같이 사진 한 장 = 장면 하나
function normalize(){
  for (let i = 0; i < PH.length; i++) {
    if (!PH[i].pair) continue;
    if (i + 1 >= PH.length || PH[i].vid || PH[i + 1].vid) { PH[i].pair = false; savePhoto(PH[i]); continue; }   // 영상은 한 장면에 하나만
    if (PH[i + 1].pair) { PH[i + 1].pair = false; savePhoto(PH[i + 1]); }
    i++;
  }
}
const pairs = () => PH.map((p, i) => p.pair && i + 1 < PH.length ? i : -1).filter(i => i >= 0);   // Movie.plan에 넘기는 앞 사진 번호들
function scenes(){ const out = []; for (let i = 0; i < PH.length; i++) { if (PH[i].pair && i + 1 < PH.length) { out.push([i, i + 1]); i++; } else out.push([i]); } return out; }   // [i] 또는 [i, j]
const sceneOf = i => scenes().find(s => s.includes(i)) || [i];
// i번 사진과 다음 사진을 한 장면으로. 장면의 글은 앞 사진 것을 쓰니, 뒤 사진에만 글이 있으면 앞으로 옮겨요
function pairUp(i){
  if (i + 1 >= PH.length || PH[i].vid || PH[i + 1].vid) return;
  const d0 = PH[i].duo;
  PH[i].pair = true; PH[i].duo = d0 && d0.fr ? { fr: d0.fr, bg: d0.bg } : d0 && d0.bg != null && cutOn(PH[i]) ? { bg: d0.bg } : null;   // 한 장일 때 고른 프레임·바탕색은 두 장 장면에도 그대로 (배치·옮긴 자리는 처음으로). 인물만 오려 낸 사진의 바탕색도 (11/25)
  if (!(PH[i].caption || "").trim() && (PH[i + 1].caption || "").trim()) { PH[i].caption = PH[i + 1].caption; PH[i + 1].caption = ""; savePhoto(PH[i + 1]); }
  savePhoto(PH[i]); normalize();
}
function unpair(i){
  const d = PH[i].duo, n = PH[i + 1];
  PH[i].pair = false;
  if (d && d.fr) {   // 프레임을 고른 두 장 장면을 풀면 두 사진 모두 그 프레임·바탕색으로 한 장씩 (옮긴 자리는 처음으로)
    PH[i].duo = { fr: d.fr, bg: d.bg };
    if (n && !n.pair) { n.duo = { fr: d.fr, bg: d.bg }; savePhoto(n); }
  }
  else if (d && d.bg != null && n && !n.pair && cutOn(n)) { n.duo = { ...(n.duo || {}), bg: d.bg }; savePhoto(n); }   // 인물만 오려 낸 뒤 사진도 장면의 바탕색 그대로 (11/25)
  savePhoto(PH[i]);
}
// 사진 한 장을 at 자리에 넣어요 (줄여서 이 휴대폰에 보관). 저장 공간이 부족하면 false
async function insertPhoto(at, file){
  const p = await Movie.shrink(file);
  UNDO = null;   // 사진이 바뀌면 정렬 되돌리기는 없어요
  p.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const ok = await DB.set("ph:" + p.id, { id: p.id, bytes: p.bytes, thumbBytes: p.thumbBytes, w: p.w, h: p.h, taken: p.taken });
  PH.splice(at, 0, { ...p, url: URL.createObjectURL(jpg(p.thumbBytes)), meta: null, caption: "", pair: false, duo: null });
  saveOrder();   // 한 장마다 (중간에 페이지가 닫혀도 넣은 데까지는 남게)
  return ok;
}
// ===== 짧은 영상 (2차 업데이트) =====
// c = Movie.clip()이 만든 것 { clip: MP4, vid: { len }, bytes·thumbBytes·w·h: 첫 장면, taken }. 사진과 같은 목록에 들어가고, 영상 장면은 늘 한 장면에 하나
const MAX_CLIPS = 10, CLIP_LENS = [3, 4, 5];
const clipCount = () => PH.filter(p => p.vid).length;
const clipLens = () => { const o = {}; PH.forEach((p, i) => { if (p.vid && p.clip) o[i] = p.vid.len; }); return o; };   // Movie.plan에 넘기는 { 사진 번호: 영상 길이 }
async function insertClip(at, c){
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const ok = await DB.set("ph:" + id, { id, bytes: c.bytes, thumbBytes: c.thumbBytes, w: c.w, h: c.h, taken: c.taken, vid: c.vid });
  const ok2 = await DB.set("cl:" + id, c.clip);
  PH.splice(at, 0, { id, bytes: c.bytes, thumbBytes: c.thumbBytes, w: c.w, h: c.h, taken: c.taken, vid: c.vid, clip: c.clip, src: c.src || null, url: URL.createObjectURL(jpg(c.thumbBytes)), meta: null, caption: "", pair: false, duo: null });   // src: 원본 영상 파일(이 화면을 연 동안만, 저장 안 함)
  UNDO = null; saveOrder();
  return ok && ok2;
}
async function replaceClip(i, c, keepMeta){   // keepMeta: 같은 영상에서 쓸 부분만 바꿀 때는 맞춰 둔 위치·크기를 그대로
  const old = PH[i];
  URL.revokeObjectURL(old.url);
  Object.assign(old, { bytes: c.bytes, thumbBytes: c.thumbBytes, w: c.w, h: c.h, taken: c.taken, vid: c.vid, clip: c.clip, src: c.src || null, url: URL.createObjectURL(jpg(c.thumbBytes)), meta: keepMeta ? old.meta : null });
  if (old.cut) cutForget(old);   // 사진을 영상으로 바꾸면 오려 낸 것은 지워요 (11/25)
  if (DEPTH_ON) dpForget(old);   // 깊이 지도도 (12/15)
  await DB.set("ph:" + old.id, { id: old.id, bytes: c.bytes, thumbBytes: c.thumbBytes, w: c.w, h: c.h, taken: c.taken, vid: c.vid });
  await DB.set("cl:" + old.id, c.clip);
  savePhoto(old); normalize();   // 두 장 장면에 있던 사진이면 한 장씩으로 풀려요
}
// 폰 영상에서 쓸 3~5초를 고르는 창. 고르면 그 부분만 작게 다시 만들어서 돌려줘요(안 넣으면 null). 뒤로 가기 = 안 넣기
function pickClip(file, label, init){   // init = { len, at }: 이미 넣은 영상에서 쓸 부분을 다시 고를 때 지금 값
  return new Promise(resolve => {
    const url = URL.createObjectURL(file), box = document.createElement("div");
    let len = init && CLIP_LENS.includes(init.len) ? init.len : 4, start = (init && init.at) || 0, dur = 0, busy = false, over = false, result = null;
    box.className = "editor clipper"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "영상에서 쓸 부분 고르기");
    box.innerHTML = `<div class="in">
      <div class="ed-top"><b>영상에서 쓸 부분 고르기</b><span class="count">${esc(label || "")}</span></div>
      <div class="ed-stage clip-stage"><video playsinline muted preload="auto"></video><button type="button" class="playbtn" id="clplay" aria-label="재생" hidden>${PLAY}</button></div>
      <p class="drag" id="clhint">영상을 여는 중…</p>
      <p class="ed-label">몇 초를 쓸까요?</p>
      <div class="seg" id="cllen">${CLIP_LENS.map(v => `<button data-v="${v}" class="${v === len ? "on" : ""}">${v}초</button>`).join("")}</div>
      <p class="ed-label">어디부터 쓸까요?</p>
      <label class="range"><span id="clat">0:00부터</span><input type="range" id="clstart" min="0" max="0" step="0.05" value="0" aria-label="시작 위치"></label>
      <button class="btn main" id="clok" disabled>${init ? "이 부분으로 바꾸기" : "이 부분 넣기"}</button>
      <button class="btn ghost" id="clno">${init ? "그대로 두기" : "이 영상은 안 넣기"}</button>
      <p class="msg" id="clmsg" role="status"></p>
    </div>`;
    document.body.appendChild(box); document.body.style.overflow = "hidden";
    history.pushState({ step: S.step, ed: 1 }, "");
    const q = x => box.querySelector(x), v = q("video"), sl = q("#clstart");
    const finish = () => {
      if (over) return; over = true;
      v.pause(); v.removeAttribute("src"); try { v.load(); } catch (e) {}
      URL.revokeObjectURL(url); box.remove(); document.body.style.overflow = "";
      resolve(result);
    };
    ED = { close: finish };                                    // 창 닫기는 뒤로 가기(전체 popstate)에서 — 사진 편집 창과 같은 방식
    // 뒤로 가기 신호가 안 오는 브라우저에서도 창이 닫히게 조금 기다렸다 직접 닫아요 (안 그러면 사진 넣기가 멈춘 채로 남아요)
    const leave = r => { result = r; history.back(); setTimeout(() => { if (!over) { if (ED && ED.close === finish) ED = null; finish(); } }, 1500); };
    const show = () => {
      const use = Math.min(len, dur);
      sl.max = Math.max(0, dur - use).toFixed(2); start = Math.min(start, +sl.max); sl.value = start; sl.disabled = busy || +sl.max <= 0;
      q("#clat").textContent = `${mmss(start)}부터`;
      box.querySelectorAll("#cllen button").forEach(b => { b.classList.toggle("on", +b.dataset.v === len); b.disabled = busy || (+b.dataset.v > dur + .05 && +b.dataset.v !== CLIP_LENS[0]); });
    };
    // 저절로 재생이 안 되는 휴대폰(절전 모드 등)에서는 가운데 재생 버튼을 보여 줘요 — 누르면 고른 부분이 되풀이돼요
    const play = () => { try { v.currentTime = start; } catch (e) {} v.play().then(() => { q("#clplay").hidden = true; }, () => { if (!over && !busy) q("#clplay").hidden = false; }); };
    const ready = () => {   // 영상 길이를 알게 되면 한 번만
      if (dur || over) return;
      const d = isFinite(v.duration) ? v.duration : 0;
      if (!d) return;
      if (d < 1) { q("#clhint").textContent = "1초보다 짧은 영상은 넣을 수 없어요."; return; }
      dur = d;
      while (len > CLIP_LENS[0] && len > dur + .05) len--;
      q("#clhint").textContent = "지금 되풀이되는 부분이 영상에 들어가요. 소리는 빼고, 배경 음악만 나와요.";
      q("#clok").disabled = false; show(); play();
    };
    v.onloadedmetadata = v.ondurationchange = ready;
    v.onerror = () => { q("#clhint").textContent = "이 영상은 열 수 없어요. 다른 영상을 골라 주세요."; };
    v.ontimeupdate = () => { if (!busy && dur && (v.currentTime >= start + Math.min(len, dur) - .04 || v.currentTime < start - .3)) play(); };
    v.onended = () => { if (!busy) play(); };
    v.src = url;
    v.play().catch(() => {});   // 아이폰은 재생을 걸어야 영상 정보를 읽어 오기도 해요 (소리 없이, 화면 안에서)
    sl.oninput = () => { start = +sl.value; q("#clat").textContent = `${mmss(start)}부터`; v.pause(); try { v.currentTime = start; } catch (e) {} };
    sl.onchange = () => { if (!busy) play(); };
    box.querySelectorAll("#cllen button").forEach(b => b.onclick = () => { if (busy) return; len = +b.dataset.v; show(); play(); });
    q("#clplay").onclick = v.onclick = () => { if (!busy && dur) play(); };
    q("#clno").onclick = () => leave(null);
    q("#clok").onclick = async () => {
      if (busy || !dur) return;
      busy = true; v.pause(); q("#clok").disabled = true; q("#clplay").hidden = true; show();
      const msg = q("#clmsg");
      msg.textContent = "영상 준비 중…";
      try {
        const c = await Movie.clip(file, start, Math.min(len, dur), p => { msg.textContent = `영상 준비 중… ${Math.round(Math.max(0, Math.min(1, p)) * 100)}%`; }, DEBUG && QS.has("capturetest") ? "capture" : undefined);
        if (DEBUG) console.log("clip", c.how, c.why, c.vid, c.w, c.h, c.clip.byteLength);
        c.vid = { ...c.vid, at: +start.toFixed(2) }; c.src = file;
        if (!over) leave(c);
      } catch (e) {
        if (over) return;
        busy = false; q("#clok").disabled = false; show();
        msg.textContent = "이 영상은 넣을 수 없어요. 다른 영상을 골라 주세요.";
        if (DEBUG) msg.textContent += ` (${(e && e.message) || e})`;
      }
    };
  });
}

// ===== 찍은 날짜순 정렬 (2차 업데이트) =====
// 장면 단위로 정렬해요(두 장 장면은 두 사진 중 이른 날짜로, 둘이 같이 움직여요). 날짜를 모르는 장면은 지금 순서 그대로 맨 뒤에
let UNDO = null;   // 정렬하기 직전 순서 (되돌리기용, 사진을 넣거나 빼면 지워요)
const dated = () => PH.filter(p => p.taken != null).length;
function sortByDate(){
  const SC = scenes(), when = s => { const ts = s.map(i => PH[i].taken).filter(x => x != null); return ts.length ? Math.min(...ts) : null; };
  const rows = SC.map((s, q) => ({ s, q, k: when(s) }));
  rows.sort((a, b) => ((a.k == null) - (b.k == null)) || (a.k != null && b.k != null ? a.k - b.k : 0) || a.q - b.q);
  const before = PH.slice(), next = rows.flatMap(r => r.s.map(i => PH[i]));
  const moved = next.some((p, i) => p !== before[i]);
  if (moved) { UNDO = before.map(p => p.id); PH = next; saveOrder(); }
  return { moved, unknown: rows.filter(r => r.k == null).reduce((n, r) => n + r.s.length, 0) };
}
function undoSort(){
  if (!UNDO) return false;
  const by = new Map(PH.map(p => [p.id, p])), back = UNDO.map(id => by.get(id)).filter(Boolean);
  UNDO = null;
  if (back.length !== PH.length) return false;
  PH = back; normalize(); saveOrder(); return true;
}
const whenKo = t => { const d = new Date(t); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`; };

// ===== 음악에서 쓸 구간 · 박자에 맞춰 넘기기 (2차 업데이트) =====
// S.cut = { key, a, b }: 그 음악(key)에서 쓸 구간(초). 다른 음악을 고르면 곡 전체로 돌아가요. 영상 길이 = 구간 길이
// S.beat: 박자에 맞춰 넘기기(기본 켬). 박자가 흐린 곡(clear < BEAT_MIN)은 꺼진 것으로 다뤄요
const CUT_MIN = 10, BEAT_MIN = .06;   // BEAT_MIN: 13곡 시험에서 다른 분석 도구와 박자 자리가 맞던 곡은 .08 이상, 안 맞던 곡은 .03 (docs/식전영상/기획.md 2차 업데이트)
const audKey = () => S.track === "mine" ? (MINE ? `mine:${MINE.name}:${MINE.bytes.byteLength}` : "") : S.track;
const curBuf = () => (AUD.buf && AUD.key && AUD.key === audKey() ? AUD.buf : null);   // 지금 고른 음악이 풀려 있을 때만
function cutOf(buf){
  if (!buf) return null;
  const D = buf.duration, c = S.cut && S.cut.key === AUD.key ? S.cut : null;
  if (!c || D <= CUT_MIN) return { a: 0, b: D, whole: true };
  const a = Math.max(0, Math.min(D - CUT_MIN, +c.a || 0)), b = Math.max(a + CUT_MIN, Math.min(D, +c.b || D));
  return { a, b, whole: a < .05 && b > D - .05 };
}
const beatClear = () => !!(AUD.beats && AUD.beats.clear >= BEAT_MIN);
function planOpt(buf){
  const o = { clips: clipLens() }, c = cutOf(buf);
  if (c && !c.whole) o.fit = true;   // 구간을 골랐으면 영상을 그 길이에 맞춰요 (사진이 많으면 빠르게 넘김)
  if (c && buf === AUD.buf && S.beat !== false && beatClear()) {
    const B = AUD.beats.beats, k0 = B.findIndex(x => x >= c.a - .02);
    if (k0 >= 0) {
      o.beats = [];
      for (let k = k0; k < B.length && B[k] < c.b; k++) o.beats.push(B[k] - c.a);
      o.down = (((AUD.beats.down - k0) % 4) + 4) % 4;   // 구간 안에서 마디 첫 박인 번호
    }
  }
  return o;
}
// 지금 사진·글·음악 구간·박자·영상으로 장면 순서 만들기 (미리 보기·편집 창·길이 어림이 같은 계산을 써요)
function planNow(T, d, buf){ const c = cutOf(buf); return Movie.plan(T, d, PH.length, c ? c.b - c.a : 0, pairs(), planOpt(buf)); }

// ===== 인물만 오려 내기 (2026-11-25) =====
// 사진에서 사람만 남기고 배경을 지워요. 영상에서는 사람 뒤에 바탕색(프레임의 바탕색과 같은 색들, duo.bg)이 깔려요 — 그리기는 engine.js photo()·person()
//   AI 모델(MODNet, Apache-2.0, 26MB)을 처음 한 번 받아 이 휴대폰에 저장해 두고(Cache Storage), 워커(cut-worker.js)에서 돌려요. 사진은 휴대폰 밖으로 나가지 않아요.
//   새로 저장하는 것(옛 코드·간편 버전은 모두 무시): pm: 기록의 cut { on }, 사람 자리 그림은 cu:<id> { w, h, a, box }. 원래 사진(ph:)은 건드리지 않아서 언제든 되돌려요
//   CUTOUT_ON이 아니면 사람 자리 그림을 불러오지 않아서 화면도 영상도 전과 똑같아요
// 모델 파일: Hugging Face Xenova/modnet의 onnx/model.onnx (25,888,640바이트). 주소는 그 판(commit)에 고정. 공개 전에 사회자님 저장소(wedvoice-su)로 옮길 것 — docs/식전영상-오려내기/허깅페이스-올릴-파일/
const CUT_MODEL = { url: "https://huggingface.co/Xenova/modnet/resolve/fa2fa546052fba4c08921230a26cc69a333fca12/onnx/model.onnx", mb: 26 };
const CUT_CACHE = "scene-cut-models-v1";   // 저장해 두는 곳 이름 (cut-worker.js와 같아야 해요)
const CUT_REF = 512, CUT_LONG = 1024;       // 모델에 넣는 사진: 짧은 쪽 512(모델이 배운 크기), 아주 길쭉한 사진도 긴 쪽 1024까지
const cutOn = p => CUTOUT_ON && !!(p && p.cut && p.cut.on && p.mask && !p.vid);   // 이 사진이 지금 오려 낸 채로 영상에 들어가는지
let cutWorker = null;
let CUT = null;          // 지금 오려 내는 중인 일 { pid(사진 id), phase, a, b, id, rej } — 한 번에 한 장
let CUT_SAVED = null;    // AI 모델이 이 휴대폰에 저장돼 있는지 (true · false, 알 수 없으면 null)
let CUT_GONE = "";       // 방금 AI 모델을 지웠으면 "ok", 못 지웠으면 "fail"
let CUT_MSG = null;      // 마지막 결과를 알리는 말 { pid, ok, text }
const CUT_OK = "인물만 오려 냈어요. 마음에 안 들면 '원래 사진'을 눌러 주세요.";
const CUT_WHY = {
  none: "이 사진에서는 사람을 찾지 못했어요. 원래 사진 그대로 둘게요.",
  all: "이 사진은 사람이 화면에 꽉 차서 지울 배경이 없어요. 원래 사진 그대로 둘게요.",
  dl: "AI 모델을 받지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.",
  load: "이 브라우저에서는 인물 오려 내기를 쓸 수 없어요. 크롬이나 사파리에서 열어 주세요.",
  fail: "오려 내지 못했어요. 다시 눌러 주세요. 원래 사진은 그대로예요."
};
const CUT_SAFE = "사진은 휴대폰 밖으로 나가지 않아요.";
const cutFirst = () => (CUT_SAVED ? "" : `처음 한 번만 AI 모델 ${CUT_MODEL.mb}MB를 받아요 (와이파이 추천).`);
// 모델에 넣을 크기 (32의 배수)
function cutSize(w, h){
  let k = CUT_REF / Math.min(w, h);
  if (Math.max(w, h) * k > CUT_LONG) k = CUT_LONG / Math.max(w, h);
  const r32 = v => Math.max(32, Math.round(v / 32) * 32);
  return [r32(w * k), r32(h * k)];
}
// 모델이 준 사람 자리(0~255)를 손질하고, 쓸 만한지 봐요. 사람이 거의 없거나(none) 배경이 거의 없으면(all) 못 쓰는 것으로
function cutMask(a, w, h){
  const n = w * h, col = new Uint32Array(w), row = new Uint32Array(h);
  let solid = 0, soft = 0;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    let v = a[i];
    if (v >= 40 && v < 216) soft++;   // 사람인지 아닌지 모델이 망설인 점
    v = v <= 20 ? 0 : v >= 236 ? 255 : Math.round((v - 20) * 255 / 216);   // 아주 옅은 얼룩은 지우고, 거의 다 찬 곳은 꽉 채워요
    a[i] = v;
    if (v >= 128) { solid++; col[x]++; row[y]++; }
  }
  const cover = solid / n;
  // 못 쓰는 결과 (시험 사진 12장으로 정한 기준, docs/식전영상-오려내기/이어서-할-일.md): 사람이 사진의 4%도 안 되거나, 망설인 점이 사람 점의 45%를 넘으면(풍경 사진에서 나무·구름을 사람으로 본 경우) 사람을 못 찾은 것으로
  if (cover < .04 || soft > solid * .45) return { ok: false, why: "none", cover };
  if (cover > .97) return { ok: false, why: "all", cover };
  // 사람이 있는 네모: 점 몇 개짜리 얼룩에 끌려가지 않게, 줄마다 사람 점이 조금은 있는 데까지만
  const edge = (arr, min) => { let lo = 0, hi = arr.length - 1; while (lo < hi && arr[lo] < min) lo++; while (hi > lo && arr[hi] < min) hi--; return [lo, hi + 1]; };
  const [x0, x1] = edge(col, Math.max(2, h * .012)), [y0, y1] = edge(row, Math.max(2, w * .012));
  return { ok: true, a, cover, box: [x0 / w, y0 / h, x1 / w, y1 / h].map(v => +v.toFixed(4)) };
}
function cutRun(job, rgba, w, h){
  const id = Date.now() + "-" + Math.random();
  return new Promise((res, rej) => {
    let wk, dog = 0;
    const end = () => clearTimeout(dog);
    try { wk = cutWorker || (cutWorker = new Worker("cut-worker.js")); } catch (err) { err.phase = "load"; rej(err); return; }
    job.id = id; job.rej = e => { end(); rej(e); };
    const fail = err => { end(); if (CUT !== job) return; try { wk.terminate(); } catch (_) {} if (cutWorker === wk) cutWorker = null; rej(err); };
    const watch = () => { clearTimeout(dog); dog = setTimeout(() => { const e = new Error("너무 오래 걸려요"); e.phase = job.phase; fail(e); }, 180000); };   // 3분 동안 소식이 없으면 그만둬요
    wk.onmessage = ev => {
      const d = ev.data;
      if (CUT !== job || d.id !== id) return;
      if (d.type === "step") { job.phase = d.phase; job.a = d.a || 0; job.b = d.b || 0; watch(); cutTick(); return; }
      if (d.type === "done") { end(); res(d); return; }
      const err = new Error(d.text || "fail"); err.phase = d.phase; fail(err);
    };
    wk.onerror = ev => { const err = new Error((ev && ev.message) || "worker"); err.phase = "load"; fail(err); };
    watch();
    wk.postMessage({ type: "run", id, rgba, w, h, model: CUT_MODEL, engine: DEBUG && QS.has("cutcpu") ? "cpu" : "auto" }, [rgba.buffer]);   // ?debug&cutcpu: 그래픽 칩 없이(WASM) 돌려 보기
  });
}
// p 사진에서 사람만 오려 내요. 돌려주는 것: { ok: true } · 못 쓰면 { ok: false, why: "none"|"all"|"gone" }. 그만두면 e.cancel, 못 하면 e.phase와 함께 실패
async function cutMake(p){
  const job = CUT = { pid: p.id, phase: "prep", a: 0, b: 0 }, bytes = p.bytes, quit = () => { const c = new Error("cancel"); c.cancel = true; return c; };
  try {
    const img = await Movie.decodePhoto(p);
    if (CUT !== job) { if (img.close) img.close(); throw quit(); }
    const [w, h] = cutSize(img.width, img.height), c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, w, h);
    if (img.close) img.close();
    const rgba = x.getImageData(0, 0, w, h).data; c.width = c.height = 0;
    const d = await cutRun(job, rgba, w, h);
    if (CUT !== job) throw quit();
    const m = cutMask(d.alpha, w, h);
    if (!m.ok) return { ok: false, why: m.why, info: d.info, cover: m.cover };
    if (!PH.includes(p) || p.bytes !== bytes || p.vid) return { ok: false, why: "gone" };   // 그사이 사진을 빼거나 바꿨으면 버려요
    p.mask = { w, h, a: m.a.buffer, box: m.box }; p.cut = { on: true };
    const saved = await DB.set("cu:" + p.id, p.mask);
    savePhoto(p);
    await cutThumb(p);
    return { ok: true, info: d.info, cover: m.cover, saved };
  } finally { if (CUT === job) CUT = null; }
}
// 오려 내던 것을 그만둬요
function cutStop(){
  const j = CUT; if (!j) return;
  CUT = null;
  if (cutWorker) { try { cutWorker.terminate(); } catch (e) {} cutWorker = null; }
  if (j.rej) { const c = new Error("cancel"); c.cancel = true; j.rej(c); }
}
// 영상을 만들기 전에: 쉬고 있는 워커는 닫아서 메모리를 비워요 (다음에 오려 낼 때 다시 열려요)
function cutRest(){ if (cutWorker && !CUT) { try { cutWorker.terminate(); } catch (e) {} cutWorker = null; } }
// 오려 낸 것을 지워요 (사진을 빼거나 바꿀 때 — 사람 자리 그림은 그 사진에만 맞아요)
function cutForget(p){
  if (CUT && CUT.pid === p.id) cutStop();
  if (p.cutUrl) { URL.revokeObjectURL(p.cutUrl); p.cutUrl = null; }
  p.cut = null; p.mask = null; DB.del("cu:" + p.id);
}
// 원래 사진 ↔ 오려 낸 사진 (사람 자리 그림은 그대로 둬서 다시 켤 때 기다리지 않아요)
function cutSet(p, on){ if (!p.mask) return; p.cut = { ...(p.cut || {}), on: !!on }; savePhoto(p); }
// 목록·작은 미리 보기에 쓸 오려 낸 작은 그림 (바깥이 투명한 PNG)
async function cutThumb(p){
  if (p.cutUrl) { URL.revokeObjectURL(p.cutUrl); p.cutUrl = null; }
  if (!p.mask) return;
  try {
    const img = await Movie.decodePhoto({ bytes: p.thumbBytes }), c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    if (img.close) img.close();
    const mc = Movie.maskCanvas(p.mask);
    x.globalCompositeOperation = "destination-in"; x.imageSmoothingQuality = "high"; x.drawImage(mc, 0, 0, c.width, c.height);
    mc.width = mc.height = 0;
    const b = await new Promise(r => c.toBlob(r, "image/png"));
    c.width = c.height = 0;
    if (b) p.cutUrl = URL.createObjectURL(b);
  } catch (e) {}
}
// 목록·작은 미리 보기에 보일 그림과 그 뒤 바탕색 (오려 낸 사진이면 오려 낸 그림 + 장면의 바탕색). front = 그 장면의 앞 사진
const cutShown = p => (cutOn(p) && p.cutUrl) || p.url;
const cutBack = front => { const b = bgOf(front); return b ? b.c : "#000"; };
// AI 모델이 이 휴대폰에 저장돼 있는지 (true · false, 알 수 없으면 null)
async function cutSaved(){
  try { return (await caches.has(CUT_CACHE)) && !!(await (await caches.open(CUT_CACHE)).match(CUT_MODEL.url)); } catch (e) { return null; }
}
// 저장해 둔 AI 모델을 지워요 (오려 낸 사진은 그대로. 다음에 오려 내면 다시 받아요)
async function cutWipe(){
  cutStop();
  if (cutWorker) { try { cutWorker.terminate(); } catch (e) {} cutWorker = null; }
  try { await caches.delete(CUT_CACHE); } catch (e) {}
}
// 얼마나 됐는지: 받는 중에는 MB와 막대, 나머지는 움직이는 막대
function cutText(j){
  if (j.phase === "dl") return { text: `AI 모델 받는 중… ${(j.a / 1e6).toFixed(j.a < 9.95e6 ? 1 : 0)} / ${Math.round((j.b || CUT_MODEL.mb * 1e6) / 1e6)}MB`, pct: j.b ? Math.min(1, j.a / j.b) : 0 };
  if (j.phase === "wait") return { text: "입체로 만드는 사진이 끝나면 오려 내요…", pct: null };   // 입체로 움직이기와 같이 쓸 때 (12/15): AI는 한 번에 하나
  if (j.phase === "init") return { text: "AI 모델 준비 중…", pct: null };
  if (j.phase === "run") return { text: "인물을 오려 내는 중…", pct: null };
  return { text: "사진 준비 중…", pct: null };
}
const cutRunHtml = (stopId, hint) => { const t = cutText(CUT); return `<div class="cut-run"><p class="cut-st" role="status">${esc(t.text)}</p><div class="cut-prog${t.pct == null ? " wait" : ""}"><div${t.pct == null ? "" : ` style="width:${(t.pct * 100).toFixed(1)}%"`}></div></div>${hint ? `<p class="pt-hint">화면을 켜 둔 채로 잠깐만 기다려 주세요. ${CUT_SAFE}</p>` : ""}<button type="button" class="btn ghost" id="${stopId}">그만두기</button></div>`; };
function cutTick(){   // 진행 글·막대만 그 자리에서 고쳐요 (목록 도구든 편집 창이든)
  if (!CUT) return;
  const t = cutText(CUT);
  document.querySelectorAll(".cut-run, .cut-live").forEach(el => {   // cut-live: 접어 둔 한 줄
    const st = el.querySelector(".cut-st"), bar = el.querySelector(".cut-prog");
    if (st) st.textContent = t.text;
    if (bar) { bar.classList.toggle("wait", t.pct == null); bar.firstElementChild.style.width = t.pct == null ? "" : (t.pct * 100).toFixed(1) + "%"; }
  });
}
// 오려 내기가 시작되거나 끝났을 때 지금 떠 있는 화면을 고쳐요. made = 방금 오려 낸 사진(있으면)
function cutRefresh(made){
  if (ED && ED.cut) ED.cut(made);                // 사진 편집 창
  else if (ED) return;                           // 다른 창이 떠 있으면 닫힐 때 다시 그려져요
  else if (S.step === 2) stepPhotos();
  else if (S.step === 5 && made) preview();      // 미리 보기 중에 다 됐으면 오려 낸 사진으로 다시
}
// 오려 내기 시작 → 끝나면 결과를 알려요 (못 쓰는 결과·실패면 원래 사진 그대로)
async function cutStart(p){
  if (!CUTOUT_ON) return;   // 입체로 움직이기만 공개하는 날을 위해 (12/15 코드 검토 P1-2)
  if (CUT || !p || p.vid) return;
  CUT_MSG = null; CUT_GONE = "";
  if (DEPTH_ON && DP && DP.pid) {   // 입체로 만드는 사진이 있으면 그 한 장이 끝난 뒤 바로 (두 AI를 같이 돌리지 않아요 — 메모리, 12/15)
    const hold = CUT = { pid: p.id, phase: "wait", a: 0, b: 0 };
    cutRefresh();
    await dpPhotoDone();
    if (CUT !== hold) return;   // 기다리는 사이 그만뒀어요
    CUT = null;
  }
  if (DEPTH_ON) dpRest();   // 쉬고 있는 입체 워커는 닫아요
  let r;
  const run = cutMake(p);
  cutRefresh();
  try { r = await run; } catch (e) { r = { ok: false, why: e && e.cancel ? "cancel" : "fail", phase: e && e.phase, err: e }; }
  const sv = await cutSaved(); if (sv != null) CUT_SAVED = sv;
  if (DEBUG) console.log("cut", JSON.stringify({ ok: r.ok, why: r.why, phase: r.phase, cover: r.cover, info: r.info, err: r.err && r.err.message }));
  CUT_LAST = r;
  if (r.why !== "cancel" && r.why !== "gone") CUT_MSG = { pid: p.id, ok: r.ok, why: r.why || "", text: r.ok ? CUT_OK : CUT_WHY[r.why === "fail" ? (r.phase === "dl" ? "dl" : r.phase === "load" ? "load" : "fail") : r.why] || CUT_WHY.fail };
  cutRefresh(r.ok ? p : null);
}
let CUT_LAST = null;     // 마지막 결과 (시험·?debug용: 어떤 방식으로 몇 초 걸렸는지)
// 이 휴대폰에 저장된 AI 모델 칸 (사진 단계 화면 아래 · 완성 화면): 다 쓰면 버튼 하나로 지워요. where = "list" | "done"
function cutModelBox(where){
  if (!CUTOUT_ON || CUT) return "";
  if (CUT_SAVED) return `<div class="cut-model">
      <p class="mm-t">이 휴대폰에 저장된 AI 모델 · ${CUT_MODEL.mb}MB</p>
      <p class="pt-hint">${where === "done" ? "영상을 다 만들었으면 지워서 휴대폰 공간을 비워 주세요. 오려 낸 사진은 그대로 남아요." : "저장돼 있어서 다음 사진은 받지 않고 바로 오려 내요. 다 쓴 뒤에는 지워서 휴대폰 공간을 비워 주세요."}</p>
      <button type="button" class="cut-wipe" id="cutwipe">${IC.trash16}AI 모델 지우기</button>
      ${CUT_GONE === "fail" ? `<p class="cut-err">지우지 못했어요. 다시 눌러 주세요.</p>` : ""}
    </div>`;
  if (CUT_GONE === "ok") return `<div class="cut-model"><p class="cut-gone" role="status">✓ 휴대폰에서 AI 모델을 지웠어요. 오려 낸 사진은 그대로 남아 있어요. 다시 오려 내면 ${CUT_MODEL.mb}MB를 새로 받아요.</p></div>`;
  return "";
}
function cutModelBind(redraw){
  const b = app.querySelector("#cutwipe"); if (!b) return;
  b.onclick = async () => {
    b.disabled = true; b.textContent = "지우는 중…";
    await cutWipe();
    const v = await cutSaved();
    CUT_SAVED = v === true; CUT_GONE = v === true ? "fail" : "ok";
    redraw();
  };
}
// 사진 목록에서 고른 사진의 '인물만 오려 내기' 칸. 접혀 있을 땐 한 줄(누르면 펴져요), 펴면 오려 내기 → 원래 사진과 견주기 · 바탕색 · AI 모델 지우기
//   i = 고른 사진 번호, front = 그 장면의 앞 사진(바탕색은 장면마다 하나)
function cutCard(i, front){
  const p = PH[i], pr = sceneOf(i).length === 2, on = cutOn(p), mine = !!(CUT && CUT.pid === p.id), busy = !!CUT && !mine;
  if (TAB !== "cut") return `<button type="button" class="cutrow${on ? " on" : ""}${mine ? " cut-live" : ""}" id="cutopen" aria-expanded="false">${IC.person}<span><b>${on ? "인물만 오려 낸 사진이에요" : "인물만 오려 내기"}</b><small class="cut-st">${mine ? esc(cutText(CUT).text) : on ? "원래 사진과 견주기 · 바탕색" : p.mask ? "오려 둔 사진이 있어요. 눌러서 다시 쓰기" : "배경을 지우고 사람만 남겨요"}</small></span>${on || p.mask ? "" : NEWTAG}<i aria-hidden="true">›</i></button>`;
  const pal = tpl().duoBg || [], bgi = Math.min(Math.max(0, pal.length - 1), Math.max(0, (front.duo && front.duo.bg) | 0));
  const msg = CUT_MSG && CUT_MSG.pid === p.id ? `<p class="${CUT_MSG.ok ? "cut-ok" : "cut-err"}" role="status">${CUT_MSG.ok ? "✓ " : ""}${esc(CUT_MSG.text)}</p>` : "";
  const lost = !!msg && (CUT_MSG.why === "none" || CUT_MSG.why === "all");   // 이 사진에서는 오려 낼 수 없었음
  const body = mine ? cutRunHtml("cutstop", true)
    : p.mask ? `${msg}
      <div class="cut-ba" role="group" aria-label="영상에 넣을 사진 고르기">
        <button type="button" data-v="0" class="${on ? "" : "on"}" aria-pressed="${!on}"><span class="im"><img src="${p.url}" alt=""></span><b>원래 사진</b></button>
        <button type="button" data-v="1" class="${on ? "on" : ""}" aria-pressed="${on}"><span class="im" style="background:${cutBack(front)}"><img src="${p.cutUrl || p.url}" alt=""></span><b>오려 낸 사진</b></button>
      </div>
      ${msg ? "" : `<p class="pt-hint">${on ? "영상에는 <b>오려 낸 사진</b>이 들어가요. 마음에 안 들면 '원래 사진'을 눌러 주세요." : "영상에는 <b>원래 사진</b>이 들어가요. '오려 낸 사진'을 누르면 기다리지 않고 바로 바뀌어요."}</p>`}
      ${on && pal.length ? `<p class="pt-label"><b>사람 뒤 바탕색</b><span id="cutbgn">${esc(pal[bgi].name)}</span></p>
      <div class="sws" id="cutbg">${pal.map((c, k) => `<button type="button" data-k="${k}" class="${k === bgi ? "on" : ""}" style="--c:${c.c}" aria-label="바탕색 ${esc(c.name)}"></button>`).join("")}</div>
      <button type="button" class="btn ghost cut-see" id="cutsee">${PLAY}<span>영상에서 보일 모습 보기</span></button>` : ""}`
    : lost ? `${msg}
      <p class="pt-hint">사람이 크고 또렷하게 나온 사진에서 잘 돼요.</p>
      <button type="button" class="btn ghost" id="cutgo"${busy ? " disabled" : ""}>다시 해 보기</button>`   // 사람을 못 찾은 사진: 같은 결과가 나올 큰 버튼을 다시 내밀지 않아요
    : `<p class="cut-d">사진에서 사람만 남기고 배경을 지워요. 영상에서는 사람 뒤에 깔끔한 바탕색이 깔려요.</p>
      ${msg}
      <button type="button" class="btn main" id="cutgo"${busy ? " disabled" : ""}>${pr ? `${i + 1}번 사진에서 ` : "이 사진에서 "}인물만 오려 내기</button>
      <p class="cut-n">${LOCK}<span>${busy ? "다른 사진을 오려 내는 중이에요. 끝나면 누를 수 있어요." : `${CUT_SAFE} ${cutFirst()}`}</span></p>`;
  return `<div class="cutbox">
    <div class="cut-h">${IC.person}<b>인물만 오려 내기</b>${pr ? `<span class="cut-who">${i + 1}번 사진</span>` : ""}${p.mask ? "" : NEWTAG}<button type="button" class="text-btn" id="cutclose" aria-expanded="true">접기</button></div>
    ${body}
  </div>`;
}
function cutCardBind(i, front){
  const p = PH[i], q = s => app.querySelector(s);
  if (q("#cutopen")) q("#cutopen").onclick = () => { TAB = "cut"; if (!p.mask && !CUT && CUT_SAVED) cutStart(p); else stepPhotos(); };   // 모델이 이미 있으면 누르자마자 오려 내요 (처음엔 26MB 안내를 먼저 보여 줘요)
  if (q("#cutclose")) q("#cutclose").onclick = () => { TAB = ""; stepPhotos(); };
  if (q("#cutgo")) q("#cutgo").onclick = () => cutStart(p);
  if (q("#cutstop")) q("#cutstop").onclick = () => cutStop();
  app.querySelectorAll(".cut-ba button").forEach(b => b.onclick = () => { cutSet(p, b.dataset.v === "1"); CUT_MSG = null; stepPhotos(); });
  app.querySelectorAll("#cutbg button").forEach(b => b.onclick = () => { setDuo(front, { bg: +b.dataset.k }); CUT_MSG = null; stepPhotos(); });
  if (q("#cutsee")) q("#cutsee").onclick = () => editPhoto(i);   // 사진 편집 창: 위 화면이 영상에서 보일 모습 그대로예요
}

// ===== 입체로 움직이기 (2026-12-15) =====
// 사람은 앞으로, 배경은 뒤로: AI가 사진마다 '가깝고 먼 정도(깊이 지도)'를 재고, 영상에서는 그 값에 따라 점마다 조금씩 다르게 움직여요 — 그리기는 parallax.js · engine.js photo()
//   AI 모델(Depth Anything V2 Small, Apache-2.0)을 처음 한 번 받아 이 휴대폰에 저장해 두고(Cache Storage), 워커(depth-worker.js)에서 돌려요. 사진은 휴대폰 밖으로 나가지 않아요.
//   새로 저장하는 것(옛 코드·간편 버전은 모두 무시): S.dp(사진 움직임 = 입체로, 한 번도 안 골랐으면 없음) · S.dpFold(칸을 한 줄로 접었는지) — 만드는 중이었는지는 S가 아니라 localStorage scene-depth-job에 (12/15 재검토 P2-5)
//     pm: 기록의 dp("on" | "off" — 사진 하나에서 따로 고른 것, 없으면 S.dp를 따라요) · 깊이 지도 dp:<id> { v:1, w, h, a(0~255, 클수록 가까움), mk(모델@크기), n(원래 사진 바이트 수 — 사진이 바뀌었는지 확인) }
//   이 사진이 영상에서 어떻게 보이나 (위에서부터 먼저 맞는 것): 영상 → 그대로 · 인물만 켬 → 인물만 · dp "off" → 그대로 · (dp "on" 또는 S.dp) + 깊이 지도 있음 → 입체 · 나머지 → 그대로
//   DEPTH_ON이 아니면 깊이 지도를 불러오지 않고 parallax.js도 안 불러와서 화면도 영상도 전과 똑같아요
//   설계·문구(D-01~D-65): docs/식전영상-입체/UX-설계.md · 기술: 기술-검토.md · 기기 위험: 기기-호환-조사.md · 문구 목록: 사이트-문구.txt
// 모델 파일: Hugging Face onnx-community/depth-anything-v2-small (Apache-2.0)의 그 판(commit)에 고정. Base·Large는 비상업 라이선스라 쓰면 안 돼요
const DP_REV = "4472b7362082ad9968fee890ca0f1e5aca36b93d";
const DP_HF = `https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/${DP_REV}/onnx/`;
const DP_MODEL = {   // 고르기 (기술-검토.md 부록 B): WebGPU + shader-f16 → gpu, 나머지 → cpu
  gpu: { url: DP_HF + "model_q4f16.onnx", mb: 19, dl: 23, bytes: 19126267, sha: "eca72971aea64216d767c70c534160de53b5435b588d362bac6dbd5a73f9bf1e", long: 518, mk: "q4f16" },     // 사진 긴 변 518로 재요. bytes·sha = 파일 크기·SHA-256 그대로(Hugging Face LFS oid, 깨진 파일 거르기 — 12/15 재검토 P2-4)
  cpu: { url: DP_HF + "model_quantized.onnx", mb: 27, dl: 29, bytes: 27258801, sha: "fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d", long: 392, mk: "uint8" }  // WASM은 392 (518의 절반 시간, 손질 뒤 차이 작음)
};   // mb = 저장되는 모델 크기 · dl = 처음 받는 크기(모델 + 계산 도구 onnxruntime, 12/15 크롬 실측 23.4MB · 29.1MB) — 받을지 정하는 글에는 dl
const DP_CACHE = "scene-depth-models-v1";   // 저장해 두는 곳 이름 (depth-worker.js와 같아야 해요)
const DP_EP_KEY = "scene-depth-ep";         // 이 기기의 길을 기억: "wasm" = 페이지가 한 번 다시 열렸거나 도중에 잇달아 두 번 멈춤 · "none" = WASM에서도 다시 열림(이 기기에서는 못 씀)
const DP_EP_AT_KEY = "scene-depth-ep-at";   // 위 값을 정한 때(ms). 7일이 지나면 풀어요 · 'AI 모델 지우기'로도 풀려요 (12/15 QA — 전에는 영영 남았어요)
const DP_FORCE_DAYS = 7;
const DP_NOGPU_KEY = "scene-depth-nogpu";   // WebGPU로 재다가 안 돼서 WASM으로 넘어간 기기: 그때의 navigator.userAgent. 같은 브라우저(판)면 기한 없이 WASM · 브라우저가 바뀌면(업데이트) 다시 알아봐요 · 'AI 모델 지우기'로도 풀려요
                                            //   (12/15 재검토 P2-1: 전에는 위 7일 값에 넣어서, WebGPU가 안 되는 기기가 7일마다 19MB를 받고 실패한 뒤 27MB를 다시 받았어요)
const DP_WIPED_KEY = "scene-depth-wiped";   // "1" = 'AI 모델 지우기'로 지운 뒤 아직 다시 받지 않음 → '처음 한 번만 … 받아요' 대신 '… 다시 받아요' (12/15 2차 UX 결정 3)
const DP_RUN_KEY = "scene-depth-run";       // 입체로 만드는 중 표시 { ep, pid, t, hid } — AI를 여는(init)·재는(run) 동안만 쓰고 끝나면 지워요. 페이지가 열릴 때 남아 있고 아래 잠금이 풀려 있으면 탭이 죽은 것 (기기-호환-조사.md 7절 8)
const DP_LOCK = "scene-depth-run";          // Web Locks 이름: 재는 동안 이 탭이 잡고 있어요 → 다른 탭(창)이 열릴 때 '살아 있는 탭'으로 봐요 (12/15 QA)
const DP_JOB_KEY = "scene-depth-job";       // 입체로 만드는 줄이 도는 중 { t, tab } — 줄이 시작할 때 쓰고 끝나면 지워요. 같은 이름의 Web Lock도 줄이 도는 내내(받는 중·장 사이 포함) 잡아요
                                            //   페이지가 열릴 때 이 표시가 있는데 그 잠금을 아무도 안 잡고 있으면 '도중에 멈췄어요' (12/15 재검토 P2-5: 전에는 S.dpRun이라 다른 탭의 저장이 덮어쓰거나 지웠어요)
let DP_TAB = "";                            // 이 탭 (다른 탭의 줄 표시를 지우지 않게, 처음 줄을 시작할 때 정해요)
const DP_IOS_GPU = true;   // 아이폰도 WebGPU가 되면 빠른 길로 (결정 5). 실기기에서 페이지가 다시 열리면 false로 바꿔 아이폰은 처음부터 가벼운 WASM 길로 (기기-호환-조사.md 위험 1)
const DP_SAFE = "사진은 휴대폰 밖으로 나가지 않아요.";
const DP_PV_AMP = 1;       // 칸 미리 보기의 움직임 양 (영상과 같은 1배)
let DP_EP = "";            // 이 기기에서 AI를 돌릴 길: "webgpu" | "wasm" | "none"(못 씀)
let DP_READY = null;       // 길·저장된 모델을 알아보는 중 (시작 화면을 오래 막지 않게 따로 돌아요)
let DP_WHY = "";           // none인 까닭: "browser"(WebAssembly·WebGL 없음) | "crash"(만들다 페이지가 두 번 다시 열림)
let DP_SAVED = null;       // 저장된 모델 { gpu, cpu } (모르면 null)
let DP_GONE = "";          // AI 모델 칸: 방금 지웠으면 "ok", 못 지웠으면 "fail"
let DP_WIPED = false;      // 'AI 모델 지우기' 뒤 아직 다시 받지 않음 (DP_WIPED_KEY)
let dpWorker = null, dpWorkerKind = "", DP_SEQ = 0;
let DP = null;             // 지금 도는 줄 { kind, pid(지금 사진), phase, a, b, done, secs, skip, failed, stop, hid, back, wake, inflight, rej }
let DP_END = null;         // 마지막 줄이 끝난 모습 { why: "done"|"cancel"|"dog"|"make"|"left"|"dl"|"init"|"crash"|"crash2"|"lost"|"space", done, failed }
const DP_STOPS = ["dl", "init", "cancel", "dog", "make", "left", "crash", "lost", "space"];   // 남은 사진이 있으면 '멈췄어요' 칸을 보이는 끝 (lost = 그래픽 칩을 잃음·한 장이 안 끝남 잇달아 두 번, space = 저장 공간 부족 — 12/15)
let DP_FAILS = {};         // 사진 id → 못 만든 횟수 (이 화면을 연 동안). 두 번이면 그 사진은 그대로 둬요
let DP_OPEN = false;       // 접힌 칸을 눌러 펼쳤는지
let DP_BAND = "";          // 다른 단계 위쪽 띠: "done" = 다 됨을 한 번만
let DP_THEN_MAKE = false;  // 5단계 '다 되면 만들기'
let DP_THEN_OFF = false;   // 5단계를 떠나서 '다 되면 만들기'를 취소했음 → 다음 화면 위쪽에 한 줄 (한 번만)
const dpThenOffHtml = () => { if (!DP_THEN_OFF) return ""; DP_THEN_OFF = false; return `<p class="dp-note off" role="status">'다 되면 만들기'는 취소했어요. 5단계에서 다시 고를 수 있어요.</p>`; };
let DP_WAKE = null;        // '다 되면 만들기'로 넘겨줄 화면 꺼짐 방지
let DP_LOOK = null;        // 사진 하나에서 '인물만'을 눌렀는데 아직 오려 낸 것이 없을 때 { pid }
let DP_ASK = "";           // 5단계 물음: "s5" 처음 켤 때(D-63) · "make" 만드는 중에 만들기(D-64) · "wait" 다 되면 만들기를 고름
let DP_LAST = null;        // 마지막 결과 (시험·?debug용)
let DP_EX = null;          // 예시 사진 { img, w, h, depth }
let DP_LOSTS = 0;          // 그래픽 칩을 잃거나(device lost) 한 장이 끝나지 않은 일이 잇달아 난 횟수 — 처음엔 저절로 한 번 더, 두 번째면 멈춰요 (12/15 QA). 한 장이 되거나 새 줄(이어서 만들기 등)이면 0 (12/15 재검토 P1)
let DP_IDLE = 0;           // 줄이 끝난 뒤 쉬는 워커를 닫을 시계
let DP_SIMS = new Set();   // 시험용(?debug) 한 번만 쓰는 흉내(lostonce 등)를 이미 썼는지
const DPPV = new Map();    // 칸 미리 보기용 내 사진 (긴 변 720, 최근 4장) pid → { img, w, h, depth }
const dpModel = () => (DP_EP === "webgpu" ? DP_MODEL.gpu : DP_MODEL.cpu);
const dpHave = () => !!(DP_SAVED && DP_SAVED[DP_EP === "webgpu" ? "gpu" : "cpu"]);   // 지금 길의 모델이 저장돼 있는지
// 이 사진을 입체로 보여 주고 싶은지 · 지금 입체로 보이는지 · 깊이 지도를 만들어야 하는지
const dpWant = p => DEPTH_ON && !!p && !p.vid && !cutOn(p) && p.dp !== "off" && (p.dp === "on" || S.dp === true);
const dpEff = p => dpWant(p) && !!p.dmap;
const dpNeed = p => dpWant(p) && !p.dmap && (DP_FAILS[p.id] || 0) < 2;
// engine.js가 그릴 때 보는 값(it.dpOn)을 그 사진에 붙여요: 늘 지금 상태로 계산해서, 켜고 끄면 다시 풀지 않아도 바로 바뀌어요
function dpBind(p){ if (p && !Object.getOwnPropertyDescriptor(p, "dpOn")) Object.defineProperty(p, "dpOn", { get(){ return dpEff(this); }, enumerable: false, configurable: true }); return p; }
// 세기: 사진(영상 뺌) · 인물만 · 따로 '그대로' · 영상 · 다 됨(깊이 지도 있음) · 지금 입체로 보임 — all = 입체로 만들 수 있는 사진
//   need = 지금 입체로 보여 주고 싶은데 지도가 없는 사진 (= PH.filter(dpNeed), '이어서 만들기'가 할 수) · todo = 사진 움직임을 '입체로'로 켜면 만들 사진 (S.dp와 상관없이)
//   (12/15 코드 검토 P1-1: 전에는 need가 S.dp를 안 봐서, '그대로'인데도 '멈췄어요 · n장 남음'이 보이고 '이어서 만들기'가 몰래 '입체로'로 켰어요)
function dpCounts(){
  const c = { photos: 0, cut: 0, off: 0, vid: 0, done: 0, need: 0, todo: 0, on: 0 };
  for (const p of PH) {
    if (p.vid) { c.vid++; continue; }
    c.photos++;
    if (cutOn(p)) { c.cut++; continue; }
    if (p.dp === "off") { c.off++; continue; }
    if (p.dmap) c.done++;
    else if ((DP_FAILS[p.id] || 0) < 2) { c.todo++; if (dpWant(p)) c.need++; }
    if (dpEff(p)) c.on++;
  }
  c.all = c.photos - c.cut - c.off;
  return c;
}
// "인물만 오려 낸 1장 · 따로 고른 1장 · 영상 1개는 그대로 둬요." (없으면 "")
function dpSkipTxt(c, now){
  const a = [];
  if (c.cut) a.push(`인물만 오려 낸 ${c.cut}장`);
  if (c.off) a.push(`따로 고른 ${c.off}장`);
  if (c.vid) a.push(`영상 ${c.vid}개`);
  if (!a.length) return "";
  return a.join(" · ") + (/개$/.test(a[a.length - 1]) ? "는" : "은") + (now ? " 그대로예요." : " 그대로 둬요.");
}
// 시간 어림 (기술-검토.md: WebGPU 맥 0.2~0.7초·폰 1~3초(추정), WASM 맥 1.1~2.9초·폰 3~10초(추정), 처음 준비 2~6초)
const dpPer0 = () => (DP_EP === "webgpu" ? (Movie.MOBILE ? 2 : .6) : (Movie.MOBILE ? 6 : 1.5));
const dpPer = r => { const s = r && r.secs.slice(-5); return s && s.length >= 2 ? s.reduce((a, b) => a + b, 0) / s.length : dpPer0(); };   // 두 장이 끝나면 실제 속도로
const dpBoot = () => (Movie.MOBILE ? 8 : 4);
const dpSlow = () => DP_EP === "wasm" && Movie.MOBILE;
const dpTime = s => (s < 50 ? `${Math.max(10, Math.round(s / 10) * 10)}초` : `${Math.max(1, Math.round(s / 60))}분`);
const dpMB = b => (b / 1e6).toFixed(b < 9.95e6 ? 1 : 0);
const dpModelObj = () => (DP_READY ? "AI 모델을" : `AI 모델 약 ${dpModel().dl}MB를`);   // 받을 크기: 길을 알아보는 동안은 숫자 없이 (12/15 QA — 27MB라고 했다가 19MB로 바뀌어 보였어요)
const dpAfter = () => (dpHave() ? "" : "AI 모델을 받은 뒤 ");   // 걸리는 시간 어림에는 받는 시간이 없어요 → 받을 게 있으면 그렇다고 (12/16 기기 시험 P2-2: '약 20초'라고 했는데 Slow 4G에서 178초)
const dpFirst = () => (dpHave() ? "" : DP_WIPED ? `${dpModelObj()} 다시 받아요(와이파이 추천). ` : `처음 한 번만 ${dpModelObj()} 받아요(와이파이 추천). `);   // D-07 앞 문장 · 'AI 모델 지우기' 뒤에는 '다시 받아요' (12/15 2차 UX 결정 3)
const dpBadge = () => `<span class="dp">${IC.cube}입체</span>`;

// ----- 시작할 때 한 번 (DEPTH_ON일 때만): parallax.js · 기기 길 · 저장된 모델 · 지난번에 탭이 죽었는지 · 주인 없는 깊이 지도 -----
async function dpInit(){
  document.body.classList.add("dp-on");   // 새 모양(app.css의 .dp-on …)은 이 표시가 있을 때만
  await new Promise(res => { const s = document.createElement("script"); s.src = "parallax.js"; s.onload = s.onerror = () => res(); document.head.appendChild(s); setTimeout(res, 8000); });
  if (typeof Parallax !== "undefined" && DEBUG && QS.has("nogl")) Parallax.off = true;   // 시험용: WebGL이 없는 브라우저 흉내
  let m = null, job = null;
  try { job = localStorage.getItem(DP_JOB_KEY); DP_WIPED = localStorage.getItem(DP_WIPED_KEY) === "1"; m = JSON.parse(localStorage.getItem(DP_RUN_KEY) || "null"); } catch (e) {}
  // 다른 탭(창)이 지금 입체로 만드는 중이면 그 탭의 표시예요: 죽은 것으로 보지도, 지우지도 않아요 (12/15 QA: 탭을 하나 더 열면 '페이지가 다시 열림'으로 봤어요)
  //   그 탭은 재는 동안 Web Lock(DP_LOCK)을, 줄이 도는 내내 DP_JOB_KEY 잠금을 잡고 있어요. 탭이 죽으면 잠금은 저절로 풀려요. Web Locks가 없는 브라우저는 전처럼
  let live = false, jobLive = false;
  if ((m || job) && navigator.locks && navigator.locks.query) { try { const q = await navigator.locks.query(), held = (q.held || []).map(l => l.name); live = held.includes(DP_LOCK); jobLive = held.includes(DP_JOB_KEY); } catch (e) {} }
  if (m && !live) {
    try { localStorage.removeItem(DP_RUN_KEY); } catch (e) {}
    if (Date.now() - (m.t || 0) < 6 * 3600e3) {
      if (m.hid) DP_END = { why: "left" };   // 화면이 꺼진(다른 앱에 간) 사이에 닫힘 → 탭이 죽은 것으로 보지 않아요
      else {   // 사진을 재는 도중에 페이지가 다시 열림 = 탭이 죽었어요 → 이 기기는 가벼운 길로, 거기서도 죽었으면 못 씀 (저절로 이어 가지 않아요, 7일 뒤 풀려요)
        dpForce(m.ep === "wasm" ? "none" : "wasm");
        DP_END = { why: m.ep === "wasm" ? "crash2" : "crash" };
        DP_OPEN = true;   // 접어 둔 칸이어도 이번 한 번은 펼쳐서 왜 멈췄는지·다음엔 어떻게 하는지 보여요 ('접기'로 다시 접혀요)
      }
    }
  }
  if (!jobLive) {   // 줄이 돌던 탭이 닫혔어요(새로고침 포함) → '도중에 멈췄어요'. 다른 탭이 지금 돌리는 줄이면 그대로 둬요 (12/15 재검토 P2-5)
    if (!DP_END && (job || S.dpRun)) DP_END = { why: "left" };
    if (job) try { localStorage.removeItem(DP_JOB_KEY); } catch (e) {}
  }
  if (S.dpRun) { delete S.dpRun; save(); }   // 예전 표시(12/15 오전까지는 S에 두었어요)는 지워요
  // 이 기기의 길(WebGPU 확인은 느린 기기에서 2초 넘게 걸리기도 해요)과 저장된 모델: 0.3초까지만 기다리고, 늦으면 알게 된 뒤 화면을 고쳐 그려요
  let late = false;
  DP_READY = Promise.all([dpProbe(), dpSavedCheck()]).then(([ep, sv]) => {
    DP_EP = ep; DP_SAVED = sv; DP_READY = null;
    if (late) { if (S.step === 2 && !ADDING && !MOVING) stepPhotos(); else if (S.step === 5) dpS5Draw(); }
  });
  await Promise.race([DP_READY, new Promise(r => setTimeout(r, 300))]);
  late = true;
  PH.forEach(p => { if (p.dmap) dpBind(p); });
  // 간편 버전·옛 코드에서 뺀 사진의 깊이 지도를 지워요. 사진 순서(order)를 못 읽었으면(저장소 오류) 건너뛰어요 — 모든 지도를 주인 없는 것으로 볼 수 있어요 (12/15 코드 검토 P2-6)
  if (ORDER_OK) try { const ids = new Set(PH.map(p => p.id)); for (const k of await DB.keys()) if (typeof k === "string" && k.startsWith("dp:") && !ids.has(k.slice(3))) DB.del(k); } catch (e) {}
  document.addEventListener("visibilitychange", dpVis);
  window.addEventListener("resize", () => { if (S.step === 2) dpFitTools(); });   // 화면을 돌리거나 주소창이 접힐 때 사진 도구 칸 높이 다시 (P1-1)
  window.addEventListener("pagehide", () => { if (DP && DP.pid) dpUnmark(); });   // 새로고침·다른 주소로 이동은 탭이 죽은 게 아니에요
  app.addEventListener("click", e => {   // 다른 단계 띠(A10): 2단계 그 칸 · 5단계 미리 보기
    const t = e.target.closest && e.target.closest("[data-dpgo]"); if (!t) return;
    const k = +t.dataset.dpgo;
    if (k === 2) DP_OPEN = true;
    if (k === 5) { DP_BAND = ""; dpSeeAt(null); if (S.step === 5) { preview(); return; } }
    if (k === S.step) { if (k === 2) stepPhotos(); return; }
    jump(k);
  });
  if (DEBUG) console.log("depth", JSON.stringify({ init: DP_EP, why: DP_WHY, saved: DP_SAVED, end: DP_END && DP_END.why, gl: typeof Parallax !== "undefined" ? Parallax.stats() : null }));
}
// 이 기기에서 AI를 어느 길로 돌릴지 (기기-호환-조사.md 7절)
// 기억해 둔 길 ("wasm" | "none" — 페이지가 다시 열림 · 도중에 잇달아 두 번 멈춤): 정한 지 7일이 지났으면 풀어요. 시각이 없는 예전 값은 지금부터 7일 (12/15 코드 검토 P2-3)
function dpForce(v){ try { localStorage.setItem(DP_EP_KEY, v); localStorage.setItem(DP_EP_AT_KEY, String(Date.now())); } catch (e) {} }
function dpUnforce(){ try { localStorage.removeItem(DP_EP_KEY); localStorage.removeItem(DP_EP_AT_KEY); } catch (e) {} }
function dpForced(){
  let v = "", at = 0;
  try { v = localStorage.getItem(DP_EP_KEY) || ""; at = +localStorage.getItem(DP_EP_AT_KEY) || 0; } catch (e) { return ""; }
  if (!v) return "";
  if (!at) { dpForce(v); return v; }
  if (Date.now() - at > DP_FORCE_DAYS * 864e5) { dpUnforce(); return ""; }
  return v;
}
// WebGPU가 안 된 기기(fellBack): 같은 브라우저(userAgent)면 기한 없이 WASM · 브라우저가 바뀌었으면 지우고 다시 알아봐요 (12/15 재검토 P2-1)
function dpNoGpu(){
  let ua = null; try { ua = localStorage.getItem(DP_NOGPU_KEY); } catch (e) { return false; }
  if (ua == null) return false;
  if (ua === navigator.userAgent) return true;
  try { localStorage.removeItem(DP_NOGPU_KEY); } catch (e) {}
  return false;
}
async function dpProbe(){
  const forced = dpForced();
  if (forced === "none") { DP_WHY = "crash"; return "none"; }
  if (typeof WebAssembly !== "object" || typeof Worker === "undefined" || typeof Parallax === "undefined" || Parallax.off || !Parallax.supported()) { DP_WHY = "browser"; return "none"; }   // WebGL이 없으면 만들어도 못 움직여요
  if (forced === "wasm" || dpNoGpu() || (DEBUG && QS.has("dpcpu")) || (Movie.IOS && !DP_IOS_GPU)) return "wasm";
  try {
    if (navigator.gpu) {
      const ad = await Promise.race([navigator.gpu.requestAdapter(), new Promise(r => setTimeout(() => r(null), 2500))]);
      if (ad && ad.features && ad.features.has("shader-f16")) {
        let vendor = ""; try { vendor = (ad.info && ad.info.vendor) || ""; } catch (e) {}
        if (!/img-tec|imagination/i.test(vendor)) return "webgpu";   // PowerVR 칩은 q4f16이 아주 느린 일이 알려져 있어요 (onnxruntime #33970)
      }
    }
  } catch (e) {}
  return "wasm";
}
async function dpSavedCheck(){
  try {
    if (!(await caches.has(DP_CACHE))) return { gpu: false, cpu: false };
    const c = await caches.open(DP_CACHE);
    const v = { gpu: !!(await c.match(DP_MODEL.gpu.url)), cpu: !!(await c.match(DP_MODEL.cpu.url)) };
    if (DP_WIPED && (v.gpu || v.cpu)) { DP_WIPED = false; try { localStorage.removeItem(DP_WIPED_KEY); } catch (e) {} }   // 지운 뒤 다시 받았어요 (결정 3)
    return v;
  } catch (e) { return null; }
}
// 사진 기록을 불러올 때 깊이 지도도 (restore). 사진이 바뀌었으면(간편 버전에서 바꾼 경우) 버려요
async function dpLoad(item){
  const k = await DB.get("dp:" + item.id);
  if (!k || !k.w || !k.h || !k.a) return;
  if (k.n && item.bytes && k.n !== item.bytes.byteLength) { DB.del("dp:" + item.id); return; }
  const a = await bytesOf(k.a);
  if (a && a.byteLength === k.w * k.h) { item.dmap = { w: k.w, h: k.h, a: new Uint8Array(a), mk: k.mk || "" }; dpBind(item); }
}
// 사진을 빼거나 바꿀 때: 깊이 지도는 그 사진에만 맞아요 (사진 하나에서 고른 것(pm.dp)은 그대로)
function dpForget(p){
  if (!p) return;
  const v = DPPV.get(p.id); if (v && typeof Parallax !== "undefined") Parallax.free(v);
  DPPV.delete(p.id);
  p.dmap = null; delete DP_FAILS[p.id];
  DB.del("dp:" + p.id);
}
function dpMark(pid, hid){ try { localStorage.setItem(DP_RUN_KEY, JSON.stringify({ ep: DP_EP, pid, t: Date.now(), hid: !!hid })); } catch (e) {} }
function dpUnmark(){ try { localStorage.removeItem(DP_RUN_KEY); } catch (e) {} }
// Web Lock (shared)을 잡고 놓아요: 다른 탭이 열릴 때 navigator.locks.query()로 '살아 있는 탭'인지 알아요. 탭이 죽으면 브라우저가 풀어요
function dpHold(name){
  if (!(navigator.locks && navigator.locks.request)) return null;
  const lk = { rel: null, off: false };
  navigator.locks.request(name, { mode: "shared" }, () => (lk.off ? null : new Promise(res => { lk.rel = res; }))).catch(() => {});
  return lk;
}
function dpFree(lk){ if (!lk) return; lk.off = true; if (lk.rel) lk.rel(); }
let DP_LK = null;   // 재는 동안 잡는 잠금 (DP_LOCK)
function dpLockOn(){ if (!DP_LK) DP_LK = dpHold(DP_LOCK); }
function dpLockOff(){ const lk = DP_LK; DP_LK = null; dpFree(lk); }
// 줄이 도는 내내: 표시(DP_JOB_KEY) + 같은 이름의 잠금 (12/15 재검토 P2-5). 끝낼 때는 이 탭이 쓴 표시만 지워요
function dpJobOn(r){
  if (!DP_TAB) DP_TAB = Math.random().toString(36).slice(2, 8);
  try { localStorage.setItem(DP_JOB_KEY, JSON.stringify({ t: Date.now(), tab: DP_TAB })); } catch (e) {}
  r.jlk = dpHold(DP_JOB_KEY);
}
function dpJobOff(r){
  dpFree(r.jlk); r.jlk = null;
  try { const j = JSON.parse(localStorage.getItem(DP_JOB_KEY) || "null"); if (!j || j.tab === DP_TAB) localStorage.removeItem(DP_JOB_KEY); } catch (e) {}
}
// 표시는 AI를 여는(init)·재는(run) 동안만 (받는 중·사진을 푸는 중·쉬는 중은 아니에요, 12/15 QA)
function dpMarkOn(r){ if (r.marked || !r.pid) return; r.marked = true; dpMark(r.pid, r.hid); dpLockOn(); }
function dpMarkOff(r){ if (r) r.marked = false; dpUnmark(); dpLockOff(); }
function dpVis(){
  const r = DP; if (!r) return;
  if (document.visibilityState === "hidden") { r.hid = true; if (r.marked) dpMark(r.pid, true); }   // 화면이 꺼진 사이에 탭이 닫히면 죽은 것으로 보지 않아요
  else { if (r.hid) { r.hid = false; r.back = Date.now(); if (r.marked) dpMark(r.pid); } dpWakeOn(r); dpTick(); setTimeout(dpTick, 8200); }
}
function dpWakeOn(r){
  if (!navigator.wakeLock || !r || (r.wake && !r.wake.released)) return;
  navigator.wakeLock.request("screen").then(w => { if (DP === r) r.wake = w; else if (DP_WAKE !== w) w.release().catch(() => {}); }, () => {});
}
const dpWakeTake = () => { const w = DP_WAKE; DP_WAKE = null; return w; };   // makeIt이 가져가요 ('다 되면 만들기')

// ----- 워커 -----
function dpWorkerGet(){
  const kind = DP_EP === "webgpu" ? "gpu" : "cpu";
  if (dpWorker && dpWorkerKind !== kind) { try { dpWorker.terminate(); } catch (e) {} dpWorker = null; }
  if (!dpWorker) { dpWorker = new Worker(kind === "cpu" ? "depth-worker.js?cpu" : "depth-worker.js"); dpWorkerKind = kind; }
  return dpWorker;
}
// 영상을 만들기 전에 · 오려 내기를 시작하기 전에: 쉬고 있는 워커는 닫아서 메모리를 비워요 (force: 지금 길이 바뀌었을 때)
function dpRest(force){ if (dpWorker && (force || !(DP && DP.pid))) { try { dpWorker.terminate(); } catch (e) {} dpWorker = null; } }
// 시험용(?debug): dpsim=run@3 → 3번 사진은 재기 실패 · hang@1 → 1번은 답 없음 · gpufail · initfail · lost(그래픽 칩을 잃음) · stall(재기가 끝나지 않음)
//   · dlstall(받기가 멈춤) · cachebad(저장해 둔 모델로 열기 실패 한 번) · slowrun(재기가 12초, 첫 사진 셰이더 흉내) (@가 없으면 모든 사진). 이름 끝에 once(lostonce · stallonce)를 붙이면 이 페이지에서 한 번만
//   멈춤 감시 시간: dpstall(둘째 장부터) · dpstall1(워커의 첫 사진) · dpdlwait · dpdog · dpidle (초)
function dpSim(p){
  if (!DEBUG || !QS.get("dpsim")) return "";
  const n = PH.indexOf(p) + 1;
  for (const part of QS.get("dpsim").split(",")) {
    const [w, at] = part.split("@"); if (at && +at !== n) continue;
    if (!/once$/.test(w)) return w;
    if (DP_SIMS.has(w)) continue;
    DP_SIMS.add(w); return w.replace(/once$/, "");
  }
  return "";
}
// 멈춤 감시 시간 (?debug&키=초로 짧게): 화면이 켜져 있는 시간만 세요
const dpSecs = (k, d) => (DEBUG && +QS.get(k) > 0 ? +QS.get(k) : d);
function dpRun(r, rgba, w, h, M, p){
  const id = "d" + (++DP_SEQ);
  return new Promise((res, rej) => {
    let wk, vis = 0, tick = 0;
    const end = () => clearInterval(tick);
    try { wk = dpWorkerGet(); } catch (err) { err.phase = "load"; rej(err); return; }
    const kill = () => { try { wk.terminate(); } catch (_) {} if (dpWorker === wk) dpWorker = null; };
    const fail = (e, o) => { end(); kill(); rej(Object.assign(e, o)); };
    r.rej = e => { end(); rej(e); };
    r.ep = "";
    // 멈춤 감시 (화면이 꺼진 시간은 세지 않아요):
    //   받는 중(dl)·워커를 여는 중(prep)에 25초 넘게 한 바이트도 안 오면 → '인터넷 연결을 확인하고 다시 받기' (12/15 QA)
    //   재는 중(run) 한 장이 그래픽 칩 max(30초, 지금까지 한 장 시간(중앙값)의 8배) · WASM max(120초, 8배) 넘게 안 끝나면 → 워커를 새로 열어 그 사진부터 다시 (12/15 QA P1)
    //     세션의 첫 재기는 그래픽 칩 90초 · WASM 240초부터 (처음 재면서 셰이더를 만들어요. Pixel 10 같은 기기는 q4가 80배 느려요 — 기술-검토)
    //     다시 연 워커 · 쉬다 닫혀 새로 연 워커 · WASM으로 바꾼 세션의 첫 재기도 같아요 — 워커가 run 단계에 fresh로 알려요 (12/15 재검토 P1)
    //     재는 중에는 이 감시만 봐요 (3분 감시가 먼저 끊으면 WASM 첫 사진 240초가 소용없어요)
    //   그 밖에(AI 여는 중) 3분 넘게 소식이 없으면 그만둬요
    const LIMIT = dpSecs("dpdog", 180), DLWAIT = dpSecs("dpdlwait", 25);
    let first = true;   // 이 세션(워커가 열어 둔 모델)의 첫 재기인지 — run 단계 알림의 fresh (모르면 첫 재기로 보고 오래 기다려요)
    const stallAt = () => {
      const s = r.secs.slice().sort((a, b) => a - b), med = s.length ? s[s.length >> 1] : 0, gpu = r.ep === "webgpu";
      return Math.max(first ? dpSecs("dpstall1", gpu ? 90 : 240) : dpSecs("dpstall", gpu ? 30 : 120), 8 * med);
    };
    tick = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      vis++;
      if (r.phase === "dl") { if (vis >= DLWAIT) fail(new Error(`${vis}초 동안 받은 것이 없어요`), { phase: "dl" }); }   // 받는 중은 이 감시만 (조금씩이라도 오면 계속)
      else if (r.phase === "run") { if (vis >= stallAt()) fail(new Error(`한 장이 ${vis}초 넘게 끝나지 않았어요`), { phase: "run", stall: true }); }   // 재는 중도 이 감시만
      else if (r.phase === "prep" && vis >= DLWAIT) fail(new Error(`${vis}초 동안 워커가 답이 없어요`), { phase: "dl" });   // 워커를 여는 중 = 계산 도구를 받는 중
      else if (vis >= LIMIT) fail(new Error("너무 오래 걸려요"), { phase: r.phase, dog: true });
    }, 1000);
    wk.onmessage = ev => {
      const d = ev.data;
      if (d.type === "lost" && DP !== r) { kill(); return; }   // 줄이 끝난 뒤(쉬는 사이) 그래픽 칩을 잃은 워커는 조용히 닫아요 → 다음 줄은 새 워커로 (멈춘 횟수로 세지 않아요)
      if (DP !== r || d.id !== id) return;
      if (d.type === "step") {
        if (d.phase === "dl" && r.phase !== "dl") r.dlt = { t: performance.now(), a: d.a || 0 };   // 받기 빠르기를 재기 시작 (남은 시간)
        r.phase = d.phase; r.a = d.a || 0; r.b = d.b || 0; if (d.ep) r.ep = d.ep; if (d.phase === "run") first = d.fresh !== false; vis = 0;
        if (d.phase === "init" || d.phase === "run") dpMarkOn(r); else if (d.phase === "dl" && r.marked) dpMarkOff(r);   // 받는 중에 탭이 닫혀도 '죽은 것'이 아니에요
        dpTick(); return;
      }
      if (d.type === "lost") { fail(new Error(d.text || "그래픽 칩을 잃었어요"), { phase: r.phase, lost: true }); return; }   // 이 워커의 WebGPU는 다시 살아나지 않아요 → 새 워커로
      end();
      if (d.type === "done") { res(d); return; }
      const err = new Error(d.text || "fail"); err.phase = d.phase;
      if (d.phase !== "run") kill();   // 받기·준비에서 못 했으면 워커를 새로 (메모리도 비워요)
      rej(err);
    };
    wk.onerror = ev => { end(); kill(); const err = new Error((ev && ev.message) || "worker"); err.phase = "load"; rej(err); };
    const bad = DEBUG && QS.get("dpdl") === "bad";   // 시험용: 없는 주소 → 받기 실패
    const model = bad ? { ...M, url: M.url.replace(/\.onnx$/, "-x.onnx") } : M;
    wk.postMessage({ type: "run", id, rgba, w, h, model, engine: M === DP_MODEL.gpu ? "auto" : "cpu", fallback: M === DP_MODEL.gpu ? (bad ? model : DP_MODEL.cpu) : undefined, sim: dpSim(p) }, [rgba.buffer]);
  });
}
const dpQuit = () => { const c = new Error("cancel"); c.cancel = true; return c; };
// 사진 한 장 → 깊이 지도 (dp:에 먼저 저장하고 나서 사진에 붙여요)
async function dpMake(r, p){
  const bytes = p.bytes, M = dpModel(), t0 = performance.now();
  let fin; r.inflight = new Promise(z => { fin = z; });
  r.pid = p.id; r.phase = "prep"; r.a = r.b = 0;
  dpNow(); dpTick();   // 탭이 죽었는지 보는 표시는 AI를 열거나 잴 때부터 (dpRun)
  cutRest();   // 쉬고 있는 오려 내기 워커는 닫아요 (두 AI가 같이 메모리에 있지 않게)
  try {
    const img = await Movie.decodePhoto(p);
    if (r.stop) { if (img.close) img.close(); throw dpQuit(); }
    const k = M.long / Math.max(img.width, img.height);
    const w = Math.max(14, Math.round(img.width * k / 14) * 14), h = Math.max(14, Math.round(img.height * k / 14) * 14);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, w, h);
    if (img.close) img.close();
    const rgba = x.getImageData(0, 0, w, h).data; c.width = c.height = 0;
    const d = await dpRun(r, rgba, w, h, M, p);
    if (r.stop) throw dpQuit();
    if (!PH.includes(p) || p.bytes !== bytes || p.vid) return { ok: false, why: "gone" };   // 그사이 사진을 빼거나 바꿨으면 버려요
    const a = d.depth instanceof Uint8Array ? d.depth : new Uint8Array(d.depth);
    if (a.length !== d.w * d.h) throw Object.assign(new Error("깊이 지도 크기가 달라요"), { phase: "run" });
    const mk = `${d.info.fellBack || M === DP_MODEL.cpu ? "uint8" : "q4f16"}@${Math.max(d.w, d.h)}`;
    const saved = DEBUG && QS.get("dpsave") === "fail" ? false : await DB.set("dp:" + p.id, { v: 1, w: d.w, h: d.h, a: a.buffer, mk, n: bytes.byteLength });   // 시험용 dpsave=fail: 저장 공간 부족 흉내
    if (!PH.includes(p) || p.bytes !== bytes) { DB.del("dp:" + p.id); return { ok: false, why: "gone" }; }
    if (d.info.fellBack && DP_EP === "webgpu") { DP_EP = "wasm"; try { localStorage.setItem(DP_NOGPU_KEY, navigator.userAgent); } catch (e) {} dpRest(true); }   // WebGPU가 안 되는 기기: 다음 장부터 가벼운 길로. 기한 없이 — 브라우저가 바뀌면 다시 알아봐요 (12/15 재검토 P2-1)
    if (!d.info.cached && !d.info.reused) dpSavedCheck().then(v => { if (v) DP_SAVED = v; });
    if (!saved) return { ok: false, why: "space", info: d.info };   // 저장하지 못한 지도는 붙이지 않아요: 지금 보이는 것 = 새로고침해도 남는 것 (12/15 코드 검토 P2-2)
    p.dmap = { w: d.w, h: d.h, a, mk }; dpBind(p);
    const sec = Math.max(.05, (performance.now() - t0) / 1000 - (d.info.dlSec || 0) - (d.info.initSec || 0));
    return { ok: true, info: d.info, saved, sec };
  } finally { dpMarkOff(r); r.pid = ""; r.rej = null; fin(); }
}
// 지금 재는 사진이 끝날 때까지 (오려 내기가 끼어들 때)
const dpPhotoDone = () => (DP && DP.pid && DP.inflight ? DP.inflight : Promise.resolve());

// ----- 줄: 넣어 둔 사진(r.q)을 사진 순서대로 한 장씩 (12/15 코드 검토 P1-1: 한 가지 모델) -----
//   kind "all" = 처음 칸의 '사진 N장 전부 입체로' · 5단계 '시작하기' — 이 둘만 사진 움직임을 '입체로'로 켜요(S.dp = true)
//        "more" = 이어서 만들기 · 다시 받기 · 다시 해 보기 · n장 입체로 만들기 (S.dp는 그대로) · "auto" = 새로 넣은 사진 · "one" = 사진 하나에서 (그 사진만)
//   넣는 사진 = PH.filter(dpNeed) — 지금 입체로 보여 주고 싶은데 지도가 없는 사진. 도는 중에 넣으면(새 사진·사진 하나에서 '입체로') 그 줄 끝에 붙어요
//   도는 동안 사진 움직임을 '그대로'로 바꿔도 줄은 멈추거나 다시 세지 않아요. 숫자(dpNums)는 넣어 둔 사진 중 아직 목록에 있는 것
async function dpStart(kind = "more", only){
  if (!DEPTH_ON) return;
  if (DP_READY) await DP_READY;   // 시작하자마자 누르면 길을 알아본 뒤에
  if (DP_EP === "none") return;
  if (kind === "all" && S.dp !== true) { S.dp = true; save(); }
  const list = only ? [only].filter(dpNeed) : PH.filter(dpNeed);
  if (DP) { dpAdd(list); return; }   // 이미 도는 줄이 있으면 그 끝에
  if (!list.length) { DP_END = null; dpRefresh(); return; }
  clearTimeout(DP_IDLE);
  const r = { kind, q: new Set(list.map(p => p.id)), pid: "", phase: "", a: 0, b: 0, done: 0, secs: [], skip: new Set(), failed: [], stop: "", hid: false, back: 0, again: 0, wake: null, inflight: null, rej: null, marked: false, ep: "", hic: 0, lighter: false, jlk: null };
  DP = r; r.left = () => dpNums(r).left;
  DP_END = null; DP_BAND = ""; DP_LOSTS = 0; dpJobOn(r);   // 새 줄(이어서 만들기 포함)은 잇달아 멈춘 횟수를 처음부터 (12/15 재검토 P1) · 줄 표시는 S가 아니라 따로 (P2-5)
  dpWakeOn(r);   // 누른 바로 그 순간에 (사파리는 누른 직후에만 허락해 줄 수 있어요)
  dpRefresh();
  let fatal = "";
  try {
    for (;;) {
      while (!r.stop && (document.visibilityState === "hidden" || CUT)) await new Promise(z => setTimeout(z, 400));   // 화면이 꺼졌거나 오려 내는 중이면 기다려요
      if (r.stop) break;
      const p = PH.find(q => r.q.has(q.id) && !q.vid && !q.dmap && !r.skip.has(q.id));
      if (!p) break;
      let res;
      try { res = await dpMake(r, p); }
      catch (e) {
        if (e && e.cancel) break;
        if (e && (e.lost || e.stall)) {   // 그래픽 칩을 잃었거나 한 장이 끝나지 않음: 처음엔 워커를 새로 열어 같은 길로 그 사진부터 다시 (WASM으로 바꾸지 않아요) · 그사이 한 장도 못 만들고 두 번째면 멈춰요
          DP_LOSTS++; r.hic++;
          DP_LAST = { why: e.lost ? "lost" : "stall", err: String(e.message || e), times: DP_LOSTS };
          if (DEBUG) console.log("depth", JSON.stringify({ n: PH.indexOf(p) + 1, lost: !!e.lost, stall: !!e.stall, times: DP_LOSTS, err: DP_LAST.err }));
          if (DP_LOSTS >= 2) {   // 그래픽 칩 길이었으면 이 기기를 가벼운 WASM 길로 — 탭이 죽었을 때와 같은 7일. 받기는 사용자가 '이어서 만들기'를 누를 때 (12/15 2차 UX 결정 2). 이미 WASM이면 더 가벼운 길이 없어서 그대로
            fatal = "lost";
            if (DP_EP === "webgpu") { r.lighter = true; DP_EP = "wasm"; dpForce("wasm"); dpRest(true); }
            break;
          }
          r.again = Date.now(); dpTick(); setTimeout(dpTick, 8200);
          continue;
        }
        if (e && e.dog) { r.stop = "dog"; break; }
        if (e && (e.phase === "dl" || e.phase === "load")) { fatal = "dl"; DP_LAST = { why: "dl", err: String(e.message || e) }; break; }
        if (e && e.phase === "init") { fatal = "init"; DP_LAST = { why: "init", err: String(e.message || e) }; break; }
        res = { ok: false, why: "fail", err: e };   // 그 사진만 건너뛰고 끝에 알려요
      }
      if (res.ok) { r.done++; r.secs.push(res.sec); r.last = p.id; DP_LOSTS = 0; }   // 한 장이 되면 잇달아 멈춘 횟수는 0 (12/15 재검토 P1)
      else if (res.why === "space") fatal = "space";   // 저장 공간 부족은 그 사진 탓이 아니라서 못 만든 횟수로 세지 않아요 → 공간을 비우고 이어서 만들면 다시 해요 (12/15 재검토 P2-2)
      else if (res.why !== "gone") { r.skip.add(p.id); DP_FAILS[p.id] = (DP_FAILS[p.id] || 0) + 1; r.failed.push(p.id); }
      DP_LAST = { ok: res.ok, why: res.why || "", info: res.info, err: res.err ? String(res.err.message || res.err) : "" };
      if (DEBUG) console.log("depth", JSON.stringify({ n: PH.indexOf(p) + 1, ok: res.ok, why: res.why || "", info: res.info, err: DP_LAST.err }));
      dpGot(p, res.ok);
      if (fatal) break;   // 저장 공간이 모자라면 다음 사진도 못 남겨요 → 멈추고 알려요
    }
  } finally {
    const why = fatal || r.stop || "done";
    if (DP === r) DP = null;
    dpMarkOff(r); dpJobOff(r);
    const go5 = why === "done" && DP_THEN_MAKE && S.step === 5 && !MAKING;
    if (r.wake && !go5) r.wake.release().catch(() => {});
    // 쉬는 워커는 30초 뒤에 닫아요 (휴대폰 그래픽 메모리를 돌려줘요, 12/15 코드 검토). 그사이 또 만들면 그대로 써요
    clearTimeout(DP_IDLE); DP_IDLE = setTimeout(() => { if (!DP) dpRest(); }, dpSecs("dpidle", 30) * 1000);
    if (why === "reset") { DP_END = null; save(); }
    else {
      DP_END = { why, done: r.done, failed: r.failed.filter(id => PH.some(q => q.id === id)), hic: r.hic, lighter: r.lighter };   // hic = 이 줄에서 워커를 다시 연 횟수 · lighter = 두 번 멈춰서 WASM 길로 바꿈
      if (why === "done") { if (!S.dpFold || DP_OPEN) DP_OPEN = true; S.dpFold = true; if (S.step !== 2 && r.done) DP_BAND = "done"; }
      save();
      if (DEBUG) console.log("depth", JSON.stringify({ end: why, done: r.done, failed: r.failed.length, ep: DP_EP }));
      if (DP_ASK === "make" || DP_ASK === "wait") DP_ASK = "";
      dpRefresh();
      if (why !== "done" && !dpHave()) dpSavedCheck().then(v => { if (v && !DP) { DP_SAVED = v; dpRefresh(); } }).catch(() => {});   // 받은 뒤 한 장도 못 만들고 멈춤 (lost 두 번 등) — 저장 표시가 늦어요 (12/15 UX 2차)
      if (go5) dpThenMake(r.wake);
      else DP_THEN_MAKE = false;
    }
  }
}
// 이 줄의 숫자 — 칸·띠·5단계·묻는 칸이 모두 이것을 써요: 넣어 둔 사진 중 아직 목록에 있는 것 (tot = done + bad + left)
function dpNums(r){
  if (!r.q) { const left = r.left ? r.left() : 0; return { tot: r.done + r.failed.length + left, done: r.done, bad: r.failed.length, left }; }   // (시험이 손으로 만든 줄)
  const o = { tot: 0, done: 0, bad: 0, left: 0 };
  for (const p of PH) {
    if (!r.q.has(p.id) || p.vid) continue;
    o.tot++;
    if (p.dmap) o.done++; else if (r.skip.has(p.id)) o.bad++; else o.left++;
  }
  return o;
}
// 도는 줄 끝에 사진을 붙여요 (모델을 아직 받는 중이어도). 붙인 수
function dpAdd(list){
  const r = DP; if (!r || !r.q || r.stop) return 0;
  let n = 0;
  for (const p of list) if (!r.q.has(p.id) && !p.vid && !p.dmap) { r.q.add(p.id); n++; }
  if (n) { dpTick(); dpRefresh(); }
  return n;
}
// 영상에 쓰일 사진 중 아직 지도를 기다리는 것이 있는지 — 없으면 '아직 만드는 중' 물음 없이 바로 만들어요 (12/15 코드 검토 P1-1)
const dpPending = r => !!r && !r.stop && !!r.q && PH.some(p => r.q.has(p.id) && !p.vid && !p.dmap && !r.skip.has(p.id) && dpWant(p));
// '다 되면 만들기' (12/15 QA): 다 됐을 때 미리 보기를 다시 준비하는 중(CUR 없음)이거나 편집 창이 열려 있으면 그게 끝날 때까지 기다렸다가 시작해요 (전에는 말없이 취소됐어요)
async function dpThenMake(wake){
  while (DP_THEN_MAKE && S.step === 5 && !MAKING && (ED || !CUR)) await new Promise(z => setTimeout(z, 300));
  if (!DP_THEN_MAKE || S.step !== 5 || MAKING) { DP_THEN_MAKE = false; if (wake) wake.release().catch(() => {}); return; }
  DP_THEN_MAKE = false; DP_WAKE = wake; makeIt();
}
// 그만두기 (why: "cancel" 사용자 · "make" 지금 만들기 · "reset" 처음부터 새로)
function dpStop(why = "cancel"){
  const r = DP; if (!r) return;
  r.stop = why;
  if (r.pid) { dpRest(true); if (r.rej) r.rej(dpQuit()); }
}
// 새로 넣거나 바꾼 사진(ps, 없으면 모두): 사진 움직임이 '입체로'면 — 줄이 돌고 있으면 그 끝에 붙이고(모델을 받는 중이어도),
//   아니면 모델이 저장돼 있을 때만 묻지 않고 만들어요 (멈췄거나 실패한 뒤에는 저절로 시작하지 않아요)
//   kind: "auto" = 새로 넣거나 바꾼 사진 ('새로 넣은 사진 n장도 …') · "more" = 사진 움직임을 '입체로'로 켰을 때 (새 사진인지 몰라요, 12/15 QA #5)
function dpKick(ps, kind = "auto"){
  if (!DEPTH_ON || ADDING || MAKING || DP_EP === "none") return;
  if (DP) { dpAdd((ps || PH).filter(dpNeed)); return; }
  if (!dpHave() || (DP_END && DP_END.why !== "done")) return;
  if (PH.some(dpNeed)) dpStart(kind);
}
// 처음부터 새로: 줄을 비우고 표시를 지워요
function dpAbort(){ if (DP) dpStop("reset"); DP_END = null; DP_FAILS = {}; DP_OPEN = false; DP_BAND = ""; DP_ASK = ""; DP_THEN_MAKE = false; DP_LOOK = null; DPPV.clear(); }
// 저장해 둔 AI 모델을 지워요 (입체 사진은 그대로. 다음에 만들면 다시 받아요). 기억해 둔 길(wasm·none · WebGPU 안 됨)도 풀고 다시 알아봐요 (12/15 코드 검토 P2-3 · 재검토 P2-1)
//   다음에 받을 때는 '처음 한 번만' 대신 '다시 받아요' (12/15 2차 UX 결정 3)
async function dpWipe(){
  dpRest(true); try { await caches.delete(DP_CACHE); } catch (e) {}
  dpUnforce(); DP_WIPED = true;
  try { localStorage.removeItem(DP_NOGPU_KEY); localStorage.setItem(DP_WIPED_KEY, "1"); } catch (e) {}
  DP_WHY = ""; DP_EP = await dpProbe();
}

// ----- 화면 고치기 -----
// 시작·끝처럼 모양이 바뀔 때: 지금 떠 있는 화면을 다시 그려요
function dpRefresh(){
  if (ED && ED.dp) ED.dp(null);
  if (!ED) {
    if (S.step === 2) stepPhotos();
    else if (S.step === 5) dpS5Draw();
  }
  dpBandDraw();
}
// 사진 한 장이 끝났을 때: 그 자리만 고쳐요 (목록 딱지 · 미리 보기 · 열린 미리 보기의 그 사진)
function dpGot(p, ok){
  const i = PH.indexOf(p);
  if (ok && i >= 0 && CUR && CUR.bank) {   // 5단계 미리 보기: 이미 풀어 둔 사진에 바로 붙여요 (다시 풀지 않아서 깜빡이지 않아요)
    const v = CUR.bank.get(i);
    if (v && !v.cut && !v.depth) { v.depth = p.dmap; v.dk = p; }
    if (PLAYER && !PLAYER.playing) PLAYER.seek(PLAYER.time());
  }
  if (ED && ED.dp) ED.dp(ok ? p : null);
  if (!ED && S.step === 2) {
    if (SEL >= 0 && PH[SEL] === p) { stepPhotos(); return; }   // 고른 사진이면 그 칸 글이 바뀌어요
    const b = i >= 0 && app.querySelector(`.photos button[data-i="${i}"]`);
    if (b && ok && !b.querySelector(".dp")) { b.insertAdjacentHTML("beforeend", dpBadge()); b.setAttribute("aria-label", (b.getAttribute("aria-label") || "") + " (입체)"); }
    if (ok) dpPvShow(p);
  }
  if (S.step === 5 && !ED) dpS5Notes();
  dpNow(); dpTick();
}
// 지금 재는 사진: 목록에서 아래 분홍 막대
function dpNow(){
  const i = DP && DP.pid ? PH.findIndex(q => q.id === DP.pid) : -1;
  app.querySelectorAll(".photos button").forEach(b => b.classList.toggle("dpnow", +b.dataset.i === i));
}
// 진행 글·막대 (받는 중 MB · 준비 중 · 몇 장째 · 남은 시간)
//   숫자는 어디서나 '끝낸 장 / 넣어 둔 장' 하나로 (칸·접힌 줄·띠·5단계·묻는 칸이 같은 수, 12/15 코드 검토 P1-1)
// 받기 남은 시간(초): 받기를 시작한 뒤 3초 · 0.2MB가 지나야 셉니다 (모르면 null)
function dpDlEta(r){
  const t = r.dlt; if (!t || !r.b) return null;
  const s = (performance.now() - t.t) / 1000, got = r.a - t.a;
  return s < 3 || got < 2e5 ? null : Math.max(1, (r.b - r.a) / (got / s));
}
function dpStatus(r){
  const k = dpNums(r), tot = k.tot, n = k.done + k.bad, left = k.left, frac = tot ? n / tot : 0;
  const sec = left * dpPer(r) + (r.secs.length ? 0 : dpBoot()), lt = `남은 시간 약 ${dpTime(sec)}`;
  const o = { frac, pct: frac, tot, n, lt };
  if (r.phase === "dl") {   // 분모 = 모델 + 계산 도구 (처음 칸의 '약 23·29MB'와 같아요) · 남은 시간은 지금까지 받은 빠르기로 (12/16 기기 시험 P2-2)
    const eta = dpDlEta(r), et = eta != null ? `남은 시간 약 ${dpTime(eta)} · ` : "";
    o.st = `AI 모델 받는 중… ${dpMB(r.a)} / ${Math.round((r.b || dpModel().dl * 1e6) / 1e6)}MB`; o.pct = r.b ? Math.min(1, r.a / r.b) : 0;
    o.note = `${et}${DP_WIPED ? "" : "처음 한 번만 받아요. "}다음 단계로 가도 계속 받아요.`; o.rowT = o.st; o.rowS = `${et}눌러서 보기`;
  }
  else if (r.phase === "init") { o.st = `AI 준비 중… 처음엔 ${Movie.MOBILE ? "10초" : "5초"}쯤 걸려요`; o.pct = null; o.note = DP_SAFE; o.rowT = o.st; o.rowS = "눌러서 보기"; }
  else { o.st = `입체로 만드는 중… ${n} / ${tot}장`; o.note = S.dp === false ? `${lt} · 영상은 지금 '그대로'예요. 만든 입체 사진은 남겨 둬요.` : `${lt} · 다음 단계로 가도 계속 만들어요. 화면은 켜 두세요.`; o.rowT = r.kind === "auto" ? `새로 넣은 사진 ${tot}장도 입체로 만드는 중` : `입체로 만드는 중 ${n} / ${tot}장`; o.rowS = r.kind === "auto" ? `${n} / ${tot}장` : `${lt} · 눌러서 보기`; }
  if (r.back && Date.now() - r.back < 8000) o.note = "화면이 꺼져서 잠깐 멈췄어요. 이어서 만들고 있어요.";
  if (r.again && Date.now() - r.again < 8000) o.note = "잠깐 멈춰서 AI를 다시 열었어요. 이어서 만들고 있어요.";   // 그래픽 칩을 잃었거나 한 장이 끝나지 않아 워커를 새로 (12/15 QA P1)
  o.band = r.phase === "dl" || r.phase === "init" ? o.st.replace("…", "") : `입체로 만드는 중 ${n} / ${tot}`;
  o.s5 = r.phase === "dl" || r.phase === "init" ? o.st : `입체로 만드는 중 ${n} / ${tot}장 — ${S.dp === false ? "영상은 지금 '그대로'예요." : "다 된 사진부터 영상에 보여요."}`;   // '그대로'면 영상에 안 보여요 (12/15 UX 2차)   // 받는 중 · 준비 중은 그 상태를 (12/15 UX 검수)
  return o;
}
function dpTick(){
  const r = DP; if (!r) return;
  const s = dpStatus(r);
  document.querySelectorAll("[data-dp]").forEach(el => {
    const k = el.dataset.dp;
    if (k === "st") el.textContent = s.st;
    else if (k === "note") el.textContent = s.note;
    else if (k === "bar") { el.classList.toggle("wait", s.pct == null); el.firstElementChild.style.width = s.pct == null ? "" : (s.pct * 100).toFixed(1) + "%"; }
    else if (k === "pbar") { const w = r.phase === "dl" && s.pct != null; el.classList.toggle("wait", !w); el.firstElementChild.style.width = w ? (s.pct * 100).toFixed(1) + "%" : ""; }
    else if (k === "rowt") el.textContent = s.rowT;
    else if (k === "rows") el.textContent = s.rowS;
    else if (k === "frac") el.style.width = (s.frac * 100).toFixed(1) + "%";
    else if (k === "band") el.textContent = s.band;
    else if (k === "s5") el.textContent = s.s5;
    else if (k === "ask") el.textContent = `${s.n} / ${s.tot}장 · ${s.lt.replace("약 ", "약\u00a0")}`;   // 묻는 칸 숫자 (12/15 UX 2차)
    else if (k === "askon") el.textContent = dpCounts().on;
    else if (k === "fx") { const n = dpCounts().on; el.textContent = n ? `입체 ${n}장 · ` : ""; }
  });
}

// ----- 움직이는 미리 보기 (칸 · 안내 창): 한 번에 하나만, 화면 밖이면 멈춤, '동작 줄이기'면 멈춘 그림 + ▶ -----
const DPV = { cv: null, list: null, k: 0, t0: 0, raf: 0, last: 0, seen: true, io: null, play: false, until: 0, tagL: null, onEach: null };
function dpPvStop(){ cancelAnimationFrame(DPV.raf); DPV.raf = 0; if (DPV.io) { DPV.io.disconnect(); DPV.io = null; } DPV.cv = null; DPV.list = null; }
// 한 장 그리기: 살짝 확대한 채 옆으로 천천히 지나가요. 사진 움직임이 '그대로'면 같은 움직임을 평평하게 (차이가 바로 보이게)
function dpPvPaint(cv, ph, t, flat){
  const x = cv.getContext("2d", { alpha: false }), W = cv.width, H = cv.height;
  x.setTransform(1, 0, 0, 1, 0, 0);
  const z = 1.08 + .03 * (t + .5), s = Math.max(W / ph.w, H / ph.h) * z, dw = ph.w * s, dh = ph.h * s;
  const dest = [(W - dw) / 2 - W * .02 * t, (H - dh) * (ph.h > ph.w ? .3 : .5), dw, dh];   // 세로 사진은 위쪽을 더 (가운데를 자르면 얼굴이 잘렸어요, 12/15 UX 검수)
  const P = Parallax.P0, ok = !flat && ph.depth && Parallax.draw(x, ph, dest, [0, 0, W, H], { t, dir: [.6, 0], zin: true }, { amt: P.amt * DP_PV_AMP, dolly: P.dolly * DP_PV_AMP });
  if (!ok) { x.fillStyle = "#000"; x.fillRect(0, 0, W, H); x.drawImage(ph.img, dest[0], dest[1], dw, dh); }
}
const DP_PV_PERIOD = 4000;   // 4초에 한 번 왔다 갔다 (A5: 내 사진은 4초씩 차례로)
function dpPvFrame(now){
  const v = DPV;
  if (!v.cv || !v.cv.isConnected) { dpPvStop(); return; }
  v.raf = requestAnimationFrame(dpPvFrame);
  if (!v.seen || document.hidden) return;
  if (ED && !v.cv.closest(".editor")) return;   // 편집 창·안내 창 뒤에 가려진 칸은 그리지 않아요 (그래픽 칩을 쉬게, 12/15 코드 검토 P2-8)
  if (now - v.last < (DP ? 80 : 33)) return;   // AI가 도는 동안은 덜 자주 그려요 (그래픽 칩을 나눠 써요)
  if (reduce && !v.play) return;
  if (reduce && now > v.until) { v.play = false; const b = v.cv.parentNode && v.cv.parentNode.querySelector(".dp-pvplay"); if (b) b.hidden = false; return; }
  v.last = now;
  const u = Math.max(0, now - v.t0) / DP_PV_PERIOD, k = v.list.length > 1 ? Math.floor(u) % v.list.length : 0, ph = v.list[k];   // rAF 시각이 t0보다 조금 앞설 수 있어요 → 0부터
  if (k !== v.k) { v.k = k; if (v.onEach) v.onEach(k); }
  if (ph) dpPvPaint(v.cv, ph, -.5 * Math.cos(2 * Math.PI * (u % 1)), S.dp === false && v.flatOff);
}
// cv에 list(사진들)를 움직여요. o = { flatOff: 사진 움직임이 '그대로'면 평평하게, onEach(k): 사진이 바뀔 때 }
function dpPvStart(cv, list, o = {}){
  if (!cv || !list || !list.length || typeof Parallax === "undefined") return;
  dpPvStop();
  const dpr = Math.min(2, window.devicePixelRatio || 1), cw = cv.clientWidth || 320;
  cv.width = Math.round(cw * dpr); cv.height = Math.round(cv.width * 9 / 16);
  Object.assign(DPV, { cv, list, k: 0, t0: performance.now(), last: 0, seen: true, play: false, until: 0, flatOff: !!o.flatOff, onEach: o.onEach || null });
  if (o.onEach) o.onEach(0);
  dpPvPaint(cv, list[0], reduce ? .3 : -.5, S.dp === false && o.flatOff);   // 동작 줄이기: 조금 움직인 자리에서 멈춘 그림
  if ("IntersectionObserver" in window) { DPV.io = new IntersectionObserver(es => { DPV.seen = es.some(e => e.isIntersecting); }); DPV.io.observe(cv); }
  const pb = cv.parentNode && cv.parentNode.querySelector(".dp-pvplay");
  if (reduce && pb) { pb.hidden = false; pb.onclick = () => { DPV.play = true; DPV.t0 = performance.now(); DPV.until = DPV.t0 + DP_PV_PERIOD * 2; pb.hidden = true; }; }
  DPV.raf = requestAnimationFrame(dpPvFrame);
}
// 예시 사진 + 미리 만든 깊이 지도 (depth-sample/, CC0 — ABOUT.txt). ?preview일 때만 받아요
async function dpExample(){
  if (DP_EX) return DP_EX;
  const load = src => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
  const [im, dm] = await Promise.all([load("depth-sample/couple.jpg"), load("depth-sample/couple-depth.png")]);
  const c = document.createElement("canvas"); c.width = dm.naturalWidth; c.height = dm.naturalHeight;
  const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(dm, 0, 0);
  const px = x.getImageData(0, 0, c.width, c.height).data, a = new Uint8Array(c.width * c.height);
  for (let i = 0; i < a.length; i++) a[i] = px[i * 4];
  c.width = c.height = 0;
  return (DP_EX = { img: im, w: im.naturalWidth, h: im.naturalHeight, depth: { w: dm.naturalWidth, h: dm.naturalHeight, a } });
}
// 칸 미리 보기용 내 사진: 긴 변 720으로 줄여 둬요 (최근 6장만 들고 있어요)
async function dpPvPhoto(p){
  if (DPPV.has(p.id)) return DPPV.get(p.id);
  const img = await Movie.decodePhoto(p), k = Math.min(1, 720 / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, c.width, c.height);
  if (img.close) img.close();
  const v = { img: c, w: c.width, h: c.height, depth: p.dmap, pid: p.id };
  DPPV.set(p.id, v);
  while (DPPV.size > 6) { const [k0, v0] = DPPV.entries().next().value; DPPV.delete(k0); Parallax.free(v0); }
  return v;
}
// 칸의 미리 보기를 그려요: 예시 → (만드는 중) 방금 끝난 내 사진 → (다 됨) 내 입체 사진을 4초씩 차례로
async function dpMount(root = app){
  const cv = root.querySelector && root.querySelector("canvas.dp-cv");
  if (!cv || typeof Parallax === "undefined") return;
  const kind = cv.dataset.pv, box = cv.parentNode, tagL = box.querySelector(".pv-tag"), tagR = box.querySelector(".pv-tag.r");
  try {
    if (kind === "ex") { const ex = await dpExample(); if (cv.isConnected) dpPvStart(cv, [ex]); return; }
    const off = kind !== "last" && S.dp === false;   // 사진 움직임이 '그대로'면 입체 사진을 평평하게 보여 줘요 (예시가 입체로 움직이면 '지금은 그대로'와 어긋나요, 12/15 UX 검수)
    const ids = kind === "last" ? [DP && DP.last].filter(Boolean) : PH.filter(off ? (p => !p.vid && !cutOn(p) && !!p.dmap && p.dp !== "on") : dpEff).slice(0, 12).map(p => p.id);
    const ps = ids.map(id => PH.find(q => q.id === id)).filter(p => p && p.dmap);
    if (!ps.length) { const ex = await dpExample(); if (cv.isConnected) { if (tagL) tagL.textContent = "예시"; if (tagR) tagR.hidden = true; dpPvStart(cv, [ex]); } return; }
    const list = [];
    for (const p of ps.slice(0, 4)) { list.push(await dpPvPhoto(p)); if (!cv.isConnected) return; }
    if (tagR) { tagR.hidden = false; tagR.textContent = off ? "그대로" : kind === "last" ? "입체" : list.length > 1 ? "4초씩 차례로" : "입체"; }
    dpPvStart(cv, list, { flatOff: kind !== "last", onEach: k => { const p = PH.findIndex(q => q.id === list[k].pid); if (tagL && p >= 0) tagL.textContent = `${p + 1}번 사진`; } });
  } catch (e) {}
}
// 만드는 중에 한 장이 끝나면 칸 미리 보기를 그 사진으로
async function dpPvShow(p){
  const cv = app.querySelector("canvas.dp-cv[data-pv='last'], canvas.dp-cv[data-pv='ex'][data-run]");
  if (!cv) return;
  cv.dataset.pv = "last"; delete cv.dataset.run;
  try {
    const v = await dpPvPhoto(p); if (!cv.isConnected) return;
    const box = cv.parentNode, tagL = box.querySelector(".pv-tag"), tagR = box.querySelector(".pv-tag.r"), i = PH.indexOf(p);
    if (tagL && i >= 0) tagL.textContent = `${i + 1}번 사진`;
    if (tagR) { tagR.hidden = false; tagR.textContent = "입체"; }
    dpPvStart(cv, [v]);
  } catch (e) {}
}
const dpPvBox = (kind, run) => `<div class="dp-pv big"><canvas class="dp-cv" data-pv="${kind}"${run ? " data-run" : ""} width="320" height="180" aria-hidden="true"></canvas><span class="pv-tag">${kind === "ex" ? "예시" : ""}</span><span class="pv-tag r" hidden></span><button type="button" class="dp-pvplay" hidden>${PLAY}<span>움직임 보기</span></button></div>`;

// ----- 2단계 칸 (A1~A7) · 접힌 줄 (A6) -----
function dpCard(){
  const c = dpCounts(); if (!c.photos) return "";
  const r = DP, end = DP_END, big = !S.dpFold || DP_OPEN;
  const row = (t, s, o = {}) => `<button type="button" class="dp-row${o.on ? " on" : ""}" id="dprow" aria-expanded="false">${IC.cube}<span><b>${t}${o.nw ? NEWTAG : ""}</b><small${o.live ? ' data-dp="rows"' : ""}>${s}</small></span><i aria-hidden="true">›</i>${o.frac != null ? `<span class="dp-bar" data-dp="frac" style="width:${(o.frac * 100).toFixed(1)}%"></span>` : ""}</button>`;
  const head = (btn, id, nw) => `<div class="dp-h">${IC.cube}<b>입체로 움직이기</b>${nw ? NEWTAG : ""}<button type="button" class="text-btn" id="${id}">${btn}</button></div>`;
  const n = (ic, t) => `<p class="dp-n">${ic}<span>${t}</span></p>`;
  if (DP_EP === "none") {   // D-22 · D-36: 이 브라우저(기기)에서는 못 써요. 이미 만든 입체 사진은 그대로 움직여요
    const crash = DP_WHY === "crash";
    if (!big) return row("입체로 움직이기", crash ? "이 휴대폰에서는 쓸 수 없어요" : "이 브라우저에서는 쓸 수 없어요");
    return `<div class="dp-card" id="dpcard">${head("접기", "dpfold")}
      <p class="dp-err">${crash ? "이 휴대폰에서는 쓸 수 없어요." : "이 브라우저에서는 쓸 수 없어요."}</p>
      <p class="dp-sub">${crash ? "입체로 만들다 페이지가 두 번 다시 열렸어요. 휴대폰 메모리가 모자란 것 같아요." : "갤럭시는 크롬, 아이폰은 사파리를 최신으로 업데이트한 뒤 이 주소를 열어 주세요."}${c.done ? " 이미 만든 입체 사진은 그대로 움직여요." : ""} 다른 기능은 그대로 쓸 수 있어요.</p></div>`;
  }
  if (r) {   // 만드는 중 (A3 · A4) — 글·막대는 dpTick이 그 자리에서 고쳐요
    const s = dpStatus(r);
    if (!big) return row(`<span data-dp="rowt">${s.rowT}</span>`, s.rowS, { live: true, frac: s.frac });
    return `<div class="dp-card" id="dpcard">${head("그만두기", "dpstop")}
      ${dpPvBox(r.last ? "last" : "ex", !r.last)}
      <p class="dp-st" role="status" data-dp="st">${s.st}</p>
      <div class="dp-prog${s.pct == null ? " wait" : ""}" data-dp="bar"><div${s.pct == null ? "" : ` style="width:${(s.pct * 100).toFixed(1)}%"`}></div></div>
      ${n(r.phase === "dl" ? LOCK : IC.clock, `<span data-dp="note">${s.note}</span>`)}</div>`;
  }
  const more = c.need;   // 남은 사진 = PH.filter(dpNeed): 지금 입체로 보여 주고 싶은데 지도가 없는 사진 (이어서 만들 수)
  if (end && DP_STOPS.includes(end.why) && more) {   // 안 될 때 · 멈췄을 때 (A7). 남은 사진이 없으면 보이지 않아요 (12/15 코드 검토 P1-1)
    if (!big) return row("입체로 만들다 멈췄어요", `${more}장 남음 · 눌러서 보기`);
    const did = c.on ? ` 다 된 ${c.on}장은 입체로 움직여요.` : "";
    const msg = end.why === "dl" ? ["AI 모델을 받지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.", "다시 받기"]
      : end.why === "init" ? ["AI를 열지 못했어요. 휴대폰 메모리가 모자랄 수 있어요. 다른 앱을 닫고 다시 눌러 주세요.", "다시 해 보기"]
      : end.why === "lost" ? [`도중에 두 번 멈췄어요. 휴대폰에 부담이 큰 것 같아요. ${end.lighter ? `이번엔 휴대폰에 부담이 덜한 방식으로 이어서 만들어요${dpHave() ? "" : ` (AI 모델 약 ${DP_MODEL.cpu.dl}MB를 더 받아요)`}.` : "다른 앱을 닫고 이어서 만들어 주세요."}${did}`, `이어서 만들기 · ${more}장`]   // 그래픽 칩을 잃었거나 한 장이 끝나지 않은 일이 잇달아 두 번 (12/15 QA P1) · 그래픽 칩 길이었으면 WASM 길로 (2차 UX 결정 1·2)
      : end.why === "space" ? [`휴대폰 저장 공간이 모자라서 입체 사진을 남기지 못했어요. 사진이나 앱을 지워 공간을 비운 뒤 이어서 만들어 주세요.${did}`, `이어서 만들기 · ${more}장`]   // 12/15 코드 검토 P2-2
      : [`${end.why === "cancel" ? "그만뒀어요." : end.why === "crash" ? "지난번에 입체로 만들다 페이지가 다시 열렸어요. 이번엔 휴대폰에 부담이 덜한 방식으로 천천히 만들어요." : "도중에 멈췄어요."}${did}`, `이어서 만들기 · ${more}장`];
    return `<div class="dp-card" id="dpcard">${head("접기", "dpfold")}
      <p class="dp-err">${msg[0]}</p>
      <button type="button" class="btn go" id="dpgo">${msg[1]}</button>
      ${n(LOCK, end.why === "dl" || end.lighter ? DP_SAFE : `${dpFirst()}${DP_SAFE}`)}</div>`;   // WASM 길로 바꿨으면 받을 크기는 위 글에 (결정 2)
  }
  const failed = PH.filter(p => !p.vid && dpWant(p) && !p.dmap && DP_FAILS[p.id]);
  if (S.dp === undefined && !c.on) {   // 처음 (A1 · A2): 무엇 → 시간 → 크기·안전 → 버튼
    if (!big) return row("입체로 움직이기", "사진이 입체처럼 천천히 움직여요", { nw: true });
    const est = dpBoot() + c.todo * dpPer0(), long = est > 600, skip = dpSkipTxt(c);
    const tip = c.all ? `<p class="dp-sub tip">꼭 입체로 보여 주고 싶은 사진만 하려면, 그 사진을 누르고 '입체로'를 고르세요.</p>` : "";
    return `<div class="dp-card" id="dpcard">${head("나중에", "dplater", true)}
      ${dpPvBox("ex")}
      <p class="dp-d">사람은 앞으로, 배경은 뒤로. 사진이 입체처럼 천천히 움직여요.</p>
      ${skip ? n(IC.photo, skip) : ""}
      ${c.all ? n(IC.clock, dpSlow() ? `이 휴대폰에서는 한 장에 ${Math.round(dpPer0())}초쯤, ${dpAfter()}모두 약 ${dpTime(est)} 걸려요. 그동안 다음 단계를 해도 돼요.` : `${dpAfter()}약 ${dpTime(est)} 걸려요. 그동안 다음 단계를 해도 돼요.`) : ""}
      ${n(LOCK, `${dpFirst()}${DP_SAFE}`)}
      ${long ? tip : ""}
      <button type="button" class="btn go" id="dpgo" data-all${c.all ? "" : " disabled"}>${c.all ? `사진 ${c.all}장 전부 입체로${long ? ` · 약 ${Math.round(est / 60)}분` : ""}` : "입체로 만들 사진이 없어요"}</button>
      ${!long && dpSlow() ? tip : ""}</div>`;
  }
  // 켜짐 · 꺼짐 (A5 · A6): 사진 움직임 [그대로 | 입체로]
  const on = S.dp === true, fresh = PH.filter(p => dpNeed(p) && !DP_FAILS[p.id]).length;   // fresh = 아직 한 번도 안 해 본 사진 (한 번 못 만든 사진만 남으면 '다시 해 보기'로, 12/15 UX 검수)
  //   글과 버튼의 숫자는 둘 다 more = 버튼이 넣을 사진 수 (한 번 못 만든 사진도 같이 다시 해요, 12/15 재검토 P2-3)
  // '새로 넣은'은 쓰지 않아요: 멈춘 뒤·저장 못 한 뒤에는 새 사진인지 알 수 없어요 (12/15 QA #5) · 접힌 줄은 펼치기만 해요 (켜고 끄기는 칸 안에서, 12/15 코드 검토 P1-1)
  if (!big) {
    if (on && fresh && !dpHave()) return row(`아직 그대로인 사진 ${more}장`, `눌러서 보기${DP_READY ? "" : ` · AI 모델 약 ${dpModel().dl}MB`}`);
    if (on) return row("입체로 움직이기 · 켜짐", `${c.on}장 입체${c.cut ? ` · 인물만 ${c.cut}장` : ""}${failed.length ? ` · ${failed.length}장 그대로` : ""}`, { on: true });
    return row("입체로 움직이기 · 꺼짐", c.done ? `입체 사진 ${c.done}장은 남겨 뒀어요 · 눌러서 보기` : "눌러서 보기");
  }
  const skip = dpSkipTxt(c, true), fl = failed.filter(p => DP_FAILS[p.id] < 2), nos = failed.map(p => `${PH.indexOf(p) + 1}번`).join("·");
  return `<div class="dp-card" id="dpcard">${head("접기", "dpfold")}
    ${on ? `<p class="dp-ok" role="status">사진 ${c.on}장이 입체로 움직여요</p>` : `<p class="dp-d">사진이 지금은 그대로 움직여요.</p>`}
    ${on && failed.length ? `<p class="dp-sub">${failed.length}장(${nos})은 입체로 ${fl.length ? "만들지 못해서" : "만들 수 없어서"} 그대로 둬요.</p>` : ""}
    ${on && skip ? `<p class="dp-sub">${skip}</p>` : ""}
    ${c.done ? dpPvBox("cycle") : ""}
    <div class="dp-pick"><span>사진 움직임</span><div class="seg" id="dpsw"><button type="button" data-v="0" class="${on ? "" : "on"}" aria-pressed="${!on}">그대로</button><button type="button" data-v="1" class="${on ? "on" : ""}" aria-pressed="${on}">입체로</button></div></div>
    ${on ? "" : `<p class="dp-sub">입체 사진은 지우지 않아요. '입체로'를 누르면 기다리지 않고 바로 돌아와요.</p>`}
    ${on && fresh ? `<p class="dp-sub">아직 그대로인 사진이 ${more}장 있어요.</p>${n(LOCK, `${dpFirst()}${DP_SAFE}`)}<button type="button" class="btn go" id="dpgo">${more}장 입체로 만들기</button>` : ""}
    ${on && fl.length && !fresh ? `<button type="button" class="btn ghost" id="dpretry">${fl.length}장 다시 해 보기</button>` : ""}
    ${on && c.on ? `<button type="button" class="btn ghost dp-see" id="dpsee">${PLAY}<span>영상에서 보기</span></button>` : ""}</div>`;
}
function dpCardBind(){
  const q = s => app.querySelector(s);
  if (q("#dprow")) q("#dprow").onclick = () => { DP_OPEN = true; stepPhotos(); };   // 펼치기만 해요 (사진 움직임은 칸 안 [그대로 | 입체로]에서, 12/15 코드 검토 P1-1)
  if (q("#dplater")) q("#dplater").onclick = () => { S.dpFold = true; DP_OPEN = false; save(); stepPhotos(); };
  if (q("#dpfold")) q("#dpfold").onclick = () => { S.dpFold = true; DP_OPEN = false; if (DP_END && DP_END.why === "done") DP_END = null; save(); stepPhotos(); };
  if (q("#dpstop")) q("#dpstop").onclick = () => dpStop("cancel");
  // '사진 N장 전부 입체로'(처음 칸)만 사진 움직임을 켜요. 이어서 만들기·다시 받기·n장 입체로 만들기는 지금 고른 대로 남은 사진만
  if (q("#dpgo")) q("#dpgo").onclick = () => { DP_OPEN = true; dpStart(q("#dpgo").hasAttribute("data-all") ? "all" : "more"); };
  if (q("#dpretry")) q("#dpretry").onclick = () => { DP_OPEN = true; DP_END = null; dpStart("more"); };
  if (q("#dpsee")) q("#dpsee").onclick = () => { dpSeeAt(null); jump(5); };
  app.querySelectorAll("#dpsw button").forEach(b => b.onclick = () => {
    const v = b.dataset.v === "1"; if (v === (S.dp === true)) return;
    S.dp = v; save();
    if (v) dpKick(null, "more");
    stepPhotos();
  });
  dpMount();
}
// '영상에서 보기': 5단계 미리 보기를 그 사진(없으면 첫 입체 사진)의 장면부터. history에 쌓아서 '이전' = 돌아오기
function dpSeeAt(i){
  if (i == null) i = PH.findIndex(dpEff);
  if (i < 0) return;
  try { const P = planNow(tpl(), data(), curBuf()), g = P.segs.find(s => s.kind === "photo" && (s.i === i || s.j === i)); RESUME_AT = g ? g.start + .02 : null; } catch (e) {}
}

// ----- 사진 하나 (A8): 이 사진은 영상에서 [그대로 | 입체로 | 인물만] — 인물만 오려 내기 칸 자리에 -----
function dpLookOf(p){ return cutOn(p) || (DP_LOOK && DP_LOOK.pid === p.id && !p.vid) ? "cut" : dpWant(p) ? "dp" : "flat"; }
function dpLookRow(p, label){
  const v = dpLookOf(p), wait = v === "dp" ? !p.dmap : v === "cut" ? !cutOn(p) : false;
  const b = (k, ic, t) => `<button type="button" data-look="${k}" class="${v === k ? (wait ? "on wait" : "on") : ""}" aria-pressed="${v === k}">${ic}<span>${t}</span></button>`;
  return `<p class="pt-label dp-lh"><b>${label}</b><span>${CUTOUT_ON ? "셋 중 하나" : "둘 중 하나"}</span></p>
    <div class="look${CUTOUT_ON ? "" : " two"}" role="group" aria-label="${label}">${b("flat", IC.photo, "그대로")}${b("dp", IC.cube, "입체로")}${CUTOUT_ON ? b("cut", IC.person, "인물만") : ""}</div>`;
}
// 고른 것 아래 한 줄·칸. ed = 편집 창 안인지 (편집 창에서는 '영상에서 보기' 대신 위 화면의 '움직임 보기')
function dpLookPane(i, front, ed){
  const p = PH[i], v = dpLookOf(p), keep = [];
  if (v !== "dp" && p.dmap) keep.push("입체 사진은 남겨 둬요. '입체로'를 누르면 기다리지 않고 바로 돌아와요.");   // D-47
  if (v !== "cut" && p.mask) keep.push("오려 낸 사진은 남겨 둬요. '인물만'을 누르면 기다리지 않고 바로 돌아와요.");   // D-46
  const keepHtml = keep.map(t => `<p class="pt-hint">${t}</p>`).join("");
  if (v === "flat") return keepHtml;
  if (v === "cut") return (ed ? "" : dpCutPane(i, front)) + keepHtml;
  // 입체로
  if (p.dmap) return (ed ? `<p class="pt-hint">얼굴이나 손이 늘어나 보이면 '그대로'를 골라 주세요.</p>`   // D-50
    : `<button type="button" class="dp-line" id="dplsee"><span>사람은 앞으로, 배경은 뒤로 움직여요.</span><b>${PLAY}영상에서 보기</b></button>`) + keepHtml;   // D-42
  if (DP_EP === "none") return `<p class="dp-err">${DP_WHY === "crash" ? "이 휴대폰에서는" : "이 브라우저에서는"} 입체로 만들 수 없어요.</p>` + keepHtml;
  if (DP && DP.pid === p.id) { const s = dpStatus(DP), w = DP.phase === "dl" && s.pct != null;   // D-44
    return `<div class="dp-pane"><p class="dp-st" role="status">이 사진을 입체로 만드는 중…</p><div class="dp-prog${w ? "" : " wait"}" data-dp="pbar"><div${w ? ` style="width:${(s.pct * 100).toFixed(1)}%"` : ""}></div></div><p class="pt-hint" data-dp="st">${s.st}</p></div>` + keepHtml; }
  const f = DP_FAILS[p.id] || 0;
  if (DP && DP.q && DP.q.has(p.id) && !DP.skip.has(p.id) && f < 2) return `<p class="pt-hint dp-wait">다른 사진을 만드는 중이에요. 차례가 오면 이 사진도 만들어요.</p>` + keepHtml;   // D-45 (이 줄에 넣어 둔 사진)
  if (f >= 2) return `<p class="dp-err">이 사진은 입체로 만들 수 없어서 그대로 둬요.</p>` + keepHtml;   // D-48 (두 번째부터)
  if (DP) return `${f === 1 ? `<p class="dp-err">이 사진은 입체로 만들지 못했어요.</p>` : ""}<p class="pt-hint dp-wait">다른 사진을 만드는 중이에요. 끝나면 이 사진도 만들 수 있어요.</p>` + keepHtml;   // 줄에 없는 사진 (12/15)
  if (f === 1) return `<div class="dp-pane"><p class="dp-err">이 사진은 입체로 만들지 못했어요.</p><button type="button" class="btn ghost" id="dplgo">다시 해 보기</button></div>` + keepHtml;   // D-48
  return `<div class="dp-pane"><p class="dp-d">이 사진만 입체로 만들어요.</p><p class="dp-n">${LOCK}<span>${dpFirst()}${DP_SAFE}</span></p>
    <button type="button" class="btn go" id="dplgo">${dpHave() ? "입체로 만들기" : "받고 입체로 만들기"}</button>${ed ? "" : `<p class="pt-hint">사진이 많으면 목록 위 '사진 전부 입체로'가 편해요.</p>`}</div>` + keepHtml;   // D-43
}
// '인물만'을 골랐을 때: 오려 내기 칸의 내용(머리줄 없이, 원래 id 그대로). 다 오려 냈으면 한 줄 + 바탕색 (P1-1: 큰 '원래 사진 | 오려 낸 사진' 그림은 셋 중 하나 칸이 대신해요)
//   P3-6: 26MB·사진 안전 안내를 버튼 위로 · P2-1: 칸 안 버튼은 분홍(아래 '다음'만 검정) · P3-5: '견주기'는 편집 창에서 움직임까지
function dpCutPane(i, front){
  const p = PH[i], mine = !!(CUT && CUT.pid === p.id), busy = !!(CUT || (DP && DP.pid)) && !mine, pr = sceneOf(i).length === 2;
  const msg = CUT_MSG && CUT_MSG.pid === p.id && !CUT_MSG.ok ? `<p class="cut-err" role="status">${esc(CUT_MSG.text)}</p>` : "";
  const box = h => `<div class="cutbox dp-cutpane">${h}</div>`;
  if (mine) return box(cutRunHtml("cutstop", true));
  if (cutOn(p)) {
    const pal = tpl().duoBg || [], bgi = Math.min(Math.max(0, pal.length - 1), Math.max(0, (front.duo && front.duo.bg) | 0));
    return box(`<button type="button" class="dp-line ok" id="cutsee"><span>✓ 인물만 오려 냈어요</span><b>${PLAY}움직임 크게 보기</b></button>
      ${CUT_MSG && CUT_MSG.pid === p.id && CUT_MSG.ok ? `<p class="pt-hint">마음에 안 들면 '그대로'를 눌러 주세요.</p>` : ""}
      ${pal.length ? `<p class="pt-label"><b>사람 뒤 바탕색</b><span id="cutbgn">${esc(pal[bgi].name)}</span></p>
      <div class="sws" id="cutbg">${pal.map((c, k) => `<button type="button" data-k="${k}" class="${k === bgi ? "on" : ""}" style="--c:${c.c}" aria-label="바탕색 ${esc(c.name)}"></button>`).join("")}</div>` : ""}`);
  }
  if (CUT_MSG && CUT_MSG.pid === p.id && (CUT_MSG.why === "none" || CUT_MSG.why === "all")) return box(`${msg}<p class="pt-hint">사람이 크고 또렷하게 나온 사진에서 잘 돼요.</p><button type="button" class="btn ghost" id="cutgo"${busy ? " disabled" : ""}>다시 해 보기</button>`);
  return box(`<p class="cut-d">사진에서 사람만 남기고 배경을 지워요. 영상에서는 사람 뒤에 깔끔한 바탕색이 깔려요.</p>${msg}
    <p class="cut-n">${LOCK}<span>${busy ? "다른 사진을 만드는 중이에요. 끝나면 누를 수 있어요." : `${cutFirst()} ${CUT_SAFE}`.trim()}</span></p>
    <button type="button" class="btn go" id="cutgo"${busy ? " disabled" : ""}>${pr ? `${i + 1}번 사진에서 ` : "이 사진에서 "}인물만 오려 내기</button>`);
}
// 셋 중 하나를 눌렀을 때 (목록·편집 창 같이). 다른 쪽 결과(깊이 지도·오려 낸 그림)는 지우지 않아요
function dpLookSet(p, k){
  const was = dpLookOf(p);
  if (k === was && !(k === "cut" && !cutOn(p) && CUT_MSG && CUT_MSG.pid === p.id)) return false;
  CUT_MSG = null;
  if (k === "cut") {
    if (p.mask) { cutSet(p, true); DP_LOOK = null; }
    else { DP_LOOK = { pid: p.id }; if (!CUT && !DP && CUT_SAVED) cutStart(p); }   // 모델이 있으면 누르자마자 오려 내요 (처음엔 안내를 먼저)
    return true;
  }
  DP_LOOK = null;
  if (cutOn(p)) cutSet(p, false);
  if (k === "dp") p.dp = S.dp === true ? undefined : "on";
  else p.dp = S.dp === true ? "off" : undefined;
  if (p.dp === undefined) delete p.dp;
  savePhoto(p);
  if (k === "dp" && !p.dmap) { if (DP) dpAdd([p].filter(dpNeed)); else if (dpHave()) dpStart("one", p); }   // 도는 줄이 있으면 그 끝에 (모델을 받는 중이어도) · 모델이 있으면 묻지 않고 바로 (이 사진만)
  return true;
}
function dpLook(i, front){   // 아래 칸은 도구 칸(순서·바꾸기 …)이 열려 있지 않을 때만 — 칸이 화면보다 커지지 않게 (P1-1)
  const p = PH[i], pr = sceneOf(i).length === 2;
  return `<div class="dp-look">${dpLookRow(p, pr ? `${i + 1}번 사진은 영상에서` : "이 사진은 영상에서")}${!TAB || TAB === "cut" ? dpLookPane(i, front, false) : ""}</div>`;
}
// P1-1: 사진 도구 칸이 화면(아래 단계 버튼 위)보다 크면 칸 안에서 굴러가게. 작으면 아무것도 안 바꿔요
function dpFitTools(){
  const el = app.querySelector(".photo-tools"); if (!el) return;
  el.classList.toggle("pt-scroll", el.scrollHeight > innerHeight - 98);
}
function dpLookBind(i, front){
  const p = PH[i], q = s => app.querySelector(s);
  // 셋 중 하나를 누르면 그 아래 칸이 열려요 (열려 있던 순서·바꾸기 같은 도구 칸은 닫혀요 — 오려 내기 칸을 열 때와 같아요)
  app.querySelectorAll(".dp-look [data-look]").forEach(b => b.onclick = () => { const ch = dpLookSet(p, b.dataset.look); if (ch || TAB !== "cut") { TAB = "cut"; stepPhotos(); } });
  if (q("#dplgo")) q("#dplgo").onclick = () => { if (!DP) { DP_END = DP_END && DP_END.why === "done" ? DP_END : null; dpStart("one", p); } };
  if (q("#dplsee")) q("#dplsee").onclick = () => { dpSeeAt(i); jump(5); };
  if (q("#cutgo")) q("#cutgo").onclick = () => cutStart(p);
  if (q("#cutstop")) q("#cutstop").onclick = () => cutStop();
  if (q("#cutsee")) q("#cutsee").onclick = () => editPhoto(i, { play: true });   // P3-5: 큰 화면에서 움직임 그대로 견주기
  app.querySelectorAll("#cutbg button").forEach(b => b.onclick = () => { setDuo(front, { bg: +b.dataset.k }); CUT_MSG = null; stepPhotos(); });
}

// ----- 다른 단계 위쪽 띠 (A10): '새 기능' 띠 자리. 2단계에서는 칸이 있으니 안 보여요 -----
function dpBand(n){
  if (!DEPTH_ON || n === 2) return "";
  if (DP) { const s = dpStatus(DP); return `<button type="button" class="dp-slim" data-dpgo="2">${IC.cube}<b data-dp="band">${s.band}</b><span class="more">보기 ›</span><span class="bar" data-dp="frac" style="width:${(s.frac * 100).toFixed(1)}%"></span></button>`; }
  if (DP_BAND === "done") {   // 다 됨: 지금 있는 지도만 세요. 사진 움직임이 '그대로'면 그렇다고 (12/15 코드 검토 P1-1)
    DP_BAND = "shown"; const c = dpCounts();
    if (S.dp === false) return c.done ? `<button type="button" class="dp-slim" data-dpgo="2">${IC.cube}<b class="dp-2l">✓ 입체 사진 ${c.done}장을 만들었어요 · 영상은 지금 '그대로'예요</b><span class="more">보기 ›</span></button>` : "";
    return c.on ? `<button type="button" class="dp-slim" data-dpgo="5">${IC.cube}<b>✓ 사진 ${c.on}장이 입체로 움직여요</b><span class="more">보기 ›</span></button>` : "";
  }
  if (DP_END && DP_STOPS.includes(DP_END.why) && DP_END.why !== "cancel" && dpCounts().need) return `<button type="button" class="dp-slim" data-dpgo="2">${IC.cube}<b>입체로 만들다 멈췄어요</b><span class="more">보기 ›</span></button>`;
  return "";
}
// 띠를 그 자리에서 바꿔요 (만드는 중 → 다 됨 · 멈춤)
function dpBandDraw(){
  if (!DEPTH_ON || ED) return;
  const el = app.querySelector(".dp-slim"), nav = app.querySelector("nav.steps");
  if (!nav || S.step === 2 || S.step < 1 || S.step > 5) return;
  const h = dpBand(S.step);
  if (el) { if (h) el.outerHTML = h; else el.remove(); }
  else if (h) { const ns = app.querySelector(".news.slim"); if (ns) ns.remove(); nav.insertAdjacentHTML("afterend", h); }
}

// ----- 5단계 (A11 · A12 · D-64): 영상 바로 아래 '사진 움직임 [그대로 | 입체로]' -----
function dpS5(){
  const on = S.dp === true || DP_ASK === "s5", c = dpCounts();
  let h = `<div class="dp-pick s5"><span>사진 움직임</span><div class="seg" id="dpsw5"><button type="button" data-v="0" class="${on ? "" : "on"}" aria-pressed="${!on}">그대로</button><button type="button" data-v="1" class="${on ? "on" : ""}" aria-pressed="${on}">입체로${S.dp === undefined ? NEWTAG : ""}</button></div></div><div id="dps5n">${dpS5NotesHtml()}</div>`;
  if (DP_ASK === "s5") {
    if (DP_EP === "none") h += `<div class="dp-ask"><p>${DP_WHY === "crash" ? "이 휴대폰에서는" : "이 브라우저에서는"} 입체로 만들 수 없어요.</p><button type="button" class="btn ghost" id="dps5no">닫기</button></div>`;
    else h += `<div class="dp-ask"><p>사진 ${c.todo}장을 입체로 만들어요 · ${dpAfter()}약 ${dpTime(dpBoot() + c.todo * dpPer0())}</p><p class="dp-n">${LOCK}<span>${dpFirst()}${DP_SAFE}</span></p>
      <div class="dp-two"><button type="button" class="btn go" id="dps5go">${dpHave() ? "시작하기" : "받고 시작하기"}</button><button type="button" class="btn ghost" id="dps5no">그만두기</button></div></div>`;
  }
  return h;
}
function dpS5NotesHtml(){
  const out = [], sep = PH.filter(p => !p.vid && !cutOn(p) && p.dp && (p.dp === "on") !== (S.dp === true)).length;
  if (DP) out.push(`<p class="dp-note" data-dp="s5">${dpStatus(DP).s5}</p>`);
  else if (DP_END && DP_STOPS.includes(DP_END.why) && dpCounts().need) out.push(`<p class="dp-note">입체로 만들다 멈췄어요. 2단계 '사진'에서 이어서 만들 수 있어요.</p>`);
  else if (!DP_ASK && dpCounts().done) out.push(`<p class="dp-note sub">재생하면서 번갈아 눌러 보면 차이가 보여요.</p>`);   // 멈춘 그림에서는 차이가 거의 안 보여요 (12/15 UX 검수)
  if (sep && (S.dp === true || PH.some(p => p.dp === "on"))) out.push(`<p class="dp-note sub">따로 고른 사진 ${sep}장은 고른 대로 보여요.</p>`);
  return out.join("");
}
function dpS5Notes(){ const el = app.querySelector("#dps5n"); if (el) el.innerHTML = dpS5NotesHtml(); }
function dpS5Draw(){
  const el = app.querySelector("#dps5"); if (!el) return;
  el.innerHTML = dpS5(); dpS5Bind();
  const ask = app.querySelector("#dpask"); if (ask) { ask.innerHTML = dpAskHtml(); dpAskBind(); }
}
function dpS5Bind(){
  const q = s => app.querySelector(s);
  app.querySelectorAll("#dpsw5 button").forEach(b => b.onclick = () => {
    const v = b.dataset.v === "1";
    if (!v) { DP_ASK = ""; DP_THEN_MAKE = false; if (S.dp === true) { S.dp = false; save(); } dpS5Draw(); dpRedraw(); return; }   // 묻던 것('make'·'wait')도 닫아요: '그대로'면 기다릴 것이 없어요 (12/15 UX 2차)
    if (S.dp === true) return;
    if (DP || !PH.some(dpNeedIf) || (dpHave() && DP_EP !== "none")) { S.dp = true; save(); DP_ASK = ""; dpKick(null, "more"); dpS5Draw(); dpRedraw(); return; }   // 다 됐거나 모델이 있으면 바로
    DP_ASK = "s5"; dpS5Draw();   // 처음이면 바로 아래 받기 안내 (묻지 않고 받지 않아요)
  });
  if (q("#dps5go")) q("#dps5go").onclick = () => { DP_ASK = ""; S.dp = true; save(); DP_END = null; dpStart("all"); dpS5Draw(); dpRedraw(); };
  if (q("#dps5no")) q("#dps5no").onclick = () => { DP_ASK = ""; dpS5Draw(); };
}
// 사진 움직임을 '입체로'로 바꾸면 깊이 지도를 만들어야 할 사진 (S.dp와 상관없이)
const dpNeedIf = p => DEPTH_ON && !p.vid && !cutOn(p) && p.dp !== "off" && !p.dmap && (DP_FAILS[p.id] || 0) < 2;
// 미리 보기를 지금 자리에서 다시 그려요 (켜고 끄기는 그릴 때 보는 값이라 다시 풀지 않아요)
function dpRedraw(){ if (PLAYER && !PLAYER.playing) PLAYER.seek(PLAYER.time()); dpS5Notes(); const fx = app.querySelector("[data-dp='fx']"); if (fx) { const n = dpCounts().on; fx.textContent = n ? `입체 ${n}장 · ` : ""; } }
// '동영상 만들기'를 눌렀는데 아직 만드는 중 (D-64)
function dpAskHtml(){
  if (DP_ASK === "make" && DP) { const c = dpCounts(), s = dpStatus(DP); return `<div class="dp-ask"><p>아직 입체로 만드는 중이에요 (<span data-dp="ask">${s.n} / ${s.tot}장 · ${s.lt.replace("약 ", "약\u00a0")}</span>).</p>
    <div class="dp-two"><button type="button" class="btn go" id="dpthen">다 되면 만들기</button><button type="button" class="btn ghost" id="dpnow">지금 만들기</button></div>
    <p class="dp-sub">지금 만들면 다 된 <span data-dp="askon">${c.on}</span>장만 입체로 움직여요.</p></div>`; }
  if (DP_ASK === "wait" && DP) { const s = dpStatus(DP); return `<div class="dp-ask"><p>다 되면 바로 동영상 만들기를 시작해요. 화면을 켠 채로 이 화면에서 기다려 주세요.</p>
    <p class="dp-st" role="status" data-dp="st">${s.st}</p><div class="dp-prog${s.pct == null ? " wait" : ""}" data-dp="bar"><div${s.pct == null ? "" : ` style="width:${(s.pct * 100).toFixed(1)}%"`}></div></div>
    <button type="button" class="btn ghost" id="dpnow">지금 만들기</button></div>`; }
  return "";
}
function dpAskBind(){
  const q = s => app.querySelector(s);
  if (q("#dpthen")) q("#dpthen").onclick = () => { DP_THEN_MAKE = true; DP_ASK = "wait"; if (DP) dpWakeOn(DP); dpS5Draw(); dpAskShow(); };
  if (q("#dpnow")) q("#dpnow").onclick = () => { DP_THEN_MAKE = false; DP_ASK = ""; dpStop("make"); dpS5Draw(); makeIt(); };
}

// 묻는 칸을 아래에 붙어 있는 버튼 줄(.navbar)에 가리지 않는 자리까지 올려 보여요 (12/15 UX 검수: scrollIntoView만으로는 버튼 줄 뒤에 숨었어요)
function dpAskShow(){
  const a = app.querySelector("#dpask .dp-ask"); if (!a) return;
  const nb = app.querySelector(".navbar"), r = a.getBoundingClientRect(), low = innerHeight - (nb ? nb.offsetHeight : 0) - 12;
  const dy = r.bottom > low ? Math.min(r.bottom - low, r.top - 12) : r.top < 12 ? r.top - 12 : 0;
  if (dy) window.scrollBy({ top: dy, behavior: reduce ? "auto" : "smooth" });
}

// ----- AI 모델 칸 (A13): 두 모델을 한 칸에, 버튼 하나로 둘 다 지워요 (지금 '인물만 오려 내기' 칸 자리) -----
function aiBox(where){
  if (CUT || DP) return "";
  const rows = [];
  if (DP_SAVED && (DP_SAVED.gpu || DP_SAVED.cpu)) rows.push(["입체로 움직이기", DP_SAVED.gpu ? DP_MODEL.gpu.mb : DP_MODEL.cpu.mb]);
  if (CUTOUT_ON && CUT_SAVED) rows.push(["인물만 오려 내기", CUT_MODEL.mb]);
  if (!rows.length) return CUT_GONE === "ok" || DP_GONE === "ok" ? `<div class="cut-model"><p class="cut-gone" role="status">✓ 휴대폰에서 AI 모델을 지웠어요. 입체 사진·오려 낸 사진은 그대로 남아 있어요. 다시 쓰면 새로 받아요.</p></div>` : "";
  return `<div class="cut-model">
      <p class="mm-t">이 휴대폰에 저장된 AI 모델</p>
      <ul class="mm-l">${rows.map(([t, mb]) => `<li>${t}<span>${mb}MB</span></li>`).join("")}</ul>
      <p class="pt-hint">다 쓴 뒤에는 지워서 휴대폰 공간을 비워 주세요. 이미 만든 입체 사진·오려 낸 사진은 그대로 남아요.</p>
      <button type="button" class="cut-wipe" id="cutwipe">${IC.trash16}AI 모델 지우기 (${rows.reduce((s, r) => s + r[1], 0)}MB)</button>
      ${CUT_GONE === "fail" || DP_GONE === "fail" ? `<p class="cut-err">지우지 못했어요. 다시 눌러 주세요.</p>` : ""}
    </div>`;
}
function aiBind(redraw){
  const b = app.querySelector("#cutwipe"); if (!b) return;
  b.onclick = async () => {
    b.disabled = true; b.textContent = "지우는 중…";
    if (CUT_SAVED) await cutWipe();
    await dpWipe();
    const [cv, dv] = [await cutSaved(), await dpSavedCheck()];
    CUT_SAVED = cv === true; DP_SAVED = dv;
    const left = CUT_SAVED || !!(dv && (dv.gpu || dv.cpu));
    CUT_GONE = DP_GONE = left ? "fail" : "ok";
    redraw();
  };
}

// ===== 글 =====
const tpl = () => TEMPLATES.find(x => x.key === S.tpl) || TEMPLATES[0];
// 사귄 날로 채우는 말: {만난해} 2019 · {연애} 5년(1년 안 되면 8개월) · {일수} 1,234 (사귄 날부터 예식 날까지, 예식 날을 안 쓰면 오늘까지)
function ymd(s){ const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d); }
function fillWord(w){
  if (typeof w === "string") return w;
  if (!S.met) return w.alt;
  const today = new Date(), met = ymd(S.met), end = S.date ? ymd(S.date) : new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((end - met) / 864e5) + 1;
  if (!(days > 0)) return w.alt;
  const months = (end.getFullYear() - met.getFullYear()) * 12 + end.getMonth() - met.getMonth() - (end.getDate() < met.getDate() ? 1 : 0);
  const span = months >= 12 ? `${Math.floor(months / 12)}년` : `${Math.max(1, months)}개월`;
  return w.t.replace(/\{만난해\}/g, met.getFullYear()).replace(/\{연애\}/g, span).replace(/\{일수\}/g, days.toLocaleString("ko-KR"));
}
const pickOf = (arr, i) => fillWord(arr[((i % arr.length) + arr.length) % arr.length]);
function lineOf(id){
  for (const k of ["open", "thanks", "parents", "close"]) if (id === k) return S[k + "Edit"] != null ? S[k + "Edit"] : pickOf(WORDS[k], S[k]);
  const x = S.story[+id.slice(5)];
  return x.edit != null ? x.edit : pickOf(WORDS.story, x.pick);
}
function data(){
  return { groom: S.groom.trim(), bride: S.bride.trim(), groomEn: S.groomEn.trim().toUpperCase(), brideEn: S.brideEn.trim().toUpperCase(),
    date: S.date, time: S.time, venue: S.venue.trim(),
    open: [lineOf("open"), ""], story: S.story.map((x, i) => x.on ? { text: lineOf("story" + i) } : null).filter(x => x && x.text.trim()),
    captions: PH.map(p => p.caption || ""),
    intro: S.introOn ? { groom: S.introGroom.trim(), bride: S.introBride.trim() } : null,
    parents: S.parentsOn ? lineOf("parents") : "", thanks: S.thanksOn ? lineOf("thanks") : "", close: lineOf("close") };
}
function sampleText(d){
  return [d.groom, d.bride, d.groomEn, d.brideEn, d.venue, ...d.open, ...d.story.map(s => s.text), d.intro ? d.intro.groom + d.intro.bride : "", d.parents, d.thanks, d.close,
    "민준 서연 신랑 신부 0123456789 .,:·#♥& ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 년 월 일 요일 오전 오후 시 분"].join(" ");
}
const mmss = s => { const t = Math.round(s); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
const lenKo = s => { const t = Math.round(s), m = Math.floor(t / 60), r = t % 60; return m ? `${m}분${r ? ` ${r}초` : ""}` : `${r}초`; };

// ===== 화면 이동 (휴대폰 뒤로 가기 = 한 화면 전) =====
const $ = s => app.querySelector(s);
let ED = null;       // 열린 사진 편집 창 { close }
let MAKING = null;   // 만드는 중 화면 { hint }
function stopAll(){
  previewJob++;      // 준비 중이던 미리 보기는 버려요
  if (PLAYER) { PLAYER.destroy(); PLAYER = null; }
  if (CUR && CUR.bank) { CUR.bank.close(); }
  CUR = null;
  PREV.pause();
}
function go(step){
  stopAll(); SEL = -1;
  S.step = step; save();
  history.pushState({ step }, "");
  render(); window.scrollTo(0, 0);
}
window.addEventListener("popstate", e => {
  // 만드는 중에는 뒤로 가지 않아요 (그만 만들기로 멈춰요)
  if (MAKING) { history.pushState({ step: 5 }, ""); MAKING.hint(); return; }
  // 사진 편집 창만 닫고, 보던 목록 위치·고른 사진은 그대로
  if (ED) {
    const st = e.state && e.state.step;
    ED.close(); ED = null;
    if (JUMP != null) { const k = JUMP; JUMP = null; if (k !== S.step) { jump(k); return; } }   // 새 기능 안내에서 "해 보기"를 눌렀으면 그 단계로
    if (st === S.step) { if (S.step === 2) stepPhotos(); else if (S.step === 5) preview(); return; }
  }
  stopAll(); SEL = -1;
  S.step = e.state && e.state.step != null ? e.state.step : 0;
  if (S.step === 6 && !RESULT) S.step = 5;
  if (S.step !== 6) save();
  render(); window.scrollTo(0, 0);
});
function render(){
  if (DEPTH_ON && S.step !== 2) DP_OPEN = false;   // 입체 칸: 다른 단계에 다녀오면 다시 접힌 줄로 (12/15)
  if (DEPTH_ON && DP_THEN_MAKE && S.step !== 5) { DP_THEN_MAKE = false; if (DP_ASK === "wait") DP_ASK = ""; DP_THEN_OFF = true; }   // 5단계를 떠나면 '다 되면 만들기'는 취소 — 다음 화면 위에 한 줄로 알려요 (12/15 QA #6)
  const f = [home, stepTpl, stepPhotos, stepWords, stepMusic, stepMake, done][S.step || 0] || home;
  if (f !== home) { document.body.classList.remove("is-cover"); app.className = "wrap"; }
  f();
}
// ===== 새 기능 알림 (11/9): 첫 화면과 단계 화면 위에 작게. 닫으면 이 휴대폰에서 다시 안 보여요 — 예전에 링크를 받은 분도 새 기능을 알 수 있게 =====
// 다음 업데이트 때는 v를 바꾸고 글을 고치면 다시 한 번 보여요. 만들던 단계로 바로 들어가는 분은 첫 화면을 안 거치니 단계 화면(topBar)에도 넣어요
// 11/11 손질: 긴 글 한 덩어리 대신 ① 첫 화면에는 기능마다 그림 + 한 줄(뭐가 좋은지) ② 단계 화면에는 한 줄짜리 띠 → 누르면 안내 창(어떻게 쓰는지 + "○단계에서 해 보기")
const NEWS = { v: DEPTH_ON ? "v4-1" : CUTOUT_ON ? "v3-1" : "v2-3", title: "새 기능" };   // 개수는 안 적어요: 릴스 대본은 "네 가지 + 영상 길이"라서 숫자가 어긋나 보여요 (11/11 사회자님 "추천대로")   // 1차(11/9): "duo-1" 한 장면에 사진 두 장, 2차 초안(11/10): "v2-1" 글 한 덩어리
// k: 그림(IC), step: 그 기능이 있는 단계, good: 뭐가 좋은지, how: 어떻게 쓰는지 (사회자님 문구 검토 대상)
const FEATS = [
  ...(DEPTH_ON ? [{ k: "cube", step: 2, dp: true, name: "입체로 움직이기", good: "사람은 앞으로, 배경은 뒤로. 사진이 입체처럼 천천히 움직여요.", get how(){ return `사진을 넣으면 사진 목록 위에 '사진 전부 입체로'가 생겨요. 처음 한 번만 ${dpModelObj()} 받아요.`; } }] : []),   // 12/15, DEPTH_ON일 때만 맨 위에 (안내 창 안에서는 예시가 움직여요)
  ...(CUTOUT_ON ? [{ k: "person", step: 2, name: "인물만 오려 내기", good: "배경을 지우고 사람만 남겨요. 배경이 어수선한 사진도 깔끔해져요.", how: DEPTH_ON ? "사진을 누르고 '인물만'을 눌러요. 마음에 안 들면 '그대로'를 누르면 돼요." : "사진을 누르고 '인물만 오려 내기'를 눌러요. 마음에 안 들면 '원래 사진'을 누르면 돼요." }] : []),   // 11/25, CUTOUT_ON일 때만 (공개하면 알림도 같이 켜져요)
  { k: "beat", step: 4, name: "박자에 맞춰 넘기기", good: "노래 박자에 사진이 착착 바뀌어요.", how: "음악을 넣으면 저절로 켜져요. 내 사진으로 미리 느껴 볼 수 있어요." },
  { k: "clip", step: 2, name: "폰 영상 넣기", good: "움직이는 장면이 3~5초씩 들어가요.", how: "'영상 넣기'를 누르면 바로 들어가요. 긴 영상은 쓸 부분만 골라요." },
  { k: "duo", step: 2, name: "한 장면에 사진 두 장", good: "어릴 적 사진을 하트·원 프레임에 나란히 놓을 수 있어요.", how: "사진을 누르고 '두 장'에서 묶어요. 모양은 '프레임'에서 골라요(한 장에도 돼요)." },
  { k: "sort", step: 2, name: "찍은 날짜순 정렬", good: "옛날 사진부터 차례로, 버튼 하나로 줄 세워요.", how: "사진을 넣고 '찍은 날짜순으로 정렬'을 눌러요." },
  { k: "len", step: 4, name: "영상 길이 고르기", good: "1분짜리 인스타용도 만들 수 있어요.", how: "30초·1분·3분 중에 고르고, 음악의 어느 부분을 쓸지 정해요." }
];
const NEWS_KEY = "nowShowing.news";
const newsSeen = () => { try { return localStorage.getItem(NEWS_KEY) === NEWS.v; } catch (e) { return true; } };   // 저장이 안 되는 브라우저에선 매번 뜨지 않게 아예 안 보여요
const newsDone = () => { try { localStorage.setItem(NEWS_KEY, NEWS.v); } catch (x) {} const n = app.querySelector(".news.slim"); if (n) n.remove(); };
const newsBar = () => newsSeen() ? "" : `<div class="news slim" role="status"><button type="button" id="newsopen"><span class="new">NEW</span><b>${esc(NEWS.title)}</b><span class="more">어디 있는지 보기 ›</span></button><button type="button" id="newsx" aria-label="알림 닫기">×</button></div>`;
// 첫 화면: 시작 버튼 아래에 늘 보여요 (처음 온 분에게는 "이런 것도 돼요" 목록)
const newsCard = () => { const li = f => `<li>${IC[f.k]}<p><b>${esc(f.name)}</b>${esc(f.good)}</p></li>`;   // 입체로 움직이기(12/15)는 따로 맨 위 목록 하나로 (뒤 목록의 첫 줄 모양이 그대로이게)
  return `<div class="news list"><p class="news-h"><span class="new">NEW</span><b>${esc(NEWS.title)}</b></p>${FEATS.some(f => f.dp) ? `<ul class="feats dp-feat">${FEATS.filter(f => f.dp).map(li).join("")}</ul>` : ""}<ul class="feats">${FEATS.filter(f => !f.dp).map(li).join("")}</ul></div>`; };
// 새 기능 안내 창: 기능마다 그림 · 뭐가 좋은지 · 어떻게 쓰는지 · 그 단계로 가는 버튼. 닫기 = 뒤로 가기 (사진 편집 창과 같은 방식)
let JUMP = null;   // 안내 창을 닫고 갈 단계
function jump(k){
  if (ADDING || MAKING) return;
  if (k > 2 && !PH.length) { if (S.step !== 2) go(2); say("사진을 먼저 넣어 주세요. 그러면 다음 단계로 갈 수 있어요.", "#busy"); return; }
  if (k !== S.step) go(k);
}
function openGuide(){
  if (ED || ADDING || MAKING) return;
  if (PLAYER && PLAYER.playing) PLAYER.pause();
  PREV.pause();
  const box = document.createElement("div");
  box.className = "editor guide"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "새 기능 안내");
  box.innerHTML = `<div class="in">
    <div class="ed-top"><b>${esc(NEWS.title)}</b><button type="button" class="text-btn" id="gdx">닫기</button></div>
    ${FEATS.map(f => `<div class="feat${f.dp ? " dp-feat" : ""}">${IC[f.k]}<div><b>${esc(f.name)}</b><p class="good">${esc(f.good)}</p>${f.dp ? dpPvBox("ex") : ""}<p class="how">${esc(f.how)}</p>
      <button type="button" class="btn ghost" data-jump="${f.step}">${f.step}단계 '${STEP_NAMES[f.step - 1]}'에서 해 보기</button></div></div>`).join("")}
    <button type="button" class="btn main" id="gdok">닫기</button></div>`;
  document.body.appendChild(box); document.body.style.overflow = "hidden";
  if (DEPTH_ON) dpMount(box);   // 입체로 움직이기 예시가 안내 창 안에서 움직여요 (12/15)
  history.pushState({ step: S.step, ed: 1 }, "");
  let over = false;
  const finish = () => { if (over) return; over = true; box.remove(); document.body.style.overflow = ""; };
  ED = { close: finish };
  // 뒤로 가기 신호가 안 오는 브라우저에서도 창이 닫히게 조금 기다렸다 직접 닫아요
  const leave = k => { JUMP = k; history.back(); setTimeout(() => { if (over) return; if (ED && ED.close === finish) ED = null; finish(); const j = JUMP; JUMP = null; if (j != null) jump(j); }, 1200); };
  box.querySelector("#gdx").onclick = box.querySelector("#gdok").onclick = () => leave(null);
  box.querySelectorAll("[data-jump]").forEach(b => b.onclick = () => leave(+b.dataset.jump));
  newsDone();   // 한 번 열어 봤으면 띠는 다시 안 보여요
}
app.addEventListener("click", e => {   // 화면을 다시 그려도 되게 한 번만 걸어 둬요: 알림 띠(열기·닫기), 단계 줄·요약의 "그 단계로"
  const t = e.target.closest && e.target.closest("#newsx, #newsopen, [data-go]"); if (!t) return;
  if (t.id === "newsx") newsDone();
  else if (t.id === "newsopen") openGuide();
  else jump(+t.dataset.go);
});
// 위쪽 단계 줄: 지금 어디인지 이름으로 보이고, 누르면 그 단계로 가요 (전에는 "2 / 5" 숫자뿐이라 앞뒤 단계에 뭐가 있는지 알 수 없었어요)
const STEP_NAMES = ["템플릿", "사진", "글", "음악", "만들기"];
const topBar = n => `<nav class="steps" aria-label="만드는 순서">${STEP_NAMES.map((s, i) => `<button type="button" data-go="${i + 1}" class="${i + 1 === n ? "on" : i + 1 < n ? "done" : ""}"${i + 1 === n ? ' aria-current="step"' : ""}><i>${i + 1}</i><span>${s}</span></button>`).join("")}</nav>${(DEPTH_ON && dpBand(n)) || newsBar()}${DEPTH_ON ? dpThenOffHtml() : ""}`;
const navBar = (prev, next, dis) => `<div class="navbar"><button class="btn ghost" id="prev">${prev}</button><button class="btn main" id="next"${dis ? " disabled" : ""}>${next}</button></div><p class="msg" id="msg" role="status"></p>`;
function bindNav(next){ $("#prev").onclick = () => history.back(); if (next) $("#next").onclick = next; }
const say = (t, id = "#msg") => { const m = $(id); if (m) m.textContent = t; };

// ===== 공개 전 =====
function soon(){
  document.body.classList.add("is-cover");
  app.className = "wrap cover";
  app.innerHTML = `
    ${brandLogo()}
    <p class="for">곧 공개돼요</p>
    <h1>식전영상,<br>사진만 고르면<br>완성돼요</h1>
    <div class="bar"></div>
    <p class="lead">인스타를 팔로우하면 공개 소식을 가장 먼저 받아볼 수 있어요.</p>
    <div class="pick"><a class="soon-insta" href="${INSTA}" target="_blank" rel="noopener">인스타 팔로우하기</a></div>
    ${foot()}`;
}

// ===== 첫 화면 =====
function inAppBox(ia){
  const android = Movie.ANDROID, kakao = ia === "카카오톡", app2 = android ? "크롬" : "사파리";
  const intent = `intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;package=com.android.chrome;end`;
  return `<div class="inapp">
    <b>${esc(ia)} 안에서는 영상을 저장할 수 없어요</b>
    <p>${app2}에서 열어 주세요. 여기서 넣은 사진과 글은 ${android ? "크롬으로" : "사파리로"} 넘어가지 않아서, 먼저 브라우저 이동 후에 시작하는 게 좋아요.</p>
    ${android ? `<a class="btn main" href="${esc(intent)}">크롬에서 열기</a>`
      : kakao ? `<a class="btn main" href="kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}">사파리에서 열기</a>` : ""}
    <button class="btn ghost" id="copyurl">링크 복사하기</button>
    ${!android && !kakao ? `<p class="note" style="color:#ddd">화면 위 ⋯ 를 누르고 '외부 브라우저에서 열기'를 누르거나, 링크를 복사해서 사파리에 붙여 넣어 주세요.</p>` : ""}
    <p class="msg" id="iamsg" role="status"></p>
  </div>`;
}
function home(){
  document.body.classList.add("is-cover");
  app.className = "wrap cover";
  const ia = Movie.inApp(), started = PH.length > 0 || !!(S.groom || S.bride);
  app.innerHTML = `
    ${brandLogo()}
    <p class="for">예비 신랑·신부님을 위한</p>
    <h1>식전영상,<br>사진만 고르면<br>완성돼요</h1>
    <div class="bar"></div>
    <p class="lead">템플릿을 고르고 사진과 글을 넣으면, 식장 스크린에 틀 영상(MP4)이 바로 만들어져요.</p>
    ${Movie.MOBILE ? `<p class="note pc">컴퓨터에서 열면 사진 고르기와 파일 저장이 더 편하고, 영상도 더 빨리 만들어져요.</p>` : ""}
    ${ia ? inAppBox(ia) : `<div class="pick">
      ${started ? `<button id="resume"><span>이어서 만들기</span><span class="q">${clipCount() ? `사진 ${PH.length - clipCount()}장 · 영상 ${clipCount()}개` : `사진 ${PH.length}장`}</span></button>` : ""}
      <button id="start"><span>${started ? "처음부터 새로" : "만들기 시작"}</span><span class="q">5단계 · 무료</span></button>
    </div>
    <p class="msg" id="msg" role="status" style="color:var(--cover-sub);margin-top:10px"></p>`}
    <p class="safe">${LOCK}<span>${SAFE}</span></p>
    ${newsCard()}
    ${DEBUG ? `<p class="note" style="color:var(--cover-sub);margin-top:18px">시험용 정보예요. 주소에 debug가 있을 때만 보여요.</p><pre class="report" id="report">기기 점검 중…</pre><button class="text-btn" id="copyrep" style="color:var(--cover-sub)">결과 복사하기</button>` : ""}
    ${foot()}`;
  if ($("#copyurl")) $("#copyurl").onclick = async () => {
    try { await navigator.clipboard.writeText(location.href); say(`링크를 복사했어요. ${Movie.ANDROID ? "크롬" : "사파리"} 주소창에 붙여 넣어 주세요.`, "#iamsg"); }
    catch (e) { say(location.href, "#iamsg"); }
  };
  if ($("#resume")) $("#resume").onclick = () => go(1);
  let armed = false;
  if ($("#start")) $("#start").onclick = async () => {
    if (started && !armed) { armed = true; say("만들던 사진과 글이 지워져요. 한 번 더 누르면 새로 시작해요."); return; }
    if (started) {
      if (DEPTH_ON) dpAbort();   // 만들던 입체도 그만둬요 (12/15)
      PH.forEach(p => { URL.revokeObjectURL(p.url); if (p.cutUrl) URL.revokeObjectURL(p.cutUrl); }); PH = []; MINE = null; dropMineUrl(); AUD = { key: "", buf: null };
      await DB.clear();
      S = fresh(); save();
    }
    go(1);
  };
  if (DEBUG) {
    Movie.probe().then(r => {
      const el = $("#report");
      if (el) el.textContent = Object.entries(r).map(([k, v]) => `${k}: ${v === true ? "예" : v === false ? "아니오" : v}`).join("\n");
    });
    $("#copyrep").onclick = async () => { try { await navigator.clipboard.writeText($("#report").textContent); $("#copyrep").textContent = "복사했어요"; } catch (e) {} };
  }
}

// ===== 1. 템플릿 =====
function sampleBank(){
  if (SAMPLE) return SAMPLE;
  const c = document.createElement("canvas"); c.width = 1600; c.height = 1000;
  const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 1600, 1000);
  g.addColorStop(0, "#e3cdb8"); g.addColorStop(.55, "#ad9280"); g.addColorStop(1, "#5d4b45");
  x.fillStyle = g; x.fillRect(0, 0, 1600, 1000);
  for (let i = 0; i < 26; i++) {
    const cx = (i * 397) % 1600, cy = (i * 241) % 1000, r = 30 + (i * 53) % 110;
    const rg = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    rg.addColorStop(0, "rgba(255,244,230,.55)"); rg.addColorStop(1, "rgba(255,244,230,0)");
    x.fillStyle = rg; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
  }
  const ph = { img: c, bg: c, w: 1600, h: 1000 };
  return (SAMPLE = { size: 1, get: () => ph, need: async () => {}, close(){} });
}
function stepTpl(){
  app.innerHTML = `${topBar(1)}
    <h2 class="title">어떤 분위기로 만들까요?</h2>
    <p class="sub">마지막 단계에서 미리 보면서 바꿀 수도 있어요.</p>
    <div class="tpls">${TEMPLATES.map(T => `
      <button data-k="${T.key}" class="${T.key === S.tpl ? "on" : ""}" aria-pressed="${T.key === S.tpl}">
        <canvas width="480" height="270"></canvas><b>${esc(T.name)}</b><span>${esc(T.desc)}</span>
      </button>`).join("")}</div>
    ${navBar("처음으로", "다음: 사진 넣기")}`;
  app.querySelectorAll(".tpls button").forEach(b => b.onclick = () => {
    S.tpl = b.dataset.k; save();
    app.querySelectorAll(".tpls button").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
  });
  bindNav(() => go(2));
  thumbs();
}
async function thumbs(){
  const d = data();
  d.groom = d.groom || "민준"; d.bride = d.bride || "서연"; d.date = d.date || "2026-11-21"; d.time = d.time || "12:30";
  for (const b of app.querySelectorAll(".tpls button")) {
    const T = TEMPLATES.find(x => x.key === b.dataset.k), cv = b.querySelector("canvas");
    await Movie.fonts(T, sampleText(d));
    if (!cv.isConnected) return;
    const P = Movie.plan(T, d, 1, 0), M = Movie.scene(P, 1920, 1080, T, d, sampleBank());
    const ctx = cv.getContext("2d", { alpha: false });
    ctx.setTransform(cv.width / 1920, 0, 0, cv.width / 1920, 0, 0);
    Movie.frame(ctx, Math.min(P.segs[0].dur - .3, T.thumbAt || 3.4), M);
  }
}

// ===== 2. 사진 =====
function guess(n){
  const T = tpl(), d = data(), P = planNow(T, d, curBuf());
  const c = T.name.charCodeAt(T.name.length - 1) - 0xAC00, eun = c >= 0 && c < 11172 && c % 28 ? "은" : "는";   // 받침 있으면 '은'
  return n ? `약 ${lenKo(P.total)} 영상` : `${T.name}${eun} ${T.photos[0]}~${T.photos[1]}장을 추천해요`;
}
// 사진을 한 번이라도 눌러 봤는지 ("사진을 눌러 보세요" 안내는 그때까지만)
const TIP_KEY = "nowShowing.tip";
const tipSeen = () => { try { return localStorage.getItem(TIP_KEY) === "1"; } catch (e) { return true; } };
const tipDone = () => { try { localStorage.setItem(TIP_KEY, "1"); } catch (e) {} };
// 두 장 장면의 배치 (안 골랐으면 템플릿 기본: 가로 영상은 좌우, 세로 영상은 위아래)
const tallNow = () => { const [W, H] = Movie.size(S.ratio, "720"); return H > W; };
const layOf = p => (p.duo && p.duo.lay) || (tallNow() ? "tb" : "lr");
// 프레임 (11/11): 사진을 네모 대신 모양 틀에. duo.fr = 모양, duo.bg = 바탕색 번호(템플릿 duoBg), duo.fp = 칸마다 [옮긴 x, 옮긴 y, 크기]
// 3판: 한 장 장면(사진·영상)에도 — 이름은 duo지만 그 사진에 붙은 같은 칸을 써요(한 장이면 fp[0]만). 두 장 장면은 앞 사진의 것
const FRS = [["", "네모"], ["round", "둥근"], ["circle", "원"], ["heart", "하트"], ["arch", "아치"]];
const FR_IC = {
  "": svg('<rect x="4.5" y="4.5" width="15" height="15" rx=".8"/>'),
  round: svg('<rect x="4.5" y="4.5" width="15" height="15" rx="4.5"/>'),
  circle: svg('<circle cx="12" cy="12" r="8"/>'),
  heart: svg('<path d="M12 19.5S4.5 15 4.5 9.6A4.1 4.1 0 0112 7.3a4.1 4.1 0 017.5 2.3c0 5.4-7.5 9.9-7.5 9.9z"/>'),
  arch: svg('<path d="M6 19.5V11a6 6 0 0112 0v8.5z"/>')
};
const frOf = p => (p && p.duo && p.duo.fr && Movie.kit.FRAMES[p.duo.fr] ? p.duo.fr : "");
const bgOf = p => { const pal = tpl().duoBg || []; return pal[(p.duo && p.duo.bg) | 0] || pal[0] || null; };
function setDuo(p, patch){ p.duo = { ...(p.duo || {}), ...patch }; savePhoto(p); }   // 다른 값(배치·프레임·바탕색)은 그대로 두고 바꿀 것만
// 고른 장면이 영상에서 어떻게 보일지 작게 (두 장 장면은 고른 배치·프레임·바탕색 그대로 — 눈으로 바로 확인)
function miniScene(sc){
  const a = PH[sc[0]], b = sc.length === 2 ? PH[sc[1]] : null, tall = tallNow() ? " tall" : "";
  const fr = frOf(a), bg = fr ? bgOf(a) : null;
  const im = p => `<img src="${cutShown(p)}"${cutOn(p) ? ` style="background:${cutBack(a)}"` : ""} alt="">`;   // 인물만 오려 낸 사진은 오려 낸 그림 + 바탕색 (11/25)
  if (!b) return `<div class="mini${tall}${fr ? ` fr fr-${fr}` : ""}"${bg ? ` style="--bg:${bg.c}"` : ""}>${im(a)}</div>`;
  const lay = layOf(a), r = (a.duo && a.duo.r) || Movie.kit.DUO_R[lay];
  return `<div class="mini ${lay}${tall}${fr ? ` fr fr-${fr}` : ""}" style="--r:${r}${bg ? `;--bg:${bg.c}` : ""}">${im(a)}${im(b)}</div>`;
}
// 영상 길이를 미리 알아봐요 (5초 안쪽이면 고를 게 없으니 창 없이 바로 넣으려고). 모르면 0
function videoDur(file){
  return new Promise(res => {
    const v = document.createElement("video"), url = URL.createObjectURL(file);
    let done = false;
    const end = d => { if (done) return; done = true; try { v.pause(); v.removeAttribute("src"); v.load(); } catch (e) {} v.remove(); URL.revokeObjectURL(url); res(d); };
    v.muted = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.preload = "metadata";
    v.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
    v.onloadedmetadata = v.ondurationchange = () => { if (isFinite(v.duration) && v.duration > 0) end(v.duration); };
    v.onerror = () => end(0);
    document.body.appendChild(v); v.src = url;
    v.play().catch(() => {});   // 아이폰은 재생을 걸어야 영상 정보를 읽어 오기도 해요
    setTimeout(() => end(0), 4000);
  });
}
// 영상 하나를 넣을 준비 (11/11 손질: 영상이 쉽게 들어가게)
//   5초 안쪽 영상은 통째로 바로 — 고를 게 없으니 창을 띄우지 않아요. 더 긴 영상만 쓸 부분을 고르는 창
//   돌려주는 것: Movie.clip 결과 + vid.at(시작 초) + src(원본 파일: 이 화면을 연 동안에는 다시 고르지 않고 쓸 부분을 바꿀 수 있게) + auto(창 없이 넣었는지). 안 넣으면 null
const CLIP_MAX = CLIP_LENS[CLIP_LENS.length - 1];
async function clipOf(file, label, onp){
  const dur = await videoDur(file);
  if (dur >= 1 && dur <= CLIP_MAX + .5) {
    const c = await Movie.clip(file, 0, Math.min(dur, CLIP_MAX), onp, DEBUG && QS.has("capturetest") ? "capture" : undefined);
    c.vid = { ...c.vid, at: 0 }; c.src = file; c.auto = true;
    return c;
  }
  return pickClip(file, label);
}
const pct = p => Math.round(Math.max(0, Math.min(1, p || 0)) * 100);
// 고른 장면 도구에서 열어 둔 묶음("" 없음 · order 순서 · swap 바꾸기 · duo 두 장 · clip 쓸 부분)과 자리 고르기 중인지
let TAB = "", MOVING = false;
// 사진·영상을 바꾸는 동안: 목록과 위쪽 단계 줄을 잠그고, 끝나면 아직 사진 단계일 때만 화면을 다시 그려요. fn은 끝에 보여 줄 말을 돌려줘요
async function busyDo(fn){
  if (ADDING) return;
  ADDING = true; lockPhotos();
  let msg = "";
  try { msg = await fn(); } catch (e) { msg = "이 파일은 열 수 없어요."; } finally { ADDING = false; }
  if (DEPTH_ON) dpKick();   // 바꾸거나 넣은 사진도 입체로 (모델이 저장돼 있을 때만, 12/15)
  if (S.step === 2) { stepPhotos(); if (msg) say(msg, $("#ptmsg") ? "#ptmsg" : "#busy"); }
}
function stepPhotos(){
  const SC = scenes(), pairOf = i => { const s = SC.find(x => x.includes(i)); return s && s.length === 2 ? (s[0] === i ? "pa" : "pb") : ""; };
  const cur = SEL >= 0 && PH[SEL] ? SC.find(x => x.includes(SEL)) : null, q = cur ? SC.indexOf(cur) : -1, pr = !!(cur && cur.length === 2);
  const nv = clipCount(), isV = !!(cur && PH[SEL].vid);
  if (!cur) MOVING = false;
  if ((TAB === "duo" && isV) || (TAB === "clip" && !isV)) TAB = "";
  if (TAB === "cut" && (isV || !CUTOUT_ON)) TAB = "";   // 인물만 오려 내기 칸 (11/25): 사진에만
  // 한 장면에 두 장으로 묶을 짝: 다음 사진이 먼저, 안 되면(마지막 사진 · 다음이 영상 · 다음이 이미 두 장 장면) 앞 사진. joinAt = 앞 칸이 될 사진 번호
  const single = i => i >= 0 && i < PH.length && !PH[i].vid && sceneOf(i).length === 1;
  const joinAt = cur && !pr && !isV ? (single(SEL + 1) ? SEL : single(SEL - 1) ? SEL - 1 : -1) : -1, canJoin = joinAt >= 0;
  const fr = cur ? frOf(PH[cur[0]]) : "", tab = k => (TAB === k ? ' class="on"' : "");
  const head = !cur ? "" : `<div class="pt-head">${miniScene(cur)}
      <p class="which">${pr ? `${cur[0] + 1}·${cur[1] + 1}번 사진 <small>한 장면</small>` : isV ? `${SEL + 1}번 영상 <small>${Math.round(PH[SEL].vid.len)}초 · 소리 없이</small>` : `${SEL + 1}번 사진`}${MOVING ? `<span class="when go">옮길 자리의 사진을 눌러 주세요. 그 사진 앞으로 가요.</span>` : PH[SEL].taken != null ? `<span class="when">${pr ? `${SEL + 1}번 ` : ""}${whenKo(PH[SEL].taken)} 찍음</span>` : ""}</p>
      ${MOVING ? "" : `<button type="button" class="pt-x" id="ptx" aria-label="고른 것 풀기">×</button>`}</div>`;
  const pane = !cur || MOVING ? "" : TAB === "order" ? `<div class="pt-pane">
        <div class="pt-three"><button class="btn ghost" id="mvl"${q === 0 ? " disabled" : ""}>◀ 앞으로</button><button class="btn ghost" id="mvr"${q === SC.length - 1 ? " disabled" : ""}>뒤로 ▶</button><button class="btn ghost" id="mvto"${SC.length < 2 ? " disabled" : ""}>자리 고르기</button></div>
        <p class="pt-hint">멀리 옮길 땐 '자리 고르기'를 누르고, 옮길 자리의 사진을 눌러 주세요.</p></div>`
    : TAB === "swap" ? `<div class="pt-pane">
        <p class="pt-label"><b>${pr ? `${SEL + 1}번 사진을 ` : ""}무엇으로 바꿀까요?</b><span>넣어 둔 글은 그대로</span></p>
        <div class="pt-two"><label class="btn ghost add"><input type="file" id="swap" accept="image/*">${IC.photo}<span>다른 사진으로</span></label><label class="btn ghost add"><input type="file" id="swapv" accept="video/*">${IC.clip}<span>영상으로</span></label></div></div>`
    : TAB === "clip" ? `<div class="pt-pane">
        <p class="pt-label"><b>영상에서 쓸 부분</b><span>${PH[SEL].vid.at != null ? `${mmss(PH[SEL].vid.at)}부터 ` : ""}${Math.round(PH[SEL].vid.len)}초</span></p>
        ${PH[SEL].src ? `<button class="btn ghost" id="retrim">쓸 부분 바꾸기</button>` : `<label class="btn ghost add"><input type="file" id="retrimf" accept="video/*">영상을 다시 골라서 쓸 부분 바꾸기</label>`}</div>`
    : TAB === "duo" ? `<div class="pt-pane">
        <p class="pt-label">${IC.duo}<b>한 장면에 두 장</b>${pr ? `<span>배치</span>` : `<span>두 사진이 한 화면에</span>`}</p>
        ${pr ? `<div class="pt-lay"><div class="seg lay" id="ptlay">${LAYS.map(([v, l]) => `<button type="button" data-v="${v}" class="${layOf(PH[cur[0]]) === v ? "on" : ""}">${IC[v]}${l}</button>`).join("")}</div><button class="btn ghost" id="unpair">따로 보이기</button></div>
        <p class="pt-hint">하트·원 같은 모양은 위의 '프레임'에서 골라요.</p>`
          : `<div class="pt-two"><button class="btn ghost" id="join"${canJoin ? "" : " disabled"}>${!canJoin ? "묶을 옆 사진이 없어요" : joinAt === SEL ? `다음 사진(${SEL + 2}번)과 묶기` : `앞 사진(${SEL}번)과 묶기`}</button>${PH.length < MAX_PHOTOS ? `<label class="btn ghost add"><input type="file" id="pairpick" accept="image/*">새 사진 넣어 묶기</label>` : ""}</div>`}
        </div>`
    : TAB === "frame" ? `<div class="pt-pane">
        <p class="pt-label">${FR_IC.heart}<b>프레임</b><span>${isV ? "영상" : "사진"}이 이 모양이 돼요</span></p>
        <div class="frs" id="ptfr">${FRS.map(([v, l]) => `<button type="button" data-v="${v}" class="${fr === v ? "on" : ""}">${FR_IC[v]}<span>${l}</span></button>`).join("")}</div>
        ${fr ? `<p class="pt-hint">바탕색을 고르거나 프레임을 옮기려면 '편집'을 눌러 주세요.</p>` : ""}
        </div>` : "";
  app.innerHTML = `${topBar(2)}
    <h2 class="title">사진을 넣어 주세요</h2>
    <p class="sub">넣은 순서대로 영상에 나와요.</p>
    <div class="adds">
      <label class="btn main add"><input type="file" id="pick" accept="image/*" multiple>${IC.photo}<span>사진 넣기</span></label>
      <label class="btn ghost add"><input type="file" id="pickv" accept="video/*" multiple>${IC.clip}<span>영상 넣기</span>${NEWOLD}</label>
    </div>
    <p class="note addnote">영상은 3~5초가 들어가요. 소리는 빼고, 배경 음악만 나와요.</p>
    <p class="busy" id="busy" role="status"></p>
    ${PH.length ? `<div class="count-line"><span>${nv ? `사진 ${PH.length - nv}장 · 영상 ${nv}개` : `사진 ${PH.length}장`}${PH.length >= MAX_PHOTOS ? " (최대)" : ""}${SC.length < PH.length ? ` · 장면 ${SC.length}개` : ""}</span><span>${guess(PH.length)}</span></div>
    ${PH.length >= 2 ? `<div class="sortrow"><button type="button" class="chip" id="sortd">${IC.sort}<span>찍은 날짜순으로 정렬</span>${NEWOLD}</button>${UNDO ? `<button class="text-btn" id="unsort">정렬 되돌리기</button>` : ""}</div>` : ""}
    ${DEPTH_ON ? dpCard() : ""}
    ${!cur && !tipSeen() ? `<p class="tip">${IC.tap}<span><b>사진을 눌러 보세요.</b> 순서를 바꾸고, 위치·크기를 맞추고, 두 장을 한 장면에 묶을 수 있어요.${CUTOUT_ON ? " 인물만 오려 낼 수도 있어요." : ""}</span></p>` : ""}`
    : `<div class="empty">
      <p class="empty-h">${esc(guess(0))}</p>
      <ul class="feats">
        <li>${IC.tap}<p><b>넣은 뒤 사진을 누르면</b>순서를 바꾸고, 위치·크기를 맞추고, 글을 넣을 수 있어요.</p></li>
        <li>${IC.duo}<p><b>두 장 묶기 · 프레임</b>두 장을 한 장면에 묶고, 하트·원 같은 프레임에 넣을 수 있어요.</p></li>
        <li>${IC.sort}<p><b>찍은 날짜순 정렬</b>옛날 사진부터 차례로, 버튼 하나로 줄 세워요.</p></li>${DEPTH_ON ? `
        <li class="dp-feat">${IC.cube}<p><b>입체로 움직이기${NEWTAG}</b>사람은 앞으로, 배경은 뒤로 천천히 움직여요. 사진을 넣으면 목록 위에서 켜요.</p></li>` : ""}${CUTOUT_ON ? `
        <li>${IC.person}<p><b>인물만 오려 내기${NEWTAG}</b>배경을 지우고 사람만 남겨요. 배경이 어수선한 사진도 깔끔해져요.</p></li>` : ""}
      </ul></div>`}
    <div class="photos${MOVING ? " moving" : ""}">${PH.map((p, i) => `<button data-i="${i}" class="${i === SEL ? "on " : ""}${pairOf(i)}${cutOn(p) ? " ct" : ""}${DEPTH_ON && DP && DP.pid === p.id ? " dpnow" : ""}"${cutOn(p) ? ` style="--cb:${cutBack(PH[sceneOf(i)[0]])}"` : ""} aria-label="${i + 1}번 ${p.vid ? "영상" : "사진"}${pairOf(i) ? " (한 장면에 두 장)" : ""}${cutOn(p) ? " (인물만 오려 냄)" : ""}${DEPTH_ON && dpEff(p) ? " (입체)" : ""}"><img src="${cutShown(p)}" alt=""><span class="no">${i + 1}</span>${pairOf(i) ? `<span class="pr">2장</span>` : p.vid ? `<span class="pr vd">▶ ${Math.round(p.vid.len)}초</span>` : ""}${p.caption ? `<span class="tag">글</span>` : edited(p) ? `<span class="tag">✎</span>` : ""}${DEPTH_ON && dpEff(p) ? dpBadge() : ""}</button>`).join("")}</div>
    ${!cur ? "" : MOVING ? `<div class="photo-tools">${head}
      <div class="pt-two"><button class="btn ghost" id="mvend"${q === SC.length - 1 ? " disabled" : ""}>맨 뒤로 보내기</button><button class="btn ghost" id="mvno">그만두기</button></div></div>`
    : `<div class="photo-tools">${head}${DEPTH_ON && !isV ? dpLook(SEL, PH[cur[0]]) : CUTOUT_ON && !isV ? cutCard(SEL, PH[cur[0]]) : ""}
      <div class="pt-bar">
        <button type="button" id="edit">${IC.edit}<span>편집</span></button>
        <button type="button" data-tab="order"${tab("order")}>${IC.order}<span>순서</span></button>
        <button type="button" data-tab="swap"${tab("swap")}>${IC.swap}<span>바꾸기</span></button>
        <button type="button" data-tab="frame"${tab("frame")}>${FR_IC.heart}<span>프레임</span>${NEWOLD}</button>
        ${isV ? `<button type="button" data-tab="clip"${tab("clip")}>${IC.cut}<span>쓸 부분</span></button>` : `<button type="button" data-tab="duo"${tab("duo")}>${IC.duo}<span>두 장</span></button>`}
        <button type="button" id="rm"${pr ? ` aria-label="${SEL + 1}번 사진 빼기"` : ""}>${IC.trash}<span>${pr ? `<i class="lg">${SEL + 1}번 </i>` : ""}빼기</span></button>
      </div>
      ${pane}
      <p class="msg pt-msg" id="ptmsg" role="status"></p>
    </div>`}${DEPTH_ON ? aiBox("list") : cutModelBox("list")}
    <p class="safe">${LOCK}<span>${SAFE}</span></p>
    ${navBar("이전", "다음: 글 넣기", PH.length === 0)}`;
  $("#pick").onchange = $("#pickv").onchange = e => addPhotos(e.target.files);
  if (LOST) { say(`예전에 넣은 사진 ${LOST}장을 다시 불러오지 못했어요. 다시 넣어 주세요.`, "#busy"); LOST = 0; }
  if (ADDING) lockPhotos();
  // 고른 장면을 tq번째 장면 앞으로 (tq가 장면 수와 같으면 맨 뒤로). 두 장 장면은 둘이 같이 움직여요
  const moveTo = tq => {
    if (q < 0 || tq === q) { MOVING = false; stepPhotos(); return; }
    const off = SEL - cur[0], at = tq >= SC.length ? PH.length - cur.length : SC[tq][0] - (tq > q ? cur.length : 0);
    const block = PH.splice(cur[0], cur.length);
    PH.splice(at, 0, ...block); SEL = at + off; MOVING = false;
    saveOrder(); stepPhotos(); say(`${SEL + 1}번 자리로 옮겼어요.`, "#ptmsg");
  };
  app.querySelectorAll(".photos button").forEach(b => b.onclick = () => {
    const i = +b.dataset.i;
    if (MOVING) { moveTo(SC.findIndex(s => s.includes(i))); return; }
    SEL = SEL === i ? -1 : i; tipDone();
    if (SEL >= 0 && !TAB && sceneOf(SEL).length === 2) TAB = "duo";   // 두 장 장면을 누르면 배치·프레임이 바로 보이게 (다른 묶음을 열어 뒀으면 그대로)
    stepPhotos();
  });
  app.querySelectorAll(".pt-bar [data-tab]").forEach(b => b.onclick = () => { TAB = TAB === b.dataset.tab ? "" : b.dataset.tab; stepPhotos(); });
  if ($("#ptx")) $("#ptx").onclick = () => { SEL = -1; stepPhotos(); };
  if ($("#mvto")) $("#mvto").onclick = () => { MOVING = true; stepPhotos(); };
  if ($("#mvno")) $("#mvno").onclick = () => { MOVING = false; stepPhotos(); };
  if ($("#mvend")) $("#mvend").onclick = () => moveTo(SC.length);
  if ($("#join")) $("#join").onclick = () => { if (!canJoin) return; const i = joinAt; pairUp(i); TAB = "duo"; stepPhotos(); say(`${i + 1}·${i + 2}번 사진이 한 장면에 나와요. 배치를 골라 보세요.`, "#ptmsg"); };
  app.querySelectorAll("#ptlay button").forEach(b => b.onclick = () => { setDuo(PH[cur[0]], { lay: b.dataset.v, r: null, fp: null }); stepPhotos(); });
  app.querySelectorAll("#ptfr button").forEach(b => b.onclick = () => { setDuo(PH[cur[0]], { fr: b.dataset.v || null, fp: null }); stepPhotos(); });
  if (DEPTH_ON) { dpCardBind(); if (cur && !isV && !MOVING) dpLookBind(SEL, PH[cur[0]]); aiBind(stepPhotos); dpFitTools(); }   // 입체로 움직이기 (12/15): 목록 위 칸 · 사진 하나 '그대로 | 입체로 | 인물만' · AI 모델 칸 (두 모델 같이)
  else {
  if (CUTOUT_ON && cur && !isV && !MOVING) cutCardBind(SEL, PH[cur[0]]);   // 인물만 오려 내기 칸 (11/25)
  cutModelBind(stepPhotos);   // 저장된 AI 모델 지우기 (모델을 받아 뒀을 때만 칸이 있어요)
  }
  // 순서 바꾸기는 장면 단위예요 (두 장 장면은 둘이 같이 움직여요)
  const move = d => {
    const t = q + d; if (q < 0 || t < 0 || t >= SC.length) return;
    const [a, b] = d < 0 ? [SC[t], cur] : [cur, SC[t]], start = a[0], off = SEL - cur[0];
    const block = PH.splice(start, a.length + b.length);
    PH.splice(start, 0, ...block.slice(a.length), ...block.slice(0, a.length));
    SEL = (d < 0 ? start : start + b.length) + off;
    saveOrder(); stepPhotos();
  };
  if ($("#edit")) $("#edit").onclick = () => editPhoto(SEL);
  if ($("#sortd")) $("#sortd").onclick = () => {
    if (dated() < 2) { say("찍은 날짜를 알 수 있는 사진이 2장보다 적어요. 카톡으로 받은 사진이나 이 기능이 생기기 전에 넣은 사진은 날짜 정보가 없어요.", "#busy"); return; }
    const r = sortByDate(); SEL = -1; stepPhotos();
    say(!r.moved ? "이미 찍은 날짜순이에요." : `찍은 날짜순으로 정렬했어요.${r.unknown ? ` 날짜를 모르는 사진 ${r.unknown}장은 맨 뒤에 있어요.` : ""}`, "#busy");
  };
  if ($("#unsort")) $("#unsort").onclick = () => { const ok = undoSort(); SEL = -1; stepPhotos(); say(ok ? "정렬하기 전 순서로 되돌렸어요." : "사진이 바뀌어서 되돌릴 수 없어요.", "#busy"); };
  // 바꾸기: 사진으로든 영상으로든 그 자리에서 (영상이 5초 안쪽이면 바로, 길면 쓸 부분을 고르는 창)
  const swapWith = e => {
    const f = e.target.files && e.target.files[0], at = SEL; if (!f) return;
    busyDo(async () => {
      if (Movie.isVideo(f)) {
        if (!PH[at].vid && clipCount() >= MAX_CLIPS) return `영상은 ${MAX_CLIPS}개까지 넣을 수 있어요.`;
        say("영상 여는 중…", "#ptmsg");
        const c = await clipOf(f, "", p => say(`영상 준비 중… ${pct(p)}%`, "#ptmsg"));
        if (!c || !PH[at]) return "";
        await replaceClip(at, c); UNDO = null; SEL = at; TAB = "";
        return `${at + 1}번을 영상으로 바꿨어요. 넣어 둔 글은 그대로예요.`;
      }
      say("사진 바꾸는 중…", "#ptmsg");
      await replacePhoto(at, f); TAB = "";
      return `${at + 1}번 사진을 바꿨어요. 넣어 둔 글은 그대로예요.`;
    });
  };
  if ($("#swap")) $("#swap").onchange = $("#swapv").onchange = swapWith;
  // 영상에서 쓸 부분 바꾸기: 이 화면을 연 동안 넣은 영상이면 원본을 들고 있어서 바로, 아니면 영상을 다시 골라요
  const retrim = file => {
    const at = SEL, p = PH[at]; if (!file || !p || !p.vid) return;
    busyDo(async () => {
      const c = await pickClip(file, "", { len: Math.round(p.vid.len), at: p.vid.at || 0 });
      if (!c || !PH[at]) return "";
      await replaceClip(at, c, true); SEL = at;
      return "영상에서 쓸 부분을 바꿨어요.";
    });
  };
  if ($("#retrim")) $("#retrim").onclick = () => retrim(PH[SEL] && PH[SEL].src);
  if ($("#retrimf")) $("#retrimf").onchange = e => retrim(e.target.files && e.target.files[0]);
  if ($("#mvl")) $("#mvl").onclick = () => move(-1);
  if ($("#mvr")) $("#mvr").onclick = () => move(1);
  if ($("#rm")) $("#rm").onclick = () => {
    if (pr) { if (SEL === cur[0]) PH[SEL].pair = false; else unpair(cur[0]); }   // 짝이던 사진은 한 장으로 남아요
    const [p] = PH.splice(SEL, 1); URL.revokeObjectURL(p.url); DB.del("ph:" + p.id); DB.del("pm:" + p.id); if (p.vid) DB.del("cl:" + p.id); if (p.cut) cutForget(p, true); if (DEPTH_ON) dpForget(p); UNDO = null;
    SEL = Math.min(SEL, PH.length - 1); normalize(); saveOrder(); stepPhotos();
  };
  if ($("#unpair")) $("#unpair").onclick = () => { unpair(cur[0]); stepPhotos(); say(`${cur[0] + 1}번과 ${cur[1] + 1}번 사진이 한 장씩 따로 나와요.`, "#ptmsg"); };
  if ($("#pairpick")) $("#pairpick").onchange = e => {
    const f = e.target.files && e.target.files[0], at = SEL; if (!f) return;
    say("사진 넣는 중…", "#ptmsg");
    busyDo(async () => { await insertPhoto(at + 1, f); pairUp(at); SEL = at; TAB = "duo"; return `${at + 1}·${at + 2}번 사진이 한 장면에 나와요. 배치를 골라 보세요.`; });
  };
  bindNav(() => go(3));
}
// ===== 사진 편집: 끌어서 옮기기 · 두 손가락으로 확대 · 꽉 채우기/사진 전체 · 이 사진에 넣을 글 (땡큐 카드와 같은 손동작) =====
// 두 장 장면(11/9)이면 칸을 눌러 고르고 그 칸의 사진을 맞춰요. 배치(좌우·위아래·큰+작은)와 칸 비율도 여기서 바꿔요
const DRAG_HINT = "사진을 끌어서 옮기고, 두 손가락으로 벌려서 확대할 수 있어요";
const VID_HINT = "영상의 첫 장면이에요. 여기서 맞춘 위치·크기가 영상 내내 똑같이 적용돼요";
const DUO_HINT = ["① 칸 사진을 맞추는 중이에요. 다른 칸을 누르면 그 칸을 맞춰요", "② 칸 사진을 맞추는 중이에요. 다른 칸을 누르면 그 칸을 맞춰요"];
const FRAME_HINT = ["① 프레임을 끌어서 옮기고, 두 손가락으로 크기를 바꿔요", "② 프레임을 끌어서 옮기고, 두 손가락으로 크기를 바꿔요"];
const FRAME_HINT1 = "프레임을 끌어서 옮기고, 두 손가락으로 크기를 바꿔요";
const LAYS = [["lr", "좌우"], ["tb", "위아래"], ["pip", "큰+작은"]];
const ZMAX = 3;
let RESUME_AT = null;   // 미리 보기에서 편집하러 갔다 오면 그 장면부터
async function replacePhoto(i, file){
  const p = await Movie.shrink(file), old = PH[i];
  URL.revokeObjectURL(old.url);
  if (old.vid) DB.del("cl:" + old.id);   // 영상을 사진으로 바꾸면 클립은 지워요
  Object.assign(old, { bytes: p.bytes, thumbBytes: p.thumbBytes, w: p.w, h: p.h, taken: p.taken, vid: null, clip: null, src: null, url: URL.createObjectURL(jpg(p.thumbBytes)), meta: null });
  if (old.cut) cutForget(old);   // 오려 낸 것은 바꾼 사진과 안 맞으니 지워요 (11/25)
  if (DEPTH_ON) dpForget(old);   // 깊이 지도도 바꾼 사진과 안 맞아요 (12/15). 사진 하나에서 고른 것(dp)은 그대로
  DB.set("ph:" + old.id, { id: old.id, bytes: p.bytes, thumbBytes: p.thumbBytes, w: p.w, h: p.h, taken: p.taken });
  savePhoto(old);
}
// 위치·글·두 장 표시는 사진 파일과 다른 칸(pm:)에 따로 저장해요. 바꿀 때마다 큰 사진 기록을 다시 쓰지 않으려고요
function savePhoto(p){
  const r = { meta: p.meta || null, caption: p.caption || "", pair: !!p.pair, duo: p.duo || null };
  if (p.cut) r.cut = p.cut;   // 인물만 오려 내기 (11/25): 표시가 있는 사진에만 붙여요 (없는 사진의 기록은 전과 똑같아요)
  if (p.dp) r.dp = p.dp;      // 입체로 움직이기 (12/15): 사진 하나에서 따로 고른 것이 있을 때만 (없는 사진의 기록은 전과 똑같아요)
  DB.set("pm:" + p.id, r);
}
const edited = p => !!(p.meta && (p.meta.z > 1.01 || Math.abs(p.meta.cx - .5) > .005 || Math.abs(p.meta.cy - .5) > .005 || (p.meta.fit && p.meta.fit !== "auto")));
function editPhoto(start, o){   // o.play: 열자마자 '움직임 보기' (입체로 움직이기 12/15 — 인물만의 '움직임 크게 보기'에서, P3-5)
  if (!PH[start]) return;
  const first = sceneOf(start);
  let i = first[0], act = first.length === 2 && start === first[1] ? 1 : 0;   // i: 장면의 앞 사진, act: 두 장 장면에서 지금 맞추는 칸(0 앞, 1 뒤)
  let mv = "photo";   // 손가락으로 움직일 것: photo 사진(칸 안에서) · frame 프레임(칸 자체) — 프레임을 골랐을 때만 (11/11)
  let P = null, M = null, seg = null, raf = 0, saveT = 0, edgeT = 0;
  let edCutNow = null;   // 인물만 오려 내기 칸을 다시 그리는 것 (11/25)
  let edPlay = null, edPlayed = false, edKeep = false;   // 입체로 움직이기 (12/15): 위 화면에서 이 장면을 움직여 보는 중 { raf }
  const T = tpl(), [W, H] = Movie.size(S.ratio, "720"), tall = H > W, touches = new Map();
  let bank = Movie.bank(PH);
  const box = document.createElement("div");
  box.className = "editor"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "사진 편집");
  document.body.appendChild(box); document.body.style.overflow = "hidden";
  history.pushState({ step: S.step, ed: 1 }, "");
  const two = () => !!(PH[i].pair && i + 1 < PH.length);     // 두 장 장면인지
  const cur = () => (two() && act === 1 ? i + 1 : i);          // 지금 맞추는 사진 번호
  const fr = () => frOf(PH[i]);                                // 이 장면의 프레임 모양 ("" = 없음). 한 장 장면도 (3판)
  // 프레임이 있는 장면의 틀 자리: 두 장이면 두 칸, 한 장이면 하나 (없으면 null). 두 장인데 프레임이 없으면 네모 두 칸
  const frameR = () => (!M ? null : two() ? duoR() : Movie.kit.soloBox(M, T, PH[i].duo));
  const hint = () => mv === "frame" && fr() ? (two() ? FRAME_HINT[act] : FRAME_HINT1) : two() ? DUO_HINT[act] : PH[i].vid ? VID_HINT : DRAG_HINT;
  // 프레임 옮기기·크기: duo.fp[칸] = [옮긴 x, 옮긴 y, 크기] (x·y는 두 장 틀 너비·높이에 대한 비율). 틀 밖으로는 못 나가요(엔진 frameBox와 같은 규칙)
  const FL = Movie.kit.FP_LIM;
  const fpOf = () => { const d = (PH[i].duo = { ...(PH[i].duo || {}) }); d.fp = [0, 1].map(k => (d.fp && d.fp[k] ? [d.fp[k][0] || 0, d.fp[k][1] || 0, d.fp[k][2] || 1] : [0, 0, 1])); return d.fp; };
  const frameBy = (dx, dy, ks = 1) => {   // 지금 칸의 프레임을 화면 좌표로 dx·dy만큼 옮기고, 크기를 ks배로
    const f = fpOf()[act];
    if (ks !== 1) f[2] = Math.max(FL[0], Math.min(FL[1], f[2] * ks));
    const R = frameR(); if (!R || !R.fr) return;
    const [ax, ay, aw, ah] = R.D.box, [x, y, w, h] = R.boxes[act], c = R.cells[act];
    const nx = Math.max(ax, Math.min(ax + aw - w, x + dx)), ny = Math.max(ay, Math.min(ay + ah - h, y + dy));
    f[0] = (nx + w / 2 - (c[0] + c[2] / 2)) / aw; f[1] = (ny + h / 2 - (c[1] + c[3] / 2)) / ah;
  };
  const meta = () => (PH[cur()].meta = PH[cur()].meta || { cx: .5, cy: .5, z: 1, fit: "auto" });
  const dirty = new Set();   // 곧 저장할 사진들 (칸을 오가며 고쳐도 하나도 안 빠지게)
  const flush = () => { clearTimeout(saveT); dirty.forEach(savePhoto); dirty.clear(); };
  const later = p => { dirty.add(p || PH[cur()]); clearTimeout(saveT); saveT = setTimeout(flush, 400); };
  const duoR = () => two() && M ? Movie.kit.duoBoxes(M, T, PH[i].duo) : null;
  const geom = () => {
    const idx = cur(), ph = bank.get(idx); if (!ph || !M) return null;
    const FR1 = two() ? null : frameR();   // 한 장 장면에 프레임이 있으면 그 틀이 칸
    const b = two() ? duoR().boxes[act] : FR1 ? FR1.boxes[0] : (T.box ? T.box(M, ph) : [0, 0, W, H]);
    return { ph, idx, bw: b[2], bh: b[3] };
  };
  // 지금 '사진 전체'(흐린 배경)로 보이는지: 직접 고른 경우, 또는 자동인데 사진과 칸 비율이 많이 다른 경우 (두 장 장면의 자동은 늘 꽉 채우기)
  const whole = g => { const m = PH[g.idx].meta || {}; if (m.fit === "whole") return true; if (m.fit === "cover" || two() || fr() || !T.autoFit) return false; const ar = g.ph.w / g.ph.h, br = g.bw / g.bh; return Math.max(ar / br, br / ar) > 1.45; };
  function draw(){
    if (edPlay) edPlayStop();   // 맞추기 시작하면 움직임 보기는 멈춰요 (멈춘 그림 위에서 맞춰요)
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const c = box.querySelector("canvas");
      if (!c || !M) return;
      const x = c.getContext("2d", { alpha: false });
      x.setTransform(c.width / W, 0, 0, c.width / W, 0, 0);
      Movie.frame(x, seg.start + seg.dur * .5, M);
      const R = frameR();
      if (R && R.fr) {   // 프레임: 지금 맞추는 프레임의 모양대로 흰 테두리 (프레임을 옮기는 중이면 점선)
        const lw = Math.max(3, W * .004);
        x.save(); x.lineJoin = "round"; x.beginPath(); R.path(x, act);
        x.lineWidth = lw * 2; x.strokeStyle = "rgba(0,0,0,.35)"; x.stroke();
        if (mv === "frame") x.setLineDash([lw * 3, lw * 2.4]);
        x.lineWidth = lw; x.strokeStyle = "#fff"; x.stroke(); x.restore();
      } else if (R) {   // 지금 맞추는 칸에 흰 테두리
        const [bx, by, bw, bh] = R.boxes[act], lw = Math.max(3, W * .004);
        x.save(); x.lineWidth = lw * 2; x.strokeStyle = "rgba(0,0,0,.35)"; x.strokeRect(bx + lw, by + lw, bw - 2 * lw, bh - 2 * lw);
        x.lineWidth = lw; x.strokeStyle = "#fff"; x.strokeRect(bx + lw, by + lw, bw - 2 * lw, bh - 2 * lw); x.restore();
      }
    });
  }
  // '▶ 움직임 보기'(A9, 12/15): 이 장면을 영상과 같은 속도로 되풀이 (장면이 넘어가는 앞뒤는 빼고) → '■ 멈추기'
  function edPlayStop(){ if (!edPlay) return; cancelAnimationFrame(edPlay.raf); edPlay = null; const b = box.querySelector("#edplay"); if (b) b.innerHTML = `${PLAY}<span>움직임 보기</span>`; }   // 멈춘 장면은 부른 쪽이 draw()로
  function edPlayStart(){
    const c = box.querySelector("canvas"), b = box.querySelector("#edplay");
    if (!c || !M || !seg || !b) return;
    cancelAnimationFrame(raf);
    const xf = (P && P.xf) || T.xf || 0, pad = Math.max(seg.dur * .1, xf), a = seg.start + pad, len = seg.dur - 2 * pad;
    if (len <= .2) return;
    const run = { raf: 0 }, t0 = performance.now();
    edPlay = run;
    b.innerHTML = `<i class="sq" aria-hidden="true"></i><span>멈추기</span>`;
    const tick = now => {
      if (edPlay !== run) return;
      if (!c.isConnected) { edPlay = null; return; }
      const x = c.getContext("2d", { alpha: false });
      x.setTransform(c.width / W, 0, 0, c.width / W, 0, 0);
      Movie.frame(x, a + ((now - t0) / 1000) % len, M);
      run.raf = requestAnimationFrame(tick);
    };
    run.raf = requestAnimationFrame(tick);
  }
  function replan(){
    const d = data();
    P = planNow(T, d, curBuf());
    seg = P.segs.find(g => g.kind === "photo" && g.i === i);
    M = Movie.scene(P, W, H, T, d, bank);
  }
  const syncFit = () => box.querySelectorAll("#edfit button").forEach(b => b.classList.toggle("on", b.dataset.v === ((PH[cur()].meta || {}).fit || "auto")));
  const edge = () => {
    const h = box.querySelector("#edhint");
    h.textContent = meta().z < ZMAX - .01 ? "사진 끝에 닿았어요. 확대하면 더 옮길 수 있어요." : "사진 끝에 닿았어요.";
    clearTimeout(edgeT); edgeT = setTimeout(() => { h.textContent = hint(); }, 2200);
  };
  async function shell(){
    replan();
    const pr = two(), m = PH[cur()].meta || {}, introHere = S.introOn && i < 2 && PH.length >= 2;
    const R = duoR(), LIM = R ? Movie.kit.DUO_LIM[R.lay] : null, SC = scenes(), q = SC.findIndex(s => s[0] === i);
    const isV = !!PH[i].vid, canJoin = !pr && !isV && i + 1 < PH.length && !PH[i + 1].pair && !PH[i + 1].vid, slot = pr ? (act ? "② " : "① ") : "";
    const C = cutOn(PH[i]) || (pr && cutOn(PH[i + 1]));   // 이 장면에 인물만 오려 낸 사진이 있는지 (11/25) → 프레임이 없어도 바탕색을 골라요
    const FR = frameR(), F = FR && FR.fr ? FR.fr : "", pal = T.duoBg || [], bgi = F ? Math.max(0, pal.indexOf(FR.bg)) : C ? Math.min(Math.max(0, pal.length - 1), Math.max(0, (PH[i].duo && PH[i].duo.bg) | 0)) : 0;
    if (!F) mv = "photo";
    const fm = F && mv === "frame";   // 프레임을 움직이는 중: 사진 맞추기 칸은 숨기고 프레임 크기 칸을 보여요
    box.innerHTML = `<div class="in">
      <div class="ed-top"><b>${isV ? "영상 편집" : "사진 편집"}</b><span class="count">${pr ? `${i + 1}·${i + 2}` : i + 1} / ${PH.length}</span><button type="button" class="btn main ed-ok" id="eddone2">완료</button></div>
      <div class="ed-stage${tall ? " tall" : ""}"><canvas width="${W >= H ? 720 : 405}" height="${W >= H ? 405 : 720}"></canvas>${DEPTH_ON && !isV ? `<button type="button" class="dp-playbtn" id="edplay">${PLAY}<span>움직임 보기</span></button>` : ""}</div>
      <p class="drag" id="edhint">${hint()}</p>${(CUTOUT_ON || DEPTH_ON) && !isV ? `
      <div class="ed-cut" id="edcutbox"></div>` : ""}
      <p class="ed-label">${FR_IC.heart}프레임${NEWOLD}<span>${isV ? "영상" : "사진"}이 이 모양이 돼요</span></p>
      <div class="frs" id="edfr">${FRS.map(([v, l]) => `<button type="button" data-v="${v}" class="${F === v ? "on" : ""}">${FR_IC[v]}<span>${l}</span></button>`).join("")}</div>
      ${F || C ? `<p class="ed-label">${F ? "" : "사람 뒤 "}바탕색<span id="edbgn">${esc(pal[bgi] ? pal[bgi].name : "")}</span></p>
      <div class="sws" id="edbg">${pal.map((c, k) => `<button type="button" data-k="${k}" class="${k === bgi ? "on" : ""}" style="--c:${c.c}" aria-label="바탕색 ${esc(c.name)}"></button>`).join("")}</div>${F ? `
      <p class="ed-label">손가락으로 움직일 것</p>
      <div class="seg" id="edmv"><button type="button" data-v="photo" class="${fm ? "" : "on"}">${isV ? "영상" : "사진"}</button><button type="button" data-v="frame" class="${fm ? "on" : ""}">프레임</button></div>` : ""}` : ""}
      ${pr ? `<p class="ed-label">${IC.duo}두 장 배치</p>
      <div class="seg lay" id="edlay">${LAYS.map(([v, l]) => `<button data-v="${v}" class="${R.lay === v ? "on" : ""}">${IC[v]}${l}</button>`).join("")}</div>
      <label class="range"><span id="edrl">${R.lay === "pip" ? "작은 사진 크기" : "앞 칸 비중"}</span><input type="range" id="edr" min="${LIM[0]}" max="${LIM[1]}" step="0.01" value="${R.r}"></label>` : ""}
      ${F ? `<div class="ed-grp" id="edfg"${fm ? "" : " hidden"}><p class="ed-label">프레임 맞추기</p>
      <label class="range"><span id="edfsl">${slot}프레임 크기</span><input type="range" id="edfs" min="${FL[0]}" max="${FL[1]}" step="0.01" value="${(PH[i].duo.fp && PH[i].duo.fp[act] && PH[i].duo.fp[act][2]) || 1}"></label></div>` : ""}
      <div class="ed-grp" id="edpg"${fm ? " hidden" : ""}><p class="ed-label">${F ? `프레임 안의 ${isV ? "영상" : "사진"} 맞추기` : pr ? "칸 안의 사진 맞추기" : isV ? "영상 맞추기" : "사진 맞추기"}</p>
      <label class="range"><span id="edzl">${slot}사진 크기</span><input type="range" id="edzoom" min="1" max="${ZMAX}" step="0.01" value="${m.z || 1}"></label>
      <div class="seg" id="edfit">${[["auto", "자동"], ["cover", "꽉 채우기"], ["whole", "사진 전체"]].map(([v, l]) => `<button data-v="${v}" class="${(m.fit || "auto") === v ? "on" : ""}">${l}</button>`).join("")}</div></div>
      <label class="field"><span>이 ${pr ? "장면" : isV ? "영상" : "사진"}에 넣을 글 <em>(안 써도 돼요)</em></span><textarea id="edcap" rows="2" maxlength="40" placeholder="예: 헬스장에서 시작된 이야기">${esc(PH[i].caption || "")}</textarea></label>
      ${introHere ? `<p class="note" style="margin-top:-4px">1·2번 사진에는 신랑·신부 소개가 나와서, 여기 쓴 글은 영상에 안 나와요.</p>` : ""}
      <div class="ed-nav"><button class="btn ghost" id="edprev"${q <= 0 ? " disabled" : ""}>← 이전 ${pr ? "장면" : "사진"}</button><button class="btn ghost" id="ednext"${q >= SC.length - 1 ? " disabled" : ""}>다음 ${pr ? "장면" : "사진"} →</button></div>
      <button class="btn main" id="eddone">완료</button>
      <p class="ed-label">더 보기</p>
      ${isV ? `<button class="btn ghost" id="edreset">처음 위치로</button>`
        : `<div class="ed-nav"><label class="btn ghost add"><input type="file" id="edswap" accept="image/*"><span id="edswapl">${slot}다른 사진으로 바꾸기</span></label><button class="btn ghost" id="edreset">처음 위치로</button></div>`}
      ${pr ? `<button class="btn ghost" id="edsplit">두 사진을 한 장씩 따로 보이기</button>`
        : isV ? "" : `<p class="ed-label">${IC.duo}한 장면에 두 장${NEWOLD}</p>
        <div class="ed-nav"><button class="btn ghost" id="edjoin"${canJoin ? "" : " disabled"}>${canJoin ? `다음 사진(${i + 2}번)과 묶기` : "다음 사진과 묶기"}</button><label class="btn ghost add${PH.length >= MAX_PHOTOS ? " off" : ""}"><input type="file" id="edpair" accept="image/*"${PH.length >= MAX_PHOTOS ? " disabled" : ""}>새 사진 넣어 묶기</label></div>`}
      <p class="msg" id="edmsg" role="status"></p>
    </div>`;
    const c = box.querySelector("canvas"), q$ = s => box.querySelector(s);
    const toV = e => { const r = c.getBoundingClientRect(), k = W / r.width; return { x: e.clientX * k, y: e.clientY * k }; };   // 끌기용 (차이만 써요)
    const toC = e => { const r = c.getBoundingClientRect(), k = W / r.width; return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }; };   // 누른 자리 (화면 안 좌표)
    // 칸을 바꾸면 슬라이더·버튼·안내도 그 칸 것으로 (화면을 다시 만들지 않아요: 끌던 손가락이 끊기지 않게)
    // 인물만 오려 내기 (11/25): 지금 맞추는 사진(두 장 장면이면 고른 칸)에. 위 화면이 영상에서 보일 모습 그대로라, 눌러 가며 원래 사진과 견줘 봐요
    const edCut = () => {
      const host = q$("#edcutbox"); if (!host) return;
      const k = cur(), p = PH[k], sl = two() ? (act ? "② " : "① ") : "", on = cutOn(p), mine = !!(CUT && CUT.pid === p.id);
      const msg = CUT_MSG && CUT_MSG.pid === p.id ? `<p class="${CUT_MSG.ok ? "cut-ok" : "cut-err"}" role="status">${CUT_MSG.ok ? "✓ " : ""}${esc(CUT_MSG.text)}</p>` : "";
      host.innerHTML = `<p class="ed-label">${IC.person}${sl}인물만 오려 내기${p.mask ? "" : NEWTAG}<span>배경을 지우고 사람만 남겨요</span></p>` + (
        mine ? cutRunHtml("edcutstop", false)
        : p.mask ? `<div class="seg" id="edcut"><button type="button" data-v="0" class="${on ? "" : "on"}">원래 사진</button><button type="button" data-v="1" class="${on ? "on" : ""}">오려 낸 사진</button></div>${msg}`
        : `<button type="button" class="btn ghost cut-go" id="edcutgo"${CUT ? " disabled" : ""}>${IC.person}<span>${sl}인물만 오려 내기</span></button>${msg}<p class="cut-n">${LOCK}<span>${CUT ? "다른 사진을 오려 내는 중이에요. 끝나면 누를 수 있어요." : `${CUT_SAFE} ${cutFirst()}`}</span></p>`);
      if (q$("#edcutgo")) q$("#edcutgo").onclick = () => cutStart(p);
      if (q$("#edcutstop")) q$("#edcutstop").onclick = () => cutStop();
      host.querySelectorAll("#edcut button").forEach(b => b.onclick = () => { if ((b.dataset.v === "1") === on) return; flush(); cutSet(p, b.dataset.v === "1"); CUT_MSG = null; bank.drop(k); shell(); });
    };
    // 입체로 움직이기 (12/15): 원래 사진 | 오려 낸 사진 자리에 '이 사진은 영상에서 [그대로 | 입체로 | 인물만]' (A9)
    const edLook = () => {
      const host = q$("#edcutbox"); if (!host) return;
      const k = cur(), p = PH[k], sl = two() ? (act ? "② " : "① ") : "", v = dpLookOf(p), mine = !!(CUT && CUT.pid === p.id);
      const msg = CUT_MSG && CUT_MSG.pid === p.id && !CUT_MSG.ok ? `<p class="cut-err" role="status">${esc(CUT_MSG.text)}</p>` : "";
      const wait = v === "dp" ? !p.dmap : v === "cut" ? !cutOn(p) : false;
      const b = (key, ic, t) => `<button type="button" data-look="${key}" class="${v === key ? (wait ? "on wait" : "on") : ""}" aria-pressed="${v === key}">${ic}<span>${t}</span></button>`;
      const pane = v === "cut" ? (mine ? cutRunHtml("edcutstop", false) : cutOn(p) ? "" : `${msg}<p class="cut-n">${LOCK}<span>${CUT || (DP && DP.pid) ? "다른 사진을 만드는 중이에요. 끝나면 누를 수 있어요." : `${cutFirst()} ${CUT_SAFE}`.trim()}</span></p><button type="button" class="btn go" id="edcutgo"${CUT || (DP && DP.pid) ? " disabled" : ""}>${sl}인물만 오려 내기</button>`) + dpLookPane(k, null, true)
        : dpLookPane(k, null, true);
      host.innerHTML = `<p class="ed-label">${sl}이 사진은 영상에서<span>${CUTOUT_ON ? "셋 중 하나" : "둘 중 하나"}</span></p>
        <div class="look${CUTOUT_ON ? "" : " two"}" id="edlook" role="group" aria-label="이 사진은 영상에서">${b("flat", IC.photo, "그대로")}${b("dp", IC.cube, "입체로")}${CUTOUT_ON ? b("cut", IC.person, "인물만") : ""}</div>${pane}`;
      host.querySelectorAll("#edlook [data-look]").forEach(x => x.onclick = () => { if (!dpLookSet(p, x.dataset.look)) return; edKeep = !!edPlay; flush(); bank.drop(k); shell(); });   // 움직임을 보던 중이면 바꾼 모습으로 계속 (그대로↔입체로 견주기)
      if (q$("#edcutgo")) q$("#edcutgo").onclick = () => cutStart(p);
      if (q$("#edcutstop")) q$("#edcutstop").onclick = () => cutStop();
      if (q$("#dplgo")) q$("#dplgo").onclick = () => { if (!DP) { DP_END = DP_END && DP_END.why === "done" ? DP_END : null; dpStart("one", p); } };
    };
    edCutNow = DEPTH_ON ? edLook : edCut; edCutNow();
    if (q$("#edplay")) q$("#edplay").onclick = () => { if (edPlay) draw(); else edPlayStart(); };   // 멈추기 = 맞추던 멈춘 장면으로 (draw가 멈춰요)
    const syncSlot = () => { edCutNow(); const mm = PH[cur()].meta || {}; q$("#edzoom").value = mm.z || 1; syncFit(); q$("#edhint").textContent = hint(); q$("#edzl").textContent = `${act ? "② " : "① "}사진 크기`; q$("#edswapl").textContent = `${act ? "② " : "① "}다른 사진으로 바꾸기`; if (q$("#edfs")) { const f = (PH[i].duo && PH[i].duo.fp && PH[i].duo.fp[act]) || []; q$("#edfs").value = f[2] || 1; q$("#edfsl").textContent = `${act ? "② " : "① "}프레임 크기`; } };
    const slotAt = v => {   // 두 장 장면: 누른 자리의 칸 (큰+작은은 작은 사진 먼저)
      const R2 = duoR(); if (!R2) return -1;
      const inb = ([x, y, w, h]) => v.x >= x && v.x <= x + w && v.y >= y && v.y <= y + h;
      return inb(R2.boxes[1]) ? 1 : inb(R2.boxes[0]) ? 0 : -1;
    };
    c.onpointerdown = e => {
      const v = toV(e);
      if (two() && touches.size === 0) { const k = slotAt(toC(e)); if (k >= 0 && k !== act) { act = k; syncSlot(); draw(); } }
      const g = geom(); if (!g) return;
      if (!fm && whole(g)) { meta().fit = "cover"; syncFit(); draw(); }   // 사진 전체로 보이는 중에 끌면 꽉 채우기로 바꿔요
      try { c.setPointerCapture(e.pointerId); } catch (x) {}   // 일부 브라우저는 붙잡기를 거절해요 — 그래도 끌기는 돼요
      touches.set(e.pointerId, v);
    };
    c.onpointermove = e => {
      if (!touches.has(e.pointerId)) return;
      const g = geom(); if (!g) return;
      const m = meta(), prev = touches.get(e.pointerId), now = toV(e);
      touches.set(e.pointerId, now);
      if (fm) {   // 프레임 옮기기(한 손가락) · 크기(두 손가락)
        if (touches.size === 1) frameBy(now.x - prev.x, now.y - prev.y);
        else {
          const other = [...touches].find(([id]) => id !== e.pointerId)[1];
          const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(now.x - other.x, now.y - other.y);
          if (d0 >= 1) { frameBy(0, 0, d1 / d0); q$("#edfs").value = PH[i].duo.fp[act][2]; }
        }
        draw(); later(PH[i]); return;
      }
      if (touches.size === 1) {
        const a = Movie.kit.place(g.ph.img, g.bw, g.bh, m.z, m.cx, m.cy);
        const want = { cx: m.cx - (now.x - prev.x) / a.dw, cy: m.cy - (now.y - prev.y) / a.dh };
        const b = Movie.kit.place(g.ph.img, g.bw, g.bh, m.z, want.cx, want.cy);
        m.cx = b.cx; m.cy = b.cy;
        if (Math.abs(b.cx - want.cx) > 1e-4 || Math.abs(b.cy - want.cy) > 1e-4) edge();
      } else {
        const other = [...touches].find(([id]) => id !== e.pointerId)[1];
        const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(now.x - other.x, now.y - other.y);
        if (d0 < 1) return;
        m.z = Math.max(1, Math.min(ZMAX, m.z * d1 / d0));
        const b = Movie.kit.place(g.ph.img, g.bw, g.bh, m.z, m.cx, m.cy); m.cx = b.cx; m.cy = b.cy;
        q$("#edzoom").value = m.z;
      }
      draw(); later();
    };
    c.onpointerup = c.onpointercancel = e => { touches.delete(e.pointerId); };
    c.onwheel = e => {
      e.preventDefault();
      if (fm) { frameBy(0, 0, Math.exp(-e.deltaY * .0015)); q$("#edfs").value = PH[i].duo.fp[act][2]; draw(); later(PH[i]); return; }
      const g = geom(); if (!g) return;
      const m = meta(); if (whole(g)) { m.fit = "cover"; syncFit(); }
      m.z = Math.max(1, Math.min(ZMAX, m.z * Math.exp(-e.deltaY * .0015)));
      const b = Movie.kit.place(g.ph.img, g.bw, g.bh, m.z, m.cx, m.cy); m.cx = b.cx; m.cy = b.cy;
      q$("#edzoom").value = m.z; draw(); later();
    };
    q$("#edzoom").oninput = e => {
      const g = geom(); if (!g) return;
      const m = meta(); if (whole(g)) { m.fit = "cover"; syncFit(); }
      m.z = +e.target.value;
      const b = Movie.kit.place(g.ph.img, g.bw, g.bh, m.z, m.cx, m.cy); m.cx = b.cx; m.cy = b.cy;
      draw(); later();
    };
    box.querySelectorAll("#edfit button").forEach(b => b.onclick = () => { meta().fit = b.dataset.v; syncFit(); draw(); later(); });
    if (pr) {
      box.querySelectorAll("#edlay button").forEach(b => b.onclick = () => {
        PH[i].duo = { ...(PH[i].duo || {}), lay: b.dataset.v, r: null, fp: null }; later(PH[i]);   // 배치를 바꾸면 비율은 그 배치의 기본값으로, 옮겨 둔 프레임도 처음 자리로 (프레임·바탕색은 그대로)
        if (q$("#edfs")) q$("#edfs").value = 1;
        box.querySelectorAll("#edlay button").forEach(x => x.classList.toggle("on", x === b));
        const R2 = duoR(), L2 = Movie.kit.DUO_LIM[R2.lay], r = q$("#edr"); r.min = L2[0]; r.max = L2[1]; r.value = R2.r;
        q$("#edrl").textContent = R2.lay === "pip" ? "작은 사진 크기" : "앞 칸 비중";
        draw();
      });
      q$("#edr").oninput = e => { PH[i].duo = { ...(PH[i].duo || {}), lay: (PH[i].duo || {}).lay || null, r: +e.target.value }; later(PH[i]); draw(); };
      q$("#edsplit").onclick = () => { flush(); unpair(i); act = 0; shell(); };
    } else if (!isV) {
      q$("#edpair").onchange = async e => {
        const f = e.target.files && e.target.files[0]; if (!f) return;
        q$("#edmsg").textContent = "사진 넣는 중…";
        try { await insertPhoto(i + 1, f); flush(); pairUp(i); bank.close(); bank = Movie.bank(PH); act = 1; shell(); }   // 뒤에 사진이 끼어들어 번호가 밀리니 사진 창고를 새로
        catch (x) { q$("#edmsg").textContent = "이 사진은 열 수 없어요."; }
      };
      q$("#edjoin").onclick = () => { if (!canJoin) return; flush(); pairUp(i); act = 0; shell(); };
    }
    {
      // 프레임: 모양을 고르면 사진이 그 모양으로 다듬어져요. 바탕색은 템플릿에 맞춘 색 중에서, 움직일 것은 사진/프레임
      box.querySelectorAll("#edfr button").forEach(b => b.onclick = () => { flush(); setDuo(PH[i], { fr: b.dataset.v || null, fp: null }); if (!b.dataset.v) mv = "photo"; shell(); });
      box.querySelectorAll("#edbg button").forEach(b => b.onclick = () => {
        PH[i].duo = { ...(PH[i].duo || {}), bg: +b.dataset.k }; later(PH[i]);
        box.querySelectorAll("#edbg button").forEach(x => x.classList.toggle("on", x === b));
        q$("#edbgn").textContent = (pal[+b.dataset.k] || {}).name || ""; draw();
      });
      box.querySelectorAll("#edmv button").forEach(b => b.onclick = () => { if (mv === b.dataset.v) return; flush(); mv = b.dataset.v; shell(); });
      if (q$("#edfs")) q$("#edfs").oninput = e => { fpOf()[act][2] = +e.target.value; frameBy(0, 0); draw(); later(PH[i]); };
    }
    let capT = 0;
    q$("#edcap").oninput = e => { PH[i].caption = e.target.value; clearTimeout(capT); capT = setTimeout(() => { replan(); draw(); }, 150); later(PH[i]); };
    const go2 = j => { flush(); i = j; act = 0; mv = "photo"; shell(); };
    q$("#edprev").onclick = () => { if (q > 0) go2(SC[q - 1][0]); };
    q$("#ednext").onclick = () => { if (q < SC.length - 1) go2(SC[q + 1][0]); };
    q$("#eddone").onclick = q$("#eddone2").onclick = () => history.back();
    if (q$("#edswap")) q$("#edswap").onchange = async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      q$("#edmsg").textContent = "사진 바꾸는 중…";
      try { const k = cur(); await replacePhoto(k, f); bank.drop(k); shell(); }
      catch (x) { q$("#edmsg").textContent = "이 사진은 열 수 없어요."; }
    };
    q$("#edreset").onclick = () => {
      if (fm) { fpOf()[act] = [0, 0, 1]; q$("#edfs").value = 1; draw(); later(PH[i]); return; }   // 프레임을 움직이는 중이면 프레임을 처음 자리·크기로
      PH[cur()].meta = { cx: .5, cy: .5, z: 1, fit: "auto" }; q$("#edzoom").value = 1; syncFit(); draw(); later();
    };
    await Movie.fonts(T, sampleText(data()));
    await bank.need(pr ? [i, i + 1] : [i], [i - 1, i + (pr ? 2 : 1)].filter(j => j >= 0 && j < PH.length));
    draw();
    if (DEPTH_ON && o && o.play && !edPlayed && !reduce) { edPlayed = true; requestAnimationFrame(() => edPlayStart()); }   // '견주기'로 열었으면 바로 움직여요 (P3-5)
    else if (DEPTH_ON && edKeep) { edKeep = false; requestAnimationFrame(() => edPlayStart()); }
  }
  ED = { close(){ flush(); if (PH[i]) savePhoto(PH[i]); bank.close(); box.remove(); document.body.style.overflow = ""; },   // 닫기는 뒤로 가기(전체 popstate)에서
    // 인물만 오려 내기가 시작되거나 끝났을 때 (11/25): 방금 오려 낸 사진(made)이 있으면 그 사진을 새로 풀어 화면째 다시, 아니면 그 칸만
    cut(made){ if (made) { const k = PH.indexOf(made); if (k >= 0) bank.drop(k); shell(); } else if (edCutNow) edCutNow(); },
    // 입체로 움직이기 (12/15): 깊이 지도가 막 생긴 사진(p)이 이 장면이면 풀어 둔 사진에 바로 붙여서 다시 그려요. 아니면 셋 중 하나 칸만
    dp(p){ const k = p ? PH.indexOf(p) : -1; if (k >= 0 && (k === i || (two() && k === i + 1))) { const v = bank.get(k); if (v && !v.cut && !v.depth) { v.depth = p.dmap; v.dk = p; } draw(); } if (edCutNow) edCutNow(); } };
  shell();
}

let ADDING = false;
const lockPhotos = () => app.querySelectorAll(".photos button, #pick, #pickv, #sortd, #unsort, #next, #prev, .photo-tools button, .photo-tools input").forEach(b => { b.disabled = true; });
async function addPhotos(files){
  if (ADDING) return;
  ADDING = true;
  const arr = [...(files || [])], room = MAX_PHOTOS - PH.length, use = arr.slice(0, Math.max(0, room));
  const vn = use.filter(Movie.isVideo).length;
  let bad = 0, unsaved = 0, vi = 0, vover = 0, clips = 0;
  lockPhotos();
  try {
    for (let i = 0; i < use.length; i++) {
      if (S.step === 2) say(`사진 정리 중… ${i + 1} / ${use.length}`, "#busy");
      try {
        if (Movie.isVideo(use[i])) {   // 영상: 5초 안쪽이면 통째로 바로, 길면 쓸 부분을 고르는 창을 하나씩 (clipOf)
          vi++;
          if (clipCount() >= MAX_CLIPS) { vover++; continue; }
          const tag = vn > 1 ? ` ${vi} / ${vn}` : "";
          if (S.step === 2) say(`영상 여는 중…${tag}`, "#busy");
          const c = await clipOf(use[i], vn > 1 ? `영상 ${vi} / ${vn}` : "", p => { if (S.step === 2) say(`영상 준비 중…${tag} ${pct(p)}%`, "#busy"); });
          if (c) { if (!(await insertClip(PH.length, c))) unsaved++; clips++; }
        } else if (!(await insertPhoto(PH.length, use[i]))) unsaved++;
      }
      catch (e) { bad++; }
    }
  } finally { ADDING = false; }
  if (DEPTH_ON) dpKick();   // 새로 넣은 사진도 입체로 (모델이 저장돼 있을 때만, 12/15)
  if (S.step !== 2) return;   // 그사이 다른 화면으로 갔으면 그 화면을 덮지 않아요
  if (clips && PH.length && PH[PH.length - 1].vid) { SEL = PH.length - 1; TAB = "order"; }   // 방금 넣은 영상을 골라 두고 '순서'를 열어 둬요: 맨 뒤에 들어가니 바로 자리를 옮길 수 있게
  stepPhotos();
  const notes = [];
  if (clips) notes.push(`영상 ${clips}개를 맨 뒤에 넣었어요. 아래 '자리 고르기'로 원하는 자리에 옮길 수 있어요.`);
  if (arr.length > use.length) notes.push(`사진은 ${MAX_PHOTOS}장까지 넣을 수 있어요.`);
  if (vover) notes.push(`영상은 ${MAX_CLIPS}개까지 넣을 수 있어요.`);
  if (bad) notes.push(`${bad}장은 열 수 없어서 뺐어요.`);
  if (unsaved) notes.push("휴대폰 저장 공간이 부족해서 일부 사진을 이 폰에 보관하지 못했어요. 새로고침하면 사라질 수 있어요.");
  say(notes.join(" "), "#busy");
}

// ===== 3. 글 =====
function lineBox(id, label, toggle, on){
  const v = lineOf(id);
  return `<div class="line${on ? "" : " off"}" data-id="${id}">
    <div class="head">${toggle ? `<label class="toggle"><input type="checkbox" data-on="${id}"${on ? " checked" : ""}>${label}</label>` : `<span>${label}</span>`}
      <button class="text-btn" data-next="${id}"${on ? "" : " disabled"}>다른 문장</button></div>
    <textarea rows="${Math.max(1, v.split("\n").length)}" data-edit="${id}" maxlength="60"${on ? "" : " disabled"}>${esc(v)}</textarea>
  </div>`;
}
function stepWords(){
  app.innerHTML = `${topBar(3)}
    <h2 class="title">영상에 들어갈 글</h2>
    <p class="sub">추천 문장을 그대로 써도 되고, 눌러서 고쳐도 돼요. 줄을 바꾸면 영상에서도 줄이 바뀌어요.</p>
    <div class="panel">
      <div class="row2">
        <label class="field">신랑 이름<input id="groom" value="${esc(S.groom)}" placeholder="예: 민준" maxlength="12" autocomplete="off"></label>
        <label class="field">신부 이름<input id="bride" value="${esc(S.bride)}" placeholder="예: 서연" maxlength="12" autocomplete="off"></label>
      </div>
      <div class="row2">
        <label class="field"><span>영문 이름 <em>(선택)</em></span><input id="groomEn" value="${esc(S.groomEn)}" placeholder="MINJUN" maxlength="16" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase"></label>
        <label class="field"><span>영문 이름 <em>(선택)</em></span><input id="brideEn" value="${esc(S.brideEn)}" placeholder="SEOYEON" maxlength="16" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase"></label>
      </div>
      <div class="row2 dates">
        <label class="field">예식 날짜<input type="date" id="date" value="${esc(S.date)}"></label>
        <label class="field"><span>사귄 날 <em>(선택)</em></span><input type="date" id="met" value="${esc(S.met)}"></label>
      </div>
      <p class="note" style="margin:-4px 2px 0">사귄 날을 넣으면 "함께한 지 1,234일째" 같은 문장에 날수가 들어가요.</p>
    </div>
    <h3 class="sec">여는 장면</h3>
    ${lineBox("open", "큰 글씨", false, true)}
    <h3 class="sec">신랑·신부 소개<em>1번 사진은 신랑, 2번 사진은 신부</em></h3>
    <div class="line${S.introOn ? "" : " off"}">
      <div class="head"><label class="toggle"><input type="checkbox" id="introOn"${S.introOn ? " checked" : ""}>넣기</label><span></span></div>
      <div class="intro-fields">
        <label class="field">신랑 소개<input id="introGroom" value="${esc(S.introGroom)}" placeholder="#다정함 #ENFJ #요리왕" maxlength="30" autocomplete="off"${S.introOn ? "" : " disabled"}></label>
        <label class="field">신부 소개<input id="introBride" value="${esc(S.introBride)}" placeholder="#웃음많음 #INFP #여행" maxlength="30" autocomplete="off"${S.introOn ? "" : " disabled"}></label>
      </div>
    </div>
    <h3 class="sec">사진 위 이야기<em>사진 사이사이에 나와요</em></h3>
    ${S.story.map((x, i) => lineBox("story" + i, `${i + 1}번째 넣기`, true, x.on)).join("")}
    <p class="note">어디서 만났는지 적으면 더 두 분다워져요. 예: 헬스장에서 시작된 이야기</p>
    <h3 class="sec">부모님께</h3>
    ${lineBox("parents", "넣기", true, S.parentsOn)}
    <h3 class="sec">하객께 인사</h3>
    ${lineBox("thanks", "넣기", true, S.thanksOn)}
    <h3 class="sec">마지막 장면</h3>
    ${lineBox("close", "큰 글씨", false, true)}
    <p class="note">식장에서 하객 입장 동안 반복해서 튼다면 "곧 예식이 시작됩니다"는 시점이 안 맞을 수 있어요.</p>
    ${navBar("이전", "다음: 음악 고르기")}`;
  ["groom", "bride", "groomEn", "brideEn", "date", "met", "introGroom", "introBride"].forEach(k => { $("#" + k).oninput = e => { S[k] = e.target.value; save(); }; });
  ["date", "met"].forEach(k => { $("#" + k).onchange = () => stepWords(); });   // 날수 문장 다시 채우기
  $("#introOn").onchange = e => { S.introOn = e.target.checked; save(); stepWords(); };
  app.querySelectorAll("textarea[data-edit]").forEach(t => t.oninput = () => {
    const id = t.dataset.edit, v = t.value;
    if (id.startsWith("story")) S.story[+id.slice(5)].edit = v; else S[id + "Edit"] = v;
    t.rows = Math.max(1, v.split("\n").length);
    save();
  });
  app.querySelectorAll("[data-next]").forEach(b => b.onclick = () => {
    const id = b.dataset.next;
    if (id.startsWith("story")) { const x = S.story[+id.slice(5)]; x.pick++; x.edit = null; } else { S[id]++; S[id + "Edit"] = null; }
    save();
    const t = app.querySelector(`textarea[data-edit="${id}"]`); t.value = lineOf(id); t.rows = Math.max(1, t.value.split("\n").length);
  });
  app.querySelectorAll("[data-on]").forEach(c => c.onchange = () => {
    const id = c.dataset.on;
    if (id.startsWith("story")) S.story[+id.slice(5)].on = c.checked; else S[id + "On"] = c.checked;
    save(); stepWords();
  });
  bindNav(() => go(4));
}

// ===== 4. 음악 =====
// 음악을 풀고(decode) 박자 자리까지 찾아서 AUD에 둬요. 같은 음악을 여러 곳에서 한꺼번에 불러도 한 번만 풀어요
let AUDJOB = { key: "", job: null };
async function setAud(key, buf){
  let beats = null;
  try { beats = await Movie.beats(buf); } catch (e) {}
  AUD = { key, buf, beats, peaks: null };
}
function music(){
  const key = audKey();
  if (!key) return Promise.resolve(null);
  if (AUD.key === key && AUD.buf) return Promise.resolve(AUD.buf);
  if (AUDJOB.key === key && AUDJOB.job) return AUDJOB.job;
  const job = (async () => {
    let ab;
    if (S.track === "mine") ab = MINE.bytes.slice(0);
    else {
      const t = LIST.find(x => x.id === S.track);
      if (!t) return null;
      const r = await fetch(t.file);
      if (!r.ok) throw new Error("음원을 받지 못했어요");
      ab = await r.arrayBuffer();
    }
    const buf = await Movie.decode(ab);
    await setAud(key, buf);
    return buf;
  })();
  AUDJOB = { key, job };
  const clear = () => { if (AUDJOB.job === job) AUDJOB = { key: "", job: null }; };
  job.then(clear, clear);
  return job;
}
function trackRow(id, title, sub, canPlay){
  const on = S.track === id;
  return `<div class="track${on ? " on" : ""}">
    <span class="box">${CHECK}</span>
    <button class="pick" data-t="${id}" aria-pressed="${on}"><b>${esc(title)}</b><span>${esc(sub)}</span></button>
    ${canPlay ? `<button class="play" data-p="${id}" aria-label="미리듣기">${PLAY}</button>` : ""}
  </div>`;
}
// 구간 고르기에 그리는 소리 물결 (곡 전체를 240칸으로)
function peaksOf(buf){
  if (AUD.buf === buf && AUD.peaks) return AUD.peaks;
  const N = 240, L = buf.getChannelData(0), step = Math.max(1, Math.floor(L.length / N)), out = new Float32Array(N);
  let top = 0;
  for (let i = 0; i < N; i++) { let m = 0; for (let j = i * step, e = Math.min(L.length, j + step); j < e; j += 48) { const v = Math.abs(L[j]); if (v > m) m = v; } out[i] = m; if (m > top) top = m; }
  if (top > 0) for (let i = 0; i < N; i++) out[i] /= top;
  if (AUD.buf === buf) AUD.peaks = out;
  return out;
}
function drawWave(cv, buf, a, b, head){
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth || 300, h = cv.clientHeight || 64;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const x = cv.getContext("2d"), P = peaksOf(buf), D = buf.duration, css = getComputedStyle(cv);
  const on = css.getPropertyValue("--accent").trim() || "#c2185b", off = css.getPropertyValue("--line").trim() || "#ccc", ink = css.getPropertyValue("--ink").trim() || "#111";
  x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
  // 고른 부분: 옅은 바탕 + 양쪽 세로 줄 (끌어서 옮기는 창처럼 보이게)
  const xa = a / D * w, xb = b / D * w;
  x.fillStyle = on; x.globalAlpha = .14; x.fillRect(xa, 0, xb - xa, h); x.globalAlpha = 1;
  x.fillRect(xa, 0, 3, h); x.fillRect(Math.max(xa, xb - 3), 0, 3, h);
  const bw = w / P.length;
  for (let i = 0; i < P.length; i++) {
    const t = (i + .5) / P.length * D, bh = Math.max(2, P[i] * (h - 14));
    x.fillStyle = t >= a && t <= b ? on : off;
    x.fillRect(i * bw + bw * .15, (h - bh) / 2, bw * .7, bh);
  }
  if (head != null) { x.fillStyle = ink; x.fillRect(Math.max(0, Math.min(w - 2, head / D * w - 1)), 0, 2, h); }
}
// 영상 길이 고르기 (11/11 손질): 전에는 "음악에서 쓸 구간"에 시작·끝 슬라이더 두 개 + 곡 전체/3분/1분/30초였어요 — 무엇을 정하는 건지(영상 길이) 드러나지 않았어요
//   지금: ① 길이를 먼저 고르고("사진 수에 맞게"가 기본 = 곡 전체) ② 길이를 골랐을 때만 "음악의 어느 부분"을 물결에서 끌어서 정해요 ③ 그 결과를 한 줄로 알려 줘요
//   저장하는 값(S.cut)과 엔진 계산은 그대로예요
const CUT_QUICK = [[30, "30초", "짧게"], [60, "1분", "인스타용"], [180, "3분", "식장용"]];
// 지금 고른 길이: "0" 사진 수에 맞게(곡 전체) · "30" · "60" · "180" · "c" 직접
const quickOf = (a, b, D) => { if (a < .05 && b > D - .05) return "0"; const hit = CUT_QUICK.find(([v]) => Math.abs(b - a - v) < .15); return hit ? String(hit[0]) : "c"; };
// 이렇게 고르면 영상이 어떻게 되는지 한 줄로 (영상이 몇 초인지, 사진이 빨라지는지)
function lenNote(buf){
  const n = PH.length; if (!n || !buf) return "";
  const P = planNow(tpl(), data(), buf), c = cutOf(buf), want = c.b - c.a, mix = clipCount() > 0, what = mix ? `사진·영상 ${n}개` : `사진 ${n}장`;
  const per = (P.fast || P.avg || P.per).toFixed(1);
  const L = `영상은 약 ${lenKo(P.total)} 길이`;
  if (P.total > want + .5) return c.whole ? `${what}${mix ? "가" : "이"} 음악보다 길어요. ${L}가 되고, 음악이 한 번 더 이어져요.`
    : `${what}${mix ? "를" : "을"} ${lenKo(want)} 안에 다 넣을 수 없어요. ${L}가 되고, 음악이 한 번 더 이어져요. 길이를 늘리거나 사진을 줄여 주세요.`;
  if (c.whole) return `${what} · 한 장에 약 ${per}초씩 나와서, ${L}예요.`;
  if (P.fast) return `${lenKo(want)}에 맞추려고, 글이 없는 사진은 한 장에 약 ${per}초씩 빠르게 넘어가요.`;
  if (P.total < want - 4) return `사진이 적어서 ${L}예요. 음악은 영상 끝에서 서서히 작아져요.`;
  return `한 장에 약 ${per}초씩 나와서, ${L}예요.`;
}
// 박자 맛보기: 음악을 틀면서, 실제 영상에서 장면이 바뀌는 바로 그 순간에 내 사진을 넘겨 보여요. 점 4개는 박자(첫 박이 큰 점)
//   스위치를 껐다 켜면 같은 자리부터 다시 틀어서, 켰을 때와 껐을 때를 바로 견줘 볼 수 있어요 (글로는 와닿지 않던 기능이라 직접 느끼게)
let STOP_DEMO = null;
const DEMO_IDLE = `${PLAY}<span>내 사진으로 미리 느껴 보기</span>`, CUT_IDLE = `${PLAY}<span>이 부분 들어 보기</span>`;
function beatDemo(buf){
  const btn = $("#bdplay"), img = $("#bdimg"), dots = $("#bddots");
  if (!btn) { STOP_DEMO = null; return; }
  const ds = [...dots.querySelectorAll("i")];
  let raf = 0;
  const stop = () => { cancelAnimationFrame(raf); if (PREV.dataset.demo) { PREV.pause(); PREV.dataset.demo = ""; } if (btn.isConnected) { btn.innerHTML = DEMO_IDLE; ds.forEach(d => d.classList.remove("on")); } };
  STOP_DEMO = stop;
  btn.onclick = () => {
    if (PREV.dataset.demo && !PREV.paused) { stop(); return; }
    const id = S.track, src = id === "mine" ? mineUrl() : (LIST.find(x => x.id === id) || {}).file;
    if (!src) return;
    const P = planNow(tpl(), data(), buf), c = cutOf(buf), half = (P.xf || tpl().xf || 0) / 2;
    const sw = P.segs.filter(g => g.kind === "photo").map(g => ({ t: g.start - half, i: g.i }));   // 사진이 바뀌는 순간 = 겹쳐 넘어가는 한가운데
    if (sw.length < 2) return;
    const from = Math.max(0, sw[0].t, sw[1].t - 2.5);   // 두 번째 사진으로 넘어가기 조금 전부터
    const to = Math.min(c.b - c.a, P.total, from + 24, Math.max(from + 12, sw[Math.min(sw.length - 1, 5)].t + 1.5));
    const B = AUD.beats ? AUD.beats.beats : [], down = AUD.beats ? AUD.beats.down : 0;
    if (PREV.dataset.cut) { PREV.dataset.cut = ""; const cb = $("#cutplay"); if (cb) cb.innerHTML = CUT_IDLE; }
    app.querySelectorAll("[data-p]").forEach(x => x.innerHTML = PLAY);
    if (PREV.dataset.id !== id) { PREV.src = src; PREV.dataset.id = id; }
    PREV.dataset.demo = "1";
    let k = -1, nb = -1;
    const tick = () => {
      if (!btn.isConnected || !PREV.dataset.demo || PREV.paused) { stop(); return; }
      const mt = PREV.currentTime, t = mt - c.a;
      if (t >= to) { stop(); return; }
      let j = 0; while (j + 1 < sw.length && sw[j + 1].t <= t) j++;
      if (j !== k) { const first = k < 0; k = j; if (PH[sw[j].i]) img.src = PH[sw[j].i].url; if (!first) { img.classList.remove("pop"); void img.offsetWidth; img.classList.add("pop"); } }
      while (nb + 1 < B.length && B[nb + 1] <= mt) nb++;
      const ph = nb >= 0 ? (((nb - down) % 4) + 4) % 4 : -1, live = nb >= 0 && mt - B[nb] < .16;
      ds.forEach((d, q) => d.classList.toggle("on", live && q === ph));
      raf = requestAnimationFrame(tick);
    };
    const start = () => {
      PREV.onloadedmetadata = null;
      try { PREV.currentTime = c.a + from; } catch (x) {}
      PREV.play().then(() => { btn.innerHTML = `${PAUSE}<span>멈추기</span>`; raf = requestAnimationFrame(tick); }).catch(() => { PREV.dataset.demo = ""; say("미리듣기를 열지 못했어요.", "#busy"); });
    };
    if (PREV.readyState >= 1) start(); else { PREV.onloadedmetadata = start; PREV.load(); }
  };
}
function stepMusic(){
  const buf = curBuf(), c = cutOf(buf), D = buf ? buf.duration : 0, clear = !!(buf && beatClear());
  let nat = 0;   // 길이를 안 고르면(사진 수에 맞게) 영상이 몇 초인지
  if (buf) { const keep = S.cut; S.cut = null; try { nat = planNow(tpl(), data(), buf).total; } finally { S.cut = keep; } }
  STOP_DEMO = null;
  app.innerHTML = `${topBar(4)}
    <h2 class="title">배경 음악</h2>
    <p class="sub">휴대폰에 있는 음악 파일을 골라 주세요. 영상 끝에서는 음악이 서서히 작아져요.</p>
    <label class="btn main add"><input type="file" id="mine" accept="audio/*,.mp3,.m4a,.wav,.aac">${MINE ? "다른 음악으로 바꾸기" : "음악 파일 고르기"}</label>
    <p class="note">mp3·m4a 파일을 넣을 수 있어요. 아이폰은 '파일' 앱에 있는 음악만 고를 수 있어요.</p>
    <p class="busy" id="busy" role="status">${!buf && audKey() ? "음악 확인 중…" : ""}</p>
    ${!audKey() ? `<div class="empty">
      <p class="empty-h">음악을 넣으면 이런 게 돼요</p>
      <ul class="feats">
        <li>${IC.beat}<p><b>박자에 맞춰 넘기기</b>노래 박자에 사진이 착착 바뀌어요.</p></li>
        <li>${IC.len}<p><b>영상 길이 고르기</b>30초·1분·3분, 음악의 원하는 부분만 쓸 수 있어요.</p></li>
      </ul></div>` : ""}
    <div class="tracks" style="margin-top:14px">
      ${LIST.map(t => trackRow(t.id, t.title, `${t.by} · ${t.mood}`, true)).join("")}
      ${MINE ? trackRow("mine", MINE.name, buf && S.track === "mine" ? `내가 고른 음악 · ${lenKo(D)}` : "내가 고른 음악", true) : ""}
      ${trackRow("", "음악 없이", "소리 없는 영상", false)}
    </div>
    ${buf ? `<h3 class="sec ic">${IC.len}영상 길이${NEWOLD}</h3>
    <div class="lens" id="cutq">
      <button type="button" data-v="0" class="wide"><b>사진 수에 맞게</b><small>약 ${lenKo(nat)} · 기본</small></button>
      ${CUT_QUICK.map(([v, l, sm]) => `<button type="button" data-v="${v}"${D < v + .5 ? " disabled" : ""}><b>${l}</b><small>${sm}</small></button>`).join("")}
      <button type="button" data-v="c"${D <= CUT_MIN ? " disabled" : ""}><b>직접</b><small>구간 고르기</small></button>
    </div>
    <p class="result" id="cutres" role="status"></p>
    <div class="panel cut" id="cutbox" hidden>
      <p class="cut-q"><b>음악의 어느 부분을 쓸까요?</b><span>분홍색 부분이 영상에 들어가요. 끌어서 옮겨 보세요.</span></p>
      <canvas id="wave" aria-hidden="true"></canvas>
      <div class="cut-info"><span id="cta"></span><b id="ctl"></b><span id="ctb"></span></div>
      <label class="range"><span>시작</span><input type="range" id="cuta" min="0" max="${D.toFixed(1)}" step="0.1" value="${c.a.toFixed(1)}" aria-label="구간 시작"${D <= CUT_MIN ? " disabled" : ""}></label>
      <label class="range" id="rowb" hidden><span>끝</span><input type="range" id="cutb" min="0" max="${D.toFixed(1)}" step="0.1" value="${c.b.toFixed(1)}" aria-label="구간 끝"${D <= CUT_MIN ? " disabled" : ""}></label>
      <button type="button" class="btn ghost cutplay" id="cutplay">${CUT_IDLE}</button>
    </div>
    <h3 class="sec ic">${IC.beat}박자${NEWOLD}</h3>
    <div class="panel beatbox">
      <label class="toggle sw"><span>노래 박자에 맞춰 사진 넘기기</span><input type="checkbox" id="beat"${S.beat !== false && clear ? " checked" : ""}${clear ? "" : " disabled"}></label>
      <p class="note" id="beatnote" style="margin:0"></p>
      ${clear && PH.length >= 2 ? `<div class="bdemo">
        <div class="bd-screen${tallNow() ? " tall" : ""}"><img id="bdimg" src="${PH[0].url}" alt=""><span class="bd-dots" id="bddots" aria-hidden="true"><i></i><i></i><i></i><i></i></span></div>
        <button type="button" class="btn ghost cutplay" id="bdplay">${DEMO_IDLE}</button>
        <p class="note" style="margin:0">음악과 함께 사진이 바뀌는 순간을 보세요. 틀어 둔 채로 위 스위치를 껐다 켜면 차이가 느껴져요.</p>
      </div>` : ""}
    </div>` : ""}
    ${navBar("이전", "다음: 미리 보기")}`;
  const stopCut = () => { if (PREV.dataset.cut) { PREV.pause(); PREV.dataset.cut = ""; } const cb = $("#cutplay"); if (cb) cb.innerHTML = CUT_IDLE; };
  const stopDemo = () => { if (STOP_DEMO) STOP_DEMO(); };
  app.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { S.track = b.dataset.t; save(); PREV.pause(); PREV.dataset.cut = ""; PREV.dataset.demo = ""; stepMusic(); });
  app.querySelectorAll("[data-p]").forEach(b => b.onclick = () => {
    const id = b.dataset.p, src = id === "mine" ? mineUrl() : (LIST.find(x => x.id === id) || {}).file;
    if (!src) return;
    const same = PREV.dataset.id === id && !PREV.paused && !PREV.dataset.cut && !PREV.dataset.demo;
    stopCut(); stopDemo();
    app.querySelectorAll("[data-p]").forEach(x => x.innerHTML = PLAY);
    if (same) { PREV.pause(); return; }
    if (PREV.dataset.id !== id) { PREV.src = src; PREV.dataset.id = id; }
    PREV.play().then(() => { b.innerHTML = PAUSE; }).catch(() => say("미리듣기를 열지 못했어요.", "#busy"));
  });
  $("#mine").onchange = async e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    say("음악 확인 중…", "#busy");
    try {
      const bytes = await f.arrayBuffer();
      const buf2 = await Movie.decode(bytes.slice(0));
      dropMineUrl(); PREV.removeAttribute("src");
      MINE = { name: f.name.replace(/\.[^.]+$/, ""), bytes, type: f.type || "audio/mpeg" };
      await DB.set("music", MINE);
      await setAud(`mine:${MINE.name}:${bytes.byteLength}`, buf2);
      S.track = "mine"; S.cut = null; save(); PREV.pause(); PREV.dataset.id = ""; PREV.dataset.cut = ""; PREV.dataset.demo = "";
      stepMusic();
      say(`${lenKo(buf2.duration)}짜리 음악을 넣었어요.`, "#busy");
    } catch (err) { say("이 파일은 열 수 없어요. mp3나 m4a 파일로 넣어 주세요.", "#busy"); }
  };
  if (buf) {
    const A = $("#cuta"), B = $("#cutb"), wave = $("#wave");
    let a = c.a, b = c.b, mode = quickOf(a, b, D);
    const result = () => { const el = $("#cutres"); if (el) el.textContent = lenNote(buf); };
    const paint = () => {
      $("#cutbox").hidden = mode === "0"; $("#rowb").hidden = mode !== "c";
      app.querySelectorAll("#cutq button").forEach(x => { x.classList.toggle("on", x.dataset.v === mode); x.setAttribute("aria-pressed", x.dataset.v === mode); });
      if (mode === "0") return;
      $("#cta").textContent = mmss(a); $("#ctb").textContent = mmss(b); $("#ctl").textContent = lenKo(b - a);
      A.max = (mode === "c" ? D : Math.max(0, D - (b - a))).toFixed(1); A.value = a; B.value = b;   // 길이를 골랐으면 시작 슬라이더 하나로 창을 옮겨요
      drawWave(wave, buf, a, b, PREV.dataset.cut && !PREV.paused ? PREV.currentTime : null);
    };
    const commit = () => { S.cut = a < .05 && b > D - .05 ? null : { key: AUD.key, a: +a.toFixed(2), b: +b.toFixed(2) }; save(); result(); };
    const slide = na => { const len = b - a; a = Math.max(0, Math.min(D - len, na)); b = a + len; };   // 길이는 그대로, 자리만
    A.oninput = () => {
      stopCut(); stopDemo();
      if (mode === "c") { a = Math.max(0, Math.min(+A.value, D - CUT_MIN)); if (b - a < CUT_MIN) b = Math.min(D, a + CUT_MIN); } else slide(+A.value);
      paint();
    };
    B.oninput = () => { stopCut(); stopDemo(); mode = "c"; b = Math.min(D, Math.max(+B.value, CUT_MIN)); if (b - a < CUT_MIN) a = Math.max(0, b - CUT_MIN); paint(); };
    A.onchange = B.onchange = commit;
    app.querySelectorAll("#cutq button").forEach(x => x.onclick = () => {
      if (x.disabled) return;
      stopCut(); stopDemo();
      const v = x.dataset.v;
      if (v === "0") { a = 0; b = D; }
      else if (v !== "c") { const len = +v; if (mode === "0") a = 0; a = Math.max(0, Math.min(a, D - len)); b = Math.min(D, a + len); }   // 처음 고르면 곡의 처음부터, 그다음엔 보던 자리에서
      mode = v; commit(); paint();
    });
    // 물결을 끌면 고른 부분이 통째로 옮겨져요 (바깥을 누르면 그 자리로)
    let drag = null;
    const tAt = e => { const r = wave.getBoundingClientRect(); return (e.clientX - r.left) / Math.max(1, r.width) * D; };
    wave.onpointerdown = e => {
      stopCut(); stopDemo();
      const t = tAt(e);
      if (t < a || t > b) { slide(t - (b - a) / 2); paint(); }
      drag = { t, a };
      try { wave.setPointerCapture(e.pointerId); } catch (x) {}
    };
    wave.onpointermove = e => { if (!drag) return; slide(drag.a + tAt(e) - drag.t); paint(); };
    wave.onpointerup = wave.onpointercancel = () => { if (!drag) return; drag = null; commit(); };
    $("#cutplay").onclick = () => {
      if (PREV.dataset.cut && !PREV.paused) { stopCut(); paint(); return; }
      const id = S.track, src = id === "mine" ? mineUrl() : (LIST.find(x => x.id === id) || {}).file;
      if (!src) return;
      stopDemo();
      app.querySelectorAll("[data-p]").forEach(x => x.innerHTML = PLAY);
      if (PREV.dataset.id !== id) { PREV.src = src; PREV.dataset.id = id; }
      PREV.dataset.cut = "1";
      const from = a, start = () => { PREV.onloadedmetadata = null; try { PREV.currentTime = from; } catch (x) {} PREV.play().then(() => { const cb = $("#cutplay"); if (cb) cb.innerHTML = `${PAUSE}<span>멈추기</span>`; }).catch(() => { PREV.dataset.cut = ""; say("미리듣기를 열지 못했어요.", "#busy"); }); };
      if (PREV.readyState >= 1) start(); else { PREV.onloadedmetadata = start; PREV.load(); }
    };
    PREV.ontimeupdate = () => {   // 고른 구간 끝에서 멈추고, 물결 위에 지금 자리를 보여 줘요
      if (!PREV.dataset.cut || S.step !== 4 || !wave.isConnected) return;
      if (PREV.currentTime >= b || PREV.ended) stopCut();
      paint();
    };
    const beatNote = () => {
      $("#beatnote").textContent = !clear ? "이 곡은 박자가 뚜렷하지 않아서, 사진을 같은 간격으로 넘겨요."
        : S.beat !== false ? "쿵 하는 박자에 맞춰 사진이 바뀌어요. 넘어가는 시간도 짧아져서 리듬이 살아요."
        : "지금은 꺼져 있어요. 사진이 박자와 상관없이 같은 간격으로 넘어가요.";
    };
    $("#beat").onchange = e => {
      const was = !!(PREV.dataset.demo && !PREV.paused);
      S.beat = e.target.checked; save(); stopDemo(); beatNote(); result();
      if (was && $("#bdplay")) $("#bdplay").click();   // 맛보기를 틀어 둔 채로 바꾸면 같은 자리부터 다시 — 바로 견줘 보게
    };
    beatDemo(buf); beatNote(); paint(); result();
  } else if (audKey()) {   // 새로 열었거나 다른 음악을 고른 직후: 음악을 풀고 나서 길이·박자 칸을 보여 줘요
    const key = audKey();
    music().then(got => { if (S.step === 4 && audKey() === key && got && !$("#wave") && $("#mine")) stepMusic(); },
      () => { if (S.step === 4 && audKey() === key) say("이 음악을 열지 못했어요. 다른 파일을 골라 주세요.", "#busy"); });
  }
  bindNav(() => go(5));
}

// ===== 5. 미리 보고 만들기 =====
function seg(id, items, cur){
  return `<div class="seg${items.length > 3 ? " grid2" : ""}" id="${id}">${items.map(([v, label, small, dis]) =>
    `<button data-v="${v}" class="${String(v) === String(cur) ? "on" : ""}"${dis ? " disabled" : ""}>${label}${small ? `<small>${small}</small>` : ""}</button>`).join("")}</div>`;
}
function stepMake(){
  const ia = Movie.inApp();
  if (DEPTH_ON && (DP_ASK === "make" || DP_ASK === "s5")) DP_ASK = "";   // 묻던 것은 다시 열 때 접어요 (12/15)
  app.innerHTML = `${topBar(5)}
    <h2 class="title">미리 보고 만들기</h2>
    <div class="stage" id="stage"><canvas id="pv" width="16" height="9"></canvas><button class="playbtn" id="play" aria-label="재생">${PLAY}</button></div>
    <div class="scrub"><span id="cur">0:00</span><input type="range" id="seek" min="0" max="1000" value="0" aria-label="재생 위치"><span id="len">-:--</span></div>
    <button class="btn ghost scene-edit" id="sceneEdit" disabled>지금 장면 편집하기</button>${DEPTH_ON ? `
    <div id="dps5">${dpS5()}</div>` : ""}
    <div class="sum" id="facts"></div>
    <h3 class="sec">템플릿</h3>
    ${seg("tplseg", TEMPLATES.map(T => [T.key, esc(T.name)]), S.tpl)}
    <h3 class="sec">비율</h3>
    ${seg("ratio", [["16:9", "가로 16:9", "식장 스크린"], ["9:16", "세로 9:16", "인스타·휴대폰"]], S.ratio)}
    <p class="note">식장 화면 비율을 모르면 가로 16:9로 만들어요. 아주 넓은 LED 화면이라면 어떤 크기로 받는지 식장에 물어봐 주세요.</p>
    <h3 class="sec">화질</h3>
    ${seg("q", [["720", "720p", "빠르게"], ["1080", "1080p", "식장용 추천"]], S.q)}
    ${ia ? `<div class="block-inapp"><b>${esc(ia)} 안에서는 저장할 수 없어요</b><p>${Movie.ANDROID ? "크롬" : "사파리"}에서 이 주소를 열어 다시 만들어 주세요.</p></div>` : ""}
${DEPTH_ON ? `<div id="dpask">${dpAskHtml()}</div>` : ""}
    <div class="navbar"><button class="btn ghost" id="prev">이전</button><button class="btn main" id="make" disabled>동영상 만들기</button></div>
    <p class="msg" id="msg" role="status"></p>
    <p class="note">만드는 동안 화면을 켠 채로 이 화면에 있어 주세요. 다른 앱에 다녀오면 멈출 수 있어요.</p>`;
  $("#prev").onclick = () => history.back();
  const pick = (id, key) => app.querySelectorAll(`#${id} button`).forEach(b => b.onclick = () => {
    if (b.disabled || String(S[key]) === b.dataset.v) return;
    S[key] = b.dataset.v; save();
    app.querySelectorAll(`#${id} button`).forEach(x => x.classList.toggle("on", x === b));
    preview();
  });
  pick("tplseg", "tpl"); pick("ratio", "ratio"); pick("q", "q");
  $("#make").onclick = makeIt;
  if (DEPTH_ON) { dpS5Bind(); dpAskBind(); }   // 사진 움직임 [그대로 | 입체로] · 만드는 중에 만들기 (12/15)
  preview();
}
let previewJob = 0;
async function preview(){
  stopAll();
  const job = ++previewJob;
  const stage = $("#stage"), cv = $("#pv");
  if (!stage || !cv) return;
  const alive = () => job === previewJob && S.step === 5 && cv.isConnected;   // 준비하는 사이 다른 화면으로 갔거나 다시 준비하면 그만
  const T = tpl(), d = data(), [W, H] = Movie.size(S.ratio, S.q), tall = H > W;
  stage.classList.toggle("tall", tall); stage.classList.remove("playing");
  $("#play").innerHTML = PLAY;
  $("#make").disabled = true;
  say("미리 보기 준비 중…");
  let bank = null;
  try {
    let buf = null;
    try { buf = await music(); } catch (e) { say("음악을 열지 못했어요. 음악 없이 만들어져요."); }
    if (!alive()) return;
    const P = planNow(T, d, buf), cut = cutOf(buf), part = cut && !cut.whole ? { a: cut.a, b: cut.b } : undefined;   // part: 음악에서 쓸 구간 (곡 전체면 없음)
    const dpr = Math.min(2, window.devicePixelRatio || 1), cssW = stage.clientWidth || 400;
    cv.width = Math.round(Math.min(W, cssW * dpr)); cv.height = Math.round(cv.width * H / W);
    await Movie.fonts(T, sampleText(d));
    if (!alive()) return;
    bank = Movie.bank(PH);
    const mixed = await Movie.mix(buf, P.total, part);
    if (!alive()) { bank.close(); return; }
    const M = Movie.scene(P, W, H, T, d, bank);
    CUR = { T, d, P, buf, bank, W, H, cut: part, M };
    const start = RESUME_AT != null ? Math.min(RESUME_AT, P.total - .1) : Math.min(3.2, P.total / 2);
    RESUME_AT = null;
    await bank.need(Movie.photosAt(P, start, T.xf).now);
    if (!alive()) return;
    PLAYER = Movie.player(cv, M, mixed);
    PLAYER.seek(start);   // 보이는 장면 = 재생이 시작되는 장면
    const seek = $("#seek"), curEl = $("#cur");
    $("#len").textContent = mmss(P.total);
    const sceneBtn = $("#sceneEdit");
    let sceneKey = null;
    const scene = t => {   // 지금 보이는 장면이 사진(영상)이면 그 사진 편집 — 재생 중에도 누를 수 있어요 (누르면 멈추고 편집 창으로)
      const g = Movie.segAt(P, t), ok = !!(g && g.kind === "photo"), key = ok ? g.i : -1;
      if (key === sceneKey) return;
      sceneKey = key;
      sceneBtn.disabled = !ok;
      sceneBtn.textContent = ok ? `지금 장면 편집하기 (${g.j != null ? `${g.i + 1}·${g.j + 1}` : g.i + 1}번 ${g.vid ? "영상" : "사진"})` : "사진이 나오는 장면에서 누르면 그 사진을 편집해요";
      sceneBtn.dataset.i = ok ? g.i : "";
    };
    const tick = t => { curEl.textContent = mmss(t); if (!seek.matches(":active")) seek.value = Math.round(t / P.total * 1000); scene(t); };
    PLAYER.ontick = tick;
    tick(start);
    sceneBtn.onclick = () => { if (sceneBtn.dataset.i === "" || !PLAYER) return; RESUME_AT = PLAYER.time(); PLAYER.pause(); stage.classList.remove("playing"); $("#play").innerHTML = PLAY; editPhoto(+sceneBtn.dataset.i); };
    PLAYER.onend = () => { stage.classList.remove("playing"); $("#play").innerHTML = PLAY; };
    seek.oninput = () => { if (PLAYER) PLAYER.seek(seek.value / 1000 * P.total); };
    const toggle = () => {
      if (!PLAYER) return;
      if (PLAYER.playing) { PLAYER.pause(); stage.classList.remove("playing"); $("#play").innerHTML = PLAY; scene(PLAYER.time()); }
      else { PLAYER.play(); stage.classList.add("playing"); $("#play").innerHTML = PAUSE; }
    };
    $("#play").onclick = toggle; cv.onclick = toggle;
    const mb = Math.round((Movie.bitrate(S.q, P.total) + 192000) * P.total / 8 / 1e6);
    const two = P.sc != null && P.sc < PH.length;   // 두 장 장면이 있으면 장면 수도
    const nv = clipCount(), mlen = cut ? cut.b - cut.a : 0;
    // 영상 요약: 무엇이 어떻게 들어갔는지 줄마다, 바꾸고 싶으면 그 단계로 바로 (전에는 숫자가 한 줄에 이어져 있었어요)
    const row = (k, v, to) => `<div><span>${k}</span><b>${v}</b>${to ? `<button type="button" class="text-btn" data-go="${to}">바꾸기</button>` : ""}</div>`;
    $("#facts").innerHTML = row("길이", lenKo(P.total))
      + row("사진", `${nv ? `사진 ${PH.length - nv}장 · 영상 ${nv}개` : `사진 ${PH.length}장`}${two ? ` · 장면 ${P.sc}개` : ""}<small>${DEPTH_ON ? `<span data-dp="fx">${dpCounts().on ? `입체 ${dpCounts().on}장 · ` : ""}</span>` : ""}한 ${two ? "장면" : "장"}에 약 ${P.avg ? `${(P.fast || P.avg).toFixed(1)}~` : ""}${P.per.toFixed(1)}초</small>`, 2)
      + row("음악", buf ? `${S.track === "mine" && MINE ? esc(MINE.name) : "음악"}<small>${part ? `${mmss(part.a)}부터 ${lenKo(mlen)} (고른 구간)` : `처음부터 ${lenKo(Math.min(mlen, P.total))}`}${P.bpm ? " · 박자에 맞춤" : ""}</small>` : "음악 없음", 4)
      + row("파일", `약 ${mb}MB`);
    const crash = lastCrash();
    say(crash ? "지난번에 영상을 만들다 멈추고 페이지가 다시 열렸어요. 화면을 켠 채로 다시 만들어 주세요. 계속 멈추면 720p로 바꾸거나 컴퓨터에서 만들어 주세요."
      : P.total > 300 ? (mlen > 300 ? "영상이 5분을 넘어요. 식전영상은 3~5분이 알맞고, 길면 하객이 지루해할 수 있어요. 음악 단계에서 쓸 구간을 줄여 보세요." : "영상이 5분을 넘어요. 식전영상은 3~5분이 알맞고, 길면 하객이 지루해할 수 있어요. 사진을 줄여 보세요.")
      : buf && mlen < P.total - .5 ? (part ? "고른 구간보다 사진이 많아서 음악이 한 번 더 이어져요. 사진을 줄이거나 음악 구간을 늘리면 맞출 수 있어요." : "사진이 많아서 음악이 한 번 더 이어져요. 사진을 줄이면 음악 한 곡에 맞출 수 있어요.")
      : P.fast ? `고른 구간에 맞추느라, 글이 없는 사진은 한 장에 약 ${P.fast.toFixed(1)}초씩 빠르게 넘어가요. 천천히 넘기려면 음악 구간을 늘리거나 사진을 줄여 주세요.` : "");
    $("#make").disabled = !PH.length || !!Movie.inApp();
    if (!PH.length) say("사진을 먼저 넣어 주세요.");
  } catch (e) {
    if (bank && !(CUR && CUR.bank === bank)) bank.close();
    if (!alive()) return;
    say(e && e.code === "photo" ? `${e.photo}번 사진을 읽지 못했어요. 사진 목록에서 그 사진을 눌러 '사진 바꾸기'로 다시 넣어 주세요.` : "미리 보기를 준비하지 못했어요. 새로고침해 주세요.");
    $("#make").disabled = true;
  }
}
// 파일 이름에 예식 날짜와 이름 (식장에서 여러 파일 사이에서 찾기 쉽게)
function fileName(){
  const who = [S.groom.trim(), S.bride.trim()].filter(Boolean).join("_").replace(/[\\/:*?"<>|]/g, "");
  return ["식전영상", (S.date || "").replace(/-/g, ""), who].filter(Boolean).join("_") + ".mp4";
}
// 만들다가 페이지가 통째로 다시 열리면(휴대폰 메모리 부족 등) 다음에 알 수 있게 표시를 남겨 둬요
const RENDER_KEY = "nowShowing.rendering";
function markRender(info){ try { localStorage.setItem(RENDER_KEY, JSON.stringify({ t: Date.now(), store: (info && info.store) || "", at: (info && info.at) || "", q: S.q })); } catch (e) {} }
function clearRender(){ try { localStorage.removeItem(RENDER_KEY); } catch (e) {} }
function lastCrash(){ try { const v = JSON.parse(localStorage.getItem(RENDER_KEY)); return v && Date.now() - v.t < 6 * 3600e3 ? v : null; } catch (e) { return null; } }
const infoLines = info => Object.entries(info || {}).filter(([k]) => k !== "poster").map(([k, v]) => `${k}: ${v}`).join("\n");
function overlay(job, W, H){
  const box = document.createElement("div");
  box.className = "making"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "영상 만드는 중");
  box.innerHTML = `<div class="in">
    <canvas width="${W >= H ? 480 : 270}" height="${W >= H ? 270 : 480}"></canvas>
    <progress max="1" value="0"></progress>
    <p class="st" role="status">준비 중…</p>
    <p class="warn">다 만들어질 때까지 화면을 켠 채로 이 화면에 있어 주세요.<br>다른 앱에 다녀오면 멈출 수 있어요.</p>
    <button class="text-btn" id="mkstop">그만 만들기</button></div>`;
  document.body.appendChild(box);
  const cv = box.querySelector("canvas"), bar = box.querySelector("progress"), st = box.querySelector(".st");
  let note = "";
  box.querySelector("#mkstop").onclick = () => { job.stop = true; st.textContent = "멈추는 중…"; };
  return {
    progress(p){
      bar.value = p.done;
      if (p.finishing) st.textContent = "마무리 중…";
      else {
        const left = p.done > .03 ? Math.max(0, p.elapsed / p.done - p.elapsed) : null;
        st.textContent = `${note}만드는 중 ${Math.floor(p.done * 100)}%${left != null ? ` · 약 ${left > 60 ? Math.ceil(left / 60) + "분" : Math.ceil(left) + "초"} 남음` : ""}`;
      }
      if (p.canvas) cv.getContext("2d").drawImage(p.canvas, 0, 0, cv.width, cv.height);
    },
    hint(){ box.querySelector(".warn").textContent = "만드는 중에는 뒤로 갈 수 없어요. 멈추려면 '그만 만들기'를 눌러 주세요."; },
    retry(){ note = "다시 "; bar.value = 0; st.textContent = "멈춰서 다른 방식으로 다시 만들고 있어요…"; },
    fail(e){
      const msg = e && e.code === "size" ? e.message + ". 화질을 낮춰서 다시 만들어 주세요."
        : e && e.code === "stall" ? "이 휴대폰에서 영상 만들기가 계속 멈춰요. 화질을 720p로 바꾸거나, 컴퓨터에서 만들어 주세요."
        : e && e.code === "photo" ? `${e.photo}번 사진을 읽지 못했어요. 사진 목록에서 그 사진을 눌러 '사진 바꾸기'로 다시 넣어 주세요.`
        : "영상을 만들다 멈췄어요. 화면을 켠 채로 이 화면에서 다시 만들어 주세요.";
      const rep = [(e && e.message) || String(e), infoLines(e && e.info), navigator.userAgent].filter(Boolean).join("\n");
      box.querySelector(".in").innerHTML = `<p class="err">${esc(msg)}</p>${DEBUG ? `<pre class="report" id="failrep">${esc(rep)}</pre><button class="text-btn" id="failcopy" style="color:#bbb;align-self:center">결과 복사하기</button>` : ""}<button class="btn main" id="mkok">확인</button>`;
      if (box.querySelector("#failcopy")) box.querySelector("#failcopy").onclick = async () => { try { await navigator.clipboard.writeText(rep); box.querySelector("#failcopy").textContent = "복사했어요"; } catch (x) {} };
      box.querySelector("#mkok").onclick = () => box.remove();
    },
    close(){ box.remove(); }
  };
}
async function makeIt(){
  if (DEPTH_ON && DP && !DP.stop && !MAKING) {   // 아직 입체로 만드는 중 (D-64, 12/15)
    if (dpPending(DP)) { DP_ASK = "make"; dpS5Draw(); dpAskShow(); return; }   // 영상에 쓰일 사진이 아직 남았으면 먼저 물어요
    dpStop("make");   // 영상에 쓰일 사진은 다 됐어요('그대로'로 바꿨거나): 묻지 않고 멈추고 만들어요 (12/15 코드 검토 P1-1)
  }
  // 화면 꺼짐 방지는 누른 바로 그 순간에 요청해요 (사파리는 누른 직후에만 허락해 줄 수 있어요)
  const wake = (DEPTH_ON && dpWakeTake()) || (navigator.wakeLock ? navigator.wakeLock.request("screen").catch(() => null) : null);   // 입체로 '다 되면 만들기': 만들던 때 켜 둔 것을 이어받아요
  const release = () => { [wake, job && job.wakeNow].forEach(x => Promise.resolve(x).then(w => w && !w.released && w.release()).catch(() => {})); };
  let job = null;
  if (!CUR || !PH.length) { release(); return; }
  if (Movie.inApp()) { release(); say("앱 안에서는 저장할 수 없어요. 사파리·크롬에서 열어 주세요."); return; }
  const { T, d, P, buf, W, H, cut } = CUR;
  stopAll();
  cutRest();   // 인물 오려 내기 워커가 쉬고 있으면 닫아 메모리를 비워요 (안 썼으면 아무 일도 없어요)
  if (DEPTH_ON) dpRest();   // 입체 워커도 (12/15)
  if (RESULT) { URL.revokeObjectURL(RESULT.url); if (RESULT.info.poster) URL.revokeObjectURL(RESULT.info.poster); RESULT = null; }
  // 지난번에 만들다 페이지가 다시 열렸으면(메모리 부족일 수 있어요) 이번엔 메모리를 덜 쓰는 쪽으로
  const crash = lastCrash();
  job = { P, tpl: T, d, bank: Movie.bank(PH), ratio: S.ratio, q: S.q, music: buf, cut, name: fileName(), sample: sampleText(d), stop: false, wake,
    store: crash && crash.store === "메모리" ? "disk" : undefined, onStage: (s, info) => markRender(info), simStall: DEBUG && QS.has("stalltest") };
  markRender({});
  const ov = overlay(job, W, H);
  MAKING = ov;
  try {
    for (let attempt = 1; attempt <= 2; attempt++) {
      job.tries = attempt; job.stop = false;
      try {
        const { file, info } = await Movie.make(job, p => ov.progress(p));
        if (crash) info.before = `지난번 멈춤: ${crash.store || "?"} ${crash.at || ""}`;
        clearRender(); ov.close();
        RESULT = { file, info, url: URL.createObjectURL(file) };
        S.step = 6; history.pushState({ step: 6 }, "");
        render(); window.scrollTo(0, 0);
        return;
      } catch (e) {
        if (e && e.code === "cancel") { clearRender(); ov.close(); preview(); return; }
        // 멈췄으면 한 번은 다른 저장 방식으로 다시 (저장 공간 ↔ 메모리)
        if (e && (e.code === "stall" || e.code === "photo") && attempt === 1 && !job.stop) {
          job.store = e.info && e.info.store === "휴대폰 저장 공간" ? "memory" : "disk";
          job.bank.close(); job.bank = Movie.bank(PH);
          ov.retry();
          continue;
        }
        clearRender(); ov.fail(e); preview(); return;
      }
    }
  } finally { MAKING = null; job.bank.close(); release(); }
}

// ===== 완성 =====
function done(){
  if (!RESULT) { S.step = 5; stepMake(); return; }
  const { file, info, url } = RESULT;
  const share = Movie.IOS && navigator.canShare && navigator.canShare({ files: [file] });
  app.innerHTML = `
    <div class="top"><span>식전영상 만들기</span><span class="count">완성</span></div>
    <h2 class="title">식전영상이 완성됐어요</h2>
    <div class="result"><video src="${url}"${info.poster ? ` poster="${info.poster}"` : ""} controls playsinline preload="metadata"></video></div>
    <p class="meta">${info.W}×${info.H} · ${lenKo(info.length)} · ${Math.round(file.size / 1048576)}MB</p>
    <div class="btns">
      ${share ? `<button class="btn main" id="save">사진첩에 저장하기</button>` : ""}
      <a class="btn ${share ? "ghost" : "main"}" href="${url}" download="${esc(file.name)}">파일로 받기</a>
      <p class="msg" id="msg" role="status"></p>
    </div>
    <div class="panel howto"><b>식장에 보낼 때</b><ol>${HOWTO.map(h => `<li>${esc(h)}</li>`).join("")}</ol></div>${DEPTH_ON ? aiBox("done") : cutModelBox("done")}
    <div class="btns" style="margin-top:18px">
      <button class="btn ghost" id="again">설정 바꿔서 다시 만들기</button>
      ${siteLink("flow", "btn ghost", "결혼식 식순표 만들기")}
      <a class="btn insta" href="${INSTA}" target="_blank" rel="noopener">인스타에서 결혼 준비 꿀팁 보기</a>
    </div>
    ${DEBUG ? `<p class="note" style="margin-top:18px">시험용 정보예요. 주소에 debug가 있을 때만 보여요.</p><pre class="report" id="report">${esc([navigator.userAgent, infoLines(info)].join("\n"))}</pre><button class="text-btn btn-link" id="copyrep">결과 복사하기</button>` : ""}
    ${foot()}`;
  if ($("#copyrep")) $("#copyrep").onclick = async () => { try { await navigator.clipboard.writeText($("#report").textContent); $("#copyrep").textContent = "복사했어요"; } catch (e) {} };
  if ($("#save")) $("#save").onclick = async () => {
    try { await navigator.share({ files: [file] }); say("공유 창에서 '동영상 저장'을 누르면 사진첩에 들어가요."); }
    catch (e) { if (!e || e.name !== "AbortError") say("공유 창을 열지 못했어요. '파일로 받기'를 눌러 주세요."); }
  };
  $("#again").onclick = () => history.back();
  if (DEPTH_ON) aiBind(done); else cutModelBind(done);   // 저장된 AI 모델 지우기 (인물만 오려 내기를 썼을 때만 보여요, 11/25 · 입체 모델도 같이 12/15)
}

// ===== 시작 =====
(async () => {
  if (!OPEN && !QS.has("preview")) { soon(); return; }
  await restore();
  if (CUTOUT_ON) CUT_SAVED = await cutSaved();   // 인물만 오려 내기 (11/25): AI 모델을 이미 받아 뒀는지
  if (DEPTH_ON) await dpInit();   // 입체로 움직이기 (12/15): parallax.js · 이 기기의 길 · 저장된 모델 · 지난번에 탭이 죽었는지 · 주인 없는 깊이 지도
  if (!TEMPLATES.some(t => t.key === S.tpl)) S.tpl = TEMPLATES[0].key;
  if (S.track && S.track !== "mine" && !LIST.some(t => t.id === S.track)) S.track = LIST.length ? LIST[0].id : "";
  if (S.track === "mine" && !MINE) S.track = "";
  if (!["720", "1080"].includes(String(S.q))) S.q = "1080";   // 4K는 뺐어요 (11/4)
  const hs = history.state;
  let step;
  if (hs && hs.step != null) {   // 새로고침: 화면 기록이 이미 있어요 → 그대로 두고 그 화면만 다시 그려요
    step = Math.max(0, Math.min(5, hs.step));   // 완성 화면(6)은 영상이 사라져서 미리 보기로
    if (step > 2 && !PH.length) step = 2;
    if (step !== hs.step || hs.ed) history.replaceState({ step }, "");
  } else {                        // 처음 열기: 이어서 만들던 단계까지 기록을 쌓아 뒤로 가기가 한 화면씩 되게
    step = Math.max(0, Math.min(5, S.step || 0));
    if (step > 2 && !PH.length) step = 2;
    history.replaceState({ step: 0 }, "");
    for (let i = 1; i <= step; i++) history.pushState({ step: i }, "");
  }
  if (Movie.inApp() && step > 0) { step = 0; history.replaceState({ step: 0 }, ""); }   // 인스타·카톡 안: 첫 화면 안내에서 멈춰요
  S.step = step; save();
  render();
  Movie.cleanup();   // 지난번에 만든 영상 파일은 휴대폰 저장 공간에서 지워요
})();
