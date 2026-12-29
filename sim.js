/* Counters Soccer: physics. No drawing, no page access, no randomness.
   Units are centimetres, seconds, and "one cap" for mass. Object sizes follow
   the asset table in the design document (30 mm cap, 20 mm ball, 110 mm goal).
   Only + - * / and Math.sqrt are used, so the same flick from the same position
   gives the same result every time. Whatever draws the game (canvas, Phaser,
   Three.js) can sit on top of this file. */
(function (root) {
  'use strict';

  const PITCH = { L: 60, W: 38, goal: 11, depth: 4, run: 5, post: 0.35, circle: 6, boxL: 8, boxW: 20 };
  const CAP_R = 1.5, BALL_R = 1.0, DT = 1 / 480, STOP = 0.4;

  // Every number that changes how a flick feels.
  const TUNE = {
    power: 120,      // cap speed at a full pull, cm/s
    capSlide: 112,   // how fast a sliding cap loses speed, cm/s²
    capBounce: 0.55, // cap against cap, 0 = dead, 1 = perfect
    ballWeight: 0.35,// ball mass compared with one cap
    ballRoll: 90,    // how fast the ball loses speed, cm/s²
    ballDrag: 0.7,   // extra slowing at high speed, per second
    ballBounce: 0.3, // ball against cap
    // Foul trial. This is flat physics, so a cork can't really climb or tip over.
    // Instead a square hit above these speeds (cm/s) counts as covering or flipping.
    coverAt: 104,    // cork hits the ball
    flipAt: 96,      // cork hits an opponent; a doubled keeper needs twice this
    kerbBounce: 0.45 // anything against the kerb
  };

  // Where each side lines up, keeper first, then from the back to the front. The first of each size is the usual one.
  // 8 a side is the design document's proposal; 11 is what players remember. The shapes themselves are ours.
  const K0 = [2.6, 19], TWO = [[25, 13.8], [25, 24.2]], WIDE = [[25, 8.5], [23, 19], [25, 29.5]], BACK3 = [[10, 9], [10, 19], [10, 29]], FOUR = [[18, 5], [17, 14.5], [17, 23.5], [18, 33]];
  const FORMATIONS = {
    8: {
      '2-3-2': [K0, [10, 11.5], [10, 26.5], [18, 6.5], [18, 19], [18, 31.5], ...TWO],
      '3-3-1': [K0, ...BACK3, [18, 8.5], [18, 19], [18, 29.5], [23, 19]],
      '3-2-2': [K0, ...BACK3, [18, 12.5], [18, 25.5], ...TWO],
      '2-4-1': [K0, [10, 11.5], [10, 26.5], ...FOUR, [23, 19]],
      '2-2-3': [K0, [10, 13.5], [10, 24.5], [18, 9], [18, 29], ...WIDE]
    },
    11: {
      '4-4-2': [K0, [10, 5], [9, 14], [9, 24], [10, 33], ...FOUR, ...TWO],
      '5-3-2': [K0, [11, 4], [9, 11.5], [9, 19], [9, 26.5], [11, 34], [18, 9], [18, 19], [18, 29], ...TWO],
      '3-5-2': [K0, ...BACK3, [19, 4], [18, 11.5], [17, 19], [18, 26.5], [19, 34], ...TWO],
      '4-3-3': [K0, [10, 5], [9, 14], [9, 24], [10, 33], [17, 10], [17, 19], [17, 28], ...WIDE],
      '3-4-3': [K0, ...BACK3, ...FOUR, ...WIDE]
    }
  };
  const formsOf = size => FORMATIONS[size] || FORMATIONS[8];
  // A formation's name if it exists for this size, or the usual one.
  const formOr = (size, f) => { const F = formsOf(size); return typeof f === 'string' && Object.keys(F).includes(f) ? f : Object.keys(F)[0]; };

  // keeper: 'double' = two corks hammered together, so it is heavier; 'same' = like the rest.
  // forms: the formation of each side, by name.
  function newWorld(size, keeper, forms) {
    const b = [], F = formsOf(size);
    for (let t = 0; t < 2; t++) F[formOr(size, forms && forms[t])].forEach(([x, y], n) =>
      b.push({ team: t, n: n + 1, m: n === 0 && keeper !== 'same' ? 2 : 1, x: t ? PITCH.L - x : x, y: t ? PITCH.W - y : y, vx: 0, vy: 0, a: 0, w: 0, r: CAP_R }));
    b.push({ team: -1, x: PITCH.L / 2, y: PITCH.W / 2, vx: 0, vy: 0, a: 0, w: 0, r: BALL_R });
    return { bodies: b, lastTouch: -1, result: null };
  }
  const ballOf = w => w.bodies.length - 1; // the ball is always last
  const clone = w => ({ bodies: w.bodies.map(b => ({ ...b })), lastTouch: w.lastTouch, result: w.result && { ...w.result }, fouls: w.fouls, by: w.by, cover: w.cover });

  // Fixed things: posts are circles, nets are thin walls behind each goal line.
  const g0 = (PITCH.W - PITCH.goal) / 2, g1 = (PITCH.W + PITCH.goal) / 2;
  const POSTS = [[0, g0], [0, g1], [PITCH.L, g0], [PITCH.L, g1]];
  const NETS = [];
  for (const [x, d] of [[0, -PITCH.depth], [PITCH.L, PITCH.depth]])
    NETS.push([x, g0, x + d, g0], [x, g1, x + d, g1], [x + d, g0, x + d, g1]);

  function pair(a, b, ma, mb, e, ev, kind) {
    const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, R = a.r + b.r;
    if (d2 >= R * R || d2 === 0) return false;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, over = R - d, ia = 1 / ma, ib = 1 / mb, s = ia + ib;
    a.x -= nx * over * ia / s; a.y -= ny * over * ia / s;
    b.x += nx * over * ib / s; b.y += ny * over * ib / s;
    const rvx = b.vx - a.vx, rvy = b.vy - a.vy, vn = rvx * nx + rvy * ny;
    if (vn >= 0) return true;
    const j = -(1 + (vn < -4 ? e : 0)) * vn / s;
    // A little grip at the rim, so glancing hits spin the caps.
    const vt = -rvx * ny + rvy * nx - (a.w * a.r + b.w * b.r);
    let jt = -vt / (3 * s); const lim = 0.18 * j;
    jt = jt > lim ? lim : jt < -lim ? -lim : jt;
    a.vx -= (nx * j - ny * jt) * ia; a.vy -= (ny * j + nx * jt) * ia;
    b.vx += (nx * j - ny * jt) * ib; b.vy += (ny * j + nx * jt) * ib;
    a.w -= 2 * jt * ia / a.r; b.w -= 2 * jt * ib / b.r;
    if (ev) ev.push({ kind, x: a.x + nx * a.r, y: a.y + ny * a.r, v: -vn, a, b });
    return true;
  }

  // Speed at which two touching things are closing in, 0 if they aren't.
  function closing(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, R = a.r + b.r;
    if (d2 >= R * R || d2 === 0) return 0;
    const v = ((a.vx - b.vx) * dx + (a.vy - b.vy) * dy) / Math.sqrt(d2);
    return v > 0 ? v : 0;
  }
  function foul(w, T, i, j, isBall, ev) {
    const a = w.bodies[i], b = w.bodies[j];
    if (isBall ? a.team !== w.by : a.team === b.team) return;
    const v = closing(a, b); if (!v) return;
    if (isBall) {
      if (v < T.coverAt) return;
      w.result = { type: 'cover', team: w.by, x: b.x, y: b.y }; w.cover = i;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy);
      a.vx = dx / d * 45; a.vy = dy / d * 45; b.vx = b.vy = 0;
      if (ev) ev.push({ kind: 'cover', x: b.x, y: b.y, v, a, b });
    } else {
      const down = a.team === w.by ? b : a;
      if (v < T.flipAt * (down.m || 1)) return;
      down.flip = true; w.result = { type: 'flip', team: w.by, x: down.x, y: down.y };
      if (ev) ev.push({ kind: 'flip', x: down.x, y: down.y, v, a, b });
    }
  }

  function fixed(b, px, py, pr, e, ev, kind) {
    const dx = b.x - px, dy = b.y - py, d2 = dx * dx + dy * dy, R = b.r + pr;
    if (d2 >= R * R || d2 === 0) return;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny;
    b.x = px + nx * R; b.y = py + ny * R;
    if (vn < 0) {
      b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
      if (ev) ev.push({ kind, x: px + nx * pr, y: py + ny * pr, v: -vn, a: b });
    }
  }

  // One tick. judge: false = ignore the lines, 'kerb' = goals only, 'restart' = goals and ball out.
  function step(w, T, ev, judge) {
    const B = w.bodies, BALL = ballOf(w), ball = B[BALL], P = PITCH;
    let moving = false;
    for (const b of B) {
      const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (sp > 0) {
        const isBall = b === ball;
        const n = sp - (isBall ? T.ballRoll + T.ballDrag * sp : T.capSlide) * DT;
        if (n <= STOP) { b.vx = b.vy = 0; }
        else { const k = n / sp; b.vx *= k; b.vy *= k; b.x += b.vx * DT; b.y += b.vy * DT; moving = true; }
      }
      if (b.w !== 0) { const f = 60 * DT; b.w = b.w > f ? b.w - f : b.w < -f ? b.w + f : 0; b.a += b.w * DT; }
    }
    if (w.cover != null) { // the cork slides up over the ball and stops there
      const a = B[w.cover], dx = ball.x - a.x, dy = ball.y - a.y;
      ball.vx = ball.vy = 0;
      if (dx * dx + dy * dy < 0.1 || a.vx * dx + a.vy * dy <= 0) a.vx = a.vy = 0;
    }
    if (!moving) return false;
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const bl = j === BALL;
      if (w.fouls && !w.result) foul(w, T, i, j, bl, ev);
      if (bl && i === w.cover) continue;
      if (pair(B[i], B[j], B[i].m || 1, bl ? T.ballWeight : B[j].m || 1, bl ? T.ballBounce : T.capBounce, ev, bl ? 'ball' : 'cap') && bl && !w.result)
        w.lastTouch = B[i].team;
    }
    for (const b of B) {
      if (b.x < 3 || b.x > P.L - 3) {
        for (const p of POSTS) fixed(b, p[0], p[1], P.post, 0.4, ev, 'post');
        for (const n of NETS) {
          const ex = n[2] - n[0], ey = n[3] - n[1];
          let t = ((b.x - n[0]) * ex + (b.y - n[1]) * ey) / (ex * ex + ey * ey);
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          fixed(b, n[0] + ex * t, n[1] + ey * t, 0.05, 0.05, ev, 'net');
        }
      }
      const lx = -P.run + b.r, hx = P.L + P.run - b.r, ly = -P.run + b.r, hy = P.W + P.run - b.r, e = T.kerbBounce;
      let hit = 0;
      if (b.x < lx) { b.x = lx; if (b.vx < 0) { hit = -b.vx; b.vx *= -e; } }
      else if (b.x > hx) { b.x = hx; if (b.vx > 0) { hit = b.vx; b.vx *= -e; } }
      if (b.y < ly) { b.y = ly; if (b.vy < 0) { hit = -b.vy; b.vy *= -e; } }
      else if (b.y > hy) { b.y = hy; if (b.vy > 0) { hit = b.vy; b.vy *= -e; } }
      if (hit && ev) ev.push({ kind: 'kerb', x: b.x, y: b.y, v: hit, a: b });
    }
    if (judge && !w.result) {
      // The whole ball has to cross the line, as in football.
      const side = ball.x < -ball.r ? 0 : ball.x > P.L + ball.r ? 1 : -1;
      if (side >= 0 && ball.y > g0 && ball.y < g1) w.result = { type: 'goal', scorer: 1 - side };
      else if (judge === 'kerb') { /* play on */ }
      else if (side >= 0) w.result = { type: 'out', line: 'goal', side, x: ball.x, y: ball.y };
      else if (ball.y < -ball.r || ball.y > P.W + ball.r) w.result = { type: 'out', line: 'side', x: ball.x, y: ball.y };
      if (w.result && ev) ev.push({ kind: w.result.type, x: ball.x, y: ball.y, v: 0, a: ball });
    }
    return true;
  }

  // Pull length (0 to 1) to speed. Curved so short pulls give finer control:
  // a quarter pull travels about a tenth of a full one, half a pull about a third.
  const speedFor = (pull, T) => { const p = pull < 0 ? 0 : pull > 1 ? 1 : pull; return T.power * Math.sqrt(p * (0.25 + 0.75 * p)); };

  // dx, dy point where the cap should go; any length.
  function flick(w, id, dx, dy, pull, T) {
    const b = w.bodies[id], d = Math.sqrt(dx * dx + dy * dy);
    if (!b || id === ballOf(w) || !(d > 0) || !(pull > 0)) return false;
    const v = speedFor(pull, T);
    b.vx = dx / d * v; b.vy = dy / d * v;
    w.lastTouch = -1; w.result = null; w.by = b.team; w.cover = null;
    return true;
  }

  // Runs the real physics on a copy up to the first contact, so the guide never lies.
  function preview(w, id, dx, dy, pull, T) {
    const c = clone(w);
    if (!flick(c, id, dx, dy, pull, T)) return null;
    const me = c.bodies[id];
    for (let i = 0; i < 480 * 6; i++) {
      const ev = [];
      const go = step(c, T, ev, false);
      const h = ev.find(e => e.a === me || e.b === me);
      if (h) {
        const o = h.b ? (h.a === me ? h.b : h.a) : null;
        return { x: me.x, y: me.y, hit: h.kind, foul: h.kind === 'cover' || h.kind === 'flip' ? h.kind : null, after: [me.vx, me.vy], other: o && { id: c.bodies.indexOf(o), x: o.x, y: o.y, r: o.r, vx: o.vx, vy: o.vy } };
      }
      if (!go) break;
    }
    return { x: me.x, y: me.y, hit: null };
  }

  const still = w => { for (const b of w.bodies) { b.vx = b.vy = b.w = 0; b.flip = false; } w.cover = null; };

  // Put the ball somewhere and nudge any cap that is in the way.
  function placeBall(w, x, y) {
    const BALL = ballOf(w), ball = w.bodies[BALL], P = PITCH; still(w);
    ball.x = x; ball.y = y;
    for (let n = 0; n < 60; n++) {
      let ok = true;
      for (let i = 0; i < BALL; i++) {
        const a = w.bodies[i];
        for (let j = i + 1; j <= BALL; j++) {
          const b = w.bodies[j], R = a.r + b.r + (j === BALL ? 0.8 : 0.05);
          let ex = b.x - a.x, ey = b.y - a.y, d = Math.sqrt(ex * ex + ey * ey);
          if (d >= R) continue;
          ok = false;
          if (d < 1e-6) { ex = a.x < P.L / 2 ? -1 : 1; ey = 0; d = 1; }
          const o = Math.max(R - Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)), 0) + 0.01, k = j === BALL ? 1 : 0.5;
          a.x -= ex / d * o * k; a.y -= ey / d * o * k;
          if (j !== BALL) { b.x += ex / d * o * k; b.y += ey / d * o * k; }
        }
        a.x = Math.min(P.L + P.run - a.r, Math.max(a.r - P.run, a.x));
        a.y = Math.min(P.W + P.run - a.r, Math.max(a.r - P.run, a.y));
      }
      if (ok) break;
    }
  }

  // Ball at the edge of the box, one kicker behind it, keeper on the line, everyone else moved back.
  function setPenalty(w, team, dist) {
    const P = PITCH, B = w.bodies, gx = team ? 0 : P.L, s = team ? 1 : -1, mid = P.W / 2, from = dist || P.boxL, bx = gx + s * from, zone = from + 8;
    const k = B.findIndex(b => b.team === 1 - team), own = B.findIndex(b => b.team === team);
    let kick = -1, best = 1e9;
    B.forEach((b, i) => { const d = (b.x - bx) * (b.x - bx) + (b.y - mid) * (b.y - mid); if (b.team === team && i !== own && d < best) { best = d; kick = i; } });
    let n = 0;
    B.forEach((b, i) => {
      if (b.team < 0 || i === k || i === kick || (b.x - gx) * s > zone + b.r || Math.abs(b.y - mid) > P.boxW / 2 + 2) return;
      b.x = gx + s * (zone + 2); b.y = mid + (n % 2 ? -1 : 1) * (3 + 3.4 * (n >> 1)); n++;
    });
    B[k].x = gx + s * 1.6; B[k].y = mid;
    B[kick].x = bx + s * 4.2; B[kick].y = mid;
    placeBall(w, bx, mid);
  }

  // Slide a team's keeper to a spot in its own box. Refused if something is in the way.
  function moveKeeper(w, team, x, y, onLine) {
    const k = w.bodies.findIndex(b => b.team === team), a = w.bodies[k], P = PITCH, mid = P.W / 2;
    const out = onLine ? 1.6 : P.boxL;
    x = team ? Math.min(P.L, Math.max(P.L - out, x)) : Math.max(0, Math.min(out, x));
    y = Math.min(mid + P.boxW / 2, Math.max(mid - P.boxW / 2, y));
    const near = (o, r) => (o[0] - x) * (o[0] - x) + (o[1] - y) * (o[1] - y) < (a.r + r) * (a.r + r);
    if (w.bodies.some((b, i) => i !== k && near([b.x, b.y], b.r + 0.1)) || POSTS.some(p => near(p, P.post + 0.05))) return false;
    a.x = x; a.y = y; return true;
  }

  // Is there room for cork `id` at this spot?
  function room(w, id, x, y, gap) {
    const a = w.bodies[id], near = (ox, oy, r) => (ox - x) * (ox - x) + (oy - y) * (oy - y) < r * r;
    return !w.bodies.some((b, i) => i !== id && near(b.x, b.y, a.r + b.r + gap)) && !POSTS.some(p => near(p[0], p[1], a.r + PITCH.post + 0.05));
  }

  // Free kick: move a team's corks at least `dist` from the ball, straight back if there is room, or else a little to the side.
  function clearBall(w, team, dist) {
    const ball = w.bodies[ballOf(w)], P = PITCH, C = 0.98, D = 0.198997487421324; // one turn of about 11 degrees
    w.bodies.forEach((b, i) => {
      if (b.team !== team) return;
      let ux = b.x - ball.x, uy = b.y - ball.y, d = Math.sqrt(ux * ux + uy * uy);
      if (d >= dist) return;
      if (d < 1e-6) { ux = team ? 1 : -1; uy = 0; d = 1; }
      ux /= d; uy /= d; let lx = ux, ly = uy, rx = ux, ry = uy;
      for (let n = 0; n < 60; n++) {
        const left = n % 2, R = dist + 0.01 + (n > 33 ? 3.2 : 0), x = ball.x + (left ? lx : rx) * R, y = ball.y + (left ? ly : ry) * R;
        if (x >= b.r && x <= P.L - b.r && y >= b.r && y <= P.W - b.r && room(w, i, x, y, 0.1)) { b.x = x; b.y = y; return; }
        if (left) { const t = lx * C - ly * D; ly = ly * C + lx * D; lx = t; } else { const t = rx * C + ry * D; ry = ry * C - rx * D; rx = t; }
      }
    });
  }

  root.Sim = { room, clearBall, PITCH, CAP_R, BALL_R, DT, TUNE, ballOf, moveKeeper, POSTS, NETS, g0, g1, formsOf, formOr, newWorld, clone, step, flick, preview, speedFor, still, placeBall, setPenalty };
})(typeof globalThis !== 'undefined' ? globalThis : this);
