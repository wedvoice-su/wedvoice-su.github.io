// 인쇄 파일 만들기: PDF(CMYK) · JPG(RGB)
// 왜 CMYK PDF: 인쇄소 조사에서 RGB 파일은 색이 틀어진 사례가 있었어요(성원애드피아 후기). 브라우저 그림은 RGB라서,
//   한 점씩 CMYK로 바꿔 PDF에 넣어요. 검정·회색은 K(먹) 한 색만 쓰게 바꿔서(회색 성분을 전부 K로) 번짐·색 끼임을 줄여요.
//   잉크 합계는 230%를 넘지 않게 잘라요(오프린트미 공식 "CMYK 합 250% 이상 주의").
// 외부 라이브러리 없이 PDF를 직접 써요. 압축은 브라우저의 CompressionStream("deflate") — PDF의 FlateDecode와 같은 형식.
// 근거: docs/청첩장-식권/조사/인쇄업체-A.md · B.md, 검증: docs/청첩장-식권/인쇄파일-검증.md

const EXPORT = (() => {
  const MM2PT = 72 / 25.4;
  // 추천 dpi: 600. 왜: 6pt 작은 글자 테두리가 300dpi에선 계단·회색 번짐이 보이고, 600이면 또렷해요.
  //   600dpi 청첩장(재단 여백 2mm) = 2504×3685 = 약 920만 점 → 아이폰 캔버스 한도(1,677만 점) 안.
  const DPI = 600, MIN_DPI = 300;
  const MAX_PX = 16000000;   // 아이폰 사파리 캔버스 한도(4096×4096 = 16,777,216점)보다 조금 작게

  const tick = () => new Promise(r => setTimeout(r, 0));
  const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);

  // ===== 글꼴: 다 불러온 뒤에 그려요 =====
  // 왜: 글꼴이 아직 안 왔는데 그리면 기본 글꼴(고딕)로 인쇄돼요. 미리보기를 안 거친 면(예: 신부측 식권)도 있어서 여기서 한 번 더 챙겨요.
  const famOf = id => PAPER.FONTS[id].css.replace(/['"]/g, "");
  // 글꼴이 등록돼 있나 (true/false, 브라우저가 목록을 못 보여 주면 null = 모름)
  function hasFamily(name){
    try { for(const f of document.fonts) if(f.family.replace(/['"]/g, "") === name) return true; }
    catch(e){ return null; }
    return false;
  }
  function addCss(href){
    return withTimeout(new Promise(res => {
      const l = document.createElement("link");
      l.rel = "stylesheet"; l.href = href; l.onload = l.onerror = res;
      document.head.appendChild(l);
    }), 10000);
  }
  // 돌려주는 값: 못 불러온 글꼴 이름들 (비어 있으면 정상)
  async function ensureFonts(faces){
    if(!document.fonts || !document.fonts.load) return [];
    const pairs = [];
    for(const f of faces) for(const e of f.P.els){
      if(e.type !== "text" || e.off || !PAPER.FONTS[e.font]) continue;
      const t = f.o && f.o.text ? f.o.text(e) : e.t;
      if(t) pairs.push([e.font, e.wt, e.it, String(t) + "가A1"]);
    }
    const ids = [...new Set(pairs.map(p => p[0]))];
    const need = ids.filter(id => hasFamily(famOf(id)) === false);
    if(need.length) await addCss(PAPER.fontHref(need));
    await withTimeout(PAPER.loadFonts(pairs), 15000);
    const miss = new Set();
    for(const [id, wt, it, text] of pairs){
      // check()는 글꼴이 아예 등록 안 됐을 때도 true라서, 등록 여부를 따로 봐요
      const ok = hasFamily(famOf(id)) !== false && document.fonts.check(`${it ? "italic " : ""}${wt || 400} 20px ${PAPER.FONTS[id].css}`, text);
      if(!ok) miss.add(PAPER.FONTS[id].name);
    }
    return [...miss];
  }

  // ===== 그림 한 장 그리기: 면(P)을 재단 여백 포함 크기로, dpi에 맞춰 =====
  function fitDpi(P, b, dpi){
    const W = P.w + 2 * b, H = P.h + 2 * b;
    const max = Math.floor(Math.sqrt(MAX_PX / (W * H)) * 25.4);
    return Math.min(dpi || DPI, max);
  }
  function renderPage(P, o, dpi){
    const b = o.bleed || 0;
    dpi = fitDpi(P, b, dpi);
    const s = dpi / 25.4;
    const c = document.createElement("canvas");
    c.width = Math.round((P.w + 2 * b) * s);
    c.height = Math.round((P.h + 2 * b) * s);
    const ctx = c.getContext("2d");
    if(!ctx) throw new Error("canvas");   // 휴대폰 메모리가 모자라면 null
    PAPER.drawPage(ctx, P, { ...o, s, print: true });
    // 메모리 부족으로 그림이 비어 버린 경우(바탕도 안 칠해짐) 알아채기
    if(ctx.getImageData(0, 0, 1, 1).data[3] === 0) throw new Error("canvas");
    c.dpi = dpi;
    return c;
  }
  // 실패하면 dpi를 낮춰 다시 (600 → 450 → 338 → 300)
  async function renderSafe(P, o, dpi){
    let d = dpi || DPI;
    for(;;){
      try { return renderPage(P, o, d); }
      catch(e){ if(d <= MIN_DPI) throw e; d = Math.max(MIN_DPI, Math.round(d * .75)); await tick(); }
    }
  }

  // ===== RGB → CMYK =====
  // 1) 회색 성분(가장 밝은 색 성분이 모자란 만큼) → K. 회색·검정은 K 한 색만.
  // 2) K 양은 '화면 회색 밝기 = 인쇄 밝기'가 되게 곡선으로 (K만 쓴 인쇄는 화면보다 옅게 나와서 조금 더 진하게).
  //    #1C1C1C 같은 '거의 검정'은 K100. 인쇄 흉내(SWOP, Ghostscript)로 맞춘 값이에요.
  // 3) 색 성분은 실제 잉크 성질에 맞게 보정(행렬 + 곡선). 예: 분홍이 살구색으로 가지 않게 노랑을 줄여요.
  // 결과(인쇄 흉내 기준, 템플릿 색 166개 평균 색 차이 ΔE): 단순 공식 6.1 → 2.2. 자세히는 검증 문서.
  const K_PTS = [0, 17, 35, 55, 75, 94, 114, 135, 157, 177, 197, 214, 231, 243, 255, 255, 255];  // 회색 성분 0,16,32…256 → K
  const KL = new Uint8Array(256);
  for(let i = 0; i < 256; i++){ const a = i >> 4, f = (i & 15) / 16; KL[i] = Math.round(K_PTS[a] * (1 - f) + K_PTS[a + 1] * f); }
  const MX = [.769, .087, -.125, -.263, 1.193, -.038, .262, -.581, 1.375];
  const curve = g => { const t = new Uint8Array(1025); for(let i = 0; i <= 1024; i++) t[i] = Math.round(255 * Math.pow(i / 1024, g)); return t; };
  const GC = curve(.862), GM = curve(.975), GY = curve(1.025);
  // 색 성분 비율 × (아주 어두운 색은 색 성분을 줄여요: 사진 그림자에 잉크가 몰리지 않게)
  const SC = new Float32Array(256);
  for(let m = 1; m < 256; m++) SC[m] = Math.pow(m / 255, .031) * Math.min(1, m / 40) / m;
  const TAC = Math.round(230 * 2.55);   // 잉크 합계 230%
  function toCMYK(rgba){
    const out = new Uint8Array(rgba.length);
    const m0 = MX[0], m1 = MX[1], m2 = MX[2], m3 = MX[3], m4 = MX[4], m5 = MX[5], m6 = MX[6], m7 = MX[7], m8 = MX[8];
    let pr = -1, pg = -1, pb = -1, C = 0, M = 0, Y = 0, K = 255;
    for(let i = 0; i < rgba.length; i += 4){
      let r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      const a = rgba[i + 3];
      if(a !== 255){ const w = 255 - a; r = (r * a + 255 * w) / 255 | 0; g = (g * a + 255 * w) / 255 | 0; b = (b * a + 255 * w) / 255 | 0; }  // 투명 = 종이(흰색)
      if(r !== pr || g !== pg || b !== pb){
        pr = r; pg = g; pb = b;
        const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
        K = KL[255 - mx];
        if(mx === 0){ C = M = Y = 0; }
        else {
          const k = SC[mx], c0 = (mx - r) * k, n0 = (mx - g) * k, y0 = (mx - b) * k;
          const c = m0 * c0 + m1 * n0 + m2 * y0, m = m3 * c0 + m4 * n0 + m5 * y0, y = m6 * c0 + m7 * n0 + m8 * y0;
          C = c > 0 ? GC[c >= 1 ? 1024 : (c * 1024 + .5) | 0] : 0;
          M = m > 0 ? GM[m >= 1 ? 1024 : (m * 1024 + .5) | 0] : 0;
          Y = y > 0 ? GY[y >= 1 ? 1024 : (y * 1024 + .5) | 0] : 0;
          const cmy = C + M + Y;
          if(cmy && cmy + K > TAC){ const f = (TAC - K) / cmy; C = C * f | 0; M = M * f | 0; Y = Y * f | 0; }
        }
      }
      out[i] = C; out[i + 1] = M; out[i + 2] = Y; out[i + 3] = K;
    }
    return out;
  }
  const canCMYK = () => { try { return typeof CompressionStream === "function" && !!new CompressionStream("deflate"); } catch(e){ return false; } };
  // 128줄씩 바꿔서 바로 압축기에 넣어요 (휴대폰 메모리: CMYK 전체를 한 번에 들고 있지 않게)
  async function cmykFlate(rgba, W){
    const cs = new CompressionStream("deflate"), w = cs.writable.getWriter();
    const done = new Response(cs.readable).arrayBuffer();
    const band = W * 4 * 128;
    for(let i = 0; i < rgba.length; i += band) await w.write(toCMYK(rgba.subarray(i, i + band)));
    await w.close();
    return new Uint8Array(await done);
  }

  // ===== 아주 작은 PDF 쓰기 =====
  // pages: [{ w, h (mm, 재단 여백 포함), bleed (mm), img: { data, filter, cs, pw, ph } }]
  // MediaBox = BleedBox = 재단 여백 포함, TrimBox = 완성 크기
  function pdf(pages){
    const enc = new TextEncoder();
    const parts = [], offs = [];
    let len = 0;
    const put = x => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (n, body, stream) => {
      offs[n] = len;
      put(`${n} 0 obj\n`);
      if(stream){ put(body.replace(/ ?>>$/, ` /Length ${stream.length} >>`)); put("\nstream\n"); put(stream); put("\nendstream\nendobj\n"); }
      else put(body + "\nendobj\n");
    };
    put("%PDF-1.4\n"); put(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));   // 이진 파일 표시
    const N = pages.length, kids = [];
    // 1 = 카탈로그, 2 = 페이지 목록, 그다음 면마다 [페이지, 내용, 그림] 3개
    pages.forEach((p, i) => kids.push(`${3 + i * 3} 0 R`));
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    obj(2, `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${N} >>`);
    pages.forEach((p, i) => {
      const n = 3 + i * 3, W = +(p.w * MM2PT).toFixed(3), H = +(p.h * MM2PT).toFixed(3), b = +(p.bleed * MM2PT).toFixed(3);
      obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /BleedBox [0 0 ${W} ${H}] /TrimBox [${b} ${b} ${(W - b).toFixed(3)} ${(H - b).toFixed(3)}] /Resources << /XObject << /Im${i} ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
      const content = enc.encode(`q ${W} 0 0 ${H} 0 0 cm /Im${i} Do Q`);
      obj(n + 1, "<< >>", content);
      const im = p.img;
      obj(n + 2, `<< /Type /XObject /Subtype /Image /Width ${im.pw} /Height ${im.ph} /ColorSpace /${im.cs} /BitsPerComponent 8 /Filter /${im.filter} >>`, im.data);
    });
    const xref = len;
    let x = `xref\n0 ${offs.length}\n0000000000 65535 f \n`;
    for(let i = 1; i < offs.length; i++) x += String(offs[i]).padStart(10, "0") + " 00000 n \n";
    put(x);
    put(`trailer\n<< /Size ${offs.length} /Root 1 0 R /Info << /Producer (kindly-join-us) >> >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: "application/pdf" });
  }

  const toBlob = (c, type, q) => new Promise(res => c.toBlob(res, type, q));

  // JPG에 dpi 적기. 왜: 브라우저가 만든 JPG는 밀도 칸이 비어 있어 '72dpi'로 읽혀요(106mm가 441mm로 보임).
  // JFIF 머리(APP0)를 새로 쓰고 Exif(APP1)는 빼요. 색 정보(ICC, APP2)는 그대로 둬요.
  function jpgDpi(buf, dpi){
    const b = new Uint8Array(buf);
    if(b[0] !== 0xFF || b[1] !== 0xD8) return new Blob([b], { type: "image/jpeg" });
    const d = Math.round(dpi);
    const parts = [b.subarray(0, 2), new Uint8Array([0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 1, d >> 8, d & 255, d >> 8, d & 255, 0, 0])];
    let i = 2;
    while(i + 4 <= b.length && b[i] === 0xFF){
      const m = b[i + 1];
      if(m === 0xDA || m === 0xD9) break;   // 그림 데이터 시작
      const L = (b[i + 2] << 8) | b[i + 3];
      const tag = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
      if(!((m === 0xE0 && tag === "JFIF") || (m === 0xE1 && tag === "Exif"))) parts.push(b.subarray(i, i + 2 + L));
      i += 2 + L;
    }
    parts.push(b.subarray(i));
    return new Blob(parts, { type: "image/jpeg" });
  }

  // 면 여러 개 → PDF 하나 (CMYK가 되면 CMYK, 안 되면 RGB JPG를 넣은 PDF)
  // 돌려주는 값: { blob, cmyk, dpi(실제로 쓴 가장 낮은 dpi), fontsMissing(못 불러온 글꼴 이름들) }
  async function makePDF(faces, o, dpi, onStep){
    const fontsMissing = await ensureFonts(faces);
    const pages = [], cmyk = canCMYK();
    let used = dpi || DPI;
    for(let i = 0; i < faces.length; i++){
      onStep && onStep(i, faces.length);
      const c = await renderSafe(faces[i].P, { ...o, ...faces[i].o }, dpi);
      used = Math.min(used, c.dpi);
      const pw = c.width, ph = c.height;
      let img;
      if(cmyk){
        let px = c.getContext("2d").getImageData(0, 0, pw, ph).data;
        c.width = c.height = 1;   // 휴대폰 메모리 비우기
        const data = await cmykFlate(px, pw);
        px = null;
        img = { data, filter: "FlateDecode", cs: "DeviceCMYK", pw, ph };
      } else {
        const blob = await toBlob(c, "image/jpeg", .95);
        c.width = c.height = 1;
        img = { data: new Uint8Array(await blob.arrayBuffer()), filter: "DCTDecode", cs: "DeviceRGB", pw, ph };
      }
      pages.push({ w: faces[i].P.w + 2 * o.bleed, h: faces[i].P.h + 2 * o.bleed, bleed: o.bleed, img });
      await tick();
    }
    return { blob: pdf(pages), cmyk, dpi: used, fontsMissing };
  }
  // JPG 한 장 (비즈하우스처럼 이미지 파일만 받는 곳). 돌려주는 Blob에 .dpi · .fontsMissing도 붙여 둬요.
  async function makeJPG(face, o, dpi){
    const fontsMissing = await ensureFonts([face]);
    const c = await renderSafe(face.P, { ...o, ...face.o }, dpi);
    const used = c.dpi;
    const raw = await toBlob(c, "image/jpeg", .95);
    c.width = c.height = 1;
    const blob = jpgDpi(await raw.arrayBuffer(), used);
    blob.dpi = used; blob.fontsMissing = fontsMissing;
    return blob;
  }
  // 카톡 · 문자로 보낼 이미지 (재단 여백 없이, 화면용)
  async function makePreview(face, o, px){
    const fontsMissing = await ensureFonts([face]);
    const s = px / face.P.w;
    const c = document.createElement("canvas");
    c.width = Math.round(face.P.w * s); c.height = Math.round(face.P.h * s);
    PAPER.drawPage(c.getContext("2d"), face.P, { ...o, ...face.o, s, bleed: 0, print: true });
    const blob = await toBlob(c, "image/jpeg", .92);
    c.width = c.height = 1;
    blob.fontsMissing = fontsMissing;
    return blob;
  }

  return { makePDF, makeJPG, makePreview, renderPage, ensureFonts, toCMYK, canCMYK, pdf, DPI };
})();
