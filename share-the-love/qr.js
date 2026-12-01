// 하객 사진 받기 · QR 그리기: 모양 세 가지(네모 · 동그라미 · 하트), 청첩장용 이미지, 축의대용 A4 안내문(PDF)
// QR 계산은 qrcode.js(qrcode-generator, MIT)가 하고, 여기서는 칸을 어떤 모양으로 그릴지만 정해요.
// 세 모양 모두 귀퉁이의 큰 네모 세 개(카메라가 QR을 찾는 표시)는 또렷하게 그려요. 그래야 잘 읽혀요.
const QR = (() => {
  const INK = "#161616", PINK = "#C2185B";
  const STYLES = {
    square: { ink: INK,  shape: "square" },
    dot:    { ink: INK,  shape: "dot" },
    heart:  { ink: PINK, shape: "heart" }
  };
  const QUIET = 4;                                   // 둘레 흰 여백 (칸 수) — 줄이면 안 읽혀요
  const FONT = '"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif';

  function matrix(text) {
    const q = qrcode(0, "M");
    q.addData(text);
    q.make();
    return { n: q.getModuleCount(), dark: (r, c) => q.isDark(r, c) };
  }
  function inEye(n, r, c) {                           // 귀퉁이 큰 네모(7×7) 안인지
    return (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  }
  function rrect(x, a, b, w, h, rad) {
    x.beginPath();
    x.moveTo(a + rad, b); x.arcTo(a + w, b, a + w, b + h, rad); x.arcTo(a + w, b + h, a, b + h, rad);
    x.arcTo(a, b + h, a, b, rad); x.arcTo(a, b, a + w, b, rad); x.closePath();
  }
  function heartPath(x, cx, cy, s) {                 // 칸 가운데가 꼭 칠해지는 하트
    const w = s * 1.04, h = s * 1.0, l = cx - w / 2, t = cy - h / 2 + h * 0.03;
    x.moveTo(cx, t + h * 0.27);
    x.bezierCurveTo(cx, t + h * 0.0, l, t + h * 0.0, l, t + h * 0.33);
    x.bezierCurveTo(l, t + h * 0.6, cx - w * 0.12, t + h * 0.76, cx, t + h * 0.97);
    x.bezierCurveTo(cx + w * 0.12, t + h * 0.76, l + w, t + h * 0.6, l + w, t + h * 0.33);
    x.bezierCurveTo(l + w, t + h * 0.0, cx, t + h * 0.0, cx, t + h * 0.27);
  }
  function eye(x, a, b, cell, ink, round) {          // 큰 네모 하나: 바깥 테두리 + 가운데 점
    const R = round ? cell * 2.0 : 0, r2 = round ? cell * 1.1 : 0, r3 = round ? cell * 0.9 : 0;
    x.fillStyle = ink; rrect(x, a, b, cell * 7, cell * 7, R); x.fill();
    x.fillStyle = "#fff"; rrect(x, a + cell, b + cell, cell * 5, cell * 5, r2); x.fill();
    x.fillStyle = ink; rrect(x, a + cell * 2, b + cell * 2, cell * 3, cell * 3, r3); x.fill();
  }

  // (px, py)에서 시작하는 size×size 칸에 QR을 그려요 (흰 여백 포함).
  function draw(x, px, py, size, text, style) {
    const st = STYLES[style] || STYLES.square, m = matrix(text), n = m.n;
    const cell = size / (n + QUIET * 2), o = QUIET * cell;
    x.save();
    x.fillStyle = "#fff"; x.fillRect(px, py, size, size);
    x.fillStyle = st.ink;
    if (st.shape === "square") {
      const snap = Math.max(1, Math.floor(cell)), off = Math.round((size - snap * (n + QUIET * 2)) / 2) + QUIET * snap;   // 칸을 픽셀에 딱 맞춰 또렷하게
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m.dark(r, c)) x.fillRect(px + off + c * snap, py + off + r * snap, snap, snap);
      x.restore();
      return;
    }
    x.beginPath();
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (!m.dark(r, c) || inEye(n, r, c)) continue;
      const cx = px + o + (c + 0.5) * cell, cy = py + o + (r + 0.5) * cell;
      if (st.shape === "dot") { x.moveTo(cx + cell * 0.5, cy); x.arc(cx, cy, cell * 0.5, 0, Math.PI * 2); }   // 옆 점과 살짝 닿을 만큼 — 작게 줄여도 읽히게
      else heartPath(x, cx, cy, cell);
    }
    x.fill();
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(([r, c]) => eye(x, px + o + c * cell, py + o + r * cell, cell, st.ink, true));
    x.restore();
  }

  function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function plain(text, style, px) { const c = canvas(px, px); draw(c.getContext("2d"), 0, 0, px, text, style); return c; }
  function fit(x, text, maxW, size, weight) {         // 폭에 맞게 글자 크기 줄이기
    let s = size;
    do { x.font = weight + " " + s + "px " + FONT; s -= 2; } while (x.measureText(text).width > maxW && s > 12);
    return s + 2;
  }
  function cameraIcon(x, cx, cy, s, color) {          // 작은 카메라 그림
    x.save(); x.strokeStyle = color; x.lineWidth = s * 0.09; x.lineJoin = "round";
    rrect(x, cx - s / 2, cy - s * 0.32, s, s * 0.7, s * 0.12); x.stroke();
    x.beginPath(); x.moveTo(cx - s * 0.2, cy - s * 0.32); x.lineTo(cx - s * 0.12, cy - s * 0.46); x.lineTo(cx + s * 0.12, cy - s * 0.46); x.lineTo(cx + s * 0.2, cy - s * 0.32); x.stroke();
    x.beginPath(); x.arc(cx, cy + s * 0.03, s * 0.19, 0, Math.PI * 2); x.stroke();
    x.restore();
  }

  // 청첩장용 이미지 (1080×1350). o = { names, title, sub, foot, credit }
  function card(text, style, o) {
    const W = 1080, H = 1350, c = canvas(W, H), x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
    x.textAlign = "center"; x.textBaseline = "alphabetic";
    let y = 150;
    if (o.names) { x.fillStyle = PINK; fit(x, o.names, W - 200, 44, 700); x.fillText(o.names, W / 2, y); y += 28; }
    cameraIcon(x, W / 2, y + 58, 84, INK);
    y += 190;
    x.fillStyle = INK; fit(x, o.title, W - 160, 76, 900); x.fillText(o.title, W / 2, y);
    y += 62;
    x.fillStyle = "#5C5C5C"; fit(x, o.sub, W - 160, 36, 500); x.fillText(o.sub, W / 2, y);
    const size = 660, qy = y + 46;
    draw(x, (W - size) / 2, qy, size, text, style);
    x.fillStyle = INK; fit(x, o.foot, W - 160, 36, 700); x.fillText(o.foot, W / 2, qy + size + 62);
    if (o.credit) { x.fillStyle = "#9A9A9A"; x.font = "500 24px " + FONT; x.fillText(o.credit, W / 2, H - 46); }
    return c;
  }

  // 축의대용 A4 안내문 (1654×2339 = A4 200dpi). o = { names, title: [줄1, 줄2], sub, steps: [..3], foot, credit }
  function poster(text, style, o) {
    const W = 1654, H = 2339, c = canvas(W, H), x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
    x.textAlign = "center"; x.textBaseline = "alphabetic";
    x.fillStyle = PINK; x.fillRect(W / 2 - 60, 150, 120, 10);
    let y = 270;
    if (o.names) { x.fillStyle = PINK; fit(x, o.names, W - 300, 62, 700); x.fillText(o.names, W / 2, y); }
    y += 170;
    x.fillStyle = INK;
    o.title.forEach((line) => { fit(x, line, W - 240, 150, 900); x.fillText(line, W / 2, y); y += 176; });
    y -= 60;
    x.fillStyle = "#5C5C5C"; fit(x, o.sub, W - 260, 52, 500); x.fillText(o.sub, W / 2, y);
    const size = 900, qy = y + 80;
    draw(x, (W - size) / 2, qy, size, text, style);
    // 세 걸음
    let sy = qy + size + 110;
    const colW = (W - 240) / 3;
    o.steps.forEach((s, i) => {
      const cx = 120 + colW * i + colW / 2;
      x.fillStyle = INK; x.beginPath(); x.arc(cx, sy, 40, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#fff"; x.font = "900 44px " + FONT; x.textBaseline = "middle"; x.fillText(String(i + 1), cx, sy + 3);
      x.textBaseline = "alphabetic"; x.fillStyle = INK; fit(x, s, colW - 40, 46, 700); x.fillText(s, cx, sy + 110);
    });
    x.fillStyle = "#5C5C5C"; fit(x, o.foot, W - 260, 42, 500); x.fillText(o.foot, W / 2, sy + 230);
    if (o.credit) { x.fillStyle = "#9A9A9A"; x.font = "500 30px " + FONT; x.fillText(o.credit, W / 2, H - 90); }
    return c;
  }

  // 캔버스 한 장을 A4 한 쪽짜리 PDF로 (JPEG를 그대로 넣는 아주 작은 PDF)
  async function pdf(cv) {
    const jpg = new Uint8Array(await (await new Promise((res) => cv.toBlob(res, "image/jpeg", 0.92))).arrayBuffer());
    const enc = new TextEncoder(), parts = [], offs = [];
    let pos = 0;
    const push = (d) => { const b = typeof d === "string" ? enc.encode(d) : d; parts.push(b); pos += b.length; };
    const obj = (n, body) => { offs[n] = pos; push(n + " 0 obj\n" + body + "\nendobj\n"); };
    const draw = "q 595.28 0 0 841.89 0 0 cm /Im0 Do Q";
    push("%PDF-1.4\n");
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
    obj(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>");
    offs[4] = pos;
    push("4 0 obj\n<< /Type /XObject /Subtype /Image /Width " + cv.width + " /Height " + cv.height + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpg.length + " >>\nstream\n");
    push(jpg); push("\nendstream\nendobj\n");
    obj(5, "<< /Length " + draw.length + " >>\nstream\n" + draw + "\nendstream");
    const xref = pos;
    push("xref\n0 6\n0000000000 65535 f \n" + [1, 2, 3, 4, 5].map((n) => String(offs[n]).padStart(10, "0") + " 00000 n \n").join(""));
    push("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
    return new Blob(parts, { type: "application/pdf" });
  }

  return { STYLES, matrix, draw, plain, card, poster, pdf };
})();
