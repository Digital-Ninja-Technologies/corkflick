/* Counters Soccer: playing a friend by link. The match itself lives in a match room (see rooms/);
   this file keeps the line to it open and turns the pitch round, so each player sees their own team on their own side.
   No drawing: index.html shows what comes out of here. */
(function (root) {
  'use strict';
  const S = root.Sim, P = S.PITCH;

  /* ---------- the same match seen from the other side ---------- */
  const other = t => t === 0 || t === 1 ? 1 - t : t;
  const turnId = (i, n) => i >= 0 && i < 2 * n ? (i + n) % (2 * n) : i;
  const half = w => (w.bodies.length - 1) / 2;
  const body = b => ({ ...b, team: other(b.team), x: P.L - b.x, y: P.W - b.y, vx: -b.vx, vy: -b.vy, a: b.a + Math.PI });
  function result(r) { if (!r) return r; const o = { ...r }; for (const k of ['team', 'scorer', 'side']) if (k in o) o[k] = other(o[k]); if ('x' in o) { o.x = P.L - o.x; o.y = P.W - o.y; } return o; }
  function world(w) {
    const n = half(w), B = w.bodies.map(body);
    return { ...w, bodies: [...B.slice(n, 2 * n), ...B.slice(0, n), B[2 * n]], lastTouch: other(w.lastTouch), by: other(w.by), cover: w.cover == null ? w.cover : turnId(w.cover, n), result: result(w.result) };
  }
  const swap = a => [a[1], a[0]];
  const match = m => ({ ...m, world: world(m.world), score: swap(m.score), kicks: swap(m.kicks), form: m.form ? swap(m.form) : null, free: m.free ? { by: other(m.free.by), moved: m.free.moved.map(([i, x, y]) => [turnId(i, half(m.world)), P.L - x, P.W - y]) } : null, turn: other(m.turn), first: other(m.first), winner: other(m.winner) });
  const say = s => { const o = { ...s }; if ('team' in o) o.team = other(o.team); return o; };

  /* ---------- the line to the room ---------- */
  // h.path: 'room' for a match, 'cup' for a tournament. h.store: where this browser remembers it, null for nowhere
  root.Friend = function (h) {
    const KEY = h.store === undefined ? 'mineral-cork-friend' : h.store, path = h.path || 'room';
    const http = h.rooms, live = http.replace(/^http/, 'ws');
    let ws = null, room = null, wanted = false, tries = 0, timer = null, beat = null, heard = 0;
    try { room = KEY && JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* no storage */ }
    if (room && !(typeof room.code === 'string' && typeof room.key === 'string')) room = null;
    const keep = r => { room = r; if (KEY) try { r ? localStorage.setItem(KEY, JSON.stringify(r)) : localStorage.removeItem(KEY); } catch (e) { /* no storage */ } };
    const secret = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    const quiet = () => { clearTimeout(timer); clearInterval(beat); const w = ws; ws = null; if (w) { w.onopen = w.onmessage = w.onclose = null; try { w.close(1000); } catch (e) { /* closing */ } } };
    async function ask(path, method) {
      const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000);
      try { const r = await fetch(http + path, { method: method || 'GET', signal: stop.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); }
    }
    function open() {
      quiet(); if (!room || !wanted) return;
      const w = ws = new WebSocket(`${live}/${path}/${room.code}/ws?k=${room.key}`); heard = Date.now();
      w.onopen = () => { w.send(JSON.stringify({ t: 'hello', club: h.club(), form: h.form() })); };
      w.onmessage = e => { heard = Date.now(); if (e.data === 'pong') return; let v; try { v = JSON.parse(e.data); } catch (_) { return; } if (v.t === 'state') { tries = 0; if (room.seat !== v.seat) keep({ ...room, seat: v.seat }); } h.hear(v); };
      w.onclose = e => {
        if (ws !== w) return; quiet();
        if (e.code === 4000 || e.code === 4001) { wanted = false; if (e.code === 4000) keep(null); h.ended(e.reason); return; }
        h.lost(); timer = setTimeout(open, Math.min(8000, 700 * 2 ** tries++));
      };
      // phones drop quiet lines without telling anybody, so knock now and then
      beat = setInterval(check, 5000);
    }
    let knocked = 0;
    function check() {
      if (!ws) return; const now = Date.now();
      if (now - heard > 22000 || ws.readyState === 0 && now - heard > 12000) { const w = ws; quiet(); w.close(); h.lost(); timer = setTimeout(open, 300); return; }
      if (now - heard > 12000 && now - knocked > 4000 && ws.readyState === 1) { knocked = now; ws.send('ping'); }
    }
    const wake = () => { if (!wanted || document.hidden) return; if (!ws) { clearTimeout(timer); tries = 0; open(); } else if (Date.now() - heard > 12000) { heard = Math.max(heard, Date.now() - 18000); knocked = 0; check(); } };
    addEventListener('online', wake); document.addEventListener('visibilitychange', wake);
    addEventListener('offline', () => { if (wanted) { quiet(); h.lost(); timer = setTimeout(open, 3000); } });

    return {
      get room() { return room; },
      async create() { const r = await ask(path === 'cup' ? '/cup/new' : '/new', 'POST'); keep({ code: r.code, key: secret(), seat: 0 }); return r.code; },
      look: c => ask(`/${path}/${c}`),
      sit(r) { keep(r); }, // a seat somebody else gave us, such as a match in a tournament
      take(c) { if (!room || room.code !== c) keep({ code: c, key: secret() }); },
      forget() { keep(null); },
      open() { wanted = true; tries = 0; open(); },
      close() { wanted = false; quiet(); },
      send(v) { if (!ws || ws.readyState !== 1) return false; ws.send(JSON.stringify(v)); return true; },
      drop() { if (ws) ws.close(3000); } // used by the tests
    };
  };
  Object.assign(root.Friend, { match, world, body, say, result, turnId, other });
})(typeof globalThis !== 'undefined' ? globalThis : this);
