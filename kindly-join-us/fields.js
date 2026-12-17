// 청첩장 글자 채우기: 내용 단계에서 적은 정보 → 디자인 안의 {자리}
// 예: "{groomG} 그리고 {brideG}" → "민준 그리고 서연"
// 정보가 비어 있으면 그 줄은 빼요 (빈 줄이 인쇄되지 않게).

const FIELDS = (() => {
  const TWO = ["남궁", "제갈", "선우", "독고", "황보", "사공", "서문", "동방", "어금", "망절", "강전", "소봉", "장곡", "황목"];
  // 이름에서 성 빼기 (두 글자 성 포함). 두 글자 이름(예: 김결)은 그대로 둬요.
  function given(full){
    const n = String(full || "").trim().replace(/\s+/g, "");
    if(n.length <= 2) return n;
    if(n.length >= 4 && TWO.includes(n.slice(0, 2))) return n.slice(2);
    if(n.length === 3 && ["남궁", "제갈", "사공", "독고"].includes(n.slice(0, 2))) return n.slice(2);   // 거의 확실한 복성만 (황보 · 선우는 이름과 헷갈려요)
    return n.slice(1);
  }
  const DOW = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];
  const DOW_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MON_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const p2 = n => String(n).padStart(2, "0");

  function parseDate(s){
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); if(!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return isNaN(d) ? null : d;
  }
  function parseTime(s){ const m = /^(\d{1,2}):(\d{2})$/.exec(s || ""); return m ? { h: +m[1], m: +m[2] } : null; }
  function timeKo(t){
    if(!t) return "";
    const ap = t.h < 12 ? "오전" : "오후", h = t.h % 12 === 0 ? 12 : t.h % 12;
    return `${ap} ${h}시${t.m ? " " + t.m + "분" : ""}`;
  }
  function timeEn(t){
    if(!t) return "";
    const ap = t.h < 12 ? "AM" : "PM", h = t.h % 12 === 0 ? 12 : t.h % 12;
    return `${h}:${p2(t.m)} ${ap}`;
  }
  // 혼주 줄: "김철수 · 박영희의 장남 민준"
  function parentsLine(f, m, rel, child){
    const names = [f, m].map(x => String(x || "").trim()).filter(Boolean);
    if(!names.length) return "";
    return `${names.join(" · ")}의 ${rel || "아들"} ${child}`;
  }

  // info → {자리: 글}
  function values(I){
    I = I || {};
    const d = parseDate(I.date), t = parseTime(I.time);
    const gG = given(I.groom), bG = given(I.bride);
    const V = {
      groom: I.groom || "", bride: I.bride || "",
      groomG: gG, brideG: bG,
      groomEn: I.groomEn || "", brideEn: I.brideEn || "",
      namesEn: (I.groomEn && I.brideEn) ? `${I.groomEn} & ${I.brideEn}` : "",
      gf: I.gf || "", gm: I.gm || "", bf: I.bf || "", bm: I.bm || "",
      gRel: I.gRel || "아들", bRel: I.bRel || "딸",
      parentsG: I.parents === false ? "" : parentsLine(I.gf, I.gm, I.gRel || "아들", gG),
      parentsB: I.parents === false ? "" : parentsLine(I.bf, I.bm, I.bRel || "딸", bG),
      hall: I.hall || "", room: I.room || "",
      place: [I.hall, I.room].filter(Boolean).join(" "),
      addr: I.addr || "", tel: I.tel || "",
      traffic: I.traffic || "", greet: I.greet || "",
      ticketNote: I.ticketNote || "",
      side: I.side || ""
    };
    if(d){
      const y = d.getFullYear(), mo = d.getMonth() + 1, da = d.getDate(), w = d.getDay();
      Object.assign(V, {
        year: String(y), month: String(mo), day: String(da), mm: p2(mo), dd: p2(da),
        dowKo: DOW[w], dowKoS: DOW[w][0], dowEn: DOW_EN[w], dowEnS: DOW_EN[w].slice(0, 3),
        monthEn: MON_EN[mo - 1], monthEnS: MON_EN[mo - 1].slice(0, 3),
        dateKo: `${y}년 ${mo}월 ${da}일 ${DOW[w]}`,
        dateKoS: `${mo}월 ${da}일 ${DOW[w]}`,
        dateDot: `${y}. ${mo}. ${da}`,
        dateDot2: `${y}.${p2(mo)}.${p2(da)}`,
        dateEn: `${DOW_EN[w]}, ${MON_EN[mo - 1]} ${da}, ${y}`,
        dateEnS: `${MON_EN[mo - 1]} ${da}, ${y}`
      });
    }
    // 머리글자 (영문 이름이 있으면 영문, 없으면 한글 이름 첫 글자)
    const ini = (en, g) => (en && en.trim()) ? en.trim()[0].toUpperCase() : (g || "").slice(0, 1);
    V.gI = ini(I.groomEn, gG); V.bI = ini(I.brideEn, bG);
    // 식권: 신랑측은 신랑 이름 먼저, 신부측은 신부 이름 먼저
    const pair = I.sideKey === "b" ? [I.bride, I.groom] : [I.groom, I.bride];
    V.namesSide = pair.filter(Boolean).join(" · ");
    V.timeKo = timeKo(t); V.timeEn = timeEn(t);
    V.dateTimeKo = [V.dateKo, V.timeKo].filter(Boolean).join(" ");
    V.dateTimeEn = [V.dateEn, V.timeEn].filter(Boolean).join(" · ");
    return V;
  }

  // "{자리}"를 채워요. 줄 안의 자리가 모두 비면 그 줄은 빼요.
  function fill(tpl, V){
    if(tpl == null) return "";
    const lines = String(tpl).split("\n").map(line => {
      let had = 0, filled = 0;
      const out = line.replace(/\{(\w+)\}/g, (_, k) => { had++; const v = V[k]; if(v) filled++; return v || ""; });
      if(had && !filled) return null;
      return filled < had ? out.replace(/^\s*[·&|,]\s*|\s*[·&|,]\s*$/g, "") : out;   // 반만 빈 줄: 홀로 남은 '·' 빼기
    }).filter(l => l !== null);
    return lines.join("\n").replace(/[ \t]+\n/g, "\n").trim();
  }
  // 글에 쓰인 자리 이름들 (어느 칸과 이어졌는지 보여 줄 때)
  function keys(tpl){ return [...String(tpl || "").matchAll(/\{(\w+)\}/g)].map(m => m[1]); }

  return { values, fill, keys, given, parseDate, parseTime, DOW };
})();
