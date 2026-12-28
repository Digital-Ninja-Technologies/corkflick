/* Counters Soccer: a player's match record, kept as one short line of text so it can travel with the rest of the save.
   Every browser a player uses has its own part of the line and only ever adds to that part. Joining two copies takes the
   fuller version of each part, so nothing is counted twice and nothing is lost, whichever phone was online last.

   part;part;…      part = id:played,won,drawn,lost,scored,conceded,run,best:last five      last five = timeW.timeL.… (time in base 36) */
(function (root) {
  'use strict';
  const PART = /^([a-z0-9]{6}):(\d{1,6}(?:,\d{1,6}){7}):((?:[a-z0-9]{8,9}[WDL](?:\.|$)){0,5})$/, MOST = 20;
  const read = line => { const all = new Map(); if (typeof line === 'string') for (const t of line.split(';')) { const x = PART.exec(t); if (x) all.set(x[1], { n: x[2].split(',').map(Number), last: x[3].split('.').filter(Boolean) }); } return all; };
  const write = all => [...all].sort((a, b) => b[1].n[0] - a[1].n[0] || (a[0] < b[0] ? -1 : 1)).slice(0, MOST).map(([id, p]) => `${id}:${p.n.join()}:${p.last.join('.')}`).join(';');
  const Rec = {
    clean: line => write(read(line)),
    id: () => Array.from(crypto.getRandomValues(new Uint8Array(6)), x => (x % 36).toString(36)).join(''),
    join(a, b) { const all = read(a); for (const [id, p] of read(b)) { const q = all.get(id); if (!q || p.n[0] > q.n[0]) all.set(id, p); } return write(all); },
    // one finished match: goals for, goals against, and who won (1 me, 0 nobody, -1 them; a golden goal or shootout can settle a level score)
    add(line, id, scored, conceded, won, now = Date.now()) {
      const all = read(line), p = all.get(id) || { n: [0, 0, 0, 0, 0, 0, 0, 0], last: [] }, n = p.n; n[0]++; n[won > 0 ? 1 : won < 0 ? 3 : 2]++; n[4] += scored; n[5] += conceded;
      n[6] = won > 0 ? n[6] + 1 : 0; n[7] = Math.max(n[7], n[6]); p.last = [...p.last, now.toString(36) + (won > 0 ? 'W' : won < 0 ? 'L' : 'D')].slice(-5); all.set(id, p); return write(all);
    },
    sum(line) {
      const all = [...read(line).values()], of = i => all.reduce((s, p) => s + p.n[i], 0);
      return { played: of(0), won: of(1), drawn: of(2), lost: of(3), scored: of(4), conceded: of(5), best: all.reduce((s, p) => Math.max(s, p.n[7]), 0),
        last: all.flatMap(p => p.last).sort((a, b) => parseInt(a, 36) - parseInt(b, 36)).slice(-5).map(x => x.slice(-1)) };
    }
  };
  root.Rec = Rec; if (typeof module === 'object' && module.exports) module.exports = Rec;
})(typeof globalThis !== 'undefined' ? globalThis : this);
