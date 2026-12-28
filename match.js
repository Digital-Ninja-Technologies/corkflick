/* Counters Soccer: match rules. No drawing.
   No written or standard street rules were found, so every value is configurable.
   REMEMBERED = described by people who played it (sources in the "How the cork game was played" doc).
   ASSUMPTION = from the design document or from us, not confirmed. */
(function (root) {
  'use strict';
  const S = root.Sim, P = S.PITCH;

  const RULES = {
    set: 'need',         // REMEMBERED: call "set" so the other side can place their keeper, or the goal doesn't count. 'off' = not used
    keeper: 'double',    // REMEMBERED: two corks hammered together. 'same' = like the others
    fouls: 'on',         // REMEMBERED: covering the ball and flipping a cork are fouls. How we detect them is ours. 'off' = not used
    caps: 8,             // ASSUMPTION (design document). REMEMBERED: 11 a side
    setSeconds: 20,      // ASSUMPTION: time to place the keeper
    // the rest are assumptions
    goals: 3,            // first to this many wins; 0 = no limit
    minutes: 5,          // whole match, split into two halves; 0 = no clock
    clock: 'aiming',     // 'aiming' = stops while things move, 'always' = never stops
    turnSeconds: 30,     // time to flick before the turn passes; 0 = no limit
    boundary: 'restart', // 'restart' = ball over the line is out, 'kerb' = play on
    draw: 'golden'       // 'golden' = next goal wins, 'draw' = draw stands
  };

  // Penalty shootout (mode 'pens'): five kicks each, then one each until somebody is ahead.
  // The ball is set further back than for a match penalty: from the box a flick can't turn it past a keeper who stands still.
  const KICKS = 5, SPOT = 12;

  // form: the formation of each side, kept for the whole match. A shootout doesn't use it.
  function newMatch(rules, mode, form) {
    const m = {
      mode: mode || 'match', rules: { ...RULES, ...rules }, world: S.newWorld((rules && rules.caps) || RULES.caps, (rules && rules.keeper) || RULES.keeper, form), called: false, penalty: false, score: [0, 0], turn: 0,
      half: 1, first: 0, clock: (rules && rules.minutes != null ? rules.minutes : RULES.minutes) * 30,
      turnLeft: null, phase: 'aim', started: false, golden: false, winner: null, flicks: 0,
      kicks: [[], []], kicker: -1, form: form || null
    };
    if (m.mode === 'pens') nextKick(m, 0);
    return m;
  }
  const copy = m => ({ ...m, rules: { ...m.rules }, score: m.score.slice(), form: m.form ? m.form.slice() : null, kicks: (m.kicks || [[], []]).map(k => k.slice()), world: S.clone(m.world) });

  const sync = m => { m.world.fouls = m.mode !== 'practice' && m.rules.fouls === 'on'; };
  const canFlick = (m, id) => m.phase === 'aim' && id >= 0 && id < S.ballOf(m.world) && (m.mode === 'practice' || (m.mode === 'pens' ? id === m.kicker : m.world.bodies[id].team === m.turn));

  function flick(m, id, dx, dy, pull, T) {
    if (!canFlick(m, id)) return false;
    if (m.mode === 'practice') m.turn = m.world.bodies[id].team;
    sync(m);
    if (!S.flick(m.world, id, dx, dy, pull, T)) return false;
    m.phase = 'moving'; m.started = true; m.flicks++; m.turnLeft = null;
    return true;
  }

  function kickOff(m, team) { m.world = S.newWorld(m.rules.caps, m.rules.keeper, m.form); m.turn = team; }
  function end(m) { m.phase = 'over'; m.winner = m.score[0] === m.score[1] ? -1 : m.score[0] > m.score[1] ? 0 : 1; }

  // Calling "set": the other side may move their keeper, then the caller flicks.
  const canCall = m => m.mode === 'match' && m.phase === 'aim' && !m.called && m.rules.set === 'need';
  function callSet(m) { if (!canCall(m)) return false; m.phase = 'set'; m.called = true; m.turnLeft = m.rules.setSeconds; return true; }
  function keeperReady(m) { if (m.phase === 'set') { m.phase = 'aim'; m.turnLeft = null; } }
  // Line up a penalty for `team`. The other side places their keeper on the goal line first.
  function nextKick(m, team) {
    kickOff(m, team); const w = m.world; S.setPenalty(w, team, SPOT);
    const ball = w.bodies[S.ballOf(w)]; let best = 1e9;
    w.bodies.forEach((b, i) => { const d = Math.hypot(b.x - ball.x, b.y - ball.y); if (b.team === team && d < best) { best = d; m.kicker = i; } });
    m.penalty = m.called = true; m.phase = 'set'; m.turnLeft = m.rules.setSeconds;
  }
  // One side has won when the other can't catch up in the kicks it has left; after five each, when a pair of kicks splits them.
  function decided(k) {
    const n = k.map(a => a.length), g = k.map(a => a.filter(Boolean).length);
    if (n[0] >= KICKS && n[1] >= KICKS) return n[0] === n[1] && g[0] !== g[1];
    return g[0] > g[1] + KICKS - n[1] || g[1] > g[0] + KICKS - n[0];
  }
  function kicked(m, goal) {
    const me = m.turn; m.kicks[me].push(goal); if (goal) m.score[me]++;
    if (decided(m.kicks)) { m.called = m.penalty = false; m.turnLeft = null; end(m); } else nextKick(m, 1 - me);
    return { type: goal ? 'scored' : 'missed', team: me };
  }
  const sudden = m => m.mode === 'pens' && Math.min(m.kicks[0].length, m.kicks[1].length) >= KICKS;

  // Own goals always count.
  const counts = (m, scorer) => m.mode !== 'match' || m.rules.set !== 'need' || m.called || scorer !== m.turn;

  // Time is up: half-time, golden goal or the end.
  function period(m) {
    if (m.half === 1) { m.half = 2; m.clock = m.rules.minutes * 30; m.first = 1; kickOff(m, 1); return 'half'; }
    if (m.score[0] === m.score[1] && m.rules.draw === 'golden') { m.golden = true; return 'golden'; }
    end(m); return 'over';
  }

  // Called once everything has settled. Returns what happened, for the message line.
  function settle(m) {
    if (m.mode === 'pens') { const r = m.world.result; return { ...kicked(m, !!r && r.type === 'goal' && r.scorer === m.turn), foul: r && (r.type === 'cover' || r.type === 'flip') ? r.type : '' }; }
    const w = m.world, r = w.result, me = m.turn, valid = !r || r.type !== 'goal' || counts(m, r.scorer); m.called = false; m.penalty = false; S.still(w); w.result = null; m.phase = 'aim';
    let say = { type: 'turn' };
    if (!valid) {
      m.turn = 1 - me; S.placeBall(w, me ? P.boxL : P.L - P.boxL, P.W / 2); say = { type: 'noset', team: me };
    } else if (r && (r.type === 'cover' || r.type === 'flip')) {
      // Free kick on the spot, or a penalty if the foul was in the offender's own box (ASSUMPTION: as in football).
      const own = r.team ? P.L - r.x : r.x;
      m.turn = 1 - r.team;
      if (own < P.boxL && Math.abs(r.y - P.W / 2) < P.boxW / 2) {
        S.setPenalty(w, m.turn); m.penalty = m.called = true; m.phase = 'set'; m.turnLeft = m.rules.setSeconds;
        return { type: 'penalty', foul: r.type, team: m.turn };
      }
      S.placeBall(w, Math.min(P.L - 1.6, Math.max(1.6, r.x)), Math.min(P.W - 1.6, Math.max(1.6, r.y)));
      say = { type: 'freekick', foul: r.type, team: m.turn };
    } else if (r && r.type === 'goal') {
      m.score[r.scorer]++;
      say = { type: 'goal', team: r.scorer, own: r.scorer !== me };
      if (m.mode === 'match' && (m.golden || (m.rules.goals && m.score[r.scorer] >= m.rules.goals))) { end(m); return say; }
      kickOff(m, 1 - r.scorer);
    } else if (r) {
      const last = w.lastTouch < 0 ? me : w.lastTouch, y = Math.min(P.W - 1.6, Math.max(1.6, r.y));
      m.turn = 1 - last;
      if (r.line === 'side') { S.placeBall(w, Math.min(P.L - 1.6, Math.max(1.6, r.x)), y); say = { type: 'side', team: m.turn }; }
      else if (last === r.side) { S.placeBall(w, r.side ? P.L - 1.6 : 1.6, r.y < P.W / 2 ? 1.6 : P.W - 1.6); say = { type: 'corner', team: m.turn }; }
      else { S.placeBall(w, r.side ? P.L - P.boxL : P.boxL, P.W / 2); say = { type: 'goalkick', team: m.turn }; }
    } else if (m.mode === 'match') m.turn = 1 - me;
    if (m.mode === 'match' && m.rules.minutes && !m.golden && m.clock <= 0) { const p = period(m); say = { ...say, period: p }; }
    return say;
  }

  // Real time passing. Returns 'late' when a turn runs out, or a period change.
  function tick(m, dt) {
    if (m.mode === 'practice' || m.mode === 'match' && !m.started || m.phase === 'over') return null;
    if (m.mode === 'match' && m.rules.minutes && !m.golden && (m.phase === 'aim' || m.rules.clock === 'always')) {
      m.clock = Math.max(0, m.clock - dt);
      if (m.clock === 0 && m.phase === 'aim' && !m.penalty) return period(m);
    }
    if (m.phase === 'set') { m.turnLeft -= dt; if (m.turnLeft <= 0) { keeperReady(m); return 'ready'; } return null; }
    if (m.phase === 'aim' && m.rules.turnSeconds) {
      if (m.turnLeft == null) m.turnLeft = m.rules.turnSeconds;
      m.turnLeft -= dt;
      if (m.turnLeft <= 0 && m.mode === 'pens') { kicked(m, false); return 'late'; }
      if (m.turnLeft <= 0) { m.turn = 1 - m.turn; m.turnLeft = null; m.called = m.penalty = false; return 'late'; }
    }
    return null;
  }

  root.Match = { RULES, KICKS, decided, sudden, newMatch, copy, sync, canFlick, flick, canCall, callSet, keeperReady, counts, settle, tick };
})(typeof globalThis !== 'undefined' ? globalThis : this);
