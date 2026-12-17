// 모든 사이트가 같이 쓰는 기능: 사이트 목록, 로고·서명, 결과 발표, 카드 이미지 저장, 링크 복사
// 각 사이트의 index.html에서 이 파일을 그 사이트 js보다 먼저 불러와요.

// ===== 사이트 목록 ========================================
// 다른 사이트로 가는 버튼이 이 목록을 보고 주소를 정해요. 새 사이트를 만들면 한 줄 추가하세요.
//   path   : 폴더 이름 (다른 사이트 주소에서 짐작하지 못하게 지어요)
//   reel   : 있으면 버튼이 이 릴스로 가요 (댓글 받고 링크 보내기)
//   direct : true면 주소가 공개된 사이트예요. 결과 화면에 "테스트 링크 복사하기"가 보이고, reel이 없으면 버튼이 사이트로 바로 가요
//   둘 다 없으면 버튼이 인스타 프로필로 가요.
// 첫 화면(hub.js)은 reel 칸을 봐요: 주소가 있으면 버튼이 켜지고(→ 릴스), 비어 있으면 흐린 "준비 중". 새 사이트는 hub.js GROUPS에도 한 줄.
const SITES = {
  "groom": { path: "groom",        direct: true, reel: "https://www.instagram.com/reel/DezOuL0z6Iu/" },  // 신랑 입장곡 테스트 (주소 공개, 버튼은 릴스로)
  "bride": { path: "lovely-bride", reel: "https://www.instagram.com/reel/De5paX6zt2S/" },  // 신부 입장곡 테스트 (버튼은 릴스로)
  "march": { path: "hand-in-hand", reel: "https://www.instagram.com/reel/DfEE6LQT6O4/" },  // 행진곡 테스트 (버튼은 릴스로)
  "serenade": { path: "sing-for-you", reel: "https://www.instagram.com/reel/DfHNCqZTnEK/" },  // 축가 테스트 (버튼은 릴스로)
  "thanks": { path: "from-the-heart", reel: "https://www.instagram.com/reel/DfO9PhIzd6H/" },   // 감사 문자 & 땡큐 카드 (정식 주소 2026-11-02, 릴스 주소 2026-11-10 넣음)
  "cue": { path: "right-on-cue", reel: "https://www.instagram.com/reel/DfRiEQbzWhI/" },  // 입장 타이밍 큐시트 (공개 2026-11-01, 버튼은 릴스로)
  "flow": { path: "in-good-order", reel: "https://www.instagram.com/reel/DfUGngPzAYI/" },  // 결혼식 식순표 (공개 2026-11-04, 버튼은 릴스로)
  "table": { path: "table-for-us", reel: "https://www.instagram.com/reel/DfWrxvHzkIU/" },  // 청모 장소 찾기 (공개 2026-11-05, 릴스 주소 2026-11-09 넣음 — 링크는 릴스 DM으로)
  "parents": { path: "for-our-parents", reel: "" }, // 양가 부모님 입장·화촉점화 안내 (미공개. 공개하면 for-our-parents/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "parentsQuiz": { path: "full-marks", reel: "" }, // 우리 부모님 본식 점수 퀴즈 (미공개. 공개하면 full-marks/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "groomQuiz": { path: "well-suited", reel: "" },  // 우리 신랑 본식 점수 퀴즈 (미공개. 공개하면 well-suited/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "vows": { path: "promise-to-wed", reel: "https://www.instagram.com/reel/Dfg5vBKJfeR/" },  // 혼인서약서 만들기 (공개 2026-11-09, 릴스 주소 2026-11-10 넣음. 11/5 i-do에서 이름 바꿈)
  "declare": { path: "declared-wed", reel: "https://www.instagram.com/reel/Dfje_IfJldr/" },  // 성혼선언문 만들기 (공개 2026-11-09, 릴스 주소 2026-11-10 넣음. 11/5 i-now-pronounce에서 이름 바꿈)
  "blessing": { path: "with-our-blessing", reel: "" }, // 덕담 만들기 (미공개 샘플. 공개하면 with-our-blessing/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "film": { path: "opening-scene", reel: "https://www.instagram.com/reel/DfZNuphJytF/" },  // 식전영상 만들기 (공개 2026-11-05. 같은 날 now-showing에서 이름 바꿈. 릴스 주소 2026-11-09 넣음)
  "filmPlus": { path: "opening-scene-plus", reel: "https://www.instagram.com/reel/DfmC2ovpsAh/" },  // 식전영상 만들기 업그레이드 버전 (공개 2026-11-11, 기존 opening-scene/은 간편 버전으로 그대로. 릴스 주소 2026-11-11 넣음)
  "date": { path: "good-day-to-wed", reel: "https://www.instagram.com/reel/DgXMSiMJfw-/" },  // 결혼 좋은 날 찾기 (예식일 달력 ㉗, 공개 2026-11-30, 릴스 주소 2026-12-01 넣음)
  "pack": { path: "pack-for-two", reel: "https://www.instagram.com/reel/DfrOGJOpqJD/" },  // 신혼여행 짐 싸기 (㉞, 공개 2026-11-13, 릴스 주소 2026-11-16 넣음)
  "select": { path: "the-one", reel: "" },  // 웨딩사진 셀렉 도우미 (㊱, 미공개 · 노트북용. 공개하면 the-one/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "retouch": { path: "picture-perfect", reel: "" },  // 웨딩사진 수정 요청서 (㊲, 미공개. 11/13 "보정 요청서"에서 이름 바꿈. 공개하면 picture-perfect/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "ready": { path: "ready-to-wed", reel: "https://www.instagram.com/reel/Dfy5bpNJ-1o/" },  // 결혼 준비 체크리스트 (공개 2026-11-16, 릴스 주소 2026-11-17 넣음)
  "ledger": { path: "duly-noted", reel: "" },  // 축의금 장부 (㊳, 미공개. 공개하면 duly-noted/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "tour": { path: "where-we-wed", reel: "https://www.instagram.com/reel/Df4DtDppj0R/" },  // 웨딩홀 투어 기록표 (㊺, 공개 2026-11-18, 릴스 주소 2026-11-19 넣음)
  "kin": { path: "kith-and-kin", reel: "" },  // 결혼 호칭 정리표 (㉖, 미공개. 공개하면 kith-and-kin/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "snap": { path: "in-the-frame", reel: "" },  // 본식 스냅 요청서 (㊴, 미공개. 공개하면 in-the-frame/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "makeup": { path: "best-face-forward", reel: "" },  // 헤어 · 메이크업 요청서 (㊻, 미공개. 공개하면 best-face-forward/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "guests": { path: "count-us-in", reel: "https://www.instagram.com/reel/Df1fNGjpgZ5/" },  // 보증 인원 계산기 (㉑, 공개 2026-11-17, 릴스 주소 2026-11-18 넣음)
  "hair": { path: "a-cut-above", reel: "" },  // 신랑 헤어 미용실 찾기 (㉚, 미공개. 공개하면 a-cut-above/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "care": { path: "something-new", reel: "https://www.instagram.com/reel/DgZlF2qTQWV/" },  // 신부 관리 찾아보기 (㊶, 공개됨, 릴스 주소 2026-12-15 넣음)
  "timetable": { path: "like-clockwork", reel: "https://www.instagram.com/reel/DgzTdl2pWaX/" },  // 결혼식 당일 타임테이블 (㊽, 공개 2026-12-11, 릴스 주소 2026-12-15 넣음)
  "dress": { path: "all-dressed-up", reel: "https://www.instagram.com/reel/DgrjzmNpJv5/" },  // 드레스 투어 기록 카드 (㊹, 공개 2026-12-07, 릴스 주소 2026-12-15 넣음)
  "bag": { path: "in-the-bag", reel: "" },  // 본식 가방 체크리스트 (㊼, 미공개. 공개하면 in-the-bag/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "taste": { path: "in-good-taste", reel: "" },  // 혼주 취향 테스트 (㊵, 미공개. 공개하면 in-good-taste/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "aisleGroom": { path: "down-the-aisle", reel: "" },  // 신랑 본식 동선 영상 (⑦, 미공개. 사이트는 신부와 같은 down-the-aisle/ 하나 — 11/23 합침. 신랑 릴스 올릴 때 down-the-aisle/index.html의 AISLE_OPEN을 true로. 화면 · 엔진은 shared/aisle/)  TODO: 릴스 올리면 주소 넣기
  "aisleBride": { path: "down-the-aisle", reel: "" },  // 신부 본식 동선 영상 (⑨, 같은 사이트 안 신부 버튼. 신부 릴스 올릴 때 down-the-aisle/index.html의 AISLE_BRIDE_OPEN을 true로 — 그 전엔 흐린 "곧 공개돼요")  TODO: 릴스 올리면 주소 넣기
  "talk": { path: "heart-to-heart", reel: "" },  // 결혼 전 대화 카드 (㉔, 미공개. 공개하면 heart-to-heart/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "guestPhotos": { path: "share-the-love", reel: "https://www.instagram.com/reel/DgcJsTbp_jQ/" },  // 하객 사진 받기 (57, 공개됨 — 하객 화면 ?to=… 는 스위치와 상관없이 열림, 릴스 주소 2026-12-15 넣음)
  "invite": { path: "kindly-join-us", reel: "" },  // 종이 청첩장 · 식권 만들기 (B9·B10 다시 엶 12/17, 미공개. 공개하면 kindly-join-us/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "mobile": { path: "save-the-date", reel: "" },  // 모바일 청첩장 (58, 미공개 — 선물 코드 100쌍 · 서버 _save-the-date-server/ Cloudflare. 공개하면 save-the-date/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
  "meet": { path: "breaking-bread", reel: "" }  // 상견례 대화 카드 (㉕, 미공개. 이름은 공개 전까지 바꿀 수 있음. 공개하면 breaking-bread/app.js의 OPEN을 true로)  TODO: 릴스 올리면 주소 넣기
};
// =========================================================

const INSTA = "https://www.instagram.com/wed_voice.su/";
// 사이트 맨 위 주소 (이 파일이 shared/ 안에 있어서 한 칸 위)
const ROOT = new URL("../", document.currentScript.src).href;
const CHECK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const app = document.getElementById("app");
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function esc(s){return String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
function pad(n){return String(n).padStart(2,"0")}
function foot(){return '<div class="foot"><span>결혼식사회자 이상운</span><span>@wed_voice.su</span></div>'}
// 첫 화면 위쪽 금색 로고
function brandLogo(){return `<img class="brand" src="${ROOT}shared/img/logo-gold.png" alt="WED VOICE SU">`}
// 결과 카드 맨 아래 서명
function sign(){return `<div class="sign"><img class="badge" src="${ROOT}shared/img/logo-badge.png" alt="WED VOICE SU"><span class="who"><span class="motto">두 분은 즐기기만, 챙기는 건 저만</span><span>결혼식사회자 이상운</span></span></div>`}

// 다른 사이트로 가는 버튼 (SITES 참고)
function siteUrl(key){ return ROOT + SITES[key].path + "/"; }
function siteLink(key, cls, inner){
  const s = SITES[key];
  return (!s.reel && s.direct)
    ? `<a class="${cls}" href="${siteUrl(key)}">${inner}</a>`
    : `<a class="${cls}" href="${esc(s.reel||INSTA)}" target="_blank" rel="noopener">${inner}</a>`;
}

// 결과 직전에 큰 글씨로 한 번 외치기 (예: "신랑, 입장!"). 긴 문구는 \n으로 줄을 나누면 글씨가 조금 작아지고 조금 더 오래 보여요.
function reveal(text, done){
  if(reduce){ done(); return; }
  const long = text.replace(/\n/g,"").length > 8;
  const r=document.createElement("div");
  r.className="reveal"+(long?" long":"");
  r.innerHTML=`<div><p>${esc(text).replace(/\n/g,"<br>")}</p><div class="bar"></div></div>`;
  document.body.appendChild(r);
  setTimeout(()=>{ done(); r.remove(); }, long?1700:1300);
}

// ===== 결과 카드 이미지 만들기 (결과가 뜨면 미리 만들어 둬요) =====
// 화면에 id="card"(카드), id="save"(저장 버튼), id="msg"(안내 문구)가 있어야 해요.
let cardFile=null, cardJob=null;
function prepareImage(name){
  cardFile=null;
  if(typeof window.html2canvas!=="function"){ document.getElementById("save").hidden=true; return; }
  const job = cardJob = (document.fonts ? document.fonts.ready : Promise.resolve())
    .then(()=>window.html2canvas(document.getElementById("card"),{scale:3,backgroundColor:getComputedStyle(document.body).backgroundColor,logging:false}))
    .then(canvas=>new Promise(res=>canvas.toBlob(res,"image/png")))
    .then(blob=>{ if(job===cardJob) cardFile=new File([blob],name+".png",{type:"image/png"}); return cardFile; })
    .catch(()=>null);
}

async function saveCard(){
  const msg=document.getElementById("msg");
  const file = cardFile || await cardJob;
  if(!file){ msg.textContent="이미지를 만들지 못했어요. 화면을 캡처해 주세요."; return; }
  // 휴대폰: 공유 창(인스타 스토리, 사진 저장)으로 바로 보내기
  if(navigator.canShare && navigator.canShare({files:[file]})){
    try{ await navigator.share({files:[file]}); msg.textContent=""; return; }
    catch(e){ if(e && e.name==="AbortError"){ msg.textContent=""; return; } }
  }
  // 컴퓨터 등: 파일로 내려받기
  const url=URL.createObjectURL(file);
  const a=document.createElement("a"); a.href=url; a.download=file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
  msg.textContent="저장했어요. 스토리에 올려보세요!";
}

// 지금 페이지 주소 복사 (id="msg"에 결과를 보여줘요)
async function copyLink(doneText="링크를 복사했어요."){
  const msg=document.getElementById("msg");
  const link=location.origin+location.pathname;
  try{ await navigator.clipboard.writeText(link); msg.textContent=doneText; }
  catch(e){ msg.textContent=link; }
}
