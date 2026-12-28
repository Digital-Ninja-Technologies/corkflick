/* Counters Soccer: a tournament by link. One Durable Object per tournament.
   It keeps who is in it, the draw and the results (see ../cup.js). Each match is played in a match room of its own, which reports the score here.

   POST /cup/new        makes a tournament, answers { code }
   GET  /cup/CODE       { state: 'open' | 'full' | 'started' | 'gone', host, count }
   GET  /cup/CODE/ws    the live connection. ?k= is the player's own secret, the same one their match rooms know them by */
import { DurableObject } from 'cloudflare:workers';
import '../cup.js';

const C = globalThis.Cup, DAY = 24 * 3600e3, KEEP = 7 * DAY;

export const cups = (tidy, code) => class Cup extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.r = await ctx.storage.get('cup'); });
  }
  // players: { key, club, seen, at }. `at` is the match they are waiting in or playing. cup is null until the draw.
  async open(name) { if (this.r) return; this.r = { code: name, players: [], cup: null, rooms: {}, born: {}, used: Date.now() }; await this.save(); }
  look() {
    const r = this.r; if (!r) return { state: 'gone' };
    return { state: r.cup ? 'started' : r.players.length >= C.MAX ? 'full' : 'open', host: r.players[0] ? r.players[0].club : null, count: r.players.length };
  }
  async save() { this.r.used = Date.now(); await Promise.all([this.ctx.storage.put('cup', this.r), this.ctx.storage.setAlarm(this.r.used + KEEP)]); }

  keyOf(ws) { return (ws.deserializeAttachment() || {}).key; }
  seat(key) { return key ? this.r.players.findIndex(p => p.key === key) : -1; }
  live(not) { return this.ctx.getWebSockets().filter(w => w !== not && w.readyState === 1 && this.keyOf(w)); }
  // the organiser is whoever came first and is still here to do it
  host() { const { cup, players } = this.r; return cup ? players.findIndex((p, i) => !cup.out[i]) : 0; }
  // Matches this player may claim because the other one has not been seen for a day
  claims(seat, on, now) {
    const { cup, players, born } = this.r; if (!cup) return [];
    return C.open(cup, seat).filter(m => { const o = m.a === seat ? m.b : m.a; return !on[o] && now - Math.max(players[o].seen, born[m.id] || now) > DAY; }).map(m => m.id);
  }
  tell(not) {
    const keys = this.live(not).map(w => this.keyOf(w)), { players, cup } = this.r, on = players.map(p => keys.includes(p.key)), now = Date.now();
    const all = { t: 'state', code: this.r.code, host: this.host(), cup, players: players.map((p, i) => ({ club: p.club, on: on[i], at: on[i] ? p.at : null })) };
    for (const w of this.live(not)) { const seat = this.seat(this.keyOf(w)); if (seat >= 0) try { w.send(JSON.stringify({ ...all, seat, claims: this.claims(seat, on, now) })); } catch (e) { /* closing */ } }
  }
  // note when each match became possible to play
  mark() { const now = Date.now(); for (const m of this.r.cup.games) this.r.born[m.id] ||= now; }
  shut(key, why) { for (const w of this.live()) if (this.keyOf(w) === key) { w.serializeAttachment(null); w.close(why === 'elsewhere' ? 4001 : 4000, why); } }

  async fetch(req) {
    const [mine, ws] = Object.values(new WebSocketPair()), key = new URL(req.url).searchParams.get('k') || '';
    const no = why => { ws.accept(); ws.close(4000, why); return new Response(null, { status: 101, webSocket: mine }); };
    if (!this.r) return no('gone');
    if (!/^[a-z0-9]{16,40}$/.test(key)) return no('key');
    if (this.seat(key) < 0) { const s = this.look().state; if (s !== 'open') return no(s); this.r.players.push({ key, club: null, seen: Date.now(), at: null }); }
    this.shut(key, 'elsewhere'); this.ctx.acceptWebSocket(ws); ws.serializeAttachment({ key });
    return new Response(null, { status: 101, webSocket: mine });
  }
  // two teams with one name would make the tables unreadable
  named(club, seat) {
    const c = tidy(club), has = n => this.r.players.some((p, i) => i !== seat && p.club && p.club.name.toLowerCase() === n.toLowerCase()), base = (c.name || '').trim() || 'Team'; c.name = base;
    for (let k = 2; has(c.name); k++) { c.name = `${base.slice(0, 15).trim()} ${k}`; c.short = `${(c.short || base).slice(0, 5).trim()} ${k}`; } return c;
  }

  async webSocketMessage(ws, text) {
    const key = this.keyOf(ws); if (!key || !this.r || typeof text !== 'string' || text.length > 1500) return;
    let v; try { v = JSON.parse(text); } catch (e) { return; }
    const r = this.r, seat = this.seat(key), me = r.players[seat]; if (!v || typeof v !== 'object' || !me) return; me.seen = Date.now();
    if (v.t === 'hello') { if (!r.cup || !me.club) me.club = this.named(v.club, seat); me.at = null; }
    else if (v.t === 'start') { if (r.cup || seat !== this.host() || r.players.length < C.MIN || !r.players.every(p => p.club)) return; r.cup = C.start(r.players.length); this.mark(); }
    else if (v.t === 'play') {
      const m = r.cup && r.cup.games[v.id]; if (!m || m.w !== null || m.a !== seat && m.b !== seat) { this.tell(); return; }
      const room = r.rooms[m.id] ||= code(); await this.env.ROOMS.get(this.env.ROOMS.idFromName(room)).tie({ cup: r.code, id: m.id, keys: [r.players[m.a].key, r.players[m.b].key], group: m.r === 'g' });
      if (me.at !== m.id) me.at = m.id; try { ws.send(JSON.stringify({ t: 'go', id: m.id, room, seat: m.a === seat ? 0 : 1 })); } catch (e) { /* closing */ }
    }
    else if (v.t === 'idle') { if (me.at === null) return; me.at = null; }
    else if (v.t === 'claim') { const m = r.cup && r.cup.games[v.id], on = r.players.map(p => this.live().some(w => this.keyOf(w) === p.key)); if (!m || !this.claims(seat, on, Date.now()).includes(m.id)) return; C.award(r.cup, m.id, seat); this.mark(); }
    else if (v.t === 'leave') { this.remove(seat); }
    else if (v.t === 'remove') { if (seat !== this.host() || v.p === seat || !r.players[v.p]) return; this.remove(v.p); }
    else return;
    this.tell(); await this.save();
  }
  // Before the draw they are simply gone. After it, the matches they still had to play go to the other side.
  remove(i) {
    const { cup, players } = this.r, p = players[i]; if (cup && (cup.out[i] || cup.champ !== null)) { this.shut(p.key, 'left'); return; }
    this.shut(p.key, 'left'); if (cup) { C.leave(cup, i); this.mark(); } else players.splice(i, 1);
  }
  // called by a match room when its match is over
  async score(id, s, w) { const c = this.r && this.r.cup, m = c && c.games[id]; if (!m) return; if (C.result(c, id, s, w < 0 ? -1 : w ? m.b : m.a)) { this.mark(); this.tell(); await this.save(); } }

  async gone(ws) { const key = this.keyOf(ws); if (!key || !this.r) return; ws.serializeAttachment(null); const p = this.r.players[this.seat(key)]; if (p) { p.seen = Date.now(); p.at = null; } this.tell(ws); await this.save(); }
  async webSocketClose(ws, c) { await this.gone(ws); try { ws.close(c === 1005 || c === 1006 ? 1000 : c); } catch (e) { /* already closed */ } }
  async webSocketError(ws) { await this.gone(ws); }
  async alarm() { if (!this.r) return; if (Date.now() < this.r.used + KEEP - 1000) { await this.ctx.storage.setAlarm(this.r.used + KEEP); return; } for (const w of this.live()) w.close(4000, 'gone'); this.r = null; await this.ctx.storage.deleteAll(); }
};
