// 무료 모바일 청첩장 서버 — Cloudflare Worker + R2
//
// 저장 위치 (R2)
//   codes/<코드>.json        선물 코드 하나 = 청첩장 하나. { created, used: null | { id, at } }
//   inv/<id>/data.json       청첩장 내용 (공개해도 되는 것만) · customMetadata.expire = 지울 날짜
//   inv/<id>/meta.json       수정 열쇠 해시 · 코드 · 만든 날 (공개 안 함)
//   inv/<id>/m/<음악id>.mp3  직접 넣은 배경음악 (mp3 · m4a)
//   inv/<id>/p/<사진id>.jpg  사진 (브라우저에서 줄이고 위치정보를 지운 JPEG)
//
// 주소
//   GET  /<id>                         하객이 보는 청첩장 (카톡 미리보기 태그 포함)
//   GET  /m/<id>/<음악id>.mp3           직접 넣은 배경음악 (이어 받기 Range 지원 — 아이폰은 이게 없으면 재생 안 됨)
//   POST /api/invites/<id>/music       mp3 · m4a 본문 (x-edit-key) → { file }
//   GET  /p/<id>/<사진id>               사진
//   POST /api/codes/check              { code } → 쓸 수 있는 코드인지
//   POST /api/invites                  { code, data } → { id, key, url }
//   GET  /api/invites/<id>             청첩장 내용
//   PUT  /api/invites/<id>             { data }  (x-edit-key)
//   DEL  /api/invites/<id>             (x-edit-key) 전부 지우기
//   POST /api/invites/<id>/photos      JPEG 본문 (x-edit-key) → { pid }
//   POST /api/admin/codes?n=100        (x-admin-key) 코드 만들기
//   GET  /api/admin/stats              (x-admin-key) 코드·청첩장 수

const ID_ALPHA = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // l·o·I·O·0·1 뺌
const CODE_ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // 대문자만, 헷갈리는 글자 뺌
const ID_LEN = 10;      // 청첩장 주소: 56^10 ≈ 3×10^17 → 맞혀 볼 수 없음
const KEY_LEN = 32;     // 수정 열쇠
const PID_LEN = 12;     // 사진 이름
const CODE_LEN = 8;     // 선물 코드: 31^8 ≈ 8.5×10^11
const MUSIC = ["canon", "air", "prelude", "gymnopedie", "traumerei", "nocturne"];  // 배경음악 (save-the-date/invite.js의 MUSIC과 같게)
const MAX_PHOTOS = 15;  // 사진첩 (표지 사진 별도)
const MAX_STORED = 24;
// 지운 사진이 남의 캐시에 오래 남지 않게: 각자 폰에만 하루
const PHOTO_CACHE = "private, max-age=86400";  // 바꾸는 중에 잠깐 남는 사진까지 포함한 상한
const MAX_PHOTO_BYTES = 1_600_000;
const MAX_SONG_BYTES = 12_000_000;   // save-the-date/app.js의 MAX_SONG과 같게
const MAX_STORED_SONGS = 3;          // 바꾸는 중에 잠깐 남는 것까지
const SONG_TYPES = { "audio/mpeg": "mp3", "audio/mp4": "m4a" };
const MAX_BODY = 64_000;
const THEMES = ["editorial", "classic", "arch", "poster", "film", "paper"];

export default {
  async fetch(req, env, ctx) {
    try {
      return await route(req, env, ctx);
    } catch (e) {
      if (e instanceof HttpError) return json(req, env, { error: e.code, message: e.message }, e.status);
      console.error(e && e.stack || e);
      return json(req, env, { error: "server", message: "잠시 뒤에 다시 해 주세요." }, 500);
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(cleanup(env));
  },
};

class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const fail = (status, code, message) => { throw new HttpError(status, code, message); };

async function route(req, env, ctx) {
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method;

  if (method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req, env) });

  if (path.startsWith("/api/")) {
    const parts = path.split("/").filter(Boolean); // ["api", ...]
    if (parts[1] === "codes" && parts[2] === "check" && method === "POST") return checkCode(req, env);
    if (parts[1] === "invites") {
      if (parts.length === 2 && method === "POST") return createInvite(req, env, url);
      const id = parts[2];
      if (!isId(id)) fail(404, "not_found", "청첩장을 찾을 수 없어요.");
      if (parts.length === 3 && method === "GET") return getInvite(req, env, id);
      if (parts.length === 3 && method === "PUT") return updateInvite(req, env, id);
      if (parts.length === 3 && method === "DELETE") return deleteInvite(req, env, id);
      if (parts.length === 4 && parts[3] === "photos" && method === "POST") return addPhoto(req, env, id);
      if (parts.length === 4 && parts[3] === "music" && method === "POST") return addSong(req, env, id);
    }
    if (parts[1] === "admin") {
      requireAdmin(req, env);
      if (parts[2] === "codes" && method === "POST") return makeCodes(req, env, url);
      if (parts[2] === "stats" && method === "GET") return stats(req, env);
    }
    fail(404, "not_found", "없는 주소예요.");
  }

  if (method !== "GET" && method !== "HEAD") fail(405, "method", "지원하지 않는 요청이에요.");

  if (path === "/" || path === "") return Response.redirect(env.MAKER_URL, 302);
  if (path === "/favicon.ico") return new Response(null, { status: 204, headers: { "cache-control": "public, max-age=86400" } });
  // 카카오톡 미리보기 봇(facebookexternalhit/1.1; kakaotalk-scrap/1.0)은 열어 두고, 검색은 noindex로 막아요
  if (path === "/robots.txt") return new Response("User-agent: kakaotalk-scrap\nAllow: /\n\nUser-agent: facebookexternalhit\nAllow: /\n\nUser-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain" } });

  const photo = /^\/p\/([A-Za-z0-9]{10})\/([A-Za-z0-9]{12})\.jpg$/.exec(path);
  if (photo) return servePhoto(env, photo[1], photo[2]);

  const song = /^\/m\/([A-Za-z0-9]{10})\/([A-Za-z0-9]{12}\.(?:mp3|m4a))$/.exec(path);
  if (song) return serveSong(req, env, song[1], song[2]);

  const view = /^\/([A-Za-z0-9]{10})\/?$/.exec(path);
  if (view) return viewPage(env, url, view[1]);

  return notFoundPage(env, 404);
}

// ---------- 선물 코드 ----------

function normCode(s) {
  return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}
async function readCode(env, code) {
  if (code.length !== CODE_LEN) return null;
  for (const ch of code) if (!CODE_ALPHA.includes(ch)) return null;
  const obj = await env.BUCKET.get(`codes/${code}.json`);
  if (!obj) return null;
  const rec = await obj.json();
  Object.defineProperty(rec, "_etag", { value: obj.etag, enumerable: false });
  return rec;
}
async function checkCode(req, env) {
  const body = await readJson(req);
  const code = normCode(body.code);
  const rec = await readCode(env, code);
  if (!rec) return json(req, env, { ok: false, reason: "none", message: "맞지 않는 코드예요. 받은 코드를 다시 확인해 주세요." });
  if (rec.used) return json(req, env, { ok: false, reason: "used", message: "이미 청첩장을 만든 코드예요. 그때 받은 '고치기 링크'로 들어가 주세요." });
  return json(req, env, { ok: true, code });
}
async function makeCodes(req, env, url) {
  const n = Math.min(200, Math.max(1, parseInt(url.searchParams.get("n") || "1", 10) || 1));
  const out = [];
  while (out.length < n) {
    const code = rand(CODE_ALPHA, CODE_LEN);
    if (await env.BUCKET.head(`codes/${code}.json`)) continue;
    await env.BUCKET.put(`codes/${code}.json`, JSON.stringify({ created: new Date().toISOString(), used: null }),
      { httpMetadata: { contentType: "application/json" } });
    out.push(code.slice(0, 4) + "-" + code.slice(4));
  }
  return json(req, env, { codes: out });
}
async function stats(req, env) {
  let codes = 0, used = 0, invites = 0, cursor;
  do {
    const r = await env.BUCKET.list({ prefix: "codes/", cursor, limit: 1000 });
    for (const o of r.objects) {
      codes++;
      const rec = await (await env.BUCKET.get(o.key)).json();
      if (rec.used) used++;
    }
    cursor = r.truncated ? r.cursor : undefined;
  } while (cursor);
  cursor = undefined;
  do {
    const r = await env.BUCKET.list({ prefix: "inv/", cursor, limit: 1000 });
    invites += r.objects.filter(o => o.key.endsWith("/data.json")).length;
    cursor = r.truncated ? r.cursor : undefined;
  } while (cursor);
  return json(req, env, { codes, used, invites });
}
function requireAdmin(req, env) {
  const k = req.headers.get("x-admin-key") || "";
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 16 || !safeEq(k, env.ADMIN_KEY)) fail(403, "forbidden", "관리자만 쓸 수 있어요.");
}

// ---------- 청첩장 ----------

async function createInvite(req, env, url) {
  const body = await readJson(req);
  const code = normCode(body.code);
  const rec = await readCode(env, code);
  if (!rec) fail(403, "code_none", "맞지 않는 코드예요.");
  if (rec.used) fail(409, "code_used", "이미 청첩장을 만든 코드예요.");
  const data = sanitize(body.data, []);
  let id;
  do { id = rand(ID_ALPHA, ID_LEN); } while (await env.BUCKET.head(`inv/${id}/meta.json`));
  const key = rand(ID_ALPHA, KEY_LEN);
  const now = new Date().toISOString();
  const expire = expireOf(data.date, env);
  // 코드를 먼저 '사용함'으로 바꿔서, 같은 코드로 두 번 만들지 못하게
  // (동시에 두 번 눌러도: 읽은 뒤 바뀌었으면 put이 null → 하나만 성공)
  const done = await env.BUCKET.put(`codes/${code}.json`, JSON.stringify({ created: rec.created, used: { id, at: now } }),
    { onlyIf: { etagMatches: rec._etag }, httpMetadata: { contentType: "application/json" } });
  if (!done) fail(409, "code_used", "이미 청첩장을 만든 코드예요.");
  await env.BUCKET.put(`inv/${id}/meta.json`, JSON.stringify({ keyHash: await sha256(key), code, created: now, updated: now, expire }),
    { httpMetadata: { contentType: "application/json" } });
  await putData(env, id, data, expire);
  return json(req, env, { id, key, url: `${url.origin}/${id}` });
}

// 하객에게는 '보이기'를 끈 부모님·계좌를 빼고 줘요 (고치기 링크가 있을 때만 전부)
function publicData(d) {
  const o = JSON.parse(JSON.stringify(d));
  if (!o.parents || !o.parents.show) o.parents = { show: false };
  delete o.musicName;   // 파일 이름은 고치는 사람만 봐요
  if (!o.accounts || !o.accounts.show) o.accounts = { show: false, groom: [], bride: [] };
  return o;
}
async function getInvite(req, env, id) {
  await requireKey(req, env, id);
  const obj = await env.BUCKET.get(`inv/${id}/data.json`);
  if (!obj) fail(404, "not_found", "청첩장을 찾을 수 없어요.");
  return json(req, env, { data: await obj.json() }, 200, { "cache-control": "no-store" });
}

async function updateInvite(req, env, id) {
  const meta = await requireKey(req, env, id);
  const body = await readJson(req);
  const stored = await listPhotos(env, id);
  const songs = await listSongs(env, id);
  const data = sanitize(body.data, stored, songs);
  const expire = expireOf(data.date, env);
  await putData(env, id, data, expire);
  meta.updated = new Date().toISOString();
  meta.expire = expire;
  await env.BUCKET.put(`inv/${id}/meta.json`, JSON.stringify(meta), { httpMetadata: { contentType: "application/json" } });
  // 내용에서 빠진 사진 · 음악은 지우기
  const keep = new Set([data.cover, data.og, ...data.photos].filter(Boolean));
  const gone = stored.filter(p => !keep.has(p)).map(p => `inv/${id}/p/${p}.jpg`)
    .concat(songs.filter(f => f !== data.musicFile).map(f => `inv/${id}/m/${f}`));
  if (gone.length) await env.BUCKET.delete(gone);
  return json(req, env, { ok: true });
}

async function deleteInvite(req, env, id) {
  await requireKey(req, env, id);
  await deleteAll(env, id);
  return json(req, env, { ok: true });
}

async function addPhoto(req, env, id) {
  await requireKey(req, env, id);
  const type = (req.headers.get("content-type") || "").split(";")[0].trim();
  if (type !== "image/jpeg") fail(415, "type", "사진은 JPEG로 보내 주세요.");
  const buf = await readCapped(req, MAX_PHOTO_BYTES, "사진이 너무 커요.");
  const b = new Uint8Array(buf, 0, Math.min(3, buf.byteLength));
  if (!(b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)) fail(415, "type", "JPEG 사진이 아니에요.");
  const stored = await listPhotos(env, id);
  if (stored.length >= MAX_STORED) fail(409, "too_many", "사진이 너무 많아요. 안 쓰는 사진을 빼고 저장한 뒤 다시 해 주세요.");
  const pid = rand(ID_ALPHA, PID_LEN);
  await env.BUCKET.put(`inv/${id}/p/${pid}.jpg`, buf, {
    httpMetadata: { contentType: "image/jpeg", cacheControl: PHOTO_CACHE },
  });
  // 동시에 여러 장을 보내 상한을 넘겼으면 방금 것을 지워요
  if ((await listPhotos(env, id)).length > MAX_STORED) {
    await env.BUCKET.delete(`inv/${id}/p/${pid}.jpg`);
    fail(409, "too_many", "사진이 너무 많아요. 안 쓰는 사진을 빼고 저장한 뒤 다시 해 주세요.");
  }
  return json(req, env, { pid });
}

// 음악은 커서 메모리에 다 읽지 않고 저장소로 바로 흘려보내요 (길이는 content-length로 먼저 확인)
async function addSong(req, env, id) {
  await requireKey(req, env, id);
  const type = (req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const ext = Object.prototype.hasOwnProperty.call(SONG_TYPES, type) ? SONG_TYPES[type] : "";
  if (!ext) fail(415, "type", "mp3 · m4a 음악 파일만 넣을 수 있어요.");
  const len = parseInt(req.headers.get("content-length") || "0", 10);
  if (!req.body || !(len > 0)) fail(411, "length", "음악 파일을 읽을 수 없어요. 다시 골라 주세요.");
  if (len > MAX_SONG_BYTES) fail(413, "too_big", "음악 파일이 너무 커요. 12MB까지 넣을 수 있어요.");
  if ((await listSongs(env, id)).length >= MAX_STORED_SONGS) fail(409, "too_many", "음악을 여러 번 바꿨어요. '음악 없이'로 한 번 저장한 뒤 다시 넣어 주세요.");
  const file = `${rand(ID_ALPHA, PID_LEN)}.${ext}`, key = `inv/${id}/m/${file}`;
  await env.BUCKET.put(key, req.body, { httpMetadata: { contentType: type, cacheControl: PHOTO_CACHE } });
  const head = await env.BUCKET.get(key, { range: { offset: 0, length: 12 } });
  const b = new Uint8Array(await head.arrayBuffer());
  const good = ext === "mp3"
    ? (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 6) !== 0)
    : b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70;
  if (!good || head.size > MAX_SONG_BYTES) { await env.BUCKET.delete(key); fail(415, "type", "mp3 · m4a 음악 파일만 넣을 수 있어요."); }
  return json(req, env, { file });
}
async function listSongs(env, id) {
  const r = await env.BUCKET.list({ prefix: `inv/${id}/m/`, limit: 20 });
  return r.objects.map(o => o.key.slice(`inv/${id}/m/`.length));
}
async function serveSong(req, env, id, file) {
  const key = `inv/${id}/m/${file}`;
  const h = {
    "content-type": file.endsWith(".mp3") ? "audio/mpeg" : "audio/mp4",
    "cache-control": PHOTO_CACHE, "accept-ranges": "bytes",
    "x-content-type-options": "nosniff", "content-security-policy": "sandbox",
  };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || "");
  if (!m || (!m[1] && !m[2])) {
    const obj = await env.BUCKET.get(key);
    if (!obj) return new Response("Not found", { status: 404 });
    return new Response(obj.body, { headers: { ...h, "content-length": String(obj.size) } });
  }
  const meta = await env.BUCKET.head(key);
  if (!meta) return new Response("Not found", { status: 404 });
  const size = meta.size;
  const start = m[1] ? parseInt(m[1], 10) : Math.max(0, size - parseInt(m[2], 10));
  const end = m[1] && m[2] ? Math.min(size - 1, parseInt(m[2], 10)) : size - 1;
  if (start >= size || end < start) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
  const obj = await env.BUCKET.get(key, { range: { offset: start, length: end - start + 1 } });
  if (!obj) return new Response("Not found", { status: 404 });
  return new Response(obj.body, { status: 206, headers: { ...h, "content-length": String(end - start + 1), "content-range": `bytes ${start}-${end}/${size}` } });
}

async function requireKey(req, env, id) {
  const obj = await env.BUCKET.get(`inv/${id}/meta.json`);
  if (!obj) fail(404, "not_found", "청첩장을 찾을 수 없어요.");
  const meta = await obj.json();
  const key = req.headers.get("x-edit-key") || "";
  if (!key || !safeEq(await sha256(key), meta.keyHash)) fail(403, "bad_key", "고치기 링크가 맞지 않아요.");
  return meta;
}

async function putData(env, id, data, expire) {
  await env.BUCKET.put(`inv/${id}/data.json`, JSON.stringify(data), {
    httpMetadata: { contentType: "application/json" },
    customMetadata: { expire },
  });
}

async function listPhotos(env, id) {
  const r = await env.BUCKET.list({ prefix: `inv/${id}/p/`, limit: 100 });
  return r.objects.map(o => o.key.slice(`inv/${id}/p/`.length).replace(/\.jpg$/, ""));
}

async function deleteAll(env, id) {
  let cursor;
  do {
    const r = await env.BUCKET.list({ prefix: `inv/${id}/`, cursor, limit: 1000 });
    if (r.objects.length) await env.BUCKET.delete(r.objects.map(o => o.key));
    cursor = r.truncated ? r.cursor : undefined;
  } while (cursor);
}

// 예식일 + KEEP_DAYS일. 날짜가 없으면 오늘 + 180일
function expireOf(date, env) {
  const keep = parseInt(env.KEEP_DAYS || "30", 10) || 30;
  const base = /^\d{4}-\d{2}-\d{2}$/.test(date || "") ? new Date(date + "T00:00:00Z") : new Date(Date.now() + 150 * 864e5);
  return new Date(base.getTime() + keep * 864e5).toISOString().slice(0, 10);
}

async function cleanup(env) {
  const today = new Date().toISOString().slice(0, 10);
  let cursor, removed = 0;
  do {
    const r = await env.BUCKET.list({ prefix: "inv/", cursor, limit: 1000, include: ["customMetadata"] });
    for (const o of r.objects) {
      if (!o.key.endsWith("/data.json")) continue;
      const exp = o.customMetadata && o.customMetadata.expire;
      if (exp && exp < today) {
        await deleteAll(env, o.key.split("/")[1]);
        removed++;
      }
    }
    cursor = r.truncated ? r.cursor : undefined;
  } while (cursor);
  console.log("cleanup removed", removed);
}

// ---------- 내용 검사: 정해진 칸만, 길이 제한, 글자만 ----------

function str(v, max) {
  return String(v == null ? "" : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
}
function bool(v) { return v === true; }
function sanitize(d, storedPhotos, storedSongs = []) {
  d = d && typeof d === "object" ? d : {};
  const ownSong = d.music === "file" && typeof d.musicFile === "string" && storedSongs.includes(d.musicFile);
  const okPid = p => typeof p === "string" && /^[A-Za-z0-9]{12}$/.test(p) && (storedPhotos.length === 0 ? false : storedPhotos.includes(p));
  const p = d.parents && typeof d.parents === "object" ? d.parents : {};
  const a = d.accounts && typeof d.accounts === "object" ? d.accounts : {};
  const accs = list => (Array.isArray(list) ? list : []).slice(0, 3)
    .map(x => ({ role: str(x && x.role, 8), name: str(x && x.name, 12), bank: str(x && x.bank, 16), num: str(x && x.num, 30) }))
    .filter(x => x.num);
  const n = d.notice && typeof d.notice === "object" ? d.notice : {};
  // 실제 있는 날짜 + 이틀 전 ~ 2년 뒤만 (먼 미래로 적어 자동 삭제를 피하지 못하게)
  const t = Date.parse((d.date || "") + "T00:00:00Z"), now = Date.now();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(d.date || "") && t > now - 2 * 864e5 && t < now + 731 * 864e5
    && new Date(t).toISOString().startsWith(d.date) ? d.date : "";
  const time = /^\d{2}:\d{2}$/.test(d.time || "") ? d.time : "";
  const photos = (Array.isArray(d.photos) ? d.photos : []).filter(okPid);
  return {
    v: 1,
    theme: THEMES.includes(d.theme) ? d.theme : "classic",
    palette: ["a", "b", "c"].includes(d.palette) ? d.palette : "a",
    first: d.first === "bride" ? "bride" : "groom",
    groom: str(d.groom, 12),
    bride: str(d.bride, 12),
    date, time,
    hall: str(d.hall, 40),
    room: str(d.room, 40),
    addr: str(d.addr, 80),
    tel: str(d.tel, 20),
    coverText: str(d.coverText, 40),
    greetTitle: str(d.greetTitle, 40),
    greet: str(d.greet, 700),
    parents: {
      show: bool(p.show),
      gf: str(p.gf, 12), gm: str(p.gm, 12), bf: str(p.bf, 12), bm: str(p.bm, 12),
      gfLate: bool(p.gfLate), gmLate: bool(p.gmLate), bfLate: bool(p.bfLate), bmLate: bool(p.bmLate),
      gRel: str(p.gRel, 4) || "아들", bRel: str(p.bRel, 4) || "딸",
    },
    cover: okPid(d.cover) ? d.cover : "",
    og: okPid(d.og) ? d.og : "",   // 카톡 미리보기용 2:1 사진 (표지에서 잘라 만든 것)
    music: ownSong ? "file" : MUSIC.includes(d.music) ? d.music : "",
    musicFile: ownSong ? d.musicFile : "",
    musicName: ownSong ? str(d.musicName, 60) : "",
    photos: [...new Set(photos)].slice(0, MAX_PHOTOS),
    way: str(d.way, 500),
    notice: { title: str(n.title, 30), body: str(n.body, 400) },
    accounts: { show: bool(a.show), groom: accs(a.groom), bride: accs(a.bride) },
  };
}

// ---------- 하객이 보는 화면 ----------

async function servePhoto(env, id, pid) {
  const obj = await env.BUCKET.get(`inv/${id}/p/${pid}.jpg`);
  if (!obj) return new Response("Not found", { status: 404 });
  return new Response(obj.body, {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": PHOTO_CACHE,
      "x-content-type-options": "nosniff",
      "content-security-policy": "sandbox",
      "access-control-allow-origin": "*",
    },
  });
}

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
function whenText(d) {
  if (!d.date) return "";
  const [y, m, day] = d.date.split("-").map(Number);
  const dow = DOW[new Date(Date.UTC(y, m - 1, day)).getUTCDay()];
  let t = `${y}년 ${m}월 ${day}일 ${dow}요일`;
  if (d.time) {
    const [h, mi] = d.time.split(":").map(Number);
    const ap = h < 12 ? "오전" : h < 13 ? "낮" : "오후";
    const hh = h % 12 === 0 ? 12 : h % 12;
    t += ` ${ap} ${hh}시${mi ? " " + mi + "분" : ""}`;
  }
  return t;
}

// 하객 화면 보안 규칙(CSP): 우리 스크립트·글꼴·사진만 열려요. 인라인 스크립트는 BOOT 한 줄만 (해시로 허용)
const BOOT = "INVITE.boot();";
let bootHash = "";
async function csp(env) {
  if (!bootHash) {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(BOOT));
    bootHash = btoa(String.fromCharCode(...new Uint8Array(d)));
  }
  const asset = new URL(env.ASSET_BASE).origin;
  return [
    "default-src 'none'",
    `script-src ${asset} 'sha256-${bootHash}'`,
    `style-src ${asset} https://fonts.googleapis.com 'unsafe-inline'`,
    "font-src https://fonts.gstatic.com",
    `img-src 'self' ${asset} data:`,
    `media-src 'self' ${asset}`,
    "base-uri 'none'", "object-src 'none'", "form-action 'none'", "frame-ancestors 'none'",
  ].join("; ");
}
async function viewPage(env, url, id) {
  const obj = await env.BUCKET.get(`inv/${id}/data.json`);
  if (!obj) return notFoundPage(env, 404);
  const data = publicData(await obj.json());
  const names = data.first === "bride" ? [data.bride, data.groom] : [data.groom, data.bride];
  const title = names.filter(Boolean).join(" ♥ ") + " 결혼합니다";
  const desc = [whenText(data), data.hall].filter(Boolean).join(" · ") || "모바일 청첩장";
  const asset = env.ASSET_BASE;
  const pic = data.og || data.cover;
  const image = pic ? `${url.origin}/p/${id}/${pic}.jpg` : `${asset}og-default.jpg`;
  const config = { id, photoBase: `${url.origin}/p/${id}/`, songBase: `${url.origin}/m/${id}/`, credit: env.CREDIT !== "0", maker: env.MAKER_URL };
  const html = `<!DOCTYPE html>
<html lang="ko"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(image)}">${data.og ? `\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="600">` : ""}
<meta property="og:url" content="${esc(url.origin + "/" + id)}">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="data:,">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${esc(asset)}invite.css?v=${esc(env.ASSET_V || "1")}">
</head><body class="inv-page">
<main id="inv" class="inv-root" aria-live="polite"><noscript>청첩장을 보려면 자바스크립트를 켜 주세요.</noscript></main>
<script id="inv-data" type="application/json">${safeJson(data)}</script>
<script id="inv-config" type="application/json">${safeJson(config)}</script>
<script src="${esc(asset)}invite.js?v=${esc(env.ASSET_V || "1")}"></script>
<script>${BOOT}</script>
</body></html>`;
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-cache",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "x-robots-tag": "noindex, nofollow",
      "content-security-policy": await csp(env),
    },
  });
}

function notFoundPage(env, status) {
  const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>청첩장을 찾을 수 없어요</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;background:#f7f4ee;color:#333;text-align:center;padding:24px;box-sizing:border-box}
h1{font-size:20px;margin:0 0 10px}p{margin:0;line-height:1.7;color:#777;font-size:15px}</style></head>
<body><div><h1>청첩장을 찾을 수 없어요</h1><p>주소가 맞는지 확인해 주세요.<br>예식이 끝나고 ${esc(env.KEEP_DAYS || "30")}일이 지나면 청첩장은 자동으로 지워져요.</p></div></body></html>`;
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" } });
}

// ---------- 공통 ----------

function cors(req, env) {
  const origin = req.headers.get("origin") || "";
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
  const h = {
    "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS",
    "access-control-allow-headers": "content-type, x-edit-key, x-admin-key",
    "access-control-max-age": "86400",
    "vary": "Origin",
  };
  if (allowed.includes(origin)) h["access-control-allow-origin"] = origin;
  return h;
}
function json(req, env, obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "x-content-type-options": "nosniff", ...cors(req, env), ...extra },
  });
}
async function readJson(req) {
  // application/json만 받아요 → 브라우저가 늘 CORS 사전 확인을 하게 됨
  const type = (req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (type !== "application/json") fail(415, "type", "내용 형식이 맞지 않아요.");
  const buf = await readCapped(req, MAX_BODY, "내용이 너무 길어요.");
  let b;
  try { b = JSON.parse(new TextDecoder().decode(buf) || "{}"); } catch { fail(400, "bad_json", "내용을 읽을 수 없어요."); }
  return b && typeof b === "object" && !Array.isArray(b) ? b : {};
}
// 길이 표시가 없거나 거짓이어도, 읽으면서 상한을 넘으면 바로 멈춰요
async function readCapped(req, max, msg) {
  const len = parseInt(req.headers.get("content-length") || "0", 10);
  if (len > max) fail(413, "too_big", msg);
  if (!req.body) return new ArrayBuffer(0);
  const r = req.body.getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    n += value.byteLength;
    if (n > max) { try { await r.cancel(); } catch {} fail(413, "too_big", msg); }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.byteLength; }
  return out.buffer;
}
function rand(alpha, n) {
  // 고르게 뽑기 (나머지 치우침 없이)
  const limit = 256 - (256 % alpha.length);
  let s = "";
  while (s.length < n) {
    const buf = new Uint8Array(n * 2);
    crypto.getRandomValues(buf);
    for (const b of buf) { if (b < limit && s.length < n) s += alpha[b % alpha.length]; }
  }
  return s;
}
async function sha256(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}
function safeEq(a, b) {
  a = String(a); b = String(b);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
const isId = s => typeof s === "string" && /^[A-Za-z0-9]{10}$/.test(s);
function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function safeJson(o) {
  return JSON.stringify(o).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}
