/* Counters Soccer: how a tournament runs. No drawing and no network.
   The tournament room and the game both use this file, so everybody sees the same tables.
   Four players go straight to the semi-finals. Five or more play in groups first. */
(function (root) {
  'use strict';
  const MIN = 4, MAX = 16;
  // how many groups for how many players. One or two groups lead to semi-finals, three or four to quarter-finals.
  const groupsFor = n => n < 5 ? 0 : n < 6 ? 1 : n < 9 ? 2 : n < 12 ? 3 : 4;
  const plan = n => { const g = groupsFor(n); return { groups: g, next: g > 2 ? 'q' : 's' }; };
  const shuffle = (a, rnd) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // Everybody in a group meets once, in rounds, so nobody plays twice before the others have played.
  function rounds(ids) {
    const a = ids.length % 2 ? [...ids, null] : ids.slice(), n = a.length, out = [];
    for (let r = 0; r < n - 1; r++) { for (let i = 0; i < n / 2; i++) { const p = a[i], q = a[n - 1 - i]; if (p != null && q != null) out.push(r % 2 ? [q, p] : [p, q]); } a.splice(1, 0, a.pop()); }
    return out;
  }
  // c: { n, out: [did player i leave], groups: [[player]], games: [{ id, r, g, a, b, s, w, walk }], champ }
  // r is the round: g group, q quarter-final, s semi-final, f final. w is the winner, -1 for a draw, null when not played yet.
  function start(n, rnd = Math.random, out = []) {
    if (!(n >= MIN && n <= MAX)) return null;
    const ids = shuffle([...Array(n).keys()], rnd), k = groupsFor(n), c = { n, out: [...Array(n).keys()].map(i => !!out[i]), groups: [], games: [], champ: null };
    if (!k) { add(c, 's', ids[0], ids[1]); add(c, 's', ids[2], ids[3]); }
    else { for (let g = 0; g < k; g++) c.groups.push(ids.filter((_, i) => i % k === g)); c.groups.forEach((l, g) => rounds(l).forEach(([a, b]) => add(c, 'g', a, b, g))); }
    return onward(c);
  }
  function add(c, r, a, b, g = null) { c.games.push({ id: c.games.length, r, g, a, b, s: null, w: null, walk: false }); }

  // Three points for a win, one for a draw. Then goal difference, goals scored, and the order of the draw. Players who left go last.
  function table(c, g) {
    const rows = c.groups[g].map((p, i) => ({ p, i, out: c.out[p], played: 0, won: 0, drawn: 0, lost: 0, f: 0, a: 0, pts: 0 }));
    for (const m of c.games) if (m.r === 'g' && m.g === g && m.w !== null) for (const [p, mine, other] of [[m.a, 0, 1], [m.b, 1, 0]]) {
      const t = rows.find(x => x.p === p); t.played++; t.f += m.s[mine]; t.a += m.s[other];
      if (m.w === p) { t.won++; t.pts += 3; } else if (m.w < 0) { t.drawn++; t.pts++; } else t.lost++;
    }
    return rows.sort((x, y) => x.out - y.out || y.pts - x.pts || (y.f - y.a) - (x.f - x.a) || y.f - x.f || x.i - y.i);
  }
  // who goes through from the groups, as pairs in the order of the knockout
  function qualify(c) {
    const T = c.groups.map((_, g) => table(c, g).map(t => ({ ...t, g })));
    if (T.length === 1) return [[T[0][0], T[0][3]], [T[0][1], T[0][2]]];
    if (T.length === 2) return [[T[0][0], T[1][1]], [T[1][0], T[0][1]]];
    if (T.length === 4) return [[T[0][0], T[1][1]], [T[2][0], T[3][1]], [T[1][0], T[0][1]], [T[3][0], T[2][1]]];
    // three groups: the first two and the two best thirds. Groups can differ in size, so compare points per match.
    const per = t => t.played ? [t.pts / t.played, (t.f - t.a) / t.played, t.f / t.played] : [0, 0, 0];
    const best = l => l.sort((x, y) => { const a = per(x), b = per(y); return x.out - y.out || b[0] - a[0] || b[1] - a[1] || b[2] - a[2] || x.g - y.g; });
    const [one, two, three] = [0, 1, 2].map(i => best(T.map(t => t[i]))), seed = [...one, ...two, ...three.slice(0, 2)], low = seed.slice(4);
    // 1 v 8, 4 v 5, 2 v 7, 3 v 6, moved as little as needed so that nobody meets their own group again
    let pick = null, cost = 1e9; const want = [3, 0, 2, 1], top = [0, 3, 1, 2];
    const each = (left, got) => { if (!left.length) { const v = got.reduce((s, x, i) => s + (low[x].g === seed[top[i]].g ? 100 : 0) + Math.abs(x - want[i]), 0); if (v < cost) { cost = v; pick = got; } return; } for (const x of left) each(left.filter(y => y !== x), [...got, x]); };
    each([0, 1, 2, 3], []); return top.map((t, i) => [seed[t], low[pick[i]]]);
  }
  const done = (c, r) => { const l = c.games.filter(m => m.r === r); return l.length > 0 && l.every(m => m.w !== null); };
  // Settle matches of players who left, then open the next round when a round is complete.
  function onward(c) {
    for (; ;) {
      for (const m of c.games) if (m.w === null && (c.out[m.a] || c.out[m.b])) {
        const both = c.out[m.a] && c.out[m.b]; m.walk = true;
        if (both) { m.s = [0, 0]; m.w = m.r === 'g' ? -1 : m.a; } else { m.w = c.out[m.a] ? m.b : m.a; m.s = m.w === m.a ? [3, 0] : [0, 3]; }
      }
      const has = r => c.games.some(m => m.r === r), won = r => c.games.filter(m => m.r === r).map(m => m.w);
      if (has('f')) { if (done(c, 'f')) c.champ = c.games.find(m => m.r === 'f').w; return c; }
      if (has('s')) { if (!done(c, 's')) return c; add(c, 'f', ...won('s')); }
      else if (has('q')) { if (!done(c, 'q')) return c; const w = won('q'); add(c, 's', w[0], w[1]); add(c, 's', w[2], w[3]); }
      else { if (!done(c, 'g')) return c; const l = qualify(c); for (const [x, y] of l) add(c, l.length > 2 ? 'q' : 's', x.p, y.p); }
    }
  }
  // A finished match. s is the score of a and of b. False if it was settled already or makes no sense.
  function result(c, id, s, w) {
    const m = c.games[id]; if (!m || m.w !== null || !Array.isArray(s) || !s.every(x => Number.isInteger(x) && x >= 0 && x < 100)) return false;
    if (w !== m.a && w !== m.b && !(w === -1 && m.r === 'g')) return false;
    m.s = [s[0], s[1]]; m.w = w; onward(c); return true;
  }
  // A win without playing, 3-0
  function award(c, id, w) { const m = c.games[id]; if (!m || m.w !== null || w !== m.a && w !== m.b) return false; m.walk = true; return result(c, id, w === m.a ? [3, 0] : [0, 3], w); }
  function leave(c, p) { if (c.out[p] || c.champ !== null) return false; c.out[p] = true; onward(c); return true; }
  const open = (c, p) => c.games.filter(m => m.w === null && (m.a === p || m.b === p));
  const stage = c => c.champ !== null ? 'over' : c.games[c.games.length - 1].r;
  // is this player still in it: can they get another match?
  function alive(c, p) { if (c.out[p] || c.champ !== null) return false; if (open(c, p).length) return true; const r = stage(c); return r === 'g' || c.games.some(m => m.r === r && m.w === p) || c.games.some(m => m.r === r && m.w === null && (m.a === p || m.b === p)); }

  root.Cup = { MIN, MAX, plan, start, table, result, award, leave, open, stage, alive };
})(typeof globalThis !== 'undefined' ? globalThis : this);
