// 식전영상 · 입체로 움직이기: 깊이 지도(가까울수록 큰 값)를 보고 사진의 점마다 조금씩 다르게 옮겨 그려요.
//   가까운 것은 더, 먼 것은 덜 움직여서 카메라가 천천히 지나가는 것처럼 보여요 (3D 켄 번즈).
// app.js가 주소에 ?preview가 있을 때만(또는 DEPTH_OPEN을 켠 뒤) 이 파일을 불러요. 안 불러오면 engine.js는 늘 원래(평평한) 그림을 그려요.
// 2D 캔버스는 점마다 다르게 옮길 수 없어서, 보이지 않는 WebGL 캔버스 하나에 그린 뒤 그 그림을 원래 자리에 drawImage 해요.
//   - WebGL1만 써요 (어느 휴대폰에서나). 캔버스·컨텍스트는 페이지에 하나, 사진 텍스처는 지금 그리는 사진 것만 (engine.js bank가 사진을 놓을 때 free).
//   - 무엇이든 실패하면 false를 돌려줘요 → 부른 쪽은 원래(평평한) 사진을 그려요. 영상 만들기가 멈추면 안 돼요.
//   - 그리는 크기는 실제로 화면(또는 영상)에 찍히는 점 크기를 따라가고, 사진의 점 수보다 크게는 안 그려요.
// 쓰는 법 (engine.js photo() 안, 원래 drawImage 자리):
//   if (!(D && Parallax.draw(ctx, ph, [x, y, w, h], view, { t: e - .5, dir: [dx, dy], zin }, opt))) ctx.drawImage(ph.img, x, y, w, h);
// 시험 결과·값을 정한 근거: docs/식전영상-입체/기술-검토.md · 기기 위험: 기기-호환-조사.md (사파리 17 뒤집힘 → 처음 한 번 그려 보고 확인)

const Parallax = (() => {
  // 기본값 (기술-검토.md '움직임 값'에서 정함)
  //   amt: 옆으로 움직이는 입체감 — 가장 가까운 것과 가장 먼 것이 장면 처음과 끝 사이에 보이는 칸 긴 변의 몇 배만큼 어긋나는지
  //   dolly: 앞으로 다가가는 입체감 — 가까운 것이 먼 것보다 몇 배 더 커지는지 (장면 처음과 끝 사이)
  //   pivot: 움직임의 기준이 되는 깊이 (깊이 분포의 몇 % 자리. .5면 가운데쯤이 원래 켄 번즈 그대로, 그보다 가까운 것은 더, 먼 것은 반대로)
  //   mode: 'march' 가까운 것부터 훑기(가려짐을 제대로 — 기본) · 'fixed' 되짚어 찾기(조금 빠르지만 많이 움직이면 경계에 '섬'이 생겨요)
  //   edge: 사진 가장자리 띠(가장 크게 어긋나는 양의 몇 배) 안에서는 움직임을 줄여요 — 사진 밖을 끌어오지 않게
  const P0 = { amt: .03, dolly: .06, pivot: .5, mode: 'march', iters: 6, steps: 24, edge: 3 };
  // 휴대폰은 텍스처를 2048까지만 (기기-호환-조사.md: 안드로이드 22%는 4096이 한계, 큰 텍스처는 메모리도 많이 써요)
  const PHONE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const CAP = PHONE ? 2048 : 4096;
  let cv = null, gl = null, progs = {}, quad = null, gen = 0, lost = false, broken = false, maxTex = 2048, live = 0, bytes = 0, why = '';
  const VS = 'attribute vec2 aP; varying vec2 vPos; void main(){ vPos = vec2(aP.x * .5 + .5, .5 - aP.y * .5); gl_Position = vec4(aP, 0., 1.); }';
  // 공통: 화면 점(vPos 0~1, 왼쪽 위가 0) → 평평하게 그릴 때의 사진 자리(uv) → 깊이에 따라 옮긴 사진 자리
  //   앞으로 옮기기(사진 → 화면): q = C + (p - C)(1 + o·S) + o·T,  o = (깊이 - 기준) × 가장자리 줄임
  //   그리는 쪽은 거꾸로: 화면 자리 q에 올 사진 자리 p를 찾아요
  const FS_HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uImg, uDep;
uniform vec2 uOff, uScale, uT, uC, uBand;
uniform float uS, uD0;
varying vec2 vPos;
float fade(vec2 p){ vec2 e = min(p, 1. - p) / max(uBand, vec2(1e-5)); return smoothstep(0., 1., clamp(min(e.x, e.y), 0., 1.)); }
vec2 inv(vec2 q, float o){ return uC + (q - uC - o * uT) / (1. + o * uS); }
`;
  const FS = {
    // 되짚어 찾기: p ← inv(q, o(p))를 몇 번 되풀이 (깊이가 부드러우면 금방 맞아요)
    fixed: n => FS_HEAD + `
void main(){
  vec2 q = uOff + vPos * uScale, p = q;
  for (int i = 0; i < ${n}; i++) { float o = (texture2D(uDep, p).r - uD0) * fade(p); p = inv(q, o); }
  gl_FragColor = vec4(texture2D(uImg, clamp(p, 0., 1.)).rgb, 1.);
}`,
    // 가까운 것부터 훑기: 깊이 h를 1(가장 가까움)부터 0까지 내려가며, 그 자리의 실제 깊이가 h 이상인 첫 곳(= 가장 가까운 면)을 찾고 사이를 한 번 더 좁혀요
    march: n => FS_HEAD + `
void main(){
  vec2 q = uOff + vPos * uScale;
  float f = fade(q), hp = 1., gp = 0.;
  vec2 p = inv(q, (1. - uD0) * f);
  gp = texture2D(uDep, p).r - 1.;
  for (int i = 1; i <= ${n}; i++) {
    float h = 1. - float(i) / ${n}.;
    vec2 pc = inv(q, (h - uD0) * f);
    float g = texture2D(uDep, pc).r - h;
    if (g >= 0.) { float k = gp / (gp - g); float hh = mix(hp, h, clamp(k, 0., 1.)); p = inv(q, (hh - uD0) * f); break; }
    hp = h; gp = g; p = pc;
  }
  gl_FragColor = vec4(texture2D(uImg, clamp(p, 0., 1.)).rgb, 1.);
}`
  };

  function compile(type, src){
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('셰이더: ' + gl.getShaderInfoLog(s));
    return s;
  }
  function program(key, fs){
    if (progs[key]) return progs[key];
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VS)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'aP'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('프로그램: ' + gl.getProgramInfoLog(p));
    const u = {}; for (const n of ['uImg', 'uDep', 'uOff', 'uScale', 'uT', 'uC', 'uBand', 'uS', 'uD0']) u[n] = gl.getUniformLocation(p, n);
    return (progs[key] = { p, u });
  }
  // 처음 쓸 때 한 번: 캔버스·컨텍스트·사각형 하나 + 그려 보기(뒤집힘 확인)
  function init(){
    if (api.off) return false;   // 시험용(?debug&nogl): WebGL이 없는 브라우저 흉내
    if (gl || broken) return !!gl && !broken && !lost;
    try {
      cv = document.createElement('canvas'); cv.width = cv.height = 16;
      // premultipliedAlpha는 기본값(true) 그대로: 사파리 17에서 false로 두면 그림이 위아래로 뒤집혀 나온 일이 있어요 (기기-호환-조사.md)
      gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'default' });
      if (!gl) { broken = true; why = 'WebGL 없음'; return false; }
      const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      if (!hp || hp.precision < 16) { broken = true; gl = null; why = '정밀도 낮음'; return false; }   // 높은 정밀도가 없으면 큰 사진에서 점이 흔들려요 → 안 써요
      maxTex = Math.min(CAP, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048);
      // 컨텍스트를 잃으면(휴대폰 메모리가 모자라거나 GPU가 다시 시작될 때) 그 순간 모든 텍스처·프로그램은 없어진 것으로 — 그동안 draw는 false(평평하게)
      // 되살아나면 다음 draw에서 사진을 다시 올려요 (gen이 바뀌어 옛 텍스처는 안 써요)
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; gen++; progs = {}; quad = null; live = 0; bytes = 0; }, false);
      cv.addEventListener('webglcontextrestored', () => { lost = false; try { setup(); } catch (e) { broken = true; why = '되살리기 실패'; } }, false);
      setup();
      if (!selfTest()) { broken = true; why = '그려 보기 실패'; return false; }
      return true;
    } catch (e) { broken = true; gl = null; why = String(e && e.message || e).slice(0, 80); return false; }
  }
  function setup(){
    quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }
  // 그려 보기: 위는 빨강·아래는 파랑인 작은 사진을 움직임 없이 그려서, 위쪽이 빨강으로 나오는지 봐요 (뒤집히면 이 브라우저에서는 안 써요 → 평평하게)
  function selfTest(){
    const s = document.createElement('canvas'); s.width = s.height = 8;
    const x = s.getContext('2d'); x.fillStyle = '#ff0000'; x.fillRect(0, 0, 8, 4); x.fillStyle = '#0000ff'; x.fillRect(0, 4, 8, 4);
    const ph = { img: s, w: 8, h: 8, depth: { w: 2, h: 2, a: new Uint8Array([128, 128, 128, 128]) } };
    const o = document.createElement('canvas'); o.width = o.height = 8;
    const ox = o.getContext('2d', { willReadFrequently: true });
    let ok = false;
    try {
      if (paint(ox, ph, [0, 0, 8, 8], null, { t: 0 }, { edge: 0 })) {
        const top = ox.getImageData(4, 1, 1, 1).data, bot = ox.getImageData(4, 6, 1, 1).data;
        ok = top[0] > 160 && top[2] < 100 && bot[2] > 160 && bot[0] < 100;
      }
    } catch (e) { ok = false; }
    free(ph); s.width = s.height = 0; o.width = o.height = 0;
    return ok;
  }
  function tex(){
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  // 깊이 분포 (0~255 칸 수) → q 자리의 깊이 (0~1)
  function quant(D, q){
    if (!D._h) { const h = new Uint32Array(256), a = D.a instanceof Uint8Array ? D.a : new Uint8Array(D.a); for (let i = 0; i < a.length; i++) h[a[i]]++; D._h = h; D._n = a.length; }
    let s = 0; const goal = q * D._n;
    for (let v = 0; v < 256; v++) { s += D._h[v]; if (s >= goal) return v / 255; }
    return 1;
  }
  // 사진·깊이를 텍스처로. 사진은 필요한 크기(need, 점)로 줄여서 올려요 — WebGL1은 밉맵을 못 써서, 크게 줄여 그리면 자글자글해요
  function upload(ph, need){
    const H = ph._px && ph._px.gen === gen ? ph._px : (ph._px = { gen, img: null, dep: null, tw: 0, th: 0 });
    const k = Math.min(1, maxTex / Math.max(ph.w, ph.h), Math.max(need[0] / ph.w, need[1] / ph.h) * 1.25);   // 25% 여유: 켄 번즈로 조금 커져도 다시 올리지 않게
    const tw = Math.max(2, Math.round(ph.w * k)), th = Math.max(2, Math.round(ph.h * k));
    if (!H.img || (tw > H.tw * 1.15 && H.tw < Math.round(ph.w * Math.min(1, maxTex / Math.max(ph.w, ph.h))))) {
      let src = ph.img, tmp = null;
      if (tw < ph.w * .97) {   // 줄여서 올려요 (캔버스로 부드럽게)
        tmp = document.createElement('canvas'); tmp.width = tw; tmp.height = th;
        const x = tmp.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(ph.img, 0, 0, tw, th); src = tmp;
      }
      if (!H.img) H.img = tex(); else bytes -= H.tw * H.th * 4;
      gl.bindTexture(gl.TEXTURE_2D, H.img);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      if (tmp) tmp.width = tmp.height = 0;
      H.tw = tw; H.th = th; bytes += tw * th * 4;
      if (!H.live) { H.live = true; live++; }
    }
    if (!H.dep) {
      const D = ph.depth, a = D.a instanceof Uint8Array ? D.a : new Uint8Array(D.a);
      H.dep = tex(); gl.bindTexture(gl.TEXTURE_2D, H.dep);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, D.w, D.h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, a);
      H.dw = D.w; H.dh = D.h; bytes += D.w * D.h;
    }
    return H;
  }
  // 사진을 놓아줄 때 (bank가 사진을 닫을 때 같이)
  function free(ph){
    const H = ph && ph._px; if (!H) return;
    ph._px = null;
    if (!gl || H.gen !== gen || gl.isContextLost()) return;
    if (H.img) { gl.deleteTexture(H.img); bytes -= H.tw * H.th * 4; }
    if (H.dep) { gl.deleteTexture(H.dep); bytes -= (H.dw || 0) * (H.dh || 0); }
    if (H.live) live--;
  }
  const isect = (a, b) => { const x = Math.max(a[0], b[0]), y = Math.max(a[1], b[1]), r = Math.min(a[0] + a[2], b[0] + b[2]), u = Math.min(a[1] + a[3], b[1] + b[3]); return r > x && u > y ? [x, y, r - x, u - y] : null; };
  // ctx에 깊이로 움직인 사진을 그려요. 그리면 true, 못 그리면(아무것도 안 그리고) false
  //   ph: { img, w, h, depth: { w, h, a(0~255) } } · dest: 평평하게 그릴 때 사진 전체가 놓일 자리 [x, y, w, h] · view: 보이는 칸(없으면 dest)
  //   m: { t: 장면 진행 -0.5~0.5(가운데에서 원래 사진과 똑같아요), dir: [x, y] 켄 번즈가 흐르는 쪽, zin: 확대 중인지 } · o: P0 바꿀 값, edge: 0이면 가장자리 줄임 없음
  function draw(ctx, ph, dest, view, m, o){
    try {
      if (!ph || !ph.depth || !ph.img || !init() || lost || gl.isContextLost()) return false;
      return paint(ctx, ph, dest, view, m, o);
    } catch (e) { return false; }
  }
  function paint(ctx, ph, dest, view, m, o){
    const P = o ? { ...P0, ...o } : P0;
    const V = isect(dest, view || dest); if (!V) return true;   // 안 보이면 그릴 것도 없어요
    const T = ctx.getTransform ? ctx.getTransform() : { a: 1, b: 0, c: 0, d: 1 }, sx = Math.hypot(T.a, T.b), sy = Math.hypot(T.c, T.d);
    // 그리는 크기: 화면(영상)에 찍히는 점 수, 단 사진 점 수보다 크게는 안 (그 이상은 drawImage가 키워요)
    const kx = ph.w / dest[2], ky = ph.h / dest[3];
    const rw = Math.max(1, Math.min(maxTex - 2, Math.round(V[2] * Math.min(sx, kx)))), rh = Math.max(1, Math.min(maxTex - 2, Math.round(V[3] * Math.min(sy, ky))));   // -2: 둘레 1점씩 (아래)
    const H = upload(ph, [dest[2] * sx, dest[3] * sy]);
    // 둘레에 1점씩 더 그려요: drawImage가 키우거나 줄일 때 칸 바로 밖의 한 점을 섞어 읽어요. 거기에 지난 그림이 남아 있으면
    //   사진 오른쪽 끝에 1점짜리 줄이 생기고, 앞에 무엇을 그렸느냐에 따라 그림이 달라져요 (12/15 시험에서 찾음) → 그 점도 이어지는 그림으로
    const bw = rw + 2, bh = rh + 2;
    if (cv.width < bw || cv.height < bh || cv.width > bw * 2.5 || cv.height > bh * 2.5) { cv.width = Math.max(bw, 16); cv.height = Math.max(bh, 16); }
    const key = P.mode === 'march' ? 'm' + P.steps : 'f' + P.iters, pr = program(key, P.mode === 'march' ? FS.march(P.steps | 0) : FS.fixed(P.iters | 0));
    gl.useProgram(pr.p);
    gl.viewport(0, 0, bw, bh);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, H.img); gl.uniform1i(pr.u.uImg, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, H.dep); gl.uniform1i(pr.u.uDep, 1);
    // 화면 점 → 사진 자리(uv)
    const ou = (V[0] - dest[0]) / dest[2], ov = (V[1] - dest[1]) / dest[3], su = V[2] / dest[2], sv = V[3] / dest[3];
    gl.uniform2f(pr.u.uOff, ou - su / rw, ov - sv / rh); gl.uniform2f(pr.u.uScale, su * bw / rw, sv * bh / rh);   // 둘레 1점만큼 넓혀서 (안쪽 점은 전과 같은 자리)
    // 움직임: 보이는 칸의 긴 변(L)을 잣대로. 옆으로는 켄 번즈가 흐르는 쪽의 반대로(가까운 것이 더 빨리 지나가요), 앞으로는 확대 중이면 가까운 것이 더 커져요
    const L = Math.max(V[2], V[3]), t = Math.max(-.5, Math.min(.5, m.t || 0)), dir = m.dir || [0, 0], dl = Math.hypot(dir[0], dir[1]) || 1;
    const sh = -P.amt * L * t;   // 깊이 1만큼 다를 때 옮기는 양(화면 단위)
    gl.uniform2f(pr.u.uT, sh * dir[0] / dl / dest[2], sh * dir[1] / dl / dest[3]);
    gl.uniform1f(pr.u.uS, P.dolly * t * (m.zin === false ? -1 : 1));
    gl.uniform2f(pr.u.uC, ou + su / 2, ov + sv / 2);
    const d0 = P.d0 != null ? P.d0 : quant(ph.depth, P.pivot);
    gl.uniform1f(pr.u.uD0, d0);
    // 가장자리 띠: 가장 크게 어긋나는 양(화면 단위, |깊이 - 기준| ≤ max(d0, 1 - d0))의 edge배를 사진 uv로
    //   smoothstep으로 줄이니 띠 안의 어느 점도 가장자리까지 거리의 3/8 넘게는 안 움직여요 → 사진 밖을 끌어오지 않아요
    const most = (Math.abs(P.amt * L * .5) + P.dolly * .5 * L / 2) * Math.max(d0, 1 - d0) * (P.edge || 0);
    gl.uniform2f(pr.u.uBand, most / dest[2], most / dest[3]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (gl.isContextLost()) return false;
    ctx.drawImage(cv, 1, cv.height - rh - 1, rw, rh, V[0], V[1], V[2], V[3]);   // WebGL은 아래가 0이라 캔버스 그림에서는 아래쪽에 있어요 (둘레 1점은 빼고)
    return true;
  }
  // 이 브라우저에서 쓸 수 있는지 (WebGL1 + 높은 정밀도 + 그려 보기)
  const supported = () => init() && !lost;
  // 시험용: 지금 올라가 있는 텍스처 수·바이트, 컨텍스트 잃기 흉내
  const stats = () => ({ live, bytes, lost, broken, why, gen, maxTex, off: !!api.off, canvas: cv ? [cv.width, cv.height] : null });
  let loser = null;
  function lose(){ loser = loser || (gl && gl.getExtension('WEBGL_lose_context')); if (loser && !gl.isContextLost()) loser.loseContext(); return !!loser; }
  function restore(){ if (loser && gl.isContextLost()) loser.restoreContext(); return !!loser; }
  const api = { draw, free, supported, stats, lose, restore, P0, off: false };
  return api;
})();
