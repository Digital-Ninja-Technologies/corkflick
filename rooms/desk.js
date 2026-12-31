/* Counters Soccer: the owner's desk. Counts what happens in the game and keeps the adverts, for the page at /admin.
   One Durable Object with a small database. Days are Lagos days.

   From the game, without signing in:
   POST   /hit            { who, e, … }     something happened. `who` is a random code made in the player's browser
   GET    /ads                              adverts running today: [{ id, spot, c }]
   GET    /ad/ID                            an advert's picture

   From the admin page:
   POST   /desk/in        { credential, code }  Google sign-in. The first person with the set-up code becomes the owner
   POST   /desk/out
   GET    /desk/stats?days=30
   GET    /desk/ads                         every advert, with how many matches it was seen in
   POST   /desk/ads       { name, spot, c, from, to, pic }    pic is base64
   PUT    /desk/ads/ID    { on, name, spot, from, to }
   DELETE /desk/ads/ID
   No names, email addresses or internet addresses are stored. */
import { DurableObject } from 'cloudflare:workers';
import { whoIs, hash, hex } from './player.js';

const DAY = 24 * 3600e3, STAY = 14 * DAY, YEAR = 400;
const MODES = ['ai', 'friend', 'cup', 'two', 'pens'], LEVELS = ['easy', 'medium', 'hard'], DEVICES = ['phone', 'tablet', 'computer'];
const SPOTS = ['banner0', 'banner1', ...Array.from({ length: 8 }, (_, i) => 'board' + i)];
const day = t => new Date(t + 3600e3).toISOString().slice(0, 10), one = (v, list) => list.includes(v) ? v : '';
const date = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)) ? v : '';
const word = (v, n) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';
// what the picture really is, from its first bytes
const kind = b => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : String.fromCharCode(...b.slice(0, 4), ...b.slice(8, 12)) === 'RIFFWEBP' ? 'image/webp' : '';

let shelf = { at: 0, list: [] };   // the running adverts, remembered for a moment so that most visits don't wake the database
export async function desk(req, env, url, head) {
  const path = url.pathname, json = (v, status = 200) => Response.json(v, { status, headers: head }), no = status => new Response(null, { status, headers: head }), it = env.DESK.get(env.DESK.idFromName('main'));
  const body = async most => { if (+req.headers.get('content-length') > most) return null; const t = await req.text(); if (t.length > most) return null; try { const v = JSON.parse(t); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
  if (path === '/hit' && req.method === 'POST') { const v = await body(1000); if (!v) return no(400); await it.hit(v, (req.cf && req.cf.country) || '', req.headers.get('cf-connecting-ip') || ''); return no(204); }
  if (path === '/ads' && req.method === 'GET') { if (Date.now() - shelf.at > 30e3) shelf = { at: Date.now(), list: await it.running() }; return json(shelf.list); }
  if (/^\/ad\/[a-z0-9]{12}$/.test(path) && req.method === 'GET') { const a = await it.art(path.slice(4)); return a ? new Response(a.pic, { headers: { ...head, 'content-type': a.type, 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=31536000, immutable' } }) : no(404); }
  if (path === '/desk/in' && req.method === 'POST') {
    const b = await body(6000); let sub; try { sub = await whoIs(b && b.credential, env); } catch (e) { return no(503); } if (!sub) return no(401);
    const secret = hex(crypto.getRandomValues(new Uint8Array(24))), ok = await it.enter(await hash('desk:' + sub), typeof b.code === 'string' ? await hash(b.code) : '', env.DESK_CODE || '', await hash(secret));
    return ok ? json({ key: secret }) : no(403);
  }
  const [, secret] = /^Bearer ([0-9a-f]{48})$/.exec(req.headers.get('authorization') || '') || [], k = secret && await hash(secret); if (!k || !await it.known(k)) return no(401);
  if (path === '/desk/out' && req.method === 'POST') { await it.leave(k); return json({ ok: true }); }
  if (path === '/desk/stats' && req.method === 'GET') return json(await it.stats(Math.min(365, Math.max(1, url.searchParams.get('days') | 0 || 30))));
  if (path === '/desk/ads' && req.method === 'GET') return json(await it.all());
  const id = (/^\/desk\/ads\/([a-z0-9]{12})$/.exec(path) || [])[1]; let r = null;
  if (path === '/desk/ads' && req.method === 'POST') {
    const b = await body(1.4e6); if (!b || typeof b.pic !== 'string') return no(400); let pic; try { pic = Uint8Array.from(atob(b.pic), c => c.charCodeAt(0)); } catch (e) { return no(400); }
    const type = kind(pic); if (!type || pic.length > 1e6 || !one(b.spot, SPOTS) || !word(b.name, 60)) return no(400);
    r = await it.add({ name: word(b.name, 60), spot: b.spot, c: /^#[0-9a-f]{6}$/i.test(b.c) ? b.c : '#ffffff', from: date(b.from), to: date(b.to) }, pic, type);
  } else if (id && req.method === 'PUT') { const b = await body(1000); if (!b) return no(400); r = await it.change(id, b); }
  else if (id && req.method === 'DELETE') r = await it.remove(id);
  else return no(404);
  shelf.at = 0; return r ? json(r) : no(404);
}

export class Desk extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.q = (s, ...a) => ctx.storage.sql.exec(s, ...a); this.fast = new Map();
    ctx.blockConcurrencyWhile(async () => {
      this.q('CREATE TABLE IF NOT EXISTS tally(day TEXT, k TEXT, n INTEGER, PRIMARY KEY(day, k)) WITHOUT ROWID');
      this.q('CREATE TABLE IF NOT EXISTS seen(day TEXT, who TEXT, PRIMARY KEY(day, who)) WITHOUT ROWID');
      this.q('CREATE TABLE IF NOT EXISTS players(who TEXT PRIMARY KEY, first TEXT, last INTEGER, country TEXT, device TEXT, visits INTEGER, played INTEGER, won INTEGER, lost INTEGER, secs INTEGER) WITHOUT ROWID');
      this.q('CREATE INDEX IF NOT EXISTS lately ON players(last)');
      this.q('CREATE TABLE IF NOT EXISTS news(id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER, who TEXT, e TEXT, more TEXT)');
      this.q('CREATE TABLE IF NOT EXISTS ads(id TEXT PRIMARY KEY, name TEXT, spot TEXT, c TEXT, start TEXT, stop TEXT, live INTEGER, made INTEGER, type TEXT, pic BLOB)');
      this.o = await ctx.storage.get('owner') || { uid: '', code: '', keys: [] };
    });
  }

  /* ---------- counting ---------- */
  up(d, k, n = 1) { this.q('INSERT INTO tally VALUES(?,?,?) ON CONFLICT(day, k) DO UPDATE SET n = n + excluded.n', d, k, n); }
  // nobody needs more than 40 of these a minute. The address is only held in memory, for that minute
  busy(ip, now) { const m = now / 60e3 | 0; if (this.minute !== m) { this.minute = m; this.fast.clear(); } const n = (this.fast.get(ip) || 0) + 1; this.fast.set(ip, n); return n > 40; }
  hit(v, country, ip) {
    const now = Date.now(), d = day(now), who = typeof v.who === 'string' && /^[0-9a-f]{16}$/.test(v.who) ? v.who : ''; if (!who || !['open', 'start', 'end', 'time', 'trained'].includes(v.e) || this.busy(ip, now)) return;
    const land = /^[A-Z]{2}$/.test(country) && country !== 'XX' ? country : '', dev = one(v.device, DEVICES);
    const fresh = !this.q('SELECT 1 FROM players WHERE who = ?', who).toArray().length;
    if (fresh) { this.q('INSERT INTO players VALUES(?,?,?,?,?,0,0,0,0,0)', who, d, now, land, dev); this.up(d, 'new'); } else this.q('UPDATE players SET last = ?, country = CASE WHEN ? = \'\' THEN country ELSE ? END, device = CASE WHEN ? = \'\' THEN device ELSE ? END WHERE who = ?', now, land, land, dev, dev, who);
    this.q('INSERT OR IGNORE INTO seen VALUES(?,?)', d, who);
    const mode = one(v.mode, MODES), level = mode === 'ai' ? one(v.level, LEVELS) : '', whole = v.second !== true; // both phones of a friend match report it: the match itself counts once
    if (v.e === 'open') { this.up(d, 'open'); this.q('UPDATE players SET visits = visits + 1 WHERE who = ?', who); if (fresh) this.tell(now, who, 'new', {}); }
    else if (v.e === 'time') { const s = Math.min(150, Math.max(0, v.s | 0)); if (s) { this.up(d, 'secs', s); this.q('UPDATE players SET secs = secs + ? WHERE who = ?', s, who); } }
    else if (v.e === 'trained') { this.up(d, 'trained'); this.tell(now, who, 'trained', {}); }
    else if (v.e === 'start' && mode) { if (whole) { this.up(d, 'start'); this.up(d, 'mode:' + mode); if (level) this.up(d, 'level:' + level); } if (Array.isArray(v.ads)) for (const id of new Set(v.ads.slice(0, 10))) if (typeof id === 'string' && /^[a-z0-9]{12}$/.test(id) && this.q('SELECT 1 FROM ads WHERE id = ?', id).toArray().length) this.up(d, 'ad:' + id); }
    else if (v.e === 'end' && mode) {
      const won = mode === 'two' ? '' : one(v.won, ['win', 'loss', 'draw']), sc = Array.isArray(v.score) ? v.score.slice(0, 2).map(n => Math.min(99, Math.max(0, n | 0))) : [];
      if (whole) { this.up(d, 'end'); if (won && mode === 'ai') this.up(d, won + ':' + (level || 'easy')); }
      this.q('UPDATE players SET played = played + 1, won = won + ?, lost = lost + ? WHERE who = ?', +(won === 'win'), +(won === 'loss'), who); this.tell(now, who, 'end', { mode, level, won, sc });
    }
  }
  tell(at, who, e, more) { this.q('INSERT INTO news(at, who, e, more) VALUES(?,?,?,?)', at, who, e, JSON.stringify(more)); this.q('DELETE FROM news WHERE id <= (SELECT MAX(id) FROM news) - 200'); if (!this.swept || at - this.swept > DAY) { this.swept = at; const old = day(at - YEAR * DAY); this.q('DELETE FROM seen WHERE day < ?', old); this.q('DELETE FROM players WHERE last < ?', at - YEAR * DAY); } }
  account() { this.up(day(Date.now()), 'account'); }

  stats(days) {
    const now = Date.now(), list = Array.from({ length: days }, (_, i) => day(now - (days - 1 - i) * DAY)), a = list[0], z = list[days - 1], b0 = day(now - (2 * days - 1) * DAY), b1 = day(now - days * DAY), rows = (s, ...x) => this.q(s, ...x).toArray();
    const per = {}; for (const r of rows('SELECT day, k, n FROM tally WHERE day BETWEEN ? AND ? AND k IN (\'open\',\'new\',\'start\',\'end\',\'secs\')', a, z)) (per[r.day] ||= {})[r.k] = r.n;
    const ppl = Object.fromEntries(rows('SELECT day, COUNT(*) n FROM seen WHERE day BETWEEN ? AND ? GROUP BY day', a, z).map(r => [r.day, r.n]));
    const sum = (x, y) => { const o = Object.fromEntries(rows('SELECT k, SUM(n) n FROM tally WHERE day BETWEEN ? AND ? AND k NOT LIKE \'ad:%\' GROUP BY k', x, y).map(r => [r.k, r.n])); o.players = rows('SELECT COUNT(DISTINCT who) n FROM seen WHERE day BETWEEN ? AND ?', x, y)[0].n; return o; };
    const by = c => rows(`SELECT p.${c} k, COUNT(*) n FROM players p WHERE p.who IN (SELECT DISTINCT who FROM seen WHERE day BETWEEN ? AND ?) GROUP BY p.${c} ORDER BY n DESC LIMIT 60`, a, z);
    return {
      now, since: rows('SELECT MIN(day) d FROM tally')[0].d, live: rows('SELECT COUNT(*) n FROM players WHERE last > ?', now - 5 * 60e3)[0].n, all: rows('SELECT COUNT(*) n FROM players')[0].n,
      days: list.map(d => ({ day: d, players: ppl[d] || 0, ...{ open: 0, new: 0, start: 0, end: 0, secs: 0 }, ...per[d] })), total: sum(a, z), before: sum(b0, b1),
      back: rows('SELECT COUNT(*) n FROM (SELECT who FROM seen WHERE day BETWEEN ? AND ? GROUP BY who HAVING COUNT(*) > 1)', a, z)[0].n,
      country: by('country'), device: by('device'),
      news: rows('SELECT n.at, n.who, n.e, n.more, p.country, p.device FROM news n LEFT JOIN players p ON p.who = n.who ORDER BY n.id DESC LIMIT 40').map(r => ({ ...r, who: r.who.slice(0, 4), more: JSON.parse(r.more) })),
      top: rows('SELECT who, first, last, country, device, visits, played, won, lost, secs FROM players WHERE last > ? ORDER BY played DESC, secs DESC LIMIT 50', now - days * DAY).map(r => ({ ...r, who: r.who.slice(0, 4) }))
    };
  }

  /* ---------- adverts ---------- */
  running() { const d = day(Date.now()); return this.q('SELECT id, spot, c FROM ads WHERE live = 1 AND (start = \'\' OR start <= ?) AND (stop = \'\' OR stop >= ?)', d, d).toArray(); }
  art(id) { return this.q('SELECT type, pic FROM ads WHERE id = ?', id).toArray()[0] || null; }
  all() { const seen = Object.fromEntries(this.q('SELECT k, SUM(n) n, SUM(CASE WHEN day >= ? THEN n ELSE 0 END) week FROM tally WHERE k LIKE \'ad:%\' GROUP BY k', day(Date.now() - 6 * DAY)).toArray().map(r => [r.k.slice(3), [r.n, r.week]])); return this.q('SELECT id, name, spot, c, start AS "from", stop AS "to", live AS "on", made FROM ads ORDER BY made DESC').toArray().map(a => ({ ...a, on: !!a.on, seen: (seen[a.id] || [0, 0])[0], week: (seen[a.id] || [0, 0])[1] })); }
  add(a, pic, type) { const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join(''); this.q('INSERT INTO ads VALUES(?,?,?,?,?,?,1,?,?,?)', id, a.name, a.spot, a.c, a.from, a.to, Date.now(), type, pic); return { id }; }
  change(id, b) {
    const a = this.q('SELECT name, spot, start, stop, live FROM ads WHERE id = ?', id).toArray()[0]; if (!a) return null;
    this.q('UPDATE ads SET name = ?, spot = ?, start = ?, stop = ?, live = ? WHERE id = ?', word(b.name, 60) || a.name, one(b.spot, SPOTS) || a.spot, 'from' in b ? date(b.from) : a.start, 'to' in b ? date(b.to) : a.stop, 'on' in b ? +!!b.on : a.live, id); return { id };
  }
  remove(id) { if (!this.art(id)) return null; this.q('DELETE FROM ads WHERE id = ?', id); this.q('DELETE FROM tally WHERE k = ?', 'ad:' + id); return { id }; }

  /* ---------- the owner ---------- */
  // `set` is the set-up code's fingerprint, from the Worker's settings. Each code works once; a new one hands the desk over
  async enter(uid, code, set, k) {
    const now = Date.now(), first = set && code === set && this.o.code !== set; if (!first && (!this.o.uid || uid !== this.o.uid)) return false;
    if (first) this.o = { uid, code: set, keys: [] }; this.o.keys = [{ k, at: now }, ...this.o.keys.filter(x => now - x.at < STAY)].slice(0, 5); await this.ctx.storage.put('owner', this.o); return true;
  }
  known(k) { const x = this.o.keys.find(x => x.k === k); return !!x && Date.now() - x.at < STAY; }
  async leave(k) { this.o.keys = this.o.keys.filter(x => x.k !== k); await this.ctx.storage.put('owner', this.o); }
}
