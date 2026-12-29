/* Counters Soccer: everything you hear, and the page in Settings where a player edits it.
   Street sounds are files in sound/, voice lines are files in voice/, songs are files in music/, the knocks on the pitch are made here in code.
   A player's own files stay in their browser. Nothing here can change how the game plays. */
(function (root) {
  'use strict';
  const KEY = 'mineral-cork-sound-1', clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // loops: how long one turn lasts, in seconds. The file repeats its start at the end, so the join is never heard.
  const LOOP = { traffic: 20, generator: 8, speaker: 32 * 60 / 106, market: 20, rain: 12, birds: 18, crickets: 10 };
  const STREET = [['traffic', 'Road traffic'], ['generator', 'Generator'], ['speaker', 'Music from next door'], ['market', 'Market crowd'], ['rain', 'Rain on zinc roof'], ['birds', 'Birds'], ['crickets', 'Night crickets'],
    ['danfo', 'Danfo horn'], ['horns', 'Two cars hooting'], ['bus', 'Conductor banging the bus'], ['okada', 'Okada passing'], ['plane', 'Plane overhead'], ['bell', 'Ice-cream bell'], ['bulb', 'Hawker’s rubber horn'], ['nepa', 'Cheer when light comes back'], ['drum', 'Talking drum'], ['cock', 'Cock crow'], ['goat', 'Goat'], ['dog', 'Dog barking']];
  const FX = [['flick', 'Flick', 60], ['cap', 'Cork hits cork', 60], ['ball', 'Cork hits ball', 60], ['kerb', 'Hitting the edge', 40], ['net', 'Ball in the goal', 60], ['slide', 'Corks scraping', 70], ['whistle', 'Whistle', 2], ['goal', 'Goal cheer', 0], ['tick', 'Moving through a menu', 60]];
  const VOICE = [['set-orange', 'Set! (your side)'], ['set-blue', 'Set! (other side)'], ['ready-orange', 'Ready! (your side)'], ['ready-blue', 'Ready! (other side)'], ['goal-yo', 'Goal in Yoruba'], ['goal-ig', 'Goal in Igbo'], ['goal-ha', 'Goal in Hausa'], ['nogoal', 'No goal, set not called'], ['cover', 'Foul, ball covered'], ['flip', 'Foul, cork flipped'], ['freekick', 'Free kick'], ['penalty', 'Penalty'], ['out', 'Ball out'], ['corner', 'Corner'], ['close', 'Near miss'], ['half', 'Half-time'], ['golden', 'Next goal wins'], ['late', 'Turn ran out'], ['you-win', 'You win'], ['computer-wins', 'Computer wins'], ['orange-wins', 'First side wins'], ['blue-wins', 'Second side wins'], ['draw', 'Draw'], ['full-time', 'Full time']];
  // how loud each street sound is, 0 to 100, in each background. Loops always play; the rest come and go.
  const PLACE = {
    street: { traffic: 45, generator: 35, speaker: 30, market: 15, danfo: 65, horns: 45, bus: 40, okada: 50, bell: 40, dog: 25, cock: 20, plane: 25, nepa: 25 },
    school: { traffic: 18, birds: 35, market: 30, bell: 45, bulb: 40, horns: 18, cock: 30, plane: 20 },
    village: { birds: 45, crickets: 15, goat: 50, cock: 45, drum: 45, dog: 25, okada: 25 },
    indoor: { market: 45, speaker: 35, generator: 30, traffic: 15, danfo: 30, horns: 25, nepa: 50 },
    champ: { market: 60, drum: 55, nepa: 25, horns: 15 }
  };
  const MIXES = [['place', 'Matches the pitch'], ['road', 'Busy Lagos road'], ['market', 'Market day'], ['night', 'Compound at night'], ['rain', 'Rain on zinc roof'], ['quiet', 'Nothing']];
  const MIX = {
    road: { traffic: 70, danfo: 80, horns: 65, bus: 60, okada: 65, bulb: 40, plane: 30, market: 20 },
    market: { market: 75, speaker: 40, traffic: 25, bell: 50, bulb: 55, danfo: 45, bus: 40, goat: 25, okada: 35 },
    night: { crickets: 35, generator: 50, speaker: 35, dog: 40, nepa: 50, okada: 25, traffic: 15 },
    rain: { rain: 65, generator: 25, traffic: 20, horns: 25, nepa: 30 }, quiet: {}
  };
  // the songs, in the order they play. To add one: put NAME.mp3 in music/ and a line here. Only add songs we made or have written permission to use.
  const SONGS = [['street-final', 'Street Final'], ['sunday-evening', 'Sunday Evening']];
  const all = [['music', 'mine', 'Your own song'], ...STREET.map(e => ['street', ...e]), ...FX.map(e => ['fx', ...e]), ...VOICE.map(e => ['voice', ...e])], ID = (g, k) => g + '/' + k;

  // what the player has changed. Anything missing or broken falls back to how the game came.
  const S = { master: 100, street: 100, fx: 100, voice: 100, music: 70, song: '', mix: 'place', mine: null, vol: {}, pitch: {}, start: {} }, num = (v, a, b) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : null;
  try {
    const o = JSON.parse(localStorage.getItem(KEY)) || {}, get = (from, into, a, b) => { if (from && typeof from === 'object') for (const [g, k] of all) { const n = num(from[ID(g, k)], a, b); if (n !== null) into[ID(g, k)] = n; } };
    for (const k of ['master', 'street', 'fx', 'voice']) S[k] = num(o[k], 0, 100) ?? 100;
    S.music = num(o.music, 0, 100) ?? 70; if (typeof o.song === 'string') S.song = o.song;
    get(o.vol, S.vol, 0, 100); get(o.pitch, S.pitch, -12, 12); get(o.start, S.start, 0, 600);
    if (o.mine && typeof o.mine === 'object') { S.mine = {}; for (const [k] of STREET) S.mine[k] = num(o.mine[k], 0, 100) || 0; }
    if (MIXES.some(m => m[0] === o.mix) || o.mix === 'mine' && S.mine) S.mix = o.mix;
  } catch (e) { }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };

  root.Sounds = function (host) { // host: { on(kind), flip(kind), place(), playing(), tune(), top, said }
    let ac = null, out, bus = {}, noise, meter;
    const level = (g, k) => g === 'street' ? (S.mix === 'mine' ? S.mine : S.mix === 'place' ? PLACE[host.place()] || PLACE.street : MIX[S.mix])[k] || 0 : S.vol[ID(g, k)] ?? 100;
    const loud = v => Math.pow(v / 100, 1.5), rate = id => Math.pow(2, (S.pitch[id] || 0) / 12);

    /* ---------- a player's own files, kept in this browser ---------- */
    const own = {}; let store = null, lasting = true;
    const db = () => store || (store = new Promise((ok, no) => { const r = indexedDB.open('mineral-cork-sounds', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
    const put = (id, v) => db().then(d => new Promise((ok, no) => { const t = d.transaction('files', 'readwrite'), s = t.objectStore('files'); v ? s.put(v, id) : s.delete(id); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); }));
    const saved = (async () => { try { const d = await db(); await new Promise((ok, no) => { const c = d.transaction('files').objectStore('files').openCursor(); c.onsuccess = () => { const r = c.result; if (!r) return ok(); if (all.some(([g, k]) => ID(g, k) === r.key) && r.value && r.value.data) own[r.key] = r.value; r.continue(); }; c.onerror = () => no(c.error); }); } catch (e) { lasting = false; } draw(); host.tune(); })();

    /* ---------- loading ---------- */
    const bufs = {}, wait = {};
    function load(g, k) { // the player's file if there is one, else the game's own
      const id = ID(g, k); if (bufs[id]) return Promise.resolve(bufs[id]); if (wait[id]) return wait[id];
      const mine = own[id], src = mine ? Promise.resolve(mine.data.slice(0)) : g === 'fx' && k !== 'goal' ? null : fetch(g === 'voice' ? `voice/${k}.mp3` : `sound/${g === 'fx' ? 'cheer' : k}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject());
      if (!src) return Promise.resolve(null);
      const p = wait[id] = src.then(b => ac.decodeAudioData(b)).then(b => { if (wait[id] === p) { bufs[id] = b; delete wait[id]; } return b; }).catch(() => { if (wait[id] === p) delete wait[id]; return null; }); return p;
    }
    const forget = id => { delete bufs[id]; delete wait[id]; };

    function wake() {
      if (!['sound', 'voice', 'street', 'music'].some(host.on) && !open) return;
      try {
        if (!ac) {
          ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
          out = ac.createGain(); const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 8; lim.attack.value = .004; meter = ac.createAnalyser(); meter.fftSize = 2048; out.connect(lim).connect(meter).connect(ac.destination);
          for (const g of ['street', 'fx', 'voice', 'music']) { bus[g] = ac.createGain(); bus[g].connect(out); } levels(); saved.then(() => { ready = true; street(); if (host.on('voice')) for (const [k] of VOICE) load('voice', k); load('fx', 'goal'); for (const [k] of FX) if (own[ID('fx', k)]) load('fx', k); });
        }
        ac.resume().catch(() => { }); street();
      } catch (e) { ac = null; }
    }
    function levels() { if (!ac) return; const t = ac.currentTime; out.gain.setTargetAtTime(loud(S.master), t, .05); bus.fx.gain.setTargetAtTime(loud(S.fx), t, .05); bus.voice.gain.setTargetAtTime(loud(S.voice), t, .05); bus.street.gain.setTargetAtTime(loud(S.street) * (talk ? .45 : 1), t, .15); bus.music.gain.setTargetAtTime(loud(S.music) * (host.playing() ? .45 : 1) * (talk ? .4 : 1), t, talk ? .08 : .3); }

    /* ---------- playing one sound ---------- */
    function shot(g, k, buf, vol, o = {}) {
      const id = ID(g, k), s = ac.createBufferSource(), v = ac.createGain(), t = ac.currentTime; s.buffer = buf; s.playbackRate.value = rate(id) * (o.wobble || 1); v.gain.value = vol; let last = s;
      if (o.far) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.far; last = last.connect(f); }
      if (o.pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = o.pan; last = last.connect(p); }
      last.connect(v).connect(o.to || bus[g]); const from = own[id] ? Math.min(S.start[id] || 0, Math.max(0, buf.duration - .05)) : 0;
      if (o.loop) { s.loop = true; if (!own[id]) { s.loopStart = .15; s.loopEnd = .15 + LOOP[k]; s.start(t, .15 + Math.random() * LOOP[k]); } else { s.loopStart = from; s.loopEnd = buf.duration; s.start(t, from); } }
      else s.start(t, from, 15);
      return { s, v };
    }
    // the knocks and clicks, made from noise and short tones. r raises or lowers them.
    function hiss(to, type, f, vol, len) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; s.buffer = noise; b.type = type; b.frequency.value = Math.min(f, ac.sampleRate * .45); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(b).connect(g).connect(to); s.start(t, Math.random() * .5, len); }
    function ping(to, f, vol, len, type = 'sine', when = 0) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + when; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(to); o.start(t); o.stop(t + len + .02); }
    function play(kind, v, test) {
      if (!ac || !test && !host.on('sound')) return; const key = kind === 'post' ? 'kerb' : kind, id = ID('fx', key), vol = loud(level('fx', key)); if (!vol) return;
      const k = clamp(v / host.top(), 0, 1), q = .92 + Math.random() * .16, r = rate(id) * q, buf = bufs[id];
      if (own[id] && buf) { shot('fx', key, buf, vol * (key === 'goal' || key === 'whistle' ? .8 : .2 + k * .7)); return; }
      if (kind === 'goal') { if (buf) shot('fx', key, buf, vol * .9); return; }
      const to = ac.createGain(); to.gain.value = vol; to.connect(bus.fx); setTimeout(() => to.disconnect(), 1500);
      if (kind === 'flick') { hiss(to, 'bandpass', (1500 + k * 1800) * r, .25 + k * .5, .05); ping(to, 900 * r, .05 + k * .1, .05); }
      else if (kind === 'cap') { for (const [f, g] of [[2350, .5], [3910, .35], [6120, .2]]) ping(to, f * r, (.03 + k * .3) * g, .07 + k * .12); hiss(to, 'highpass', 3500 * r, .03 + k * .2, .03); }
      else if (kind === 'ball') { hiss(to, 'lowpass', (700 + k * 900) * r, .15 + k * .7, .07); hiss(to, 'highpass', 4000 * r, .02 + k * .07, .09); }
      else if (key === 'kerb') { ping(to, (kind === 'post' ? 1250 : 760) * r, .05 + k * .25, .12, 'triangle'); hiss(to, 'bandpass', 1000 * r, .05 + k * .3, .05); }
      else if (kind === 'net') hiss(to, 'bandpass', 900 * r, .1 + k * .2, .15);
      else if (kind === 'whistle') for (const w of v > 1 ? [0, .28] : [0]) { ping(to, 2750 * r / q, .09, .2, 'square', w); ping(to, 2830 * r / q, .09, .2, 'square', w); }
      else if (kind === 'tick') { ping(to, 1750 * r, .13, .035); ping(to, 3300 * r, .05, .02); hiss(to, 'bandpass', 2600 * r, .16, .018); } // a fingernail on a cork
      else if (kind === 'slide') hiss(to, 'bandpass', 2300 * r, .1, .5);
    }
    let scrape = null; // corks sliding, louder the faster they go
    function slide(v) {
      if (!ac) return; const id = 'fx/slide', buf = own[id] ? bufs[id] : noise; if (!buf) return;
      if (!scrape || scrape.buf !== buf) { if (scrape) scrape.s.stop(); const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = buf; s.loop = true; f.type = 'bandpass'; f.Q.value = own[id] ? .1 : .7; g.gain.value = 0; s.connect(f).connect(g).connect(bus.fx); s.start(); scrape = { s, f, g, buf }; }
      const r = rate(id); scrape.f.frequency.value = 2300 * r; if (own[id]) scrape.s.playbackRate.value = r; scrape.g.gain.setTargetAtTime(host.on('sound') ? Math.min(.09, v * .07) * loud(level('fx', 'slide')) * (own[id] ? 5 : 1) : 0, ac.currentTime, .015);
    }

    /* ---------- the street around you ---------- */
    const beds = {}; let timer = 0;
    const live = () => ac && host.on('street') && (host.playing() || open);
    function street() { // start, stop and level the loops, and keep the come-and-go sounds coming
      if (!ac) return; levels(); music(); const go = live(), t = ac.currentTime;
      for (const k in LOOP) {
        const v = go && !(k === 'speaker' && singing()) ? loud(level('street', k)) * .75 : 0, b = beds[k], id = ID('street', k);
        if (b && (!v || b.buf !== bufs[id])) { b.v.gain.setTargetAtTime(0, t, .25); b.s.stop(t + 1.5); delete beds[k]; }
        if (v && !beds[k]) { if (bufs[id]) { const n = shot('street', k, bufs[id], 0, { loop: true }); n.buf = bufs[id]; n.v.gain.setTargetAtTime(v, t, .7); beds[k] = n; } else if (!wait[id]) load('street', k).then(b => { if (b) street(); }); }
        else if (v && beds[k]) { beds[k].v.gain.setTargetAtTime(v, t, .1); beds[k].s.playbackRate.setTargetAtTime(rate(id), t, .05); }
      }
      if (go) for (const [k] of STREET) if (!LOOP[k] && level('street', k)) load('street', k);
      if (go && !timer) timer = setTimeout(passing, 1200); if (!go) { clearTimeout(timer); timer = 0; }
    }
    function passing() {
      timer = 0; if (!live()) return; const every = STREET.map(e => [e[0], LOOP[e[0]] ? 0 : level('street', e[0])]).filter(e => e[1]), L = every.length > 1 ? every.filter(e => e[0] !== heard[heard.length - 1]) : every, sum = L.reduce((a, e) => a + e[1], 0); let r = Math.random() * sum;
      if (!document.hidden) for (const [k, v] of L) if ((r -= v) <= 0) { const b = bufs[ID('street', k)]; if (b) { const near = Math.random(); shot('street', k, b, loud(v) * (.22 + near * .28), { far: 1400 + near * 5000, pan: Math.random() * 1.6 - .8, wobble: .95 + Math.random() * .1 }); heard.push(k); if (heard.length > 50) heard.shift(); } break; }
      timer = setTimeout(passing, sum ? 1500 + Math.random() * (3500 + 12500 / (sum + 60) * 60) : 3000);
    }
    const heard = [];

    /* ---------- music: one song after another, quieter in a match and under the voices ---------- */
    let deck = null, ready = false, cued = '', link = '', failed = 0;
    const list = () => own['music/mine'] ? [['mine', own['music/mine'].name.replace(/\.[a-z0-9]{2,4}$/i, '')], ...SONGS] : SONGS, now = () => list().find(e => e[0] === S.song) || list()[0];
    const singing = () => host.on('music') && S.music > 0 && S.master > 0 && failed < list().length;
    function music() { // play or pause, whichever is right for this moment
      if (!ac || !ready) return; const go = singing() && !document.hidden && !trying;
      if (!go) { if (deck) deck.pause(); return; }
      if (!deck) { deck = new Audio(); deck.preload = 'auto'; deck.onended = () => skip(); deck.onplaying = () => { failed = 0; }; deck.onerror = () => { if (cued && ++failed < list().length) skip(); }; ac.createMediaElementSource(deck).connect(bus.music); }
      const k = now()[0]; if (cued !== k) { cued = k; if (link) URL.revokeObjectURL(link); link = k === 'mine' ? URL.createObjectURL(new Blob([own['music/mine'].data])) : ''; deck.src = link || `music/${k}.mp3`; }
      if (deck.paused) deck.play().catch(() => { });
    }
    function song(k) { S.song = k; if (cued === k && deck) deck.currentTime = 0; keep(); music(); host.tune(); tuned(); }
    function skip() { const L = list(); song(L[(L.findIndex(e => e[0] === now()[0]) + 1) % L.length][0]); }
    document.addEventListener('visibilitychange', music);

    /* ---------- voices ---------- */
    let talk = null, now1 = '', queue = [];
    function next() {
      talk = null; const k = queue.shift(); if (!k) { levels(); return; } const b = bufs[ID('voice', k)], v = loud(level('voice', k)); if (!b || !v) { next(); return; }
      const n = shot('voice', k, b, v * .95).s; n.onended = () => { if (talk === n) next(); }; talk = n; now1 = k; levels(); host.said.push(k);
    }
    // speak now, replacing whatever is being said; pass add=true to follow on instead
    // a goal is called to the end: a quick Set! or Ready! keeps quiet meanwhile
    function speak(k, add) { if (!ac || !host.on('voice')) return; if (/^(set|ready)-/.test(k) && talk && [now1, ...queue].some(q => q.startsWith('goal-'))) return; if (add) { queue.push(k); if (!talk) next(); return; } queue = [k]; if (talk) { const t = talk; talk = null; try { t.stop(); } catch (e) { } } next(); }

    function hush() { queue = []; if (talk) try { talk.stop(); } catch (e) { } }

    /* ---------- the page where a player edits it all ---------- */
    let open = false, box = null, trying = null, rows = {};
    const el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e; };
    const state = (g, k) => { const v = level(g, k); return (own[ID(g, k)] ? 'Your file, ' : '') + (v ? Math.round(v) : 'off'); };
    function slider(id, name, a, b, step, v, show, on) { const o = el('output', { textContent: show(v) }), i = el('input', { type: 'range', id, min: a, max: b, step, value: v }); i.oninput = () => { o.textContent = show(+i.value); on(+i.value); }; return el('div', { className: 'sl' }, el('label', { htmlFor: id, textContent: name }), o, i); }
    function setLevel(g, k, v) { if (g === 'street') { if (S.mix !== 'mine') { const m = {}; for (const [j] of STREET) m[j] = level('street', j); S.mine = m; S.mix = 'mine'; } S.mine[k] = v; mixes(); } else S.vol[ID(g, k)] = v; keep(); street(); }
    async function hear(g, k, btn) { // play it once on its own, even if that group is switched off
      wake(); if (!ac) return; const was = trying; if (was) { was.stop(); if (was.btn === btn) return; }
      const id = ID(g, k), v = Math.max(.12, loud(level(g, k))), done = () => { if (trying === me) { trying = null; music(); } btn.textContent = 'Play'; }; const me = trying = { btn, stop: () => { try { n && n.s.stop(); } catch (e) { } done(); } }; let n = null; btn.textContent = 'Stop'; music();
      const b = await load(g, k); if (trying !== me) return;
      if (b) { const to = ac.createGain(); to.connect(out); n = shot(g, k, b, 0, { to, loop: !!LOOP[k] && g === 'street' }); n.v.gain.value = v * (g === 'street' ? .75 : .95); n.s.onended = done; if (LOOP[k]) setTimeout(() => { if (trying === me) me.stop(); }, 7000); }
      else if (g === 'fx' && k !== 'goal') { play(k, FX.find(e => e[0] === k)[2] || 60, true); setTimeout(done, 500); } else { done(); rows[id].note('This sound would not load. Check your connection.'); }
    }
    async function replace(g, k, file) {
      const id = ID(g, k), note = rows[id].note; if (!file) return; if (file.size > 10e6) { note('That file is over 10 MB. Pick a shorter one.'); return; }
      wake(); if (!ac) { note('Sound is not available in this browser.'); return; } note('Reading the file…');
      try {
        const data = await file.arrayBuffer(), buf = await ac.decodeAudioData(data.slice(0)); if (buf.duration < .02) throw 0; own[id] = { name: String(file.name).slice(0, 80), data }; forget(id); bufs[id] = buf; delete S.start[id]; if (!level(g, k)) setLevel(g, k, 60); keep();
        let ok = lasting; if (ok) try { await put(id, own[id]); } catch (e) { ok = false; } rows[id].fill(ok ? '' : 'It works now, but this browser will not keep it after you close the game.'); street();
      } catch (e) { note('That file could not be read as sound. Try an MP3 or WAV.'); }
    }
    function putBack(g, k) { const id = ID(g, k); if (trying) trying.stop(); delete own[id]; forget(id); delete S.start[id]; delete S.pitch[id]; delete S.vol[id]; put(id, null).catch(() => { }); keep(); if (ac) load(g, k).then(street); rows[id].fill(); }
    function row(g, k, name) {
      const id = ID(g, k), sid = 's-' + g + '-' + k, st = el('span', { className: 'st', textContent: state(g, k) }), body = el('div'), d = el('details', { className: 'snd', id: sid }, el('summary', {}, el('b', { textContent: name }), st), body);
      const show = () => { st.textContent = state(g, k); }, r = rows[id] = {
        show, note: t => { const n = body.querySelector('.note'); if (n) n.textContent = t || ''; },
        fill(msg) {
          show(); if (!d.open) return; const mine = own[id], had = body.contains(document.activeElement); body.textContent = '';
          body.append(slider(sid + '-v', 'Volume', 0, 100, 1, level(g, k), v => v ? String(Math.round(v)) : 'off', v => { setLevel(g, k, v); show(); }), slider(sid + '-p', mine || g !== 'fx' ? 'Pitch and speed' : 'Pitch', -12, 12, 1, S.pitch[id] || 0, v => v ? (v > 0 ? '+' : '') + v : 'normal', v => { S.pitch[id] = v; keep(); street(); }));
          const b = bufs[id]; if (mine && b && b.duration > 1) body.append(slider(sid + '-s', 'Start at', 0, Math.max(0, b.duration - .3).toFixed(1), .1, S.start[id] || 0, v => v.toFixed(1) + ' s', v => { S.start[id] = v; keep(); }));
          const f = el('input', { type: 'file', accept: 'audio/*,.mp3,.wav,.ogg,.m4a', hidden: true, id: sid + '-file' }), pb = el('button', { type: 'button', textContent: 'Play' }), ch = el('button', { type: 'button', textContent: mine ? 'Change file' : 'Use my own file' }); pb.setAttribute('aria-label', 'Play ' + name); pb.onclick = () => hear(g, k, pb); ch.onclick = () => f.click(); f.onchange = () => { replace(g, k, f.files[0]); f.value = ''; };
          const btns = el('div', { className: 'btns' }, pb, ch, f); if (mine || S.pitch[id] || id in S.vol) { const x = el('button', { type: 'button', textContent: 'Put back' }); x.setAttribute('aria-label', 'Put back ' + name); x.onclick = () => putBack(g, k); btns.append(x); }
          body.append(btns, el('p', { className: 'note', textContent: msg || (mine ? mine.name : '') })); body.lastChild.setAttribute('role', 'status'); if (had) pb.focus({ preventScroll: true });
        }
      }; d.ontoggle = async () => { if (d.open) { if (own[id] && ac) await load(g, k); r.fill(); } }; return d;
    }
    // the songs on the page: choose one, stop the music, or bring a song from this device
    let tuned = () => { };
    function songs() {
      const sel = el('select', { id: 'song' }), stop = el('button', { type: 'button', id: 'songp' }), f = el('input', { type: 'file', accept: 'audio/*,.mp3,.wav,.ogg,.m4a', hidden: true, id: 'song-file' }), add = el('button', { type: 'button', id: 'songa' }), rid = el('button', { type: 'button', id: 'songx', textContent: 'Remove my song' }), note = el('p', { className: 'note' }); note.setAttribute('role', 'status');
      tuned = () => { sel.textContent = ''; for (const [k, t] of list()) sel.append(new Option(t, k, false, k === now()[0])); const on = host.on('music'); stop.textContent = on ? 'Stop music' : 'Play music'; add.textContent = own['music/mine'] ? 'Change my song' : 'Play my own song'; rid.hidden = !own['music/mine']; };
      sel.onchange = () => { failed = 0; song(sel.value); }; stop.onclick = () => host.flip('music'); add.onclick = () => f.click();
      f.onchange = async () => {
        const file = f.files[0]; f.value = ''; if (!file) return; if (file.size > 20e6) { note.textContent = 'That file is over 20 MB. Pick a smaller one.'; return; } note.textContent = 'Reading the file…';
        const url = URL.createObjectURL(file), ok = await new Promise(r => { const a = new Audio(); a.onloadedmetadata = () => r(a.duration > 1); a.onerror = () => r(false); setTimeout(() => r(false), 8000); a.src = url; }); URL.revokeObjectURL(url);
        if (!ok) { note.textContent = 'That file could not be read as sound. Try an MP3 or WAV.'; return; }
        const it = own['music/mine'] = { name: String(file.name).slice(0, 80), data: await file.arrayBuffer() }; let kept = lasting; if (kept) try { await put('music/mine', it); } catch (e) { kept = false; }
        note.textContent = kept ? 'Only you hear this song. It stays on this device.' : 'It plays now, but this browser will not keep it after you close the game.'; cued = ''; failed = 0; if (!host.on('music')) host.flip('music'); song('mine');
      };
      rid.onclick = () => { delete own['music/mine']; put('music/mine', null).catch(() => { }); note.textContent = ''; song(SONGS[0][0]); sel.focus(); };
      tuned(); return [el('div', { className: 'row' }, el('label', { htmlFor: 'song', textContent: 'Song' }), sel), el('div', { className: 'btns' }, stop, add, rid, f), note];
    }
    function mixes() { for (const s of document.querySelectorAll('select.mix')) { s.textContent = ''; for (const [v, t] of S.mine ? [...MIXES, ['mine', 'Your own mix']] : MIXES) s.append(new Option(t, v, false, v === S.mix)); } }
    const pick = s => { s.classList.add('mix'); s.onchange = () => { S.mix = s.value; keep(); mixes(); wake(); street(); for (const id in rows) rows[id].fill(); }; mixes(); };
    function draw() { tuned(); for (const id in rows) rows[id].fill(); }
    function build(into) {
      box = into; const group = (g, name, sub) => [el('h3', { textContent: name }), el('p', { textContent: sub }), slider('g-' + g, g === 'music' ? 'Volume' : 'All of these', 0, 100, 1, S[g], v => v ? String(v) : 'off', v => { S[g] = v; keep(); street(); })];
      const sel = el('select', { id: 'mix2' }), wipe = el('button', { type: 'button', textContent: 'Put every sound back' });
      box.append(el('p', { textContent: 'Tap a sound to change its volume or pitch, or to use a recording of your own. Your files stay in this browser and are not sent anywhere.' }), slider('g-master', 'Overall volume', 0, 100, 1, S.master, v => v ? String(v) : 'off', v => { S.master = v; keep(); street(); }),
        ...group('music', 'Music', 'Plays in the menus, and more quietly in a match.'), ...songs(),
        ...group('street', 'Lagos around you', 'Pick a background, then set each sound the way you like it.'), el('div', { className: 'row' }, el('label', { htmlFor: 'mix2', textContent: 'Background' }), sel), ...STREET.map(e => row('street', ...e)),
        ...group('fx', 'Game sounds', 'Flicks, knocks, the whistle, the cheer and the tick in menus.'), ...FX.map(e => row('fx', ...e)), ...group('voice', 'Voice lines', 'Record yourself or your friends on a phone, then pick the file here.'), ...VOICE.map(e => row('voice', ...e)), el('div', { className: 'btns' }, wipe));
      pick(sel); let sure = 0; wipe.onclick = () => { if (!sure) { const n = Object.keys(own).length; wipe.textContent = n ? `Tap again to remove your ${n === 1 ? 'file' : n + ' files'}` : 'Tap again to put them back'; sure = setTimeout(() => { sure = 0; wipe.textContent = 'Put every sound back'; }, 4000); return; } clearTimeout(sure); sure = 0; wipe.textContent = 'Every sound is back';
        for (const id of Object.keys(own)) { delete own[id]; forget(id); put(id, null).catch(() => { }); } Object.assign(S, { master: 100, street: 100, fx: 100, voice: 100, music: 70, song: '', mix: 'place', mine: null, vol: {}, pitch: {}, start: {} }); keep(); song(SONGS[0][0]); street(); mixes(); for (const g of ['master', 'street', 'fx', 'voice', 'music']) { const i = document.getElementById('g-' + g); i.value = S[g]; i.previousElementSibling.textContent = S[g]; } draw(); if (ac && host.on('voice')) for (const [k] of VOICE) load('voice', k); if (ac) load('fx', 'goal'); };
    }
    function edit(on, into) { if (on && !box) build(into); open = on; if (!on && trying) trying.stop(); if (on) wake(); else street(); }
    return { wake, skip: () => { failed = 0; skip(); }, get song() { return now()[1]; }, music() { failed = 0; street(); tuned(); }, get deck() { return deck; }, play, speak, hush, slide, street, pick, edit, heard, own, S, level, said: host.said, get loaded() { return Object.keys(bufs); }, get beds() { return Object.keys(beds); }, get loudness() { if (!ac) return 0; const d = new Float32Array(2048); meter.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((a, v) => a + v * v, 0) / 2048); } };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
