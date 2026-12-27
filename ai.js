/* Mineral Cork: the computer opponent. No drawing.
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
    const lv = LEVELS[level] || LEVELS.medium, me = m.turn, B = m.world.bodies, ball = B[S.ballOf(m.world)], list = [], gx = me ? 0 : P.L;
    rnd = rnd || Math.random; M.sync(m);
    const add = (b, id, tx, ty, p) => { const dx = tx - b.x, dy = ty - b.y, d = Math.sqrt(dx * dx + dy * dy); if (d > .01) list.push({ id, dx: dx / d, dy: dy / d, p }); };
    const ids = []; B.forEach((b, i) => { if (b.team === me) ids.push(i); });
    // nearer caps get more of the tries
    ids.sort((a, b) => Math.hypot(B[a].x - ball.x, B[a].y - ball.y) - Math.hypot(B[b].x - ball.x, B[b].y - ball.y));
    for (let i = 0; i < lv.tries; i++) {
      const id = ids[Math.floor(rnd() * rnd() * ids.length)], b = B[id], r = b.r + ball.r;
      // where the ball should go: the goal mouth, up the pitch, or anywhere
      const k = rnd(), ty = P.W / 2 + (rnd() - .5) * (k < lv.shot ? P.goal - 2 : P.W), tx = k < lv.shot ? gx : ball.x + (me ? -1 : 1) * (4 + rnd() * 26);
      const vx = tx - ball.x, vy = ty - ball.y, v = Math.sqrt(vx * vx + vy * vy) || 1;
      add(b, id, ball.x - vx / v * r, ball.y - vy / v * r, .25 + .75 * rnd());
    }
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

  // Where to stand when the other side calls set: on the line from the ball to the goal.
  function keeperSpot(m, level, rnd) {
    const lv = LEVELS[level] || LEVELS.medium, t = 1 - m.turn, w = m.world, ball = w.bodies[S.ballOf(w)], gx = t ? P.L : 0, out = m.penalty ? 0 : 2.6;
    const x = gx + (t ? -1 : 1) * out, d = Math.abs(ball.x - gx) || 1, f = Math.min(1, out / d);
    return { x, y: P.W / 2 + (ball.y - P.W / 2) * f + ((rnd || Math.random)() - .5) * 2 * lv.keeper };
  }

  root.AI = { LEVELS, think, keeperSpot };
})(typeof globalThis !== 'undefined' ? globalThis : this);
