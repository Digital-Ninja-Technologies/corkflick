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
      kicks: [[], []], kicker: -1, form: form || null, free: null
    };
    if (m.mode === 'pens') nextKick(m, 0);
    return m;
  }
  const copy = m => ({ ...m, rules: { ...m.rules }, score: m.score.slice(), form: m.form ? m.form.slice() : null, free: m.free ? { ...m.free, moved: m.free.moved.map(a => a.slice()) } : null, kicks: (m.kicks || [[], []]).map(k => k.slice()), world: S.clone(m.world) });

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

  function kickOff(m, team) { m.free = null; m.world = S.newWorld(m.rules.caps, m.rules.keeper, m.form); m.turn = team; }
  function end(m) { m.phase = 'over'; m.winner = m.score[0] === m.score[1] ? -1 : m.score[0] > m.score[1] ? 0 : 1; }

  // Calling "set": the other side may move their keeper, then the caller flicks.
  const canCall = m => m.mode === 'match' && m.phase === 'aim' && !m.called && m.rules.set === 'need';
  function callSet(m) { if (!canCall(m)) return false; m.phase = 'set'; m.called = true; m.turnLeft = m.rules.setSeconds; return true; }
  function keeperReady(m) { if (m.phase === 'set') { m.phase = 'aim'; m.turnLeft = null; } }

  // Free kick, as in football: the side that fouled stands back and builds a wall, then the kicking side places its corks.
  // free: { by: the side placing its corks now, -1 once both are done; moved: [cork, x, y] with where each one stood before }.
  // How many corks may move, how far back the wall stands and the time are OURS.
  // A flicked ball can't go over a wall, so the corks in it must leave a gap (GAP) that the ball just fits through.
  // Without the gap a wall of two or three shuts the goal completely (tested: 3 scoring lines in 100 instead of about 60).
  const FREE = 3, WALL = P.circle, GAP = 2.4, MORE = 10;
  const keeperOf = (m, t) => m.world.bodies.findIndex(b => b.team === t);
  function startFree(m, off) {
    S.clearBall(m.world, off, WALL);
    m.free = { by: off, moved: [] }; m.called = true; m.phase = 'wall'; m.turnLeft = m.rules.setSeconds + MORE;
  }
  const movesLeft = m => m.free ? FREE - m.free.moved.filter(a => a[0] !== keeperOf(m, m.free.by)).length : 0;
  function canPlace(m, id) {
    if (m.phase !== 'wall' || !(id >= 0 && id < S.ballOf(m.world)) || m.world.bodies[id].team !== m.free.by) return false;
    if (id === keeperOf(m, m.free.by)) return m.free.by !== m.turn; // the kicking side's keeper stays at home
    return movesLeft(m) > 0 || m.free.moved.some(a => a[0] === id);
  }
  // Move a cork as near to (x, y) as the rules allow. False if something is in the way.
  function place(m, id, x, y, gap) {
    if (!canPlace(m, id) || !isFinite(x) || !isFinite(y)) return false;
    const w = m.world, b = w.bodies[id], ball = w.bodies[S.ballOf(w)], from = [id, b.x, b.y], t = b.team, wall = t !== m.turn;
    const far = () => (x - ball.x) * (x - ball.x) + (y - ball.y) * (y - ball.y);
    if (id === keeperOf(m, t)) {
      if (!S.moveKeeper(w, t, x, y, false)) return false;
      x = b.x; y = b.y; if (far() < WALL * WALL - 1e-6) { b.x = from[1]; b.y = from[2]; return false; }
    } else {
      const fit = () => { x = Math.min(P.L - b.r, Math.max(b.r, x)); y = Math.min(P.W - b.r, Math.max(b.r, y)); };
      fit();
      if (wall) {
        for (let n = 0; n < 12 && far() < WALL * WALL - 1e-6; n++) { const d = Math.sqrt(far()); if (d < 1e-6) return false; x = ball.x + (x - ball.x) / d * (WALL + .001); y = ball.y + (y - ball.y) / d * (WALL + .001); fit(); }
        if (far() < WALL * WALL - 1e-6) return false;
        const k = keeperOf(m, t), R = 2 * b.r + GAP - (gap == null ? 0 : .05);
        if (w.bodies.some((c, i) => c.team === t && i !== id && i !== k && (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y) < R * R)) return false;
      } else {
        // nobody from the kicking side may be put in the other side's box
        const up = t ? P.L - x : x, dy = y - P.W / 2, ex = up - (P.L - P.boxL - b.r), ey = P.boxW / 2 + b.r - Math.abs(dy);
        if (ex > 0 && ey > 0) { if (ex <= ey) x = t ? P.boxL + b.r : P.L - P.boxL - b.r; else y = P.W / 2 + (dy < 0 ? -1 : 1) * (P.boxW / 2 + b.r); }
      }
      if (!S.room(w, id, x, y, gap == null ? .1 : gap)) return false;
      b.x = x; b.y = y;
    }
    if (!m.free.moved.some(a => a[0] === id)) m.free.moved.push(from);
    return true;
  }
  // For a finger: if the spot itself is taken, the nearest free one round it.
  function placeNear(m, id, x, y) {
    if (!canPlace(m, id)) return false;
    if (place(m, id, x, y)) return true;
    for (let r = .4; r < 7; r += .4) for (let i = 0; i < 24; i++) if (place(m, id, x + r * Math.cos(i * Math.PI / 12), y + r * Math.sin(i * Math.PI / 12))) return true;
    return false;
  }
  // A cork let go where it stood before counts as not moved.
  function putBack(m, id) {
    const a = m.phase === 'wall' && m.free.moved.find(a => a[0] === id), b = m.world.bodies[id];
    if (!a || (b.x - a[1]) * (b.x - a[1]) + (b.y - a[2]) * (b.y - a[2]) > 1.44 || !S.room(m.world, id, a[1], a[2], 0)) return false;
    b.x = a[1]; b.y = a[2]; m.free.moved = m.free.moved.filter(c => c !== a); return true;
  }
  // Several corks at once, [cork, x, y] each, in any order. All of them or none.
  function placeAll(m, list) {
    if (m.phase !== 'wall' || !Array.isArray(list) || list.length > FREE + 1) return false;
    const t = copy(m), B = t.world.bodies, was = t.free.moved, seen = [];
    for (const a of list) { if (!Array.isArray(a) || a.length !== 3 || !a.every(Number.isFinite) || seen.includes(a[0]) || !canPlace(t, a[0])) return false; seen.push(a[0]); }
    const from = list.map(a => [a[0], B[a[0]].x, B[a[0]].y]);
    list.forEach((a, i) => { B[a[0]].x = -100 - 10 * i; }); // out of each other's way
    for (const a of list) if (!place(t, a[0], a[1], a[2], .05)) return false;
    m.world = t.world; m.free.moved = [...was, ...from.filter(a => !was.some(b => b[0] === a[0]))]; return true;
  }
  // This side is ready: the other one places its corks, or the kick can be taken.
  function placed(m) {
    if (m.phase !== 'wall') return;
    if (m.free.by !== m.turn) { m.free = { by: m.turn, moved: [] }; m.turnLeft = m.rules.setSeconds + MORE; }
    else { m.free = { by: -1, moved: [] }; m.phase = 'aim'; m.turnLeft = null; }
  }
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
    if (m.half === 1) { m.half = 2; m.clock = m.rules.minutes * 30; m.first = 1; kickOff(m, 1); m.phase = 'aim'; m.called = false; m.turnLeft = null; return 'half'; }
    if (m.score[0] === m.score[1] && m.rules.draw === 'golden') { m.golden = true; return 'golden'; }
    end(m); return 'over';
  }

  // Called once everything has settled. Returns what happened, for the message line.
  function settle(m) {
    if (m.mode === 'pens') { const r = m.world.result; return { ...kicked(m, !!r && r.type === 'goal' && r.scorer === m.turn), foul: r && (r.type === 'cover' || r.type === 'flip') ? r.type : '' }; }
    const w = m.world, r = w.result, me = m.turn, valid = !r || r.type !== 'goal' || counts(m, r.scorer); m.called = false; m.penalty = false; S.still(w); w.result = null; m.phase = 'aim'; m.free = null;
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
      startFree(m, r.team);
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
    if (m.phase === 'wall') { m.turnLeft -= dt; if (m.turnLeft <= 0) { placed(m); return 'ready'; } return null; }
    if (m.phase === 'set') { m.turnLeft -= dt; if (m.turnLeft <= 0) { keeperReady(m); return 'ready'; } return null; }
    if (m.phase === 'aim' && m.rules.turnSeconds) {
      if (m.turnLeft == null) m.turnLeft = m.rules.turnSeconds;
      m.turnLeft -= dt;
      if (m.turnLeft <= 0 && m.mode === 'pens') { kicked(m, false); return 'late'; }
      if (m.turnLeft <= 0) { m.turn = 1 - m.turn; m.turnLeft = null; m.called = m.penalty = false; m.free = null; return 'late'; }
    }
    return null;
  }

  root.Match = { RULES, KICKS, decided, sudden, newMatch, copy, sync, canFlick, flick, canCall, callSet, keeperReady, FREE, WALL, GAP, keeperOf, movesLeft, canPlace, place, placeNear, putBack, placeAll, placed, counts, settle, tick };
})(typeof globalThis !== 'undefined' ? globalThis : this);
