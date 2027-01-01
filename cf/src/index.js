/* 공직로드 세종 — Cloudflare에서 도는 서버. 게임 파일은 public 폴더에서 바로 나가고, 여기는 로그인·대화·위치·기록만 맡는다 */
import { DurableObject } from "cloudflare:workers";
import { scrypt, randomBytes, timingSafeEqual, createHash } from "node:crypto";
import MOD from "./mod.js";
import adminHtml from "./admin.html";
import privacyHtml from "./privacy.html";

const C = { max: 200, view: 450, visible: 40, tick: 4, perIp: 150, chatDays: 30, guestDays: 90, memberDays: 365, reportDays: 180, autoMute: 3, fbDays: 180, imgDays: 30,
  notice: "세종에 온 걸 환영해요. 서로 예의를 지켜 주세요" };
const SERVER = /^\/(ws$|api\/|admin(\/|$)|privacy$)/;
/* 수익 설정: 등급분류번호가 있어야만 광고와 후원이 켜진다 (게임산업진흥법 제21조) */
const money = e => { const r = (e.RATING || "").trim(), a = (e.ADS_CLIENT || "").trim(), s = (e.SUPPORT_URL || "").trim(); return { rating: r, ad: r && /^ca-pub-\d{10,20}$/.test(a) ? a : "", slot: /^\d{6,14}$/.test((e.ADS_SLOT || "").trim()) ? e.ADS_SLOT.trim() : "", support: r && /^https:\/\/[^\s"'<>]+$/.test(s) ? s : "" }; };
/* 앱인토스(토스 앱 안)에서 여는 게임도 의견과 집계를 이 서버로 보낸다 */
const OPEN = /^\/api\/(fb(\/\w+)?|err|view|site)$/;
const cors = (req, env) => { const o = req.headers.get("Origin") || "", m = o.match(/^https:\/\/([\w-]+)\.(?:private-)?(?:apps|web)\.tossmini\.com$/), a = (env.TOSS_APP || "").trim(); return m && a && m[1] === a ? { "Access-Control-Allow-Origin": o, "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Max-Age": "86400", Vary: "Origin" } : null; };
const text = (t, y = "text/plain") => new Response(t, { headers: { "Content-Type": y + "; charset=utf-8", "Cache-Control": "public, max-age=3600" } });

const app = {
  async fetch(req, env) {
    const u = new URL(req.url);
    /* 대표 주소가 있으면 예전 주소로 연 화면은 그쪽으로 보낸다 */
    if (env.MAIN && req.method === "GET" && u.hostname.endsWith(".workers.dev") && (/^\/(admin\/?|privacy)?$/.test(u.pathname) || u.pathname.endsWith(".html"))) return Response.redirect(env.MAIN + u.pathname + u.search, 301);
    if (OPEN.test(u.pathname)) { const c = cors(req, env); if (c && !req.headers.has("X-In")) { if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: c }); const q = new Request(req); q.headers.set("X-In", "1"); const a = await app.fetch(q, env), h = new Headers(a.headers); for (const k in c) h.set(k, c[k]); return new Response(a.body, { status: a.status, headers: h }); } }
    if (u.pathname === "/api/site") return json(money(env), 200, { "Cache-Control": "public, max-age=300" });
    if (u.pathname === "/ads.txt") { const a = money(env).ad; return a ? text(`google.com, ${a.slice(3)}, DIRECT, f08c47fec0942fa0\n`) : new Response("", { status: 404 }); }
    if (u.pathname === "/robots.txt") return text(`User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: ${u.origin}/sitemap.xml\n`);
    if (u.pathname === "/sitemap.xml") return text(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${["/", "/about.html", "/guide.html", "/feedback.html", "/terms.html", "/privacy"].map(p => `<url><loc>${u.origin}${p}</loc></url>`).join("")}</urlset>`, "application/xml");
    if (u.pathname === "/" || u.pathname === "/index.html") { const r = await env.ASSETS.fetch(new Request(u.origin + "/index.html", req)); return r.status === 200 ? new HTMLRewriter().on("head", { element(e) { for (const [n, k] of [["naver-site-verification", "NAVER"], ["google-site-verification", "GOOGLE"]]) { for (const v of (env[k] || "").split(/[\s,]+/)) if (/^[\w-]{10,100}$/.test(v)) e.append(`<meta name="${n}" content="${v}">`, { html: true }); } } }).on("meta[data-o]", { element(e) { e.setAttribute("content", u.origin + e.getAttribute("content")); } }).transform(r) : r; }
    if (!SERVER.test(u.pathname)) return env.ASSETS.fetch(req);
    if (["POST", "PUT"].includes(req.method)) {
      if (!(req.headers.get("Content-Type") || "").startsWith("application/json")) return err("JSON으로 보내 주세요", 415);
      if (+(req.headers.get("Content-Length") || 0) > 1200000) return err("너무 길어요", 413);
    }
    return env.WORLD.get(env.WORLD.idFromName("sejong"), { locationHint: "apac" }).fetch(req);
  }
};
export default app;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS players(id INTEGER PRIMARY KEY AUTOINCREMENT, nick TEXT NOT NULL UNIQUE COLLATE NOCASE, pw TEXT, guest INTEGER NOT NULL, created REAL NOT NULL, last REAL NOT NULL, banned INTEGER NOT NULL DEFAULT 0, save TEXT, code TEXT, agreed REAL);
CREATE TABLE IF NOT EXISTS tokens(hash TEXT PRIMARY KEY, player INTEGER NOT NULL, created REAL NOT NULL);
CREATE TABLE IF NOT EXISTS docs(path TEXT PRIMARY KEY, col TEXT NOT NULL, player INTEGER NOT NULL, data TEXT NOT NULL, at REAL NOT NULL);
CREATE TABLE IF NOT EXISTS records(kind TEXT, player INTEGER, value REAL, at REAL, PRIMARY KEY(kind, player));
CREATE TABLE IF NOT EXISTS chat(id INTEGER PRIMARY KEY, player INTEGER, nick TEXT, msg TEXT, at REAL);
CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY, player INTEGER, byn TEXT, target INTEGER, tn TEXT, why TEXT, msg TEXT, ctx TEXT, at REAL, done INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS visits(day TEXT, player INTEGER, sec INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day, player));
CREATE TABLE IF NOT EXISTS counts(day TEXT, k TEXT, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day, k));
CREATE TABLE IF NOT EXISTS muted(id INTEGER PRIMARY KEY, til REAL NOT NULL);
CREATE TABLE IF NOT EXISTS strikes(id INTEGER PRIMARY KEY, player INTEGER, cat TEXT, pt INTEGER, msg TEXT, at REAL);
CREATE TABLE IF NOT EXISTS admins(hash TEXT PRIMARY KEY, at REAL NOT NULL);
CREATE TABLE IF NOT EXISTS conf(k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fb(id INTEGER PRIMARY KEY AUTOINCREMENT, cid TEXT NOT NULL, player INTEGER, nick TEXT, kind TEXT NOT NULL, txt TEXT NOT NULL, ctx TEXT NOT NULL, img TEXT, at REAL NOT NULL, st INTEGER NOT NULL DEFAULT 0, reply TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', pub INTEGER NOT NULL DEFAULT 0, up INTEGER NOT NULL DEFAULT 0, ed REAL NOT NULL);
CREATE TABLE IF NOT EXISTS fbv(fb INTEGER, cid TEXT, PRIMARY KEY(fb, cid));
CREATE TABLE IF NOT EXISTS errs(hash TEXT PRIMARY KEY, msg TEXT, src TEXT, ver TEXT, ua TEXT, n INTEGER NOT NULL, first REAL NOT NULL, last REAL NOT NULL, done INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS fb_cid ON fb(cid);
CREATE INDEX IF NOT EXISTS docs_col ON docs(col, at);
CREATE INDEX IF NOT EXISTS strikes_p ON strikes(player, at);
CREATE INDEX IF NOT EXISTS chat_player ON chat(player, id);`;

const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...h } });
const err = (m, s = 400) => json({ error: m }, s);
const page = t => new Response(t, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "SAMEORIGIN", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin" } });
const now = () => Date.now() / 1000;
const today = (t = now()) => new Date(t * 1000 + 324e5).toISOString().slice(0, 10);      // 한국 날짜
const sha = t => createHash("sha256").update(t).digest("hex");
const token = () => randomBytes(32).toString("base64url");
const same = (a, b) => { const x = Buffer.from(sha(a)), y = Buffer.from(sha(b)); return timingSafeEqual(x, y); };
const kdf = (pw, salt) => new Promise((ok, no) => scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => e ? no(e) : ok(k)));
const hashPw = async pw => { const s = randomBytes(16); return s.toString("hex") + "$" + (await kdf(pw, s)).toString("hex"); };
const checkPw = async (pw, st) => { const [s, h] = st.split("$"); return timingSafeEqual(await kdf(pw, Buffer.from(s, "hex")), Buffer.from(h, "hex")); };
const ABC = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const newCode = () => { let c = ""; while (c.length < 12) { const b = randomBytes(1)[0]; if (b < 248) c += ABC[b % 31]; } return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8)}`; };
const codeHash = c => sha(String(c || "").toUpperCase().replace(/[^0-9A-Z]/g, ""));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const NICK = /^[0-9A-Za-z가-힣_]{2,10}$/;
const F = ["f_mi", "f_talk", "f_elder", "f_doc", "f_rain", "f_fest", "f_vip", "f_snow"];
const KINDS = { bike: [120, 7200, 0], run: [60, 7200, 0], brt: [0, 100, 1], ...Object.fromEntries(F.map(k => [k, [0, 100, 1]])) };
const ACTS = ["bike", "brt", ...F, "hangul", "photo", "run", "stamp"].sort();
const ACTN = { bike: "어울링", run: "호수 산책", brt: "BRT 운전", stamp: "도장", hangul: "한글 찾기", photo: "사진", f_mi: "민원 현장 조사", f_talk: "주민 의견 듣기", f_elder: "길 잃은 어르신", f_doc: "급한 서류 전달", f_rain: "집중호우 비상근무", f_fest: "축제장 안전점검", f_vip: "외빈 모시기", f_snow: "새벽 제설 작전" };
const FK = { bug: "고장", idea: "바라는 점", real: "실제와 달라요", good: "좋았어요" };
/* 어디서 들어왔는지: 주소의 ?from= 이나 이전 사이트로 가른다. 목록에 없는 값은 '그 밖'으로만 센다 */
const FROM = ["toss", "naver", "blog", "cafe", "dc", "fmk", "ruli", "arca", "youtube", "insta", "kakao", "every", "x", "threads", "google", "daum", "ms", "stove", "school", "news", "photo", "card", "link", "direct", "etc"];
const WHY = ["욕설·혐오", "괴롭힘·성희롱", "개인정보 노출", "도배·광고", "그 밖의 문제"];
const VEH = ["walk", "bike", "car", "drt", "bus"];
const LOOK = "ht wt hair hc skin cloth pants shirt glass pat lip card bag fb eye brow nose mouth fw jw cl ck es ex ey et nw nl nh mw mt my".split(" ");
const cleanLook = v => { const o = {}; if (v && typeof v === "object") for (const k of LOOK) if (Object.hasOwn(v, k)) { const x = v[k]; if (typeof x === "boolean" || typeof x === "number" && Math.abs(x) < 1000 || typeof x === "string" && /^(#[0-9a-fA-F]{6}|[a-z0-9]{0,12})$/.test(x)) o[k] = x; } return o; };
const num = (v, a, b) => { if (typeof v !== "number" || !Number.isFinite(v)) throw Error("숫자가 아님"); return Math.min(b, Math.max(a, v)); };

class Limiter {                                        // 정해진 시간 안에 몇 번까지만 허용
  constructor(n, sec) { this.n = n; this.ms = sec * 1000; this.q = new Map(); }
  ok(k) {
    const t = Date.now(); if (this.q.size > 3000) for (const [a, b] of this.q) if (t - b[b.length - 1] > this.ms) this.q.delete(a);
    const q = (this.q.get(k) || []).filter(x => t - x < this.ms); if (q.length >= this.n) return false; q.push(t); this.q.set(k, q); return true;
  }
}

export class World extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; this.pl = new Map(); this.turn = 0; this.timer = null; this.cache = new Map(); this.started = now();
    const L = (n, s) => new Limiter(n, s);
    this.l = { login: L(150, 60), chat: L(5, 8), msg: L(140, 10), api: L(120, 60), admin: L(8, 300), guest: L(300, 3600), reset: L(10, 600), resetn: L(8, 3600), report: L(5, 600), view: L(60, 60), fb: L(6, 600), fbr: L(60, 60), err: L(12, 600) };
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(SCHEMA); const r = this.one("SELECT v FROM conf WHERE k='notice'"); this.notice = r ? r.v : C.notice;
      const c9 = this.one("SELECT v FROM conf WHERE k='chat'"); this.chatm = c9 ? c9.v : "quick";   // 대화 방식: quick=정해진 말만, free=직접 쓰기, off=없음
     
      if (!await ctx.storage.getAlarm()) await ctx.storage.setAlarm(Date.now() + 864e5);
    });
  }
  all(q, ...a) { return this.sql.exec(q, ...a).toArray(); }
  one(q, ...a) { return this.all(q, ...a)[0]; }
  run(q, ...a) { this.sql.exec(q, ...a).toArray(); }
  memo(k, sec, f) { const c = this.cache.get(k), t = now(); if (c && t - c[0] < sec) return c[1]; const v = f(); this.cache.set(k, [t, v]); return v; }   // 하루에 읽을 수 있는 양을 아낀다
  count(k, n = 1) { this.run("INSERT INTO counts VALUES(?,?,?) ON CONFLICT(day,k) DO UPDATE SET n=n+excluded.n", today(), k, n); }
  forget(id) {
    this.ctx.storage.transactionSync(() => {
      for (const t of ["tokens", "docs", "records", "chat", "visits", "strikes", "fb"]) this.run(`DELETE FROM ${t} WHERE player=?`, id);
      this.run("UPDATE reports SET byn='탈퇴한 사람', player=NULL WHERE player=?", id); this.run("UPDATE reports SET tn='탈퇴한 사람', target=NULL, ctx='[]' WHERE target=?", id);
      this.run("DELETE FROM muted WHERE id=?", id); this.run("DELETE FROM players WHERE id=?", id);
    }); this.cache.clear();
  }
  async alarm() {                                      // 하루 한 번: 보관 기간이 지난 자료 지우기
    await this.ctx.storage.setAlarm(Date.now() + 864e5); const t = now(), D = 86400;
    this.run("DELETE FROM chat WHERE at<?", t - C.chatDays * D); this.run("DELETE FROM tokens WHERE created<?", t - 180 * D); this.run("DELETE FROM reports WHERE at<?", t - C.reportDays * D);
    this.run("DELETE FROM fb WHERE at<? AND pub=0", t - C.fbDays * D); this.run("UPDATE fb SET img=NULL, ctx='{}' WHERE at<?", t - C.imgDays * D); this.run("DELETE FROM fbv WHERE fb NOT IN (SELECT id FROM fb)"); this.run("DELETE FROM errs WHERE last<?", t - C.imgDays * D);
    this.run("DELETE FROM muted WHERE til<?", t); this.run("DELETE FROM strikes WHERE at<?", t - C.chatDays * D); this.run("DELETE FROM admins WHERE at<?", t - 43200);
    for (const [g, d] of [[1, C.guestDays], [0, C.memberDays]]) for (const r of this.all("SELECT id FROM players WHERE guest=? AND banned=0 AND last<?", g, t - d * D)) if (!this.pl.has(r.id)) this.forget(r.id);
  }

  /* ── 들어온 요청 나누기 ── */
  async fetch(req) {
    try { return await this.route(req, new URL(req.url)); }
    catch (e) { if (e instanceof SyntaxError) return err("잘못된 요청이에요"); console.error(e); return err("서버에서 문제가 생겼어요. 잠시 뒤에 다시 해 주세요", 500); }
  }
  async route(req, u) {
    const p = u.pathname, m = req.method, ip = req.headers.get("CF-Connecting-IP") || "?", k = m + " " + p;
    if (k === "GET /ws") return this.ws(req, u, ip);
    if (k === "GET /api/ranks") return json(this.memo("ranks", 15, () => this.all("SELECT player, data FROM docs WHERE col='ranks' ORDER BY at DESC LIMIT 500").map(r => ({ id: String(r.player), data: JSON.parse(r.data) }))));
    if (k === "GET /api/boards") return json(this.memo("boards", 15, () => Object.fromEntries(Object.entries(KINDS).map(([a, v]) => [a, this.all(`SELECT p.nick n, r.value v FROM records r JOIN players p ON p.id=r.player WHERE r.kind=? AND p.banned=0 ORDER BY r.value ${v[2] ? "DESC" : "ASC"} LIMIT 20`, a)]))));
    if (k === "GET /privacy") return this.privacy();
    if (k === "GET /admin") return page(adminHtml);
    if (k === "GET /admin/state") return this.adminOk(req) ? json(this.adminState()) : err("로그인이 필요해요", 401);
    if (k === "GET /admin/img") { if (!this.adminOk(req)) return err("로그인이 필요해요", 401); const r = this.one("SELECT img FROM fb WHERE id=?", +u.searchParams.get("id") || -1); return r && r.img ? new Response(Buffer.from(r.img.split(",")[1], "base64"), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=600", "X-Content-Type-Options": "nosniff" } }) : err("그림이 없어요", 404); }
    if (k === "GET /admin/stats.csv") return this.adminOk(req) ? this.csv() : err("로그인이 필요해요", 401);
    let b = {};
    if (m === "POST" || m === "PUT") { const t = await req.text(); if (t.length > 1200000) return err("너무 길어요", 413); b = JSON.parse(t); if (!b || typeof b !== "object" || Array.isArray(b)) return err("잘못된 요청이에요"); }
    if (k === "POST /api/view") {
      if (!this.l.view.ok(ip)) return json({ ok: 1 });
      const f = FROM.includes(b.from) ? b.from : "etc";
      if (["start", "m5", "share", "like", "bad"].includes(b.e)) { this.count(b.e); if (b.e === "start") this.count("st:" + f); } else { this.count("view"); this.count("fr:" + f); }
      return json({ ok: 1 });
    }
    if (k === "GET /api/fb/list" || p.startsWith("/api/fb") || k === "POST /api/err") return this.fb(k, b, ip, req);
    if (k === "POST /api/login") return this.login(b, ip);
    if (k === "POST /api/reset") return this.reset(b, ip);
    if (k === "POST /admin/login") return this.adminLogin(b, ip);
    if (k === "POST /admin/do") return this.adminOk(req) ? this.adminDo(b) : err("로그인이 필요해요", 401);
    const me = this.byToken((req.headers.get("Authorization") || "").replace(/^Bearer /, ""));
    if (k === "GET /api/me") return json({ id: me ? String(me.id) : null });
    if (!p.startsWith("/api/")) return err("없는 곳이에요", 404);
    if (!me) return err("로그인이 필요해요", 401);
    if (!this.l.api.ok(me.id)) return err("잠시 뒤에 다시 해 주세요", 429);
    if (k === "POST /api/save") {
      if (!Object.entries(b).every(([a, v]) => /^(gjr|gongjik)/.test(a) && typeof v === "string")) return err("저장할 수 없는 내용이에요");
      this.run("UPDATE players SET save=?, last=? WHERE id=?", JSON.stringify(b), now(), me.id); return json({ ok: 1 });
    }
    if (k === "POST /api/account") return this.account(me, b);
    const col = (p.match(/^\/api\/doc\/(ranks|feedback)$/) || [])[1]; if (!col) return err("없는 곳이에요", 404);
    if (m === "GET") { const r = this.one("SELECT data FROM docs WHERE path=?", `${col}/${me.id}`); return json({ data: r ? JSON.parse(r.data) : null }); }
    if (m !== "PUT") return err("없는 곳이에요", 404);
    const s = JSON.stringify(b); if (s.length > 40000) return err("너무 길어요");
    if (col === "ranks" && (typeof b.nick !== "string" || this.bad(b.nick))) return err("쓸 수 없는 닉네임이에요");
    this.run("INSERT INTO docs VALUES(?,?,?,?,?) ON CONFLICT(path) DO UPDATE SET data=excluded.data, at=excluded.at", `${col}/${me.id}`, col, me.id, s, now()); this.cache.delete("ranks"); return json({ ok: 1 });
  }

  /* ── 의견과 오류 ── */
  fb(k, b, ip, req) {
    const L = 30, cid = typeof b.cid === "string" && /^[\w-]{20,40}$/.test(b.cid) ? sha(b.cid) : "";
    if (k === "GET /api/fb/list") return json(this.memo("fbl", 15, () => this.all("SELECT id,kind,title,reply,st,up,ed at FROM fb WHERE pub=1 ORDER BY ed DESC LIMIT 100")));
    if (k === "POST /api/err") {
      if (!this.l.err.ok(ip)) return json({ ok: 1 });
      const m = String(b.m || "").slice(0, 300), s = String(b.s || "").replace(/https?:\/\/[^/\s)]+/g, "").slice(0, 700), v = String(b.v || "").slice(0, 20); if (!m) return err("내용이 없어요");
      const h = sha(m.replace(/\d+/g, "0") + (s.split("\n")[1] || s).slice(0, 160)), t = now();
      if (!this.one("SELECT 1 FROM errs WHERE hash=?", h) && this.one("SELECT COUNT(*) c FROM errs").c >= 500) return json({ ok: 1 });
      this.run("INSERT INTO errs VALUES(?,?,?,?,?,1,?,?,0) ON CONFLICT(hash) DO UPDATE SET n=n+1,last=excluded.last,done=CASE WHEN ver<>excluded.ver THEN 0 ELSE done END,ver=excluded.ver", h, m, s, v, String(b.ua || "").slice(0, 120), t, t); return json({ ok: 1 });
    }
    if (!cid) return err("잘못된 요청이에요");
    if (k === "POST /api/fb") {
      const x = String(b.t || "").trim().slice(0, 1000), kind = FK[b.k] ? b.k : "idea"; if (x.length < 5) return err("다섯 글자 이상 적어 주세요");
      if (!this.l.fb.ok(ip) || !this.l.fb.ok(cid)) return err("의견은 10분에 여섯 번까지 보낼 수 있어요", 429);
      if (this.one("SELECT COUNT(*) c FROM fb").c >= 20000) return err("지금은 의견함이 가득 찼어요");
      const img = typeof b.img === "string" && b.img.length < 260000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.img) ? b.img : null, c = {};
      if (b.ctx && typeof b.ctx === "object") for (const [a, v] of Object.entries(b.ctx).slice(0, 16)) if (/^[a-z]{1,8}$/.test(a) && (typeof v === "string" || typeof v === "number")) c[a] = typeof v === "string" ? v.slice(0, 160) : v;
      const me = this.byToken((req.headers.get("Authorization") || "").replace(/^Bearer /, "")), t = now();
      const id = this.one("INSERT INTO fb(cid,player,nick,kind,txt,ctx,img,at,ed) VALUES(?,?,?,?,?,?,?,?,?) RETURNING id", cid, me ? me.id : null, me ? me.nick : null, kind, x, JSON.stringify(c), img, t, t).id;
      this.count("fb"); return json({ id });
    }
    if (!this.l.fbr.ok(ip + cid)) return err("잠시 뒤에 다시 해 주세요", 429);
    if (k === "POST /api/fb/mine") return json({ l: this.all("SELECT id,kind,txt,at,st,reply,ed FROM fb WHERE cid=? ORDER BY id DESC LIMIT ?", cid, L), v: this.all("SELECT fb FROM fbv WHERE cid=?", cid).map(r => r.fb) });
    const id = Number.isInteger(b.id) ? b.id : -1;
    if (k === "POST /api/fb/del") { this.run("DELETE FROM fb WHERE id=? AND cid=?", id, cid); this.cache.delete("fbl"); return json({ ok: 1 }); }
    if (k === "POST /api/fb/vote") {
      if (!this.one("SELECT 1 FROM fb WHERE id=? AND pub=1", id)) return err("없는 의견이에요", 404);
      if (!this.one("SELECT 1 FROM fbv WHERE fb=? AND cid=?", id, cid)) { this.run("INSERT INTO fbv VALUES(?,?)", id, cid); this.run("UPDATE fb SET up=up+1 WHERE id=?", id); this.cache.delete("fbl"); }
      return json({ up: this.one("SELECT up FROM fb WHERE id=?", id).up });
    }
    return err("없는 곳이에요", 404);
  }

  /* ── 로그인 ── */
  byToken(t) { if (typeof t !== "string" || t.length < 21 || t.length > 99) return null; const r = this.one("SELECT p.id,p.nick,p.guest,p.pw,p.banned FROM tokens t JOIN players p ON p.id=t.player WHERE t.hash=?", sha(t)); return r && !r.banned ? r : null; }
  give(id) { const t = token(); this.run("INSERT INTO tokens VALUES(?,?,?)", sha(t), id, now()); return t; }
  bad(t) { return !!MOD.nick(t); }
  async login(b, ip) {
    if (!this.l.login.ok(ip)) return err("잠시 뒤에 다시 해 주세요", 429);
    const nick = String(b.nick || "").trim(), pw = String(b.pw || "");
    if (!NICK.test(nick)) return err("닉네임은 한글, 영문, 숫자로 2~10자예요");
    if (this.bad(nick)) return err("쓸 수 없는 닉네임이에요");
    if (pw && (pw.length < 8 || pw.length > 64)) return err("비밀번호는 8자 이상이에요");
    const r = this.one("SELECT * FROM players WHERE nick=?", nick);
    if (r) {
      if (pw && !this.l.resetn.ok("pw" + nick.toLowerCase() + ip)) return err("너무 여러 번 했어요. 한 시간 뒤에 다시 해 주세요", 429);
      if (!pw || !r.pw || !await checkPw(pw, r.pw)) return err("이미 있는 닉네임이에요. 내 것이라면 비밀번호를 확인해 주세요", 403);
      if (r.banned) return err("이용이 제한된 계정이에요", 403);
      return json({ token: this.give(r.id), save: JSON.parse(r.save || "{}") });
    }
    if (b.agree !== true) return err("처음 오셨네요. 위 두 가지에 표시해 주세요", 428);
    if (!this.l.guest.ok(ip)) return err("새 닉네임을 너무 많이 만들었어요. 나중에 다시 해 주세요", 429);
    const h = pw ? await hashPw(pw) : null, code = pw ? newCode() : null, t = now();
    if (this.one("SELECT 1 FROM players WHERE nick=?", nick)) return err("방금 다른 사람이 쓴 닉네임이에요", 409);
    const id = this.one("INSERT INTO players(nick,pw,guest,created,last,code,agreed) VALUES(?,?,?,?,?,?,?) RETURNING id", nick, h, pw ? 0 : 1, t, t, code ? codeHash(code) : null, t).id;
    this.count("new"); return json({ token: this.give(id), save: {}, code });
  }
  async reset(b, ip) {
    const nick = String(b.nick || "").trim(), pw = String(b.pw || "");
    if (!this.l.reset.ok(ip) || !this.l.resetn.ok(nick.toLowerCase())) return err("너무 여러 번 틀렸어요. 한 시간 뒤에 다시 해 주세요", 429);
    if (pw.length < 8 || pw.length > 64) return err("새 비밀번호는 8자 이상이에요");
    const r = this.one("SELECT * FROM players WHERE nick=?", nick);
    if (!r || !r.code || r.banned || !same(codeHash(b.code), r.code)) return err("닉네임이나 복구 코드가 맞지 않아요", 403);
    const h = await hashPw(pw), code = newCode();
    this.run("UPDATE players SET pw=?, guest=0, code=? WHERE id=?", h, codeHash(code), r.id); this.run("DELETE FROM tokens WHERE player=?", r.id);
    return json({ token: this.give(r.id), save: JSON.parse(r.save || "{}"), code });
  }
  async account(me, b) {
    if (!this.l.reset.ok("acc" + me.id)) return err("잠시 뒤에 다시 해 주세요", 429);
    if (me.pw && !await checkPw(String(b.pw || "").slice(0, 64), me.pw)) return err("비밀번호가 달라요", 403);
    if (b.a === "code" && me.pw) { const code = newCode(); this.run("UPDATE players SET code=? WHERE id=?", codeHash(code), me.id); return json({ code }); }
    if (b.a === "leave") { const q = this.pl.get(me.id); if (q) { q.beat = null; this.kick(q, "탈퇴했어요. 저장된 자료를 모두 지웠어요"); } this.forget(me.id); return json({ ok: 1 }); }
    return err("모르는 요청이에요");
  }

  /* ── 같이 하기 ── */
  ws(req, u, ip) {
    if (req.headers.get("Upgrade") !== "websocket") return err("잘못된 요청이에요", 426);
    const o = req.headers.get("Origin"); if (o && o.split("://").pop() !== u.host) return err("다른 사이트에서는 들어올 수 없어요", 403);
    const [cl, ws] = Object.values(new WebSocketPair()); ws.accept(); let p = null;
    const late = setTimeout(() => { if (!p) this.shut(ws); }, 10000);
    ws.addEventListener("message", e => {
      if (typeof e.data !== "string" || e.data.length > 8192) return this.shut(ws);
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (!p) { clearTimeout(late); p = this.hi(ws, m, ip); return; }
      if (!this.l.msg.ok(p.id)) return this.kick(p, "요청이 너무 많아서 연결을 끊었어요");
      try { this.handle(p, m); } catch { /* 모양이 틀린 소식은 버린다 */ }
    });
    const end = () => { clearTimeout(late); if (p) { this.gone(p); p = null; } }; ws.addEventListener("close", () => { end(); this.shut(ws); }); ws.addEventListener("error", end);
    return new Response(null, { status: 101, webSocket: cl });
  }
  put(ws, o) { try { ws.send(typeof o === "string" ? o : JSON.stringify(o)); } catch { /* 이미 끊긴 사람 */ } }
  shut(ws) { try { ws.close(1000); } catch { /* 이미 닫힘 */ } }
  kick(p, m) { this.put(p.ws, { t: "kick", m }); this.gone(p); setTimeout(() => this.shut(p.ws), 300); }
  hi(ws, m, ip) {
    const row = m && m.t === "hi" ? this.byToken(m.tok) : null, no = (t, x) => { this.put(ws, { t, m: x }); setTimeout(() => this.shut(ws), 300); return null; };
    if (!row) return no("bad", "다시 들어와 주세요");
    if (this.pl.size >= C.max && !this.pl.has(row.id)) return no("kick", "지금은 사람이 가득 찼어요. 조금 뒤에 다시 와 주세요");
    if ([...this.pl.values()].filter(q => q.ip === ip).length >= C.perIp) return no("kick", "같은 곳에서 너무 많이 접속했어요");
    const old = this.pl.get(row.id); if (old) this.kick(old, "다른 화면에서 들어와서 여기 연결은 끝났어요");
    const p = { id: row.id, nick: row.nick, guest: !!row.guest, ws, ip, look: cleanLook(m.look), g: m.g === "m" ? "m" : "f", x: 0, z: 0, y: 0, h: 0, v: 0, tr: "walk", on: false, seen: new Set(), since: now(), beat: now() };
    this.pl.set(p.id, p); this.run("UPDATE players SET last=? WHERE id=?", now(), p.id); this.beat(p);
    this.run("INSERT INTO counts VALUES(?,'peak',?) ON CONFLICT(day,k) DO UPDATE SET n=MAX(n,excluded.n)", today(), this.pl.size);
    this.put(ws, { t: "ok", me: { id: p.id, n: p.nick, guest: p.guest }, n: this.pl.size, notice: this.notice, chat: this.chatm });
    if (!old && this.pl.size <= 30) this.sys(`${p.nick}님이 들어왔어요`);
    if (!this.timer) this.timer = setInterval(() => { try { this.snapshot(); } catch (e) { console.error(e); } }, 1000 / C.tick);
    return p;
  }
  gone(p) {
    if (this.pl.get(p.id) !== p) return; this.pl.delete(p.id); this.beat(p); this.run("UPDATE players SET last=? WHERE id=?", now(), p.id);
    if (this.pl.size < 30) this.sys(`${p.nick}님이 나갔어요`);
    if (!this.pl.size) { clearInterval(this.timer); this.timer = null; }      // 아무도 없으면 쉬게 해서 무료 한도를 아낀다
  }
  beat(p) { if (p.beat === null) return; const t = now(); this.run("INSERT INTO visits VALUES(?,?,?) ON CONFLICT(day,player) DO UPDATE SET sec=sec+excluded.sec", today(), p.id, Math.round(t - p.beat)); p.beat = t; }
  everyone(o) { const s = JSON.stringify(o); for (const p of this.pl.values()) this.put(p.ws, s); }
  sys(m) { this.everyone({ t: "sys", m }); }
  muted(id) { const r = this.one("SELECT til FROM muted WHERE id=?", id); return r ? Math.max(0, r.til - now()) : 0; }
  mute(id, sec = 3600) { this.run("INSERT OR REPLACE INTO muted VALUES(?,?)", id, now() + Math.max(sec, this.muted(id))); }
  snapshot() {                                         // 가까이 있는 사람끼리만 위치를 보낸다
    this.turn++; const S = 256, n = Math.floor(C.view / S) + 1, grid = new Map(), txt = new Map(), t = now();
    for (const p of this.pl.values()) { if (p.beat && t - p.beat > 300) this.beat(p); if (p.on) { const k = Math.floor(p.x / S) + "," + Math.floor(p.z / S); (grid.get(k) || grid.set(k, []).get(k)).push(p); } }
    for (const p of this.pl.values()) {
      if (!p.on && !p.seen.size && this.turn % 4) continue;
      let near = []; const cx = Math.floor(p.x / S), cz = Math.floor(p.z / S);
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const q of grid.get((cx + i) + "," + (cz + j)) || []) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (q !== p && d < C.view) near.push([d, q]); }
      if (near.length > C.visible) near = near.sort((a, b) => a[0] - b[0]).slice(0, C.visible);
      const ids = new Set(near.map(a => a[1].id));
      for (const [, q] of near) if (!p.seen.has(q.id)) this.put(p.ws, { t: "in", id: q.id, n: q.nick, look: q.look, g: q.g, x: q.x, z: q.z, y: q.y, h: q.h, tr: q.tr });
      for (const i of p.seen) if (!ids.has(i)) this.put(p.ws, { t: "out", id: i });
      p.seen = ids;
      this.put(p.ws, `{"t":"s","n":${this.pl.size},"p":[${near.map(([, q]) => { let s = txt.get(q.id); if (!s) txt.set(q.id, s = `[${q.id},${q.x.toFixed(2)},${q.z.toFixed(2)},${q.y.toFixed(2)},${q.h.toFixed(2)},${q.v.toFixed(1)},"${q.tr}"]`); return s; }).join(",")}]}`);
    }
  }
  handle(p, m) {
    if (m.t === "p") {
      const x = num(m.x, -9000, 9000), z = num(m.z, -9000, 9000), y = num(m.y, -20, 60), T = 2 * Math.PI, h = (num(m.h, -1e6, 1e6) % T + T) % T, v = num(m.v, 0, 40);
      Object.assign(p, { x, z, y, h, v, tr: VEH.includes(m.tr) ? m.tr : "walk", on: !!m.on });
    } else if (m.t === "chat") {
      let s = String(m.m).replace(/[\x00-\x1f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, 120); if (!s) return;
      if (!this.l.chat.ok(p.id)) return this.put(p.ws, { t: "sys", m: "조금 천천히 말해 주세요" });
      if (this.chatm !== "free" && (this.chatm !== "quick" || !MOD.D.quick.includes(s))) return this.put(p.ws, { t: "sys", m: this.chatm === "quick" ? "지금은 정해진 말만 할 수 있어요" : "지금은 대화를 쉬고 있어요" });
      this.say(p, MOD.tidy(s));
    } else if (m.t === "look") { p.look = cleanLook(m.look); p.g = m.g === "m" ? "m" : "f"; }
    else if (m.t === "who") this.put(p.ws, { t: "who", n: this.pl.size, l: [...this.pl.values()].slice(0, 100).map(q => [q.id, q.nick]) });
    else if (m.t === "report") this.report(p, Math.trunc(num(m.id, 0, 1e12)), WHY.includes(m.why) ? m.why : "그 밖의 문제", String(m.m || "").trim().slice(0, 300));
    else if (m.t === "rec" && ACTS.includes(m.k)) {
      this.count("act:" + m.k); const K = KINDS[m.k]; if (!K) return; const v = num(m.v, -1e9, 1e9); if (v < K[0] || v > K[1]) return;
      const r = this.one("SELECT value FROM records WHERE kind=? AND player=?", m.k, p.id);
      if (!r || (K[2] ? v > r.value : v < r.value)) { this.run("INSERT OR REPLACE INTO records VALUES(?,?,?,?)", m.k, p.id, v, now()); this.cache.delete("boards"); }
    }
  }
  say(p, s) {                                          // 대화 규정에 어긋난 말은 아무에게도 보내지 않고, 쌓이면 대화를 막는다
    const t = now(), tell = m => this.put(p.ws, { t: "sys", m }), left = this.muted(p.id); if (left) return tell(`지금은 대화를 쓸 수 없어요. ${MOD.long(left)} 뒤에 풀려요`);
    const k = MOD.check(s);
    if (!k) {
      const q = MOD.same(s) || s; p.said = [...(p.said || []).filter(v => t - v[0] < 60), [t, q]]; if (q.length > 1 && p.said.filter(v => v[1] === q).length > 2) return tell(MOD.D.say["도배"]);
      this.run("INSERT INTO chat(player,nick,msg,at) VALUES(?,?,?,?)", p.id, p.nick, s, t); this.everyone({ t: "chat", id: p.id, n: p.nick, m: s }); if (MOD.care(s)) tell(MOD.D.caremsg); return;
    }
    const log = this.all("SELECT at,pt FROM strikes WHERE player=? AND at>?", p.id, t - 86400).map(r => [r.at, r.pt]), r = MOD.add(log, k, t);
    this.run("INSERT INTO strikes(player,cat,pt,msg,at) VALUES(?,?,?,?,?)", p.id, k, MOD.D.pt[k], k === "개인정보" ? "" : s, t);
    if (r.sec) { this.mute(p.id, r.sec); if (r.sec >= 86400) { const ctx = this.all("SELECT cat,msg,at FROM strikes WHERE player=? ORDER BY id DESC LIMIT 12", p.id).reverse().map(c => [`[${c.cat}] ${c.msg}`, c.at]); this.run("INSERT INTO reports(player,byn,target,tn,why,msg,ctx,at) VALUES(NULL,'자동 신고',?,?,?,?,?,?)", p.id, p.nick, WHY[0], "하루에 여러 번 규정을 어겨 하루 동안 막았어요", JSON.stringify(ctx), t); } }
    tell(MOD.warn(k, r));
  }
  report(p, target, why, msg) {
    const r = this.one("SELECT id,nick FROM players WHERE id=?", target), t = now(); if (!r || target === p.id) return;
    if (!this.l.report.ok(p.id)) return this.put(p.ws, { t: "sys", m: "신고는 10분에 다섯 번까지 할 수 있어요" });
    if (!this.one("SELECT 1 FROM reports WHERE player=? AND target=? AND at>?", p.id, target, t - 600)) {
      const ctx = this.all("SELECT msg,at FROM chat WHERE player=? ORDER BY id DESC LIMIT 12", target).reverse().map(c => [c.msg, c.at]);
      this.run("INSERT INTO reports(player,byn,target,tn,why,msg,ctx,at) VALUES(?,?,?,?,?,?,?,?)", p.id, p.nick, target, r.nick, why, msg, JSON.stringify(ctx), t);
      if (this.one("SELECT COUNT(DISTINCT player) c FROM reports WHERE target=? AND at>?", target, t - 86400).c >= C.autoMute) this.mute(target);
    }
    this.put(p.ws, { t: "sys", m: `${r.nick}님을 신고했어요. 운영자가 확인할게요` });
  }

  /* ── 관리 화면 ── */
  adminOk(req) { const m = (req.headers.get("Cookie") || "").match(/(?:^|; )adm=([\w-]+)/); const r = m && this.one("SELECT at FROM admins WHERE hash=?", sha(m[1])); return !!r && now() - r.at < 43200; }
  adminLogin(b, ip) {
    if (!this.l.admin.ok(ip)) return err("너무 많이 틀렸어요. 5분 뒤에 다시 해 주세요", 429);
    if (!this.env.ADMIN_PASSWORD) return err("관리 비밀번호가 아직 없어요. '올리기.bat'을 다시 실행해 주세요", 403);
    if (!same(String(b.pw || ""), this.env.ADMIN_PASSWORD)) return err("비밀번호가 달라요", 403);
    const t = token(); this.run("INSERT INTO admins VALUES(?,?)", sha(t), now()); return json({ ok: 1 }, 200, { "Set-Cookie": `adm=${t}; Path=/admin; HttpOnly; Secure; SameSite=Strict; Max-Age=43200` });
  }
  adminState() {
    const d = now() - 86400, sum = this.memo("sum", 60, () => {
      return { total: this.one("SELECT COUNT(*) c FROM players").c, day: this.one("SELECT COUNT(*) c FROM players WHERE last>?", d).c, new: this.one("SELECT COUNT(*) c FROM players WHERE created>?", d).c, stats: this.stats(14), from: this.all("SELECT k,SUM(n) n FROM counts WHERE day>=? AND (k LIKE 'fr:%' OR k LIKE 'st:%') GROUP BY k", today(now() - 13 * 86400)), like: Object.fromEntries(this.all("SELECT k,SUM(n) n FROM counts WHERE k IN ('like','bad','share','start','m5','view') GROUP BY k").map(r => [r.k, r.n])) };
    });
    return { fb: this.all("SELECT id,nick,kind,txt,ctx,(img IS NOT NULL) img,at,st,reply,title,pub,up FROM fb ORDER BY (st IN (0,1)) DESC, id DESC LIMIT 80").map(r => ({ ...r, ctx: JSON.parse(r.ctx) })), errs: this.all("SELECT * FROM errs WHERE done=0 ORDER BY n DESC LIMIT 30"), name: this.env.NAME, up: now() - this.started, max: C.max, mode: this.chatm, notice: this.notice, ...sum,
      online: [...this.pl.values()].map(p => ({ id: p.id, n: p.nick, guest: p.guest, tr: p.tr, x: Math.round(p.x), z: Math.round(p.z), since: p.since })),
      chat: this.all("SELECT player,nick,msg,at FROM chat ORDER BY id DESC LIMIT 60"), reports: this.all("SELECT id,byn,target,tn,why,msg,ctx,at,done FROM reports ORDER BY done, at DESC LIMIT 60").map(r => ({ ...r, ctx: JSON.parse(r.ctx) })),
      strikes: this.all("SELECT k.player,p.nick,k.cat,k.msg,k.at FROM strikes k JOIN players p ON p.id=k.player ORDER BY k.id DESC LIMIT 60"),
      muted: this.all("SELECT id FROM muted WHERE til>?", now()).map(r => r.id), privacy: !!(this.env.OPERATOR && this.env.CONTACT), banned: this.all("SELECT id,nick FROM players WHERE banned=1 ORDER BY nick") };
  }
  adminDo(b) {
    const a = b.a, i = Number.isInteger(b.id) ? b.id : -1;
    if (a === "say") this.sys("[공지] " + String(b.m || "").slice(0, 200));
    else if (a === "chat" && ["quick", "free", "off"].includes(b.m)) { this.chatm = b.m; this.run("INSERT OR REPLACE INTO conf VALUES('chat',?)", b.m); this.everyone({ t: "mode", c: b.m }); }
    else if (a === "notice") { this.notice = String(b.m || "").slice(0, 200); this.run("INSERT OR REPLACE INTO conf VALUES('notice',?)", this.notice); }
    else if (a === "fb") {
      const o = b.o && typeof b.o === "object" ? b.o : {}, r = this.one("SELECT * FROM fb WHERE id=?", i); if (!r) return err("없는 의견이에요", 404);
      const st = [0, 1, 2, 3].includes(o.st) ? o.st : r.st, reply = typeof o.reply === "string" ? o.reply.trim().slice(0, 500) : r.reply, title = typeof o.title === "string" ? o.title.trim().slice(0, 80) : r.title, pub = o.pub === undefined ? r.pub : o.pub ? 1 : 0;
      if (pub && !title) return err("모두에게 보일 제목을 적어 주세요");
      this.run("UPDATE fb SET st=?,reply=?,title=?,pub=?,ed=? WHERE id=?", st, reply, title, pub, now(), i); this.cache.delete("fbl");
    } else if (a === "fbnew") { const t = now(), m = String(b.m || "").trim().slice(0, 80); if (!m) return err("내용을 적어 주세요"); this.run("INSERT INTO fb(cid,kind,txt,ctx,at,ed,st,title,pub) VALUES('운영자','idea',?,'{}',?,?,2,?,1)", m, t, t, m); this.cache.delete("fbl"); }
    else if (a === "fbdel") { this.run("DELETE FROM fb WHERE id=?", i); this.cache.delete("fbl"); }
    else if (a === "errdone") this.run("UPDATE errs SET done=1 WHERE hash=?", String(b.m || ""));
    else if (a === "kick" || a === "ban") { if (a === "ban") { this.run("UPDATE players SET banned=1 WHERE id=?", i); this.run("DELETE FROM tokens WHERE player=?", i); this.cache.clear(); } const p = this.pl.get(i); if (p) this.kick(p, "관리자가 연결을 끊었어요"); }
    else if (a === "mute") this.mute(i); else if (a === "unmute") { this.run("DELETE FROM muted WHERE id=?", i); this.run("UPDATE strikes SET pt=0 WHERE player=?", i); }
    else if (a === "done") this.run("UPDATE reports SET done=1 WHERE id=?", i); else if (a === "unban") { this.run("UPDATE players SET banned=0 WHERE id=?", i); this.cache.clear(); }
    else if (a === "code") { const r = this.one("SELECT id,nick FROM players WHERE nick=?", String(b.m || "").trim()); if (!r) return err("없는 닉네임이에요", 404); const code = newCode(); this.run("UPDATE players SET code=? WHERE id=?", codeHash(code), r.id); return json({ code, n: r.nick }); }
    else return err("모르는 요청이에요");
    return json({ ok: 1 });
  }
  stats(days) {
    const t = now(), days1 = {}, first = new Map(), by = new Map(), cn = new Map();
    for (const r of this.all("SELECT player, MIN(day) d FROM visits GROUP BY player")) first.set(r.player, r.d);
    const from = today(t - days * 86400);
    for (const r of this.all("SELECT day,player,sec FROM visits WHERE day>=?", from)) (by.get(r.day) || by.set(r.day, new Map()).get(r.day)).set(r.player, r.sec);
    for (const r of this.all("SELECT day,k,n FROM counts WHERE day>=?", from)) (cn.get(r.day) || cn.set(r.day, {}).get(r.day))[r.k] = r.n;
    const out = [];
    for (let k = days - 1; k >= 0; k--) {
      const d = today(t - k * 86400), v = by.get(d) || new Map(), nx = by.get(today(t - (k - 1) * 86400)) || new Map(), c = cn.get(d) || {}, f = [...v.keys()].filter(p => first.get(p) === d), s = [...v.values()].reduce((a, x) => a + x, 0);
      out.push({ day: d, view: c.view || 0, dau: v.size, new: c.new || 0, peak: c.peak || 0, min: v.size ? Math.round(s / 6 / v.size) / 10 : 0, back: f.length && k > 0 ? Math.round(f.filter(p => nx.has(p)).length / f.length * 100) : null, act: Object.fromEntries(ACTS.map(a => [a, c["act:" + a] || 0])) });
    }
    return out;
  }
  csv() {
    const L = [["날짜", "화면 연 횟수", "접속한 사람", "새 가입", "동시 접속 최고", "1인 평균(분)", "다음 날 돌아온 비율(%)", ...ACTS.map(a => ACTN[a] + " 끝낸 횟수")], ...this.stats(180).map(r => [r.day, r.view, r.dau, r.new, r.peak, r.min, r.back ?? "", ...ACTS.map(a => r.act[a])])];
    return new Response("\ufeff" + L.map(r => r.join(",")).join("\r\n") + "\r\n", { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="sejong-${today()}.csv"`, "Cache-Control": "no-store" } });
  }
  privacy() {
    const none = "<b>아직 적지 않았어요. 운영자는 '올리기.bat'을 다시 실행해 이름과 이메일을 적어 주세요</b>", V = { NAME: esc(this.env.NAME), OPERATOR: esc(this.env.OPERATOR || "") || none, CONTACT: esc(this.env.CONTACT || "") || none, CHAT: C.chatDays, GUEST: C.guestDays, MEMBER: C.memberDays, REPORT: C.reportDays, FB: C.fbDays, IMG: C.imgDays, ADS: money(this.env).ad ? '시작 화면과 안내 페이지에 Google 애드센스 광고가 나와요. Google과 광고 회사는 쿠키를 써서 이 사이트나 다른 사이트에 들른 기록에 맞춘 광고를 보여 줄 수 있어요. <a href="https://adssettings.google.com">Google 광고 설정</a>에서 맞춤 광고를 끌 수 있어요. 게임을 하는 화면에는 광고가 없어요.' : '광고나 다른 사이트 방문을 따라다니는 기능은 없어요.' };
    return page(privacyHtml.replace(/\{\{(\w+)\}\}/g, (_, k) => String(V[k] ?? "")));
  }
}
