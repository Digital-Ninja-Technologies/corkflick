/* Counters Soccer: the first visit. Title, team set-up, hands-on training, a prize, then a first match.
   The lessons use the real pitch, physics and rules. This file only sets the corks out and says what to do. */
(function (root) {
  'use strict';
  const S = root.Sim, P = S.PITCH, TAU = Math.PI * 2, BALL = 16;

  /* Each lesson: where the corks stand, who may move, what to say, and how it is judged.
     easy = the kinder layout used after two misses. */
  const LESSONS = [
    { name: 'Flick a cork', id: 4, to: [36, 19], put: { 4: [22, 19], 16: [50, 9] },
      say: 'Press the glowing cork, pull back, then let go.', pad: k => `Point the left stick where the cork should go. Push the D-pad up for more power. ${k.a} flicks.`,
      judge: () => [true, 'Correct! The further you pull, the harder it goes.'] },
    { name: 'Hit the ball', id: 4, ball: true, put: { 4: [20, 23], 16: [33, 17] },
      say: 'The dotted line is your path. Point it at the ball and flick.', pad: k => `The dotted line is your path. Point it at the ball, then press ${k.a}.`,
      judge: r => r.touched ? [true, 'Sharp! That is how you pass and shoot.'] : [false, 'You missed the ball. Point the dotted line at it.'] },
    { name: 'Score a goal', id: 4, ball: true, goal: true, put: { 4: [38, 21], 16: [48, 20] }, easy: { 4: [45, 19], 16: [51, 19] },
      say: 'Knock the ball into the yellow goal. Nobody is keeping it.',
      judge: r => r.goal ? [true, 'E don enter! Now try one with a keeper.'] : [false, 'Not this time. The yellow arrow shows where the ball will go.'] },
    { name: 'Call set', id: 4, ball: true, goal: true, set: true, put: { 4: [39, 13], 8: [57, 19], 16: [47, 15] },
      say: 'A goal only counts if you call set first. Press Call set.', pad: k => `A goal only counts if you call set first. Press ${k.x}.`, then: 'Their keeper has moved. Now shoot past it.',
      judge: r => [true, r.goal ? 'Goal, and it counts, because you called set.' : 'No goal, but you called set, so it would have counted.'] },
    { name: 'Save a shot', id: 0, keep: true, set: true, put: { 0: [3, 13], 12: [21, 22], 16: [14, 21] },
      say: 'They called set. Drag your keeper in front of the ball, then press Ready.', pad: k => `They called set. Move your keeper in front of the ball with the left stick, then press ${k.x}.`, then: 'Here comes the shot.',
      judge: r => [true, r.against ? 'That one beat you. Stay on the line between ball and goal.' : 'Saved! Nothing passes you.'] }
  ];

  root.Onboard = function (h) {
    const $ = i => document.getElementById(i), L = root.Looks, AREAS = L.RIVALS.filter(t => t.area), any = () => AREAS[Math.random() * AREAS.length | 0], body = document.body;
    let on = false, step = 0, miss = 0, called = false, frozen = false, wait = null, idle = 0, seen = null, page = 0;
    const show = (i, v) => { $(i).hidden = !v; }, text = (i, t) => { $(i).textContent = t; };
    const face = (cv, club) => { const g = cv.getContext('2d'), z = cv.width / 2; g.setTransform(1, 0, 0, 1, z, z); g.clearRect(-z, -z, 2 * z, 2 * z); L.capFace(g, z * .96, club, 7, 1); };

    /* ---------- title ---------- */
    function title() {
      body.classList.add('title'); show('title', true); $('home').inert = true; $('play').focus({ preventScroll: true });
      root.Logo.play($('logo'), h.calm);
      const again = setInterval(() => { if ($('title').hidden) clearInterval(again); else if (!document.hidden) root.Logo.hop($('logo'), h.calm); }, 6000);
      const key = e => { if (e.key === 'Tab' || e.ctrlKey || e.metaKey || e.altKey || ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key) || $('title').hidden) return; e.preventDefault(); play(); };
      const play = () => { removeEventListener('keydown', key); h.wake(); h.wide(); body.classList.remove('title'); show('title', false); $('home').inert = false; if (h.opt.stage === 'new') setup(); else if (h.opt.stage === 'train') train(); else { h.layout(); h.home(); } };
      addEventListener('keydown', key); $('play').onclick = play;
    }

    /* ---------- set-up: one question per page ---------- */
    const ASK = ['Name your team', 'Pick your colour', 'Choose your corks', 'Where do you play?'], LAST = ASK.length - 1;
    function setup() { page = 0; $('sname').value = h.opt.stage === 'new' && h.club.name === L.HOME.name ? '' : h.club.name; names(); colours(); turn(0); h.layout(); }
    function colours() { h.picks('scol', L.COLOURS, h.club.c1, (l, v) => l.style.setProperty('--c', v), v => { const c = h.club; h.club = { ...c, c1: v, brand: c.brand === L.matching(c.c1) ? L.matching(v) : c.brand }; h.save(); }); }
    function turn(n) {
      page = n; ASK.forEach((_, k) => show(`s${k + 1}p`, k === n)); show('sme', n < 2); text('sstep', `${n + 1} of ${ASK.length}`); $('sbar').style.setProperty('--at', (n + 1) / ASK.length);
      root.Flick.end($('sh')); text('sh', ASK[n]); show('sback', n > 0); text('snext', n < LAST ? 'Next' : 'Start training'); show('sskip', n === LAST); $('sin').style.display = n ? 'none' : '';
      if (n === 2) h.corks('scork'); if (n === 3) h.pitches('spitch'); h.page('setup'); if (n) $('sh').focus({ preventScroll: true });
    }
    const named = () => { const v = $('sname').value.trim() || $('sname').placeholder; h.club = L.clean({ ...h.club, name: v, short: L.shorten(v) }); h.save(); };
    $('sname').placeholder = any().name;
    $('sname').oninput = named;
    // neighbourhood teams to start from, colours and crest included
    function names() {
      const left = AREAS.filter(t => t.name !== $('sname').placeholder), some = []; while (some.length < 5) some.push(left.splice(Math.random() * left.length | 0, 1)[0]);
      $('snames').replaceChildren(...some.map(t => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t.name; b.onclick = () => { $('sname').value = t.name; h.club = L.clean({ ...t, brand: L.matching(t.c1) }); h.save(); colours(); }; return b; }));
    }
    $('sback').onclick = () => turn(page - 1);
    const leaveSetup = stage => { h.opt.stage = stage; h.save(); };
    $('setup').onsubmit = e => { e.preventDefault(); if (page === 0) named(); if (page < LAST) { turn(page + 1); return; } leaveSetup('train'); train(); };
    $('sskip').onclick = () => { leaveSetup('done'); h.go('home'); };

    /* ---------- training ---------- */
    function train() { on = true; body.classList.add('learn'); face($('coach'), { ...h.club, brand: 'kunuwa' }); h.begin(); lesson(0); h.go('match'); $('cv').focus({ preventScroll: true }); }
    function lesson(n, again) {
      step = n; if (!again) miss = 0; const l = LESSONS[n]; called = frozen = false; seen = null; idle = 0;
      const w = S.newWorld(8, 'double'), B = w.bodies; let a = 0, b = 0;
      B.forEach((c, i) => { if (i === BALL) return; if (c.team === 0) { c.x = 19 + 3.4 * a++; c.y = P.W - 1.8; } else { c.x = 17 + 3.4 * b++; c.y = 1.8; } });
      const put = { ...l.put, ...(miss > 1 ? l.easy : null) }; for (const i in put) [B[i].x, B[i].y] = put[i];
      h.stand(w, { set: l.set ? 'need' : 'off', fouls: 'off', goals: 0, minutes: 0, turnSeconds: 0, setSeconds: 1e6, caps: 8, keeper: 'double', boundary: 'restart' }, l.keep ? 1 : 0);
      if (l.keep) h.callSet();
      bar(tellIt(l)); h.hud();
    }
    const tellIt = l => { const k = h.pad(); return k && l.pad ? l.pad(k) : l.say; };
    // the player picked up or put down a controller
    function retell() { if (on && !frozen && !wait) bar(called ? LESSONS[step].then : tellIt(LESSONS[step])); }
    function bar(t, mood) {
      text('cname2', LESSONS[step].name); text('cstep', `${step + 1} of ${LESSONS.length}`); text('csay', t); $('coachbar').dataset.mood = mood || ''; $('cbar').style.setProperty('--at', (step + (mood === 'good' ? 1 : 0)) / LESSONS.length);
      const l = LESSONS[step]; $('set').classList.toggle('call', !!l.set && !called && !frozen && !l.keep);
    }
    // looked at just before the rules tidy up
    const judge = m => { if (on) { const r = m.world.result; seen = { touched: m.world.lastTouch >= 0 || !!r, goal: !!r && r.type === 'goal' && r.scorer === 0, against: !!r && r.type === 'goal' && r.scorer === 1 }; } };
    function after() {
      const [ok, t] = LESSONS[step].judge(seen); frozen = true; bar(t, ok ? 'good' : 'bad'); if (ok) h.play('whistle');
      wait = setTimeout(() => { wait = null; if (!on) return; if (!ok) { miss++; lesson(step, true); bar(t); return; } if (step + 1 < LESSONS.length) lesson(step + 1); else prize(); }, 1100 + t.length * 38);
    }
    function stop() { on = false; clearTimeout(wait); wait = null; frozen = false; body.classList.remove('learn'); $('set').classList.remove('call'); }
    $('cskip').onclick = () => { stop(); if (h.opt.stage !== 'done') { h.opt.stage = 'done'; h.save(); } h.clear(); h.go('home'); };
    $('train').onclick = () => { h.wake(); train(); };

    /* ---------- the prize, then the first match ---------- */
    function prize() {
      stop(); const first = !h.opt.champ, replay = h.opt.stage === 'done'; h.clear(); h.opt.stage = 'done'; h.opt.champ = true; h.save(); face($('won'), { ...h.club, brand: 'champion' });
      text('ph1', 'Training done'); text('pp', first ? 'You won the Champion cork. Only players who finish training can wear it.' : 'You still have your Champion cork.');
      const has = h.club.brand === 'champion'; text('wear', replay ? 'Back to home' : has ? 'Play your first match' : 'Wear it in your first match'); show('keep', !has && !replay); back = replay; h.freeze(true); show('prize', true); h.words($('ph1')); h.cheer(); $('wear').focus({ preventScroll: true });
    }
    let back = false;
    const kick = () => { show('prize', false); h.freeze(false); h.first(); };
    $('wear').onclick = () => { if (back) { show('prize', false); h.freeze(false); h.go('home'); return; } h.club = { ...h.club, brand: 'champion' }; h.save(); kick(); }; $('keep').onclick = kick;

    /* ---------- shown on the pitch: what to aim at, and a finger showing the move ---------- */
    function draw(c, now, dt, st) {
      if (!on || frozen) return; const l = LESSONS[step], B = st.world.bodies, at = h.at, s = h.scale();
      const ring = (x, y, r, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let i = 0; i <= 36; i++) { const a = i / 36 * TAU; c.lineTo(...at(x + Math.cos(a) * r, y + Math.sin(a) * r)); } c.stroke(); };
      const beat = h.calm ? 0 : Math.sin(now / 260) * .25;
      if (st.phase === 'moving') { idle = 0; return; }
      if (l.goal) { c.fillStyle = `rgba(255,210,63,${.42 + beat * .4})`; c.beginPath(); for (const [x, y] of [[P.L, S.g0], [P.L + P.depth, S.g0], [P.L + P.depth, S.g1], [P.L, S.g1]]) c.lineTo(...at(x, y)); c.fill(); }
      if (l.ball && !(l.set && !called)) ring(B[BALL].x, B[BALL].y, 1.9 + beat, '#ffd23f', 3);
      const open = l.keep ? st.phase === 'set' && !st.grab : st.phase === 'aim' && st.turn === 0 && !st.aim && !(l.set && !called);
      idle = open ? idle + dt : 0; if (idle < .7 || h.pad()) return;
      const b = B[l.id], [x, y] = at(b.x, b.y), to = l.keep ? at(b.x, 19.5) : l.to ? at(...l.to) : at(B[BALL].x, B[BALL].y), d = Math.hypot(to[0] - x, to[1] - y) || 1;
      const ux = (to[0] - x) / d, uy = (to[1] - y) / d, reach = l.keep ? d : -Math.min(110, Math.max(64, s * 7)), t = h.calm ? 1 : (idle - .7) % 2.4, k = Math.min(1, Math.max(0, (t - .3) / .8)), e = k * k * (3 - 2 * k), fade = t > 1.7 ? Math.max(0, 1 - (t - 1.7) / .3) : Math.min(1, t / .25);
      const fx = x + ux * reach * e, fy = y + uy * reach * e; c.save(); c.globalAlpha = fade; c.setLineDash([7, 6]); c.lineWidth = 3; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(x, y); c.lineTo(fx, fy); c.stroke(); c.setLineDash([]);
      c.beginPath(); c.arc(fx, fy, 15, 0, TAU); c.fillStyle = '#ffffffe6'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#2a1512'; c.stroke(); c.restore();
    }
    return {
      title, train, retell, judge, after, draw,
      get on() { return on; }, get frozen() { return frozen; }, get step() { return step; },
      jump: lesson, firstMatch: () => h.first(), // used by the tests
      only: i => !on || i === LESSONS[step].id && !(LESSONS[step].set && !called),
      ready() { if (on && !called) { called = true; idle = 0; bar(LESSONS[step].then); } } // set has been called and the keeper is in place
    };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
