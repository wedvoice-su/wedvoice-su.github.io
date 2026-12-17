// 디자인 한 벌(D)을 다루는 도움 함수: 템플릿 고르기, 그릴 면 만들기, 뒷면 글 다시 쌓기, 식권 신랑측·신부측
// 화면(app.js) · 시험(lab.html) · 인쇄 파일(export.js)이 모두 이걸 써서 같은 그림이 나와요.

const DOC = (() => {
  const clone = x => JSON.parse(JSON.stringify(x));
  const tplOf = id => TPL.find(t => t.id === id) || TPL[0];

  // 템플릿 → 디자인 한 벌 (내용 info는 그대로 두고 그림만 바꿔요)
  function fromTemplate(tplId, palIdx){
    const t = tplOf(tplId);
    return {
      tpl: t.id, palIdx: palIdx || 0,
      pal: clone(t.pals[palIdx || 0]),
      fonts: clone(t.fonts),
      pages: { front: clone(t.front), back: clone(t.back), ticket: clone(t.ticket) },
      manual: {}
    };
  }

  // 역할 글꼴 → 실제 글꼴
  function eff(el, fonts){
    if(el.type !== "text") return el;
    return el.font ? el : { ...el, font: fonts[el.role || "body"] || "noto-sans" };
  }

  // 뒷면 오시는 길: "text"(교통 글 + QR) | "img"(약도 그림 + QR)
  function wayFilter(el, way){
    if(el.grp === "wayText") return way !== "img";
    if(el.grp === "wayImg") return way === "img";
    return true;
  }

  // 그릴 면 { w, h, els }
  function page(D, key){
    const sz = key === "ticket" ? TICKET : CARD;
    const els = (D.pages[key] || []).filter(el => wayFilter(el, D.way)).map(el => eff(el, D.fonts));
    return { w: sz.W, h: sz.H, els };
  }

  // 글자 채우기 값 (식권이면 신랑측 · 신부측)
  function values(D, side){
    const I = { ...(D.info || {}) };
    if(side){ I.sideKey = side; I.side = side === "b" ? (D.sideB || "신부측") : (D.sideG || "신랑측"); }
    return FIELDS.values(I);
  }
  function textOf(el, V){ return el.lit ? el.t : FIELDS.fill(el.t, V); }

  // 지도 QR 링크: 직접 넣은 링크 → 없으면 예식장 이름(또는 주소)으로 네이버 지도 검색
  // 지도 앱 '공유'로 복사하면 장소 이름이 앞에 붙어 와요 → 글 안의 첫 링크를 꺼내요. https:// 없이 넣어도 받아요.
  function linkOf(s){
    s = String(s || "").trim(); if(!s) return "";
    const m = /https?:\/\/[^\s<>"']+/i.exec(s); if(m) return m[0];
    const m2 = /(?:^|\s)((?:[\w-]+\.)+[a-z]{2,}\/[^\s<>"']*)/i.exec(s); if(m2) return "https://" + m2[1];
    return "";
  }
  function qrLink(D){
    const I = D.info || {};
    const l = linkOf(I.mapUrl); if(l) return l;
    const q = (I.hall || I.addr || "").trim();
    return q ? "https://map.naver.com/p/search/" + encodeURIComponent(q) : "";
  }

  // 그리기 옵션 (render.js drawPage에 넘겨요)
  function drawOpts(D, key, side, imgs){
    const V = values(D, key === "ticket" ? (side || "g") : "");
    const pal = { ...D.pal };
    if(key === "ticket" && side === "b") pal.side = D.pal.side2 || D.pal.side;
    return {
      pal, V,
      text: el => textOf(el, V),
      qr: () => qrLink(D),
      img: el => (imgs && imgs[el.src]) || null
    };
  }

  // 글꼴 불러오기 목록
  function fontPairs(P, o){
    return P.els.filter(e => e.type === "text" && !e.off).map(e => [e.font, e.wt, e.it, (o.text(e) || "가") + "가A1"]);
  }

  // 뒷면 글 다시 쌓기: st 순서대로 위에서부터, 비어 있는 글은 건너뛰고 간격 유지
  // 돌려주는 값: 넘친 mm (0보다 크면 아래 '오시는 길'과 겹쳐요)
  function restack(D, key, limitY){
    const els = (D.pages[key] || []).filter(e => e.st).sort((a, b) => a.st - b.st);
    if(!els.length) return 0;
    const o = drawOpts(D, key);
    // 1) 위에서부터 쌓기  2) 남는 공간이 있으면 위아래 가운데로 (윗줄은 TOP, 아랫줄은 LIMIT 안)
    const TOP = 9, LIMIT = limitY || 101;
    let y = TOP, first = true;
    const placed = [];
    for(const el of els){
      const e = eff(el, D.fonts);
      let h;
      if(e.type === "text"){
        const t = o.text(e);
        if(!t) continue;
        h = PAPER.layoutText(e, t, 4).h;
      } else h = e.h;
      if(!first) y += el.gap || 0;
      placed.push([el, y]);
      y += h; first = false;
    }
    const extra = LIMIT - y, shift = extra > 0 ? extra / 2 : 0;
    for(const [el, yy] of placed) el.y = +(yy + shift).toFixed(2);
    return Math.max(0, -extra);
  }

  // 면 안에서 서로 겹치는 글 찾기 (안전선 · 겹침 검사에 써요)
  function boxesOf(D, key, side){
    const P = page(D, key), o = drawOpts(D, key, side);
    const c = document.createElement("canvas"); c.width = c.height = 1;
    return { P, boxes: PAPER.drawPage(c.getContext("2d"), P, { s: 1, pal: o.pal, text: o.text, qr: o.qr, img: () => null }) };
  }

  return { clone, tplOf, fromTemplate, eff, page, values, textOf, linkOf, qrLink, drawOpts, fontPairs, restack, boxesOf };
})();
