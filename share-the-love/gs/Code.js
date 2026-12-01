/**
 * 하객 사진 받기 (시험판 1)
 *
 * 하는 일: 하객이 보낸 사진 · 영상을 내 구글 드라이브의 "결혼식 하객 사진" 폴더에 넣어요.
 * 볼 수 있는 것: 이 프로그램이 직접 만든 폴더와 그 안의 파일뿐이에요.
 *                내 드라이브의 다른 파일은 보지도 고치지도 못해요. (권한: drive.file)
 * 그만 받기:   오른쪽 위 [배포] → [배포 관리] → 연필 옆 [보관] 을 누르면 더는 받지 않아요.
 */

var APP = "guest-photos";
var VERSION = 1;
var FOLDER_NAME = "결혼식 하객 사진";
var MAX_FILE_MB = 35;                      // 한 개 크기 (넘으면 받지 않아요)
var MAX_TOTAL_GB = 10;                     // 다 합친 크기 (넘으면 더 받지 않아요)
var MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
var MAX_TOTAL_BYTES = MAX_TOTAL_GB * 1024 * 1024 * 1024;

/** 상태 보기. ?check=1 이면 폴더가 있는지까지 확인하고, 없으면 만들어요. */
function doGet(e) {
  return reply(function () {
    var q = (e && e.parameter) || {};
    var p = props();
    if (q.check) ensureFolder(true);
    return {
      ok: true, app: APP, v: VERSION,
      count: num(p.getProperty("count")), bytes: num(p.getProperty("bytes")),
      folder: FOLDER_NAME, maxFileMb: MAX_FILE_MB, maxTotalGb: MAX_TOTAL_GB
    };
  });
}

/** 파일 한 개 받기. 주소 뒤에 name · type · size · who · key, 본문에 base64 글자. */
function doPost(e) {
  return reply(function () {
    var q = (e && e.parameter) || {};
    var b64 = (e && e.postData && e.postData.contents) || "";
    if (!b64) return fail("empty", "받은 내용이 없어요.");
    if (b64.length > Math.ceil(MAX_FILE_BYTES / 3) * 4 + 8) return fail("big", "한 개에 " + MAX_FILE_MB + "MB까지 받을 수 있어요.");

    var key = String(q.key || "").replace(/[^\w-]/g, "").slice(0, 60);
    var cache = CacheService.getScriptCache();
    if (key && cache.get("k." + key)) return { ok: true, again: true };   // 같은 파일을 다시 보낸 경우

    var p = props();
    if (num(p.getProperty("bytes")) >= MAX_TOTAL_BYTES) return fail("full", "받을 수 있는 양이 다 찼어요.");

    var bytes;
    try { bytes = Utilities.base64Decode(b64); } catch (err) { return fail("broken", "내용을 읽지 못했어요. 다시 보내 주세요."); }
    var want = parseInt(q.size, 10);
    if (want && bytes.length !== want) return fail("broken", "받는 중에 내용이 달라졌어요. 다시 보내 주세요.");

    var kind = sniff(bytes);
    if (!kind) return fail("type", "사진 · 영상만 받을 수 있어요.");
    var hint = String(q.type || "").toLowerCase();
    var mime = /^(image|video)\/[\w.+-]+$/.test(hint) ? hint : kind;

    var who = cleanName(q.who).slice(0, 20);
    var name = cleanName(q.name) || "사진";
    var meta = {
      name: (who ? who + " - " : "") + name,
      parents: [folderNow()],
      description: (who ? who + " 님이 " : "") + stamp() + " 에 보냄"
    };
    var blob = Utilities.newBlob(bytes, mime, meta.name);
    try {
      Drive.Files.create(meta, blob, { fields: "id" });
    } catch (err) {                        // 폴더를 지웠거나 옮긴 경우: 다시 만들고 한 번 더
      meta.parents = [ensureFolder(true)];
      Drive.Files.create(meta, blob, { fields: "id" });
    }
    if (key) cache.put("k." + key, "1", 21600);
    bump(bytes.length);
    return { ok: true, size: bytes.length };
  });
}

/** 편집기에서 직접 눌러 볼 수 있는 확인용. 폴더를 만들고 이름을 알려 줘요. */
function setup() {
  var id = ensureFolder(true);
  Logger.log("폴더 준비 끝: " + FOLDER_NAME + " (" + id + ")");
}

/* ───────── 아래는 위에서 쓰는 작은 도구들 ───────── */

/** 이 프로그램의 메모장. 표를 복사해 온 사본이면 원본의 메모를 지우고 새로 시작해요. */
function props() {
  var p = PropertiesService.getScriptProperties();
  var me = ScriptApp.getScriptId();
  if (p.getProperty("sid") !== me) {
    p.deleteAllProperties();
    p.setProperty("sid", me);
  }
  return p;
}

/** 사진을 넣을 폴더. 없으면 만들어요. verify 가 참이면 휴지통에 갔는지도 봐요. */
function ensureFolder(verify) {
  var p = props();
  var id = p.getProperty("folder");
  if (id && !verify) return id;
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    id = p.getProperty("folder");
    if (id) {
      try {
        var f = Drive.Files.get(id, { fields: "id,trashed" });
        if (f && !f.trashed) return id;
      } catch (err) { /* 없어졌어요 → 새로 만들기 */ }
    }
    var made = Drive.Files.create({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" });
    p.setProperty("folder", made.id);
    return made.id;
  } finally {
    lock.releaseLock();
  }
}

/** 올릴 때 쓰는 폴더. 5분에 한 번은 폴더가 휴지통에 가지 않았는지 봐요 (갔으면 새 폴더를 만들어요). */
function folderNow() {
  var cache = CacheService.getScriptCache();
  if (cache.get("fv")) return ensureFolder(false);
  var id = ensureFolder(true);
  cache.put("fv", "1", 300);
  return id;
}

/** 받은 개수 · 크기 더하기. */
function bump(size) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    var p = props();
    p.setProperty("count", String(num(p.getProperty("count")) + 1));
    p.setProperty("bytes", String(num(p.getProperty("bytes")) + size));
  } finally {
    lock.releaseLock();
  }
}

/** 파일 앞부분을 보고 사진 · 영상인지 알아봐요. 아니면 빈 글자. */
function sniff(b) {
  function at(i) { return i < b.length ? (b[i] & 255) : -1; }
  function text(i, n) { var s = ""; for (var k = 0; k < n; k++) s += String.fromCharCode(at(i + k) & 255); return s; }
  if (b.length < 12) return "";
  if (at(0) === 0xFF && at(1) === 0xD8 && at(2) === 0xFF) return "image/jpeg";
  if (at(0) === 0x89 && text(1, 3) === "PNG") return "image/png";
  if (text(0, 4) === "GIF8") return "image/gif";
  if (text(0, 4) === "RIFF" && text(8, 4) === "WEBP") return "image/webp";
  if (text(0, 4) === "RIFF" && text(8, 4) === "AVI ") return "video/x-msvideo";
  if (text(4, 4) === "ftyp") {
    var brand = text(8, 4);
    if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(brand)) return "image/heic";
    if (/^(avif|avis)$/.test(brand)) return "image/avif";
    if (brand === "qt  ") return "video/quicktime";
    return "video/mp4";
  }
  if (at(0) === 0x1A && at(1) === 0x45 && at(2) === 0xDF && at(3) === 0xA3) return "video/webm";
  if ((text(0, 2) === "II" && at(2) === 42 && at(3) === 0) || (text(0, 2) === "MM" && at(2) === 0 && at(3) === 42)) return "image/tiff";
  return "";
}

function cleanName(s) {
  return String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f\/\\:*?"<>|]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
}
function num(s) { var n = parseInt(s, 10); return isFinite(n) && n > 0 ? n : 0; }
function stamp() { return Utilities.formatDate(new Date(), "Asia/Seoul", "yyyy-MM-dd HH:mm"); }
function fail(code, msg) { return { ok: false, code: code, msg: msg }; }

/** 무슨 일이 있어도 글자(JSON)로 답해요. 그래야 보내는 쪽 화면이 이유를 알 수 있어요. */
function reply(fn) {
  var out;
  try { out = fn(); }
  catch (err) { out = { ok: false, code: "error", msg: String((err && err.message) || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
