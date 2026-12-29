/* Counters Soccer: the computer opponent. No drawing.
   It flicks through the same Match.flick as a person, with the same power limit, and knows nothing hidden.
   Levels differ only in how many flicks it considers and how steady its hand is. */
(function (root) {
  'use strict';
  const S = root.Sim, M = root.Match, P = S.PITCH;

  const LEVELS = {
    easy:   { tries: 14, aim: .085, power: .16, checks: 0, threat: 0,   shot: .1,  keeper: 3 },
    medium: { tries: 45, aim: .032, power: .08, checks: 3, threat: .5,  shot: .34, keeper: 1.2 },
    hard:   { tries: 130, aim: .012, power: .03, checks: 6, threat: 1,  shot: .5,  keeper: .3 }
  };
  const SHORTLIST = 6, GOAL = 400;

  // How easily could `team` shoot from here next? 0 = no line on goal.
  function danger(w, team) {
    const ball = w.bodies[S.ballOf(w)], gx = team ? 0 : P.L; let worst = 0;
    for (const b of w.bodies) {
      if (b.team !== team) continue;
      const dx = ball.x - b.x, dy = ball.y - b.y, d = Math.sqrt(dx * dx + dy * dy);
      if ((gx - ball.x) * dx <= 0 || d > 26) continue;
      const y = ball.y + dy / dx * (gx - ball.x), miss = Math.max(0, Math.abs(y - P.W / 2) - P.goal / 2);
      worst = Math.max(worst, (1 - d / 40) * Math.max(0, 1 - miss / 7) * Math.max(0, 1 - Math.abs(gx - ball.x) / 55));
    }
    return worst;
  }

  // Play a flick out on a copy and say how good the result is for `me`.
  function judge(m, T, c, me, lv, da, dp) {
    const w = S.clone(m.world), co = 1 - da * da / 2, dx = c.dx * co - c.dy * da, dy = c.dy * co + c.dx * da;
    if (!S.flick(w, c.id, dx, dy, Math.min(1, Math.max(.06, c.p + dp)), T)) return -999;
    let n = 0; while (S.step(w, T, null, m.rules.boundary) && ++n < 6000);
    const r = w.result, ball = w.bodies[S.ballOf(w)], up = x => me ? P.L - x : x;
    if (r && r.type === 'goal') return r.scorer === me ? GOAL : -GOAL;
    if (r && (r.type === 'cover' || r.type === 'flip')) return up(r.x) < P.boxL ? -300 : -60 - 40 * (1 - up(r.x) / P.L);
    if (r) {
      const mine = w.lastTouch !== me;
      if (r.line === 'side') return (mine ? 0 : -14) + up(r.x) * .5;
      return r.side === me ? (mine ? 2 : -45) : (mine ? 34 : 14);
    }
    return up(ball.x) * .6 - Math.abs(ball.y - P.W / 2) * .15 - lv.threat * 60 * danger(w, 1 - me) + 14 * danger(w, me);
  }

  // Thinking is split into small slices so the picture never stutters: call work(ms) until it returns true.
  function think(m, level, T, rnd) {
    if (m.mode === 'pens') return penalty(m, level, T, rnd);
    const lv = LEVELS[level] || LEVELS.medium, me = m.turn, B = m.world.bodies, ball = B[S.ballOf(m.world)], list = [], gx = me ? 0 : P.L;
    rnd = rnd || Math.random; M.sync(m);
    const add = (b, id, tx, ty, p) => { const dx = tx - b.x, dy = ty - b.y, d = Math.sqrt(dx * dx + dy * dy); if (d > .01) list.push({ id, dx: dx / d, dy: dy / d, p }); };
    const ids = []; B.forEach((b, i) => { if (M.canFlick(m, i)) ids.push(i); });
    // nearer caps get more of the tries
    ids.sort((a, b) => Math.hypot(B[a].x - ball.x, B[a].y - ball.y) - Math.hypot(B[b].x - ball.x, B[b].y - ball.y));
    for (let i = 0; i < lv.tries; i++) {
      const id = ids[Math.floor(rnd() * rnd() * ids.length)], b = B[id], r = b.r + ball.r;
      // where the ball should go: the goal mouth, up the pitch, or anywhere
      const k = rnd(), ty = P.W / 2 + (rnd() - .5) * (k < lv.shot ? P.goal - 2 : P.W), tx = k < lv.shot ? gx : ball.x + (me ? -1 : 1) * (4 + rnd() * 26);
      const vx = tx - ball.x, vy = ty - ball.y, v = Math.sqrt(vx * vx + vy * vy) || 1;
      add(b, id, ball.x - vx / v * r, ball.y - vy / v * r, .25 + .75 * rnd());
    }
    // a free kick: the nearest cork was put behind the ball on purpose, so try it straight
    if (m.free) for (let i = 0; i < 9; i++) { const b = B[ids[0]]; add(b, ids[0], ball.x, ball.y + (i % 3 - 1) * .25, .5 + .14 * Math.floor(i / 3)); }
    let at = 0, short = null, si = 0, ci = 0, done = null;
    const step = () => {
      if (at < list.length) { const c = list[at++]; c.s = judge(m, T, c, me, lv, 0, 0); return; }
      if (!short) { short = list.sort((a, b) => b.s - a.s).slice(0, lv.checks ? SHORTLIST : 1); short.forEach(c => { c.n = 1; c.g = c.s >= GOAL ? 1 : 0; }); }
      if (lv.checks && si < short.length) {
        // would it still work if the hand slips a little?
        const c = short[si], t = (ci / (lv.checks - 1) - .5) * 2.4, s = judge(m, T, c, me, lv, t * lv.aim, (ci % 2 ? 1 : -1) * lv.power * .6);
        c.s += s; c.n++; if (s >= GOAL) c.g++;
        if (++ci >= lv.checks) { ci = 0; si++; }
        return;
      }
      short.sort((a, b) => b.s / b.n - a.s / a.n);
      const c = short[0], a = (rnd() + rnd() - 1) * 2 * lv.aim, co = 1 - a * a / 2;
      done = { id: c.id, dx: c.dx * co - c.dy * a, dy: c.dy * co + c.dx * a, p: Math.min(1, Math.max(.06, c.p + (rnd() + rnd() - 1) * 2 * lv.power)),
        // call set only for a real chance
        shoot: c.g / c.n >= .3 };
    };
    return {
      work(ms) { const t0 = Date.now(); while (!done && Date.now() - t0 < ms) step(); return !!done; },
      get move() { return done; }
    };
  }

  // In a shootout it picks a spot in the goal before the keeper moves, and never looks at where the keeper went.
  // That leaves the person in goal a real guess to make.
  function penalty(m, level, T, rnd) {
    const lv = LEVELS[level] || LEVELS.medium, me = m.turn, B = m.world.bodies, ball = B[S.ballOf(m.world)], b = B[m.kicker], gx = me ? 0 : P.L, r = b.r + ball.r, k = B.findIndex(c => c.team === 1 - me);
    rnd = rnd || Math.random; M.sync(m);
    const spot = P.W / 2 + (rnd() < .2 ? 0 : (rnd() < .5 ? -1 : 1) * 3.4); let best = null, n = 0, done = null;
    const step = () => {
      if (n++ < 60) {
        const vx = gx - ball.x, vy = (rnd() - .5) * 16, v = Math.sqrt(vx * vx + vy * vy), dx = ball.x - vx / v * r - b.x, dy = ball.y - vy / v * r - b.y, d = Math.sqrt(dx * dx + dy * dy), p = .6 + .35 * rnd(), w = S.clone(m.world);
        w.bodies[k].x = P.L / 2; w.bodies[k].y = -3; // an empty goal
        if (!S.flick(w, m.kicker, dx / d, dy / d, p, T)) return;
        const o = w.bodies[S.ballOf(w)]; let y = null, i = 0; while (S.step(w, T, null, 'restart') && ++i < 6000) if (y === null && Math.abs(gx - o.x) < 1) y = o.y;
        if (w.result && w.result.type === 'goal' && y !== null && (!best || Math.abs(y - spot) < best.e)) best = { e: Math.abs(y - spot), dx: dx / d, dy: dy / d, p };
        return;
      }
      if (!best) best = { dx: gx > b.x ? 1 : -1, dy: 0, p: .7 };
      const a = (rnd() + rnd() - 1) * lv.aim, co = 1 - a * a / 2;
      done = { id: m.kicker, dx: best.dx * co - best.dy * a, dy: best.dy * co + best.dx * a, p: Math.min(1, best.p + (rnd() + rnd() - 1) * lv.power), shoot: false };
    };
    return { work(ms) { const t0 = Date.now(); while (!done && Date.now() - t0 < ms) step(); return !!done; }, get move() { return done; } };
  }

  // Where to stand when the other side calls set: on the line from the ball to the goal.
  function keeperSpot(m, level, rnd) {
    const lv = LEVELS[level] || LEVELS.medium, t = 1 - m.turn, w = m.world, ball = w.bodies[S.ballOf(w)], gx = t ? P.L : 0, out = m.mode === 'pens' ? .8 : m.penalty ? 0 : 2.6;
    const x = gx + (t ? -1 : 1) * out, d = Math.abs(ball.x - gx) || 1, f = Math.min(1, out / d);
    return { x, y: P.W / 2 + (ball.y - P.W / 2) * f + ((rnd || Math.random)() - .5) * 2 * lv.keeper };
  }

  // Free kick against us: a wall on the way to the near half of the goal, the keeper in the other half.
  function wallPlan(m, level, rnd) {
    const lv = LEVELS[level] || LEVELS.medium, t = m.free.by, c = M.copy(m), B = c.world.bodies, ball = B[S.ballOf(c.world)], gx = t ? P.L : 0, mid = P.W / 2, side = ball.y < mid ? -1 : 1, list = [];
    rnd = rnd || Math.random;
    const put = (id, x, y) => { if (M.place(c, id, x, y)) list.push([id, B[id].x, B[id].y]); };
    const far = Math.abs(gx - ball.x), k = M.keeperOf(m, t);
    if (far < 42) {
      const vx = gx - ball.x, vy = mid + side * P.goal / 4 - ball.y, v = Math.sqrt(vx * vx + vy * vy), ux = vx / v, uy = vy / v, D = M.WALL + .3;
      const n = level === 'easy' ? 2 : M.FREE, slip = (rnd() - .5) * lv.keeper;
      for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * (2 * S.CAP_R + M.GAP + .05) + slip, x = ball.x + ux * D - uy * o, y = ball.y + uy * D + ux * o; let id = -1, best = 1e9;
        B.forEach((b, j) => { const d = (b.x - x) * (b.x - x) + (b.y - y) * (b.y - y); if (b.team === t && j !== k && !list.some(a => a[0] === j) && d < best) { best = d; id = j; } });
        if (id >= 0) put(id, x, y);
      }
    }
    put(k, gx + (t ? -1 : 1) * 2.2, mid - side * (far < 42 ? 1.8 : 0) + (rnd() - .5) * 2 * lv.keeper);
    return list;
  }
  // Our free kick: put the nearest cork behind the ball, on the line that works best. Sliced like think().
  function kickPlan(m, level, T, rnd) {
    const lv = LEVELS[level] || LEVELS.medium, me = m.turn, B = m.world.bodies, ball = B[S.ballOf(m.world)], k = M.keeperOf(m, me), gx = me ? 0 : P.L, tries = []; let id = -1, near = 1e9, best = null, at = 0, done = null;
    rnd = rnd || Math.random; M.sync(m);
    B.forEach((b, i) => { const d = (b.x - ball.x) * (b.x - ball.x) + (b.y - ball.y) * (b.y - ball.y); if (b.team === me && i !== k && d < near) { near = d; id = i; } });
    const aims = []; for (let i = 0; i < 9; i++) aims.push([gx, P.W / 2 + (i - 4) * 1.1]);
    for (const y of [-14, -7, 7, 14]) aims.push([ball.x + (me ? -14 : 14), Math.min(P.W - 3, Math.max(3, ball.y + y))]);
    const some = level === 'easy' ? [aims[Math.floor(rnd() * 9)]] : aims;
    for (const [x, y] of some) for (const p of [.5, .64, .78]) tries.push([x, y, p]);
    const step = () => {
      if (at >= tries.length) { done = best ? [best.a] : []; return; }
      const [tx, ty, p] = tries[at++], vx = tx - ball.x, vy = ty - ball.y, v = Math.sqrt(vx * vx + vy * vy) || 1, c = M.copy(m);
      if (!M.place(c, id, ball.x - vx / v * 4.2, ball.y - vy / v * 4.2)) return;
      const b = c.world.bodies[id], dx = ball.x - b.x, dy = ball.y - b.y, s = judge(c, T, { id, dx, dy, p }, me, lv, 0, 0) + rnd();
      if (!best || s > best.s) best = { s, a: [id, b.x, b.y] };
    };
    return { work(ms) { const t0 = Date.now(); while (!done && Date.now() - t0 < ms) step(); return !!done; }, get move() { return done; } };
  }

  root.AI = { LEVELS, think, keeperSpot, wallPlan, kickPlan };
})(typeof globalThis !== 'undefined' ? globalThis : this);
