// 하객 사진 받기 · QR 그리기: 모양 세 가지(네모 · 동그라미 · 하트), 청첩장용 이미지, 축의대용 A4 안내문(PDF)
// QR 계산은 qrcode.js(qrcode-generator, MIT)가 하고, 여기서는 어떤 모양으로 그릴지만 정해요.
// 동그라미 · 하트는 QR 전체 테두리가 그 모양이에요: 가운데에 진짜 QR을 두고, 둘레를 장식 점으로 채워 모양을 만들어요.
// 진짜 QR과 장식 점 사이는 한 칸 비워 두고, 귀퉁이의 큰 네모 세 개(카메라가 QR을 찾는 표시)는 또렷하게 그려요. 그래야 잘 읽혀요.
const QR = (() => {
  const INK = "#161616", PINK = "#C2185B";
  const STYLES = {
    square: { ink: INK,  shape: "square" },
    dot:    { ink: INK,  shape: "circle" },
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
  function eye(x, a, b, cell, ink, round) {          // 큰 네모 하나: 바깥 테두리 + 가운데 점
    const R = round ? cell * 2.0 : 0, r2 = round ? cell * 1.1 : 0, r3 = round ? cell * 0.9 : 0;
    x.fillStyle = ink; rrect(x, a, b, cell * 7, cell * 7, R); x.fill();
    x.fillStyle = "#fff"; rrect(x, a + cell, b + cell, cell * 5, cell * 5, r2); x.fill();
    x.fillStyle = ink; rrect(x, a + cell * 2, b + cell * 2, cell * 3, cell * 3, r3); x.fill();
  }

  // 장식 점을 늘 같은 자리에 찍으려고, 글자로 정해지는 난수를 써요 (미리 보기와 저장한 그림이 같게)
  function rng(seed) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    if (!h) h = 1;
    return () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
  }
  // 모양 틀. 좌표는 "칸" 단위, 진짜 QR이 (0,0)~(n,n)을 차지해요. G = QR 둘레 빈칸 수.
  function frame(shape, n, G) {
    const S2 = Math.SQRT2;
    if (shape === "circle") {
      const c = n / 2, R = (n / 2 + G) * S2 + 0.8;
      return { left: c - R, top: c - R, w: 2 * R, h: 2 * R, inside: (u, v) => Math.hypot(u - c, v - c) <= R - 0.5 };
    }
    // 하트 = 45도 돌린 네모 + 위쪽 두 변에 붙은 반원 두 개. QR(둘레 빈칸 포함)이 그 안에 쏙 들어가는 크기로 잡아요.
    const s = n + 2 * G, a = s / 0.9, d = a * S2, cx = n / 2, cy = n + G - 0.25 * a;   // cy: 돌린 네모의 가운데 (위로 갈수록 값이 커지는 좌표에서 계산)
    const reach = d / 4 + a / 2;
    const inside = (u, v) => {
      const X = u - cx, Y = cy - v, k = 0.5;
      return Math.abs(X) + Math.abs(Y) <= d / 2 - k * S2 || Math.hypot(X - d / 4, Y - d / 4) <= a / 2 - k || Math.hypot(X + d / 4, Y - d / 4) <= a / 2 - k;
    };
    return { left: cx - reach, top: cy - reach, w: 2 * reach, h: reach + d / 2, inside };
  }

  // (px, py)에서 시작하는 size×size 칸에 QR을 그려요 (흰 여백 포함).
  function draw(x, px, py, size, text, style) {
    const st = STYLES[style] || STYLES.square, m = matrix(text), n = m.n;
    x.save();
    x.fillStyle = "#fff"; x.fillRect(px, py, size, size);
    x.fillStyle = st.ink;
    if (st.shape === "square") {
      const cell = size / (n + QUIET * 2);
      const snap = Math.max(1, Math.floor(cell)), off = Math.round((size - snap * (n + QUIET * 2)) / 2) + QUIET * snap;   // 칸을 픽셀에 딱 맞춰 또렷하게
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m.dark(r, c)) x.fillRect(px + off + c * snap, py + off + r * snap, snap, snap);
      x.restore();
      return;
    }
    const G = 1, MARGIN = 1.2;                     // QR 둘레 빈칸 · 그림 바깥 흰 여백 (칸)
    const f = frame(st.shape, n, G);
    const span = Math.max(f.w, f.h) + MARGIN * 2, cell = size / span;
    const ox = px + (MARGIN + (span - 2 * MARGIN - f.w) / 2 - f.left) * cell;   // 모양을 가운데에
    const oy = py + (MARGIN + (span - 2 * MARGIN - f.h) / 2 - f.top) * cell;
    const dot = (u, v, rad) => { x.moveTo(ox + u * cell + rad * cell, oy + v * cell); x.arc(ox + u * cell, oy + v * cell, rad * cell, 0, Math.PI * 2); };
    x.beginPath();
    const rand = rng(text + "|" + style);
    for (let r = Math.floor(f.top) - 1; r <= Math.ceil(f.top + f.h) + 1; r++) {
      for (let c = Math.floor(f.left) - 1; c <= Math.ceil(f.left + f.w) + 1; c++) {
        const near = c >= -G && c < n + G && r >= -G && r < n + G;
        const roll = rand();                         // 자리마다 한 번씩 굴려서, 모양이 바뀌어도 점 배치가 흔들리지 않게
        if (near || !f.inside(c + 0.5, r + 0.5)) continue;
        if (roll < 0.45) dot(c + 0.5, r + 0.5, 0.38);
      }
    }
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (m.dark(r, c) && !inEye(n, r, c)) dot(c + 0.5, r + 0.5, 0.46);
    }
    x.fill();
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(([r, c]) => eye(x, ox + c * cell, oy + r * cell, cell, st.ink, true));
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
