/* Counters Soccer: the short film behind the title. Six moments from real computer matches, played again by the real
   physics (sim.js) and shot like a film: every shot has its own camera and there is a cut between them. */
(function (root) {
  'use strict';
  const S = root.Sim, P = S.PITCH;
  // b: where the 16 corks and the ball stand. f: the flick, as [cork, dx, dy, power]
  const PLAYS = [
    { b: [[2.6,19],[10,11.5],[10,26.5],[18,6.5],[18,19],[18,31.5],[25,13.8],[25,24.2],[57.4,19],[50,26.5],[50,11.5],[42,31.5],[42,19],[42,6.5],[35,24.2],[35,13.8],[30,19]], f: [4,0.9918,-0.1275,0.96] },
    { b: [[2.6,19],[10,11.5],[13.47,26.89],[18,6.5],[37.94,17.63],[44.39,36.73],[25,13.8],[4.95,36.08],[57.4,19],[22.36,38.12],[50,11.5],[46.11,29.18],[59.68,27.83],[42,6.5],[35,24.2],[38.28,10.28],[16.6,19.45]], f: [14,-0.9705,-0.2411,0.94] },
    { b: [[2.6,19],[44.56,11.75],[38.54,30.07],[23.47,16.62],[41.31,39.75],[44.45,28.03],[44.42,15.15],[55.06,33.15],[61.93,31.4],[45.15,30.99],[62.17,22.95],[46.66,40.97],[45.16,19.23],[27.83,10.03],[40.39,24.55],[40.75,11.32],[41.82,27.53]], f: [8,-0.9836,-0.1804,0.93] },
    { b: [[45.99,-0.72],[42.45,3.33],[51.77,41.45],[0.13,22.33],[35.01,1.61],[18,31.5],[37.15,38.69],[35.34,33.23],[51.62,-0.52],[45.29,2.19],[0.29,32.17],[-3.46,35.39],[63.03,28.53],[39.83,9.02],[30.63,1.68],[37.99,27.21],[49.31,0.78]], f: [0,0.9054,0.4246,0.75] },
    { b: [[57.28,8.77],[48.83,39.18],[10,26.5],[63.03,-0.74],[30.94,15.11],[18,31.5],[62.25,27.63],[51.66,1.74],[47.53,-2.74],[35.93,21.31],[45.79,21.86],[42,31.5],[37.61,16.91],[1.42,3.01],[29.57,26.21],[55.37,34.2],[52.15,33.43]], f: [1,0.5379,-0.843,0.81] },
    { b: [[26.47,27.87],[21.92,8.57],[10,26.5],[39.59,11.45],[35.49,-1.26],[18,31.5],[44.18,12.63],[35.5,20.48],[57.4,19],[37.69,5.06],[45.4,-1.27],[42,31.5],[54.06,13.06],[41.48,-2.39],[33.34,30.37],[42.93,18.38],[23.34,10.62]], f: [9,-0.928,0.3726,0.97] }
  ];
  /* One camera for each play, in centimetres from the centre spot: x along the pitch, y up, z towards the viewer.
     p moves from its first place to its second, t is what it looks at, ball is how closely it follows the ball (0 to 1). */
  const SHOTS = [
    { p: [[-34, 30, 46], [-8, 22, 46]], t: [[2, 0, 0], [6, 0, 0]], ball: .6 },
    { p: [[-52, 20, 13], [-46, 15, 9]], t: [[-16, 0, 0], [-27, 0, 0]], ball: .75 },
    { p: [[26, 13, 36], [-6, 11, 34]], t: [[8, 0, 4], [0, 0, 0]], ball: .95 },
    { p: [[2, 17, 10], [12, 11, 12]], t: [[24, 0, -10], [29, 0, 0]], ball: .7 },
    { p: [[51, 19, -13], [45, 14, -11]], t: [[20, 0, 8], [28, 0, 1]], ball: .75 },
    { p: [[8, 10, -30], [-10, 13, 24]], t: [[-6, 0, -4], [-28, 0, 0]], ball: .92 }
  ];
  const LEAD = .55, PULL = .65, AFTER = .9, FADE = .22, mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u), ease = u => u * u * (3 - 2 * u);

  // h: { flicked(cork, dx, dy, p, id), knock(event, world), goal() }
  root.Film = function (h) {
    let n = 0, w = null, t = 0, acc = 0, gone = false, end = 0, eye = null, long = 3.6;
    function cut(i) { n = i % PLAYS.length; w = S.newWorld(8, 'double'); w.bodies.forEach((b, k) => { [b.x, b.y] = PLAYS[n].b[k]; }); t = acc = end = 0; gone = false; eye = null; long = 3.6; }
    return {
      get world() { return w; }, get shot() { return n; }, cut, stop() { w = null; },
      // the pull before the flick, for the hand
      get arm() { const [id, dx, dy, p] = PLAYS[n].f, u = Math.min(1, Math.max(0, (t - LEAD) / PULL)); return w && !gone && u > 0 ? { b: w.bodies[id], dx, dy, p: p * (1 - (1 - u) ** 2) } : null; },
      get dim() { return Math.max(0, 1 - t / FADE, end ? 1 - (AFTER - (t - end)) / FADE : 0); },
      tick(dt) {
        if (!w) cut(0); t += dt; const [id, dx, dy, p] = PLAYS[n].f, ball = w.bodies[w.bodies.length - 1];
        if (!gone && t > LEAD + PULL + .12) { gone = true; h.flicked(w.bodies[id], dx, dy, p, id); S.flick(w, id, dx, dy, p, S.TUNE); }
        else if (gone && !end) {
          // the last bit of the way to goal is in slow motion
          const near = Math.min(ball.x, P.L - ball.x) < 9 && Math.abs(ball.y - P.W / 2) < 9 && Math.hypot(ball.vx, ball.vy) > 6; acc += dt * (near ? .45 : .85); const ev = []; let go = true;
          while (acc >= S.DT && go) { acc -= S.DT; go = S.step(w, S.TUNE, ev, 'restart'); } for (const e of ev) h.knock(e, w);
          if (!go) { end = t; if (w.result && w.result.type === 'goal') h.goal(); }
        }
        if (end && t - end > AFTER) { cut(n + 1); return; }
        // the camera drifts all through the shot and leans after the ball without jerking
        const s = SHOTS[n], u = ease(Math.min(1, t / long)), at = [ball.x - P.L / 2, 0, ball.y - P.W / 2]; if (!eye) eye = at; else eye = mix(eye, at, 1 - Math.exp(-dt * 6));
        this.cam = { p: mix(s.p[0], s.p[1], u), t: mix(mix(s.t[0], s.t[1], u), eye, s.ball) };
      }
    };
  };
  Object.assign(root.Film, { PLAYS, SHOTS });
})(typeof globalThis !== 'undefined' ? globalThis : this);
