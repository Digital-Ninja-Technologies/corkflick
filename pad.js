/* Counters Soccer: playing with a game controller (Xbox, PlayStation, Nintendo and others the browser calls "standard").
   Any connected controller may move whoever's turn it is. This file reads the buttons, walks through the menus and
   turns sticks into aiming; the match itself stays in index.html, reached through `h`. No drawing.

   On the pitch: L1/R1 choose a cork, left stick points it, D-pad left/right turns it finely, D-pad up/down or the triggers
   set the power, A flicks, B cancels, X is the yellow button (Call set, Ready), Menu pauses. */
(function (root) {
  'use strict';
  const A = 0, B = 1, X = 2, L1 = 4, R1 = 5, L2 = 6, R2 = 7, MENU = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
  // what is printed on the buttons. Nintendo swaps A with B and X with Y; the places on the pad stay the same.
  const NAMES = {
    xbox: { a: 'A', b: 'B', x: 'X', l: 'LB', r: 'RB', lt: 'LT', rt: 'RT', menu: 'Menu' },
    ps: { a: '✕', b: '○', x: '□', l: 'L1', r: 'R1', lt: 'L2', rt: 'R2', menu: 'Options' },
    nintendo: { a: 'B', b: 'A', x: 'Y', l: 'L', r: 'R', lt: 'ZL', rt: 'ZR', menu: '+' }
  };
  const kindOf = id => /054c|sony|playstation|dualsense|dualshock|^wireless controller/i.test(id) ? 'ps' : /057e|nintendo|joy-con|^pro controller/i.test(id) ? 'nintendo' : 'xbox';

  root.Pad = function (h) {
    const doc = document.documentElement, $ = i => document.getElementById(i), seen = i => { const e = $(i); return !!e && !e.hidden; };
    let on = false, kind = 'xbox', running = false, was = 0, old = [], held = null, layer = null, ang = 0, pow = .5, turned = 0, spot = null, spotOf = -1, idle = 0;

    function use(k) { if (on && k === kind) return; on = true; kind = k; doc.dataset.pad = k; h.changed(); }
    function leave() { if (!on) return; on = false; delete doc.dataset.pad; layer = null; h.changed(); }

    /* ---------- reading ---------- */
    const pads = () => { try { return [...navigator.getGamepads()].filter(p => p && p.connected && (p.mapping === 'standard' || p.buttons.length >= 10 && p.axes.length >= 2)); } catch (e) { return []; } };
    const stick = (x, y) => { const d = Math.hypot(x, y); return d < .25 ? [0, 0, 0] : [x / d, y / d, Math.min(1, (d - .25) / .7)]; };
    // all controllers together: a button counts if it is down on any of them
    function read() {
      const P = pads(); if (!P.length) return null; const down = Array(17).fill(false), val = Array(17).fill(0); let l = [0, 0, 0], r = [0, 0, 0], who = null;
      for (const p of P) {
        let busy = false; p.buttons.slice(0, 17).forEach((b, i) => { const v = b.pressed ? Math.max(b.value, .6) : b.value; if (v > .5) down[i] = busy = true; val[i] = Math.max(val[i], v); });
        const a = stick(p.axes[0] || 0, p.axes[1] || 0), b = stick(p.axes[2] || 0, p.axes[3] || 0); if (a[2] > l[2]) l = a; if (b[2] > r[2]) r = b; if (busy || a[2] > .3 || b[2] > .3) who = p;
      }
      return { down, val, l, r, who };
    }
    function buzz(strong, ms) { if (!on || h.calm) return; for (const p of pads()) try { const v = p.vibrationActuator; if (v && v.playEffect) { const q = v.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * .7 }); if (q && q.catch) q.catch(() => { }); } } catch (e) { /* no motors */ } }

    /* ---------- menus: the nearest thing in that direction ---------- */
    // the screen on top right now, or null for the pitch itself
    function top() { for (const i of ['acct', 'prize', 'panel', 'title', 'pause', 'over']) if (seen(i)) return $(i); return h.view() === 'home' ? $('home') : null; }
    const face = e => e.type === 'radio' ? e.closest('label') || e : e;
    const things = r => [...r.querySelectorAll('a[href],button,select,input,textarea,summary')].filter(e => !e.disabled && !e.classList.contains('bk') && face(e).getClientRects().length && getComputedStyle(face(e)).visibility !== 'hidden');
    // On an upright phone the page is turned a quarter, so turn the boxes back. The Done row floats over the list: count it as the last thing.
    function box(e) {
      const q = face(e).getBoundingClientRect(), t = doc.classList.contains('turn'), o = t ? { l: q.top, r: q.bottom, t: -q.right, b: -q.left } : { l: q.left, r: q.right, t: q.top, b: q.bottom };
      if (e.closest('.end')) { o.t += 1e4; o.b += 1e4; } return o;
    }
    const gap = (a0, a1, b0, b1) => Math.max(0, b0 - a1, a0 - b1);
    function focus(e) { e.focus({ preventScroll: true }); if (!e.closest('.end')) face(e).scrollIntoView({ block: 'center', inline: 'nearest' }); }
    function move(r, dx, dy) {
      const all = things(r), me = document.activeElement; if (!all.length) return;
      if (!all.includes(me)) { h.tick(); focus(all.find(e => e.checked) || all.find(e => e.matches('.main,.go')) || all[0]); return; }
      if (dx && me.tagName === 'SELECT') { const n = me.selectedIndex + dx; if (n >= 0 && n < me.length) { h.tick(); me.selectedIndex = n; me.dispatchEvent(new Event('change', { bubbles: true })); } return; }
      if (dx && me.type === 'range') { h.tick(); dx > 0 ? me.stepUp() : me.stepDown(); for (const t of ['input', 'change']) me.dispatchEvent(new Event(t, { bubbles: true })); return; }
      const b = box(me); let best = null, s = 1e9, far = null, fs = -1e9;
      for (const e of all) {
        if (e === me) continue; const o = box(e), cx = (o.l + o.r - b.l - b.r) / 2, cy = (o.t + o.b - b.t - b.b) / 2, along = dx ? cx * dx : cy * dy, side = dx ? gap(b.t, b.b, o.t, o.b) : gap(b.l, b.r, o.l, o.r), off = Math.abs(dx ? cy : cx);
        if (dx && side > 0) continue; // left and right stay in the row
        if (along > 4) { const v = along + side * 2 + off * .3; if (v < s) { s = v; best = e; } }
        else if (dy) { const v = -along - side * 2 - off * .3; if (v > fs) { fs = v; far = e; } }
      }
      let to = best || far; if (!to) return;
      const end = to.closest('.end'); if (end && !end.contains(me)) to = all.find(e => end.contains(e) && e.classList.contains('go')) || to; // land on the main button of the bottom row
      h.tick(); focus(to);
    }
    function press(r) {
      const me = document.activeElement; if (!things(r).includes(me)) { move(r, 0, 1); return; }
      if (me.tagName === 'SELECT') { me.selectedIndex = (me.selectedIndex + 1) % me.length; me.dispatchEvent(new Event('change', { bubbles: true })); } else me.click();
    }
    function back(r) {
      const go = { acct: 'alater', panel: 'close', pause: 'cont' }[r.id]; if (go) { if (!$(go).hidden) $(go).click(); return; }
      if (r.id !== 'home') return; const b = [...r.querySelectorAll('.bk,#sback')].find(e => !e.hidden && e.getClientRects().length); if (b) b.click();
    }
    // held directions repeat, slowly at first
    function dir(s, now) {
      const d = s.down[UP] ? [0, -1] : s.down[DOWN] ? [0, 1] : s.down[LEFT] ? [-1, 0] : s.down[RIGHT] ? [1, 0] : s.l[2] > .45 ? Math.abs(s.l[0]) > Math.abs(s.l[1]) ? [Math.sign(s.l[0]), 0] : [0, Math.sign(s.l[1])] : null;
      if (!d) { held = null; return null; } const k = d.join(); if (!held || held.k !== k) { held = { k, at: now + 380 }; return d; } if (now >= held.at) { held.at = now + 110; return d; } return null;
    }
    function menus(r, s, hit, now, dt) {
      if (r !== layer) { layer = r; held = held || { k: '', at: now }; if (!things(r).includes(document.activeElement)) { const all = things(r), e = all.find(e => e.matches('.main,.go')) || all[0]; if (e && r.id !== 'home') focus(e); } }
      // a page that opened on its heading: start on the choice made last time
      if (r.id === 'home' && /^H\d$/.test(document.activeElement.tagName)) { const e = things(r).find(e => e.checked) || things(r)[0]; if (e) focus(e); }
      if (r.id === 'title') { if ([A, X, MENU].some(hit)) $('play').click(); return; }
      if (s.r[2]) { const e = r.id === 'panel' ? r : r.id === 'home' ? r : null; if (e) e.scrollTop += s.r[1] * s.r[2] * 900 * dt; }
      const d = dir(s, now); if (d) move(r, d[0], d[1]);
      if (hit(A)) press(r); else if (hit(B) || r.id === 'pause' && hit(MENU)) back(r);
    }

    /* ---------- the pitch ---------- */
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    function pick(i) { h.sel = i; if (i >= 0) { ang = h.toBall(i); turned = 0; } }
    const near = own => { const w = h.m.world.bodies, o = w[w.length - 1]; return own.reduce((a, i) => a < 0 || Math.hypot(w[i].x - o.x, w[i].y - o.y) < Math.hypot(w[a].x - o.x, w[a].y - o.y) ? i : a, -1); };
    const step = (own, n) => own[(own.indexOf(h.sel) + (n > 0 ? 1 : h.sel < 0 || !own.includes(h.sel) ? 0 : -1) + own.length) % own.length];
    // slide the cork `i` with the stick or the D-pad. `spot` runs ahead of it, so it can pass round others.
    function slide(i, s, dt, put, done) {
      let [x, y, v] = s.l; if (!v) { x = (s.down[RIGHT] ? 1 : 0) - (s.down[LEFT] ? 1 : 0); y = (s.down[DOWN] ? 1 : 0) - (s.down[UP] ? 1 : 0); v = x || y ? .25 : 0; }
      const b = h.m.world.bodies[i]; if (!v) { if (spot && spotOf === i) { spot = null; if (done) done(i); } return; }
      if (!spot || spotOf !== i) { spot = [b.x, b.y]; spotOf = i; }
      const d = h.ground(i, x, y), n = Math.hypot(d[0], d[1]) || 1, P = root.Sim.PITCH; spot[0] = Math.min(P.L, Math.max(0, spot[0] + d[0] / n * v * 26 * dt)); spot[1] = Math.min(P.W, Math.max(0, spot[1] + d[1] / n * v * 26 * dt)); put(i, spot[0], spot[1]);
    }
    function pitch(s, hit, dt) {
      layer = null; if (hit(MENU)) { h.training ? $('cskip').click() : h.pause(); return; }
      if (h.busy()) return; const m = h.m;
      if (m.phase === 'set') { const k = h.keeper(); slide(k, s, dt, (_, x, y) => h.keep(x, y)); if (hit(X)) { spot = null; h.yellow(); } return; }
      if (m.phase === 'wall') {
        const own = h.movable(); if (!own.includes(h.sel) && own.length && !m.free.moved.some(a => a[0] === h.sel)) { h.sel = near(own); h.hud(); }
        if (own.length && (hit(R1) || hit(L1))) { if (spot && spotOf >= 0) h.settle(spotOf); spot = null; h.sel = step(own, hit(R1) ? 1 : -1); h.hud(); }
        if (h.sel >= 0) slide(h.sel, s, dt, h.place, h.settle); if (hit(X)) { spot = null; h.yellow(); } return;
      }
      if (m.phase !== 'aim') return;
      const own = h.own(); if (!own.length) { if (hit(X)) h.yellow(); return; }
      if (hit(X)) { h.yellow(); return; }
      if (hit(B)) { if (h.sel >= 0) h.cancel(); return; }
      const [x, y, v] = s.l, fine = (s.down[RIGHT] ? 1 : 0) - (s.down[LEFT] ? 1 : 0); let more = (s.down[UP] ? 1 : 0) - (s.down[DOWN] ? 1 : 0); if (!more && s.r[2]) more = -s.r[1] * s.r[2]; if (!more) more = (s.val[R2] > .1 ? s.val[R2] : 0) - (s.val[L2] > .1 ? s.val[L2] : 0);
      let fresh = false;
      if (hit(R1) || hit(L1)) { pick(own.includes(h.sel) ? step(own, hit(R1) ? 1 : -1) : near(own)); fresh = true; }
      else if (!own.includes(h.sel)) { if (!(v || fine || more || hit(A))) return; pick(near(own)); pow = .5; fresh = true; }
      else if (hit(A)) { if (h.shoot()) { buzz(.25 + pow * .5, 90); } return; }
      if (v > .6) { ang = wrap(ang + wrap(h.angle(x, y) - ang) * (1 - Math.exp(-dt * 13))); fresh = true; }
      if (fine) { turned += dt; ang = wrap(ang + fine * dt * Math.PI / 180 * (turned < .5 ? 9 : 45)); fresh = true; } else turned = 0;
      if (more) { pow = Math.min(1, Math.max(.05, pow + more * dt * .55)); fresh = true; }
      if (fresh || !h.aiming) h.aim(ang, pow);
    }

    /* ---------- once a frame, only while a controller is there ---------- */
    function tick(now) {
      const s = read(); if (!s) { running = false; old = []; if (on) { leave(); h.lost(); } return; }
      requestAnimationFrame(tick); const dt = Math.min(.05, (now - was) / 1000 || 0); was = now;
      const hit = i => s.down[i] && !old[i]; if (s.who) use(kindOf(s.who.id));
      if (on) {
        if (s.down.some((d, i) => d && !old[i])) h.wake();
        if (root.Boot && root.Boot.on) { if ([A, B, X, MENU].some(hit)) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); }
        else { const r = top(); if (r) menus(r, s, hit, now, dt); else pitch(s, hit, dt); }
      }
      old = s.down;
    }
    const start = () => { if (!running && pads().length) { running = true; requestAnimationFrame(tick); } };
    addEventListener('gamepadconnected', start); start();
    // touching anything else puts the usual hints back
    for (const t of ['pointerdown', 'keydown', 'pointermove']) addEventListener(t, e => { if (on && e.isTrusted && (t !== 'pointermove' || e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 3)) leave(); }, true);
    return { get on() { return on; }, get kind() { return kind; }, get key() { return NAMES[kind]; }, get menu() { return !!top(); }, buzz };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
