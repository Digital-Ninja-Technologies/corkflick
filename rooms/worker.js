/* Counters Soccer: match rooms for playing a friend by link, and tournaments. Runs on Cloudflare Workers.
   Each match is one Durable Object. It sleeps between moves and keeps the match for a week.

   POST /new            makes a room, answers { code }
   GET  /room/CODE      who is waiting there: { state: 'open' | 'full' | 'gone', host }
   GET  /room/CODE/ws   the live connection. ?k= is the player's own secret, kept in their browser
   /cup/…               tournaments, see cup.js
   /me                  saved progress for signed-in players, see player.js
   /hit /ads /ad /desk  the owner's numbers and adverts, see desk.js */
import { DurableObject } from 'cloudflare:workers';
import { Game } from './game.js';
import { me, Player } from './player.js';
import { cups } from './cup.js';
import { desk, Desk } from './desk.js';
export { Player, Desk };

const KEEP = 7 * 24 * 3600e3, SITES = ['https://www.counterssoccer.com', 'https://counterssoccer.com', 'https://counterssoccer.vercel.app', 'https://corkflick.vercel.app'];
const allowed = (o, env) => SITES.includes(o) || (env.EXTRA_SITES || '').split(',').includes(o) && o;
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const code = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => LETTERS[b % LETTERS.length]).join('');

export default {
  async fetch(req, env) {
    const url = new URL(req.url), site = req.headers.get('origin') || '';
    if (!allowed(site, env)) return new Response('Corkflick match rooms', { status: url.pathname === '/' ? 200 : 403 });
    const head = { 'access-control-allow-origin': site, vary: 'origin' }, json = v => Response.json(v, { headers: head });
    if (req.method === 'OPTIONS') return new Response(null, { headers: { ...head, 'access-control-allow-methods': 'GET, POST, PUT, DELETE', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } });
    const room = c => env.ROOMS.get(env.ROOMS.idFromName(c));
    if (url.pathname === '/new' && req.method === 'POST') { const c = code(); await room(c).open(); return json({ code: c }); }
    if (/^\/me(\/|$)/.test(url.pathname)) return me(req, env, url.pathname, json, status => new Response(null, { status, headers: head }));
    if (/^\/(hit|ads|ad\/\w+|desk\/.*)$/.test(url.pathname)) return desk(req, env, url, head);
    const cup = c => env.CUPS.get(env.CUPS.idFromName(c));
    if (url.pathname === '/cup/new' && req.method === 'POST') { const c = code(); await cup(c).open(c); return json({ code: c }); }
    const [, kind, c, ws] = url.pathname.match(/^\/(room|cup)\/([a-z0-9]{10})(\/ws)?$/) || [], to = kind === 'cup' ? cup : room;
    if (!c) return new Response('Not found', { status: 404, headers: head });
    if (!ws) return json(await to(c).look());
    if (req.headers.get('upgrade') !== 'websocket') return new Response('Expected a live connection', { status: 426, headers: head });
    return to(c).fetch(req);
  }
};

// Only the club's own fields, as short text. The game checks them again before drawing.
const tidy = c => { const o = {}; if (c && typeof c === 'object') for (const k of ['name', 'short', 'c1', 'c2', 'shape', 'sign', 'cap', 'brand']) if (typeof c[k] === 'string') o[k] = c[k].slice(0, 24); return o; };

export const Cup = cups(tidy, code);

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.r = await ctx.storage.get('room'); if (this.r) this.game = new Game(this.r.game); });
  }
  async open() { if (this.r) return; this.r = { keys: [], clubs: [null, null], again: [false, false], game: null, used: Date.now() }; this.game = new Game(); await this.save(); }
  // a match of a tournament: both seats are taken from the start, and the score goes back to the tournament
  async tie(t) { if (this.r) return; this.r = { keys: t.keys, clubs: [null, null], again: [false, false], game: null, used: Date.now(), cup: { code: t.cup, id: t.id, sent: false } }; this.game = new Game(null, t.group ? { draw: 'draw' } : undefined); await this.save(); }
  async report() {
    const c = this.r.cup, m = this.game.m; if (!c || c.sent || m.phase !== 'over') return true;
    try { await this.env.CUPS.get(this.env.CUPS.idFromName(c.code)).score(c.id, m.score, m.winner); c.sent = true; return true; } catch (e) { return false; }
  }
  look() { return this.r ? { state: this.r.keys.length < 2 ? 'open' : 'full', host: this.r.clubs[0] } : { state: 'gone' }; }

  seatOf(ws) { return (ws.deserializeAttachment() || {}).seat; }
  live(not) { return this.ctx.getWebSockets().filter(w => w !== not && w.readyState === 1 && this.seatOf(w) != null); }
  on(not) { const s = this.live(not).map(w => this.seatOf(w)); return [s.includes(0), s.includes(1)]; }
  tell(v, not) { const t = JSON.stringify(v); for (const w of this.live(not)) try { w.send(t); } catch (e) { /* closing */ } }
  async save() {
    const told = await this.report(); this.r.used = Date.now(); this.r.game = this.game.save(); const due = told ? this.game.due() : this.r.used + 15e3, end = this.r.used + KEEP; // not told: try again soon
    await Promise.all([this.ctx.storage.put('room', this.r), this.ctx.storage.setAlarm(due == null ? end : Math.min(due, end))]);
  }
  state(seat) { return { t: 'state', seat, m: this.game.m, games: this.game.games, clubs: this.r.clubs, on: this.on(), again: this.r.again }; }
  // `left` is a line that is closing, `not` one that already knows
  peers(left, not) { this.tell({ t: 'peer', on: this.on(left), clubs: this.r.clubs, again: this.r.again }, left || not); }

  async fetch(req) {
    const [mine, ws] = Object.values(new WebSocketPair()), key = new URL(req.url).searchParams.get('k') || '';
    const no = why => { ws.accept(); ws.close(4000, why); return new Response(null, { status: 101, webSocket: mine }); };
    if (!this.r) return no('gone');
    if (!/^[a-z0-9]{16,40}$/.test(key)) return no('key');
    let seat = this.r.keys.indexOf(key);
    if (seat < 0) { if (this.r.keys.length > 1) return no('full'); seat = this.r.keys.push(key) - 1; }
    for (const w of this.live()) if (this.seatOf(w) === seat) { w.serializeAttachment(null); w.close(4001, 'elsewhere'); }
    this.ctx.acceptWebSocket(ws); ws.serializeAttachment({ seat });
    return new Response(null, { status: 101, webSocket: mine });
  }

  async webSocketMessage(ws, text) {
    const seat = this.seatOf(ws); if (seat == null || !this.r || typeof text !== 'string' || text.length > 1500) return;
    let v; try { v = JSON.parse(text); } catch (e) { return; }
    if (!v || typeof v !== 'object') return;
    const g = this.game, now = Date.now(), both = () => this.on().every(Boolean);
    if (v.t === 'hello') { // the first thing a player sends: their club and formation. Answered with the whole match.
      this.r.clubs[seat] = tidy(v.club); const moved = g.line(seat, v.form); if (both()) g.resume(now);
      ws.send(JSON.stringify(this.state(seat)));
      if (moved) for (const w of this.live(ws)) w.send(JSON.stringify(this.state(this.seatOf(w)))); else this.peers(null, ws);
      await this.save(); return;
    }
    if (v.t === 'again' && g.m.phase === 'over' && !this.r.cup) {
      this.r.again[seat] = true; g.line(seat, v.form);
      if (this.r.again.every(Boolean)) { this.r.again = [false, false]; g.again(now); if (!both()) g.since = null; this.tell({ t: 'new', m: g.m, games: g.games }); } else this.peers();
      await this.save(); return;
    }
    let out = null;
    if (both()) {
      if (v.t === 'flick') { const o = g.flick(seat, v.f, now); if (o) out = { t: 'flick', by: seat, ...o, m: g.m }; }
      else if (v.t === 'set') { if (g.set(seat, now)) out = { t: 'step', what: 'set', m: g.m }; }
      else if (v.t === 'ready') { if (g.ready(seat, v.x, v.y, now)) out = { t: 'step', what: 'ready', m: g.m }; }
      else if (v.t === 'place') { if (g.place(seat, v.at, now)) out = { t: 'step', what: 'placed', m: g.m }; }
    }
    // a move that can't be made any more, such as one that came too late: show that player where the match really is
    if (!out) { ws.send(JSON.stringify(this.state(seat))); return; }
    this.tell(out); await this.save();
  }

  async gone(ws) {
    const seat = this.seatOf(ws); if (seat == null || !this.r) return; ws.serializeAttachment(null);
    this.game.pause(Date.now()); this.peers(ws); await this.save();
  }
  async webSocketClose(ws, c) { await this.gone(ws); try { ws.close(c === 1005 || c === 1006 ? 1000 : c); } catch (e) { /* already closed */ } }
  async webSocketError(ws) { await this.gone(ws); }

  async alarm() {
    if (!this.r) return; const now = Date.now();
    if (now >= this.r.used + KEEP - 1000) { for (const w of this.live()) w.close(4000, 'gone'); this.r = null; await this.ctx.storage.deleteAll(); return; }
    const what = this.game.ring(now);
    if (what) this.tell({ t: 'step', what, m: this.game.m });
    await this.save();
  }
}
