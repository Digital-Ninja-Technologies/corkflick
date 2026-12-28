/* Counters Soccer: the tournament page. Draws what the tournament room says: who is in, your next match, the tables and the knockout.
   The rules are in cup.js, the line to the room is friend.js, and index.html puts the page on the screen. */
(function (root) {
  'use strict';
  const C = root.Cup, L = root.Looks, ROUND = { f: 'Final', s: 'Semi-final', q: 'Quarter-final' };
  const el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e; };
  const round = m => ROUND[m.r] || 'Group ' + 'ABCD'[m.g];
  const other = (m, me) => m.a === me ? m.b : m.a;

  // h: { box, play(id), claim(id), start(), remove(p), leave(), form() }  form gives the formation menu
  root.Tournament = function (h) {
    let s = null, drawn = '', sure = null; const crests = {};
    const club = i => L.clean(s.players[i].club || {}), name = i => s.players[i].club ? club(i).name : 'Joining…';
    function crest(i) { const k = JSON.stringify(s.players[i].club), c = el('canvas', { width: 64, height: 64 }); c.setAttribute('aria-hidden', 'true'); if (!s.players[i].club) return c; if (!crests[k]) { crests[k] = el('canvas', { width: 64, height: 64 }); L.crest(crests[k], club(i)); } c.getContext('2d').drawImage(crests[k], 0, 0); return c; }
    // a button that can't be taken back asks to be pressed again
    function twice(id, text, again, act) { const b = el('button', { type: 'button', id, textContent: sure === id ? again : text }); b.onclick = () => { if (sure !== id) { sure = id; b.textContent = again; return; } sure = null; act(); }; b.onblur = () => { if (sure === id) { sure = null; b.textContent = text; } }; return b; }
    const team = i => el('span', { className: 'tm' + (i === s.seat ? ' you' : '') }, crest(i), el('b', { textContent: name(i) }));
    const line = m => { const r = el('li', { className: 'tie' }, team(m.a), el('span', { className: 'sc', textContent: m.w === null ? 'v' : `${m.s[0]}–${m.s[1]}` }), team(m.b)); if (m.w !== null && m.w >= 0) r.children[m.w === m.a ? 2 : 0].classList.add('lost'); if (m.walk) r.append(el('small', { textContent: `${name(m.w === m.a ? m.b : m.a)} did not play` })); return r; };
    const list = l => el('ul', { className: 'ties' }, ...l.map(line));

    function lobby() {
      const n = s.players.length, host = s.seat === s.host, need = C.MIN - n;
      const say = need > 0 ? `${need} more ${need > 1 ? 'players' : 'player'} needed.` : host ? shape(n) + ' Start when everybody is in. Nobody can join after that.' : `Waiting for ${name(s.host)} to start.`;
      return [el('p', { className: 'big2', textContent: say }), el('ul', { className: 'who' }, ...s.players.map((p, i) => { const li = el('li', {}, team(i), el('small', { textContent: i === s.host ? 'Organiser' : p.on ? 'Here' : 'Not online' })); if (host && i !== s.seat) { const b = twice('rm' + i, 'Remove', 'Sure?', () => h.remove(i)); b.setAttribute('aria-label', `Remove ${name(i)}`); li.append(b); } return li; }))];
    }
    function shape(n) { const p = C.plan(n); return !p.groups ? 'Four players: semi-finals, then the final.' : `${n} players: ${p.groups > 1 ? p.groups + ' groups' : 'one group'}, then ${p.next === 'q' ? 'quarter-finals, semi-finals' : 'semi-finals'} and the final.`; }

    function now() { // your next match, or why there is none
      const { cup: c, seat: me } = s, out = el('div', { className: 'now' });
      if (c.champ !== null) { out.append(el('h3', { textContent: c.champ === me ? 'You are the champions!' : `${name(c.champ)} win the tournament!` })); const k = crest(c.champ); k.className = 'cup1'; out.prepend(k); return out; }
      const l = C.open(c, me).map(m => ({ m, o: other(m, me) })), rank = x => s.players[x.o].at === x.m.id ? 0 : s.players[x.o].on ? 1 : 2; l.sort((x, y) => rank(x) - rank(y) || x.m.id - y.m.id);
      if (!l.length) { out.append(el('h3', { textContent: C.alive(c, me) ? 'You have played your matches' : 'You are out' }), el('p', { textContent: C.alive(c, me) ? 'The next round opens when the others finish.' : 'You can still follow the rest here.' })); return out; }
      l.forEach(({ m, o }, i) => {
        if (i === 1) out.append(el('p', { textContent: 'You can play your matches in any order.' }));
        const b = el('button', { type: 'button', id: 'pl' + m.id, className: i ? '' : 'go' }, el('b', { textContent: `Play ${name(o)}` }), el('small', { textContent: `${round(m)}. ${['Waiting for you now', 'Online', 'Not online now'][rank({ m, o })]}` })); b.onclick = () => h.play(m.id); out.append(b);
        if ((s.claims || []).includes(m.id)) out.append(twice('cl' + m.id, `${name(o)} have been away for a day. Take the win`, 'Press again to take a 3–0 win', () => h.claim(m.id)));
      });
      out.append(h.form()); return out;
    }
    function table(g) {
      const through = s.cup.groups.length === 1 ? 4 : 2, t = el('table', {}, el('caption', { textContent: s.cup.groups.length > 1 ? round({ g }) : 'Group' }));
      const head = el('tr'); for (const [x, full] of [['Team', ''], ['P', 'Played'], ['GD', 'Goal difference'], ['Pts', 'Points']]) head.append(el('th', { textContent: x, scope: 'col', title: full })); t.append(el('thead', {}, head));
      t.append(el('tbody', {}, ...C.table(s.cup, g).map((r, i) => { const d = r.f - r.a, tr = el('tr', { className: (i < through ? 'in' : '') + (r.out ? ' gone' : '') }, el('td', {}, team(r.p)), el('td', { textContent: r.played }), el('td', { textContent: d > 0 ? '+' + d : d < 0 ? '−' + -d : 0 }), el('td', { textContent: r.pts })); return tr; }))); return t;
    }
    function draw() {
      const { cup: c } = s, box = h.box, was = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : '', opened = [...box.querySelectorAll('details[open]')].map(d => d.id); box.textContent = '';
      if (!c) box.append(...lobby());
      else {
        box.append(now());
        for (const r of ['f', 's', 'q']) { const l = c.games.filter(m => m.r === r); if (l.length) box.append(el('h3', { textContent: r === 'f' ? 'Final' : ROUND[r] + 's' }), list(l)); }
        if (c.groups.length) {
          const mine = c.groups.findIndex(g => g.includes(s.seat)), order = c.groups.map((_, i) => i).sort((a, b) => (b === mine) - (a === mine) || a - b);
          box.append(el('h3', { textContent: c.groups.length > 1 ? 'Groups' : 'Group stage' }), el('p', { textContent: c.groups.length === 1 ? 'The first four go to the semi-finals.' : `The first two in each group go through${c.groups.length === 3 ? ', and the two best third places' : ''}.` }), ...order.map(table));
          box.append(el('details', { id: 'gres' }, el('summary', { textContent: 'Group results' }), ...order.map(g => list(c.games.filter(m => m.r === 'g' && m.g === g)))));
        }
        const others = s.players.map((_, i) => i).filter(i => i !== s.seat && !c.out[i]);
        if (s.seat === s.host && c.champ === null && others.length) box.append(el('details', { id: 'org' }, el('summary', { textContent: 'Organiser' }), el('p', { textContent: 'If somebody has stopped playing, remove them. The matches they still had to play go to the other side, 3–0.' }), el('ul', { className: 'who' }, ...others.map(i => { const b = twice('rm' + i, 'Remove', 'Sure?', () => h.remove(i)); b.setAttribute('aria-label', `Remove ${name(i)}`); return el('li', {}, team(i), b); }))));
      }
      box.append(twice('cleave', c && c.champ !== null ? 'Close this tournament' : 'Leave the tournament', c && c.champ === null && !c.out[s.seat] ? 'Press again. Your matches go to the others' : 'Press again to leave', () => h.leave()));
      for (const id of opened) { const d = document.getElementById(id); if (d) d.open = true; } if (was) { const e = document.getElementById(was); if (e) e.focus({ preventScroll: true }); }
    }
    return {
      show(state) { s = state; const k = JSON.stringify([s.cup, s.players, s.seat, s.host, s.claims]); if (k === drawn && h.box.firstChild) return; drawn = k; draw(); },
      clear() { drawn = ''; h.box.textContent = ''; }, get names() { return s ? s.players.map((_, i) => name(i)) : []; }
    };
  };
  Object.assign(root.Tournament, { round, other });
})(typeof globalThis !== 'undefined' ? globalThis : this);
