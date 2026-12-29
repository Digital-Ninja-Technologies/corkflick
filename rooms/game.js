/* Counters Soccer: one friend match, as the match room keeps it.
   The room runs the same physics and rules files as the game, so neither phone can invent a goal.
   No network code here: times are passed in as milliseconds, which keeps this file easy to test. */
import '../sim.js';
import '../match.js';

const S = globalThis.Sim, M = globalThis.Match;
export const GRACE = 1500;   // a move sent in the last moment still counts, even on a slow line
const PULL = 1100;           // the other phone shows the pull-back before the flick, so its clock starts later
const num = v => typeof v === 'number' && Number.isFinite(v);

// rules: only what differs from a standard match, such as { draw: 'draw' } in a tournament's groups
export const start = (games, form, rules) => { const m = M.newMatch(rules || {}, 'match', form); m.turn = games % 2; return m; };

export class Game {
  // since: when the clock last started running, null while the match is waiting for somebody
  // form: the formation each player asked for
  constructor(saved, rules) { this.rules = saved ? saved.rules : rules; this.form = saved && saved.form || [0, 1].map(() => S.formOr(M.RULES.caps)); this.m = saved ? saved.m : start(0, this.form, this.rules); this.games = saved ? saved.games : 0; this.since = saved ? saved.since : null; }
  save() { return { rules: this.rules, m: this.m, form: this.form, games: this.games, since: this.since }; }

  // Seconds until something happens by itself, or null if nothing will.
  left() {
    const { m } = this; if (!m.started || m.phase === 'over') return null;
    if (m.phase === 'set' || m.phase === 'wall') return m.turnLeft;
    const t = [m.turnLeft == null ? m.rules.turnSeconds : m.turnLeft];
    if (m.rules.minutes && !m.golden && m.clock > 0) t.push(m.clock);
    return Math.min(...t);
  }
  due() { const l = this.left(); return this.since == null || l == null ? null : this.since + l * 1000 + GRACE; }

  // Let the time since the last look pass. With `hold`, stop just short of anything running out.
  pass(now, hold) {
    if (this.since == null) return null;
    let dt = Math.max(0, now - this.since) / 1000; const l = this.left();
    if (hold && l != null) dt = Math.min(dt, Math.max(0, l - 0.001));
    if (now > this.since) this.since = now;
    const what = dt > 0 ? M.tick(this.m, dt) : null; this.swap(what); return what;
  }
  // the side that did not start the match starts the second half
  swap(what) { if (what === 'half') this.m.turn = 1 - this.games % 2; }
  pause(now) { this.pass(now, true); this.since = null; }
  resume(now) { if (this.since == null) this.since = now; }

  // The alarm went off. Returns what ran out, if anything did.
  ring(now) { const d = this.due(); return d != null && now >= d - 5 ? this.pass(now) : null; }

  flick(seat, f, now) {
    const { m } = this; if (!f || ![f.id, f.dx, f.dy, f.p].every(num) || f.p > 1) return null;
    if (m.phase !== 'aim' || m.turn !== seat || !M.canFlick(m, f.id)) return null;
    this.pass(now, true); const T = S.TUNE;
    if (!M.flick(m, f.id, f.dx, f.dy, f.p, T)) return null;
    let n = 0; while (S.step(m.world, T, null, m.rules.boundary) && n < 9600) n++;
    const r = m.world.result, wait = r ? r.type === 'goal' ? 1 : r.type === 'out' ? 0.35 : 1.1 : 0.08;
    const say = M.settle(m); this.swap(say.period);
    this.since = now + PULL + (n * S.DT + wait + 0.35) * 1000;
    return { f: { id: f.id, dx: f.dx, dy: f.dy, p: f.p }, say };
  }
  set(seat, now) {
    const { m } = this; if (m.turn !== seat || !M.canCall(m)) return false;
    this.pass(now, true); M.callSet(m); m.started = true; this.since = now; return true;
  }
  ready(seat, x, y, now) {
    const { m } = this; if (m.phase !== 'set' || m.turn === seat) return false;
    if (num(x) && num(y)) S.moveKeeper(m.world, seat, x, y, m.penalty);
    M.keeperReady(m); this.since = now; return true;
  }
  // Free kick: where this side wants its corks, [cork, x, y] each. A list that breaks the rules leaves them where they were.
  place(seat, list, now) {
    const { m } = this; if (m.phase !== 'wall' || m.free.by !== seat) return false;
    this.pass(now, true); M.placeAll(m, list); M.placed(m); this.since = now; return true;
  }
  // A formation counts from the next kick-off of a new match. True if the corks moved because this one hasn't started.
  line(seat, f) {
    if (typeof f !== 'string') return false; f = S.formOr(M.RULES.caps, f); if (this.form[seat] === f) return false;
    this.form[seat] = f; if (this.m.started) return false;
    this.m = start(this.games, this.form.slice(), this.rules); return true;
  }
  again(now) { this.games++; this.m = start(this.games, this.form.slice(), this.rules); this.since = now; }
}
