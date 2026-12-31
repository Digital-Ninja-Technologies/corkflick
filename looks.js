/* Counters Soccer: clubs, caps, crests and pitches. Looks only: nothing here can change how the game plays.
   All names, crests and patterns are made up for this game. */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2, INK = '#2a1512', PAPER = '#fbf4e2';
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const lum = h => { const [r, g, b] = rgb(h); return (r * .3 + g * .59 + b * .11) / 255; };
  // how different two colours look, 0 to about 765
  const gap = (a, b) => { const p = rgb(a), q = rgb(b), m = (p[0] + q[0]) / 2; return Math.sqrt((2 + m / 256) * (p[0] - q[0]) ** 2 + 4 * (p[1] - q[1]) ** 2 + (2 + (255 - m) / 256) * (p[2] - q[2]) ** 2); };

  const COLOURS = [['#f0641c', 'Orange'], ['#c8201f', 'Red'], ['#7a1730', 'Maroon'], ['#d8437f', 'Pink'], ['#e5a50a', 'Yellow'], ['#f3e6c8', 'Cream'], ['#1f8a4c', 'Green'], ['#0f7f86', 'Teal'], ['#6db7e8', 'Sky blue'], ['#1d4fc4', 'Blue'], ['#4b2f96', 'Purple'], ['#23201f', 'Black']];
  // made-up flavours for the printed rim, one per main colour
  const DRINK = { '#f0641c': 'TANGERINE', '#c8201f': 'KOLA', '#7a1730': 'ZOBO', '#d8437f': 'GUAVA', '#e5a50a': 'PINEAPPLE', '#f3e6c8': 'KUNU', '#1f8a4c': 'LEMON LIME', '#0f7f86': 'GINGER', '#6db7e8': 'SODA', '#1d4fc4': 'BITTER LEMON', '#4b2f96': 'BLACKCURRANT', '#23201f': 'MALT' };
  const SHAPES = [['shield', 'Shield'], ['round', 'Round'], ['banner', 'Banner'], ['diamond', 'Diamond']];
  const SIGNS = [['star', 'Star'], ['sun', 'Sun'], ['tree', 'Palm tree'], ['bolt', 'Lightning'], ['crown', 'Crown'], ['cork', 'Cork']];
  const CAPS = [['plain', 'Plain'], ['halves', 'Halves'], ['stripe', 'Stripe'], ['quarters', 'Quarters'], ['rays', 'Rays'], ['dots', 'Dots']];

  // Made-up mineral brands, one for each club colour. c1 tin, c2 second ink, c3 name band, ink lettering.
  const BRANDS = [
    { id: 'osanko', name: 'Osanko', drink: 'Orange', c1: '#f0641c', c2: '#ffd9a0', c3: '#7a1730', ink: '#fff3dc', art: 'slice' },
    { id: 'kolawa', name: 'Kolawa', drink: 'Cola', c1: '#c8201f', c2: '#e5a50a', c3: '#e5a50a', ink: '#4a1210', art: 'sash' },
    { id: 'zobaya', name: 'Zobaya', drink: 'Zobo', c1: '#7a1730', c2: '#d8437f', c3: '#f3e6c8', ink: '#7a1730', art: 'petals' },
    { id: 'gwabaz', name: 'Gwabaz', drink: 'Guava', c1: '#d8437f', c2: '#ffd0da', c3: '#1f6b3c', ink: '#fff3dc', art: 'seeds' },
    { id: 'abarbo', name: 'Abarbo', drink: 'Pineapple', c1: '#e5a50a', c2: '#a8620c', c3: '#1f6b3c', ink: '#fff0b8', art: 'lattice' },
    { id: 'kunuwa', name: 'Kunuwa', drink: 'Tigernut', c1: '#f3e6c8', c2: '#c08a4a', c3: '#6b3c1c', ink: '#f8ecd0', art: 'rings' },
    { id: 'lemuzi', name: 'Lemuzi', drink: 'Lemon lime', c1: '#1f8a4c', c2: '#c9dc3c', c3: '#c9dc3c', ink: '#124a2a', art: 'zigzag' },
    { id: 'cittar', name: 'Cittar', drink: 'Ginger', c1: '#0f7f86', c2: '#f2c76a', c3: '#f2c76a', ink: '#0b4a50', art: 'rays' },
    { id: 'omiyo', name: 'Omiyo', drink: 'Soda water', c1: '#6db7e8', c2: '#f4fbff', c3: '#f4fbff', ink: '#1a4f86', art: 'bubbles' },
    { id: 'bittaz', name: 'Bittaz', drink: 'Bitter lemon', c1: '#1d4fc4', c2: '#f4d53a', c3: '#f4d53a', ink: '#12307c', art: 'half' },
    { id: 'agbalu', name: 'Agbalu', drink: 'Star apple', c1: '#4b2f96', c2: '#f08a3c', c3: '#f08a3c', ink: '#2c1a60', art: 'star' },
    { id: 'bakimo', name: 'Bakimo', drink: 'Malt', c1: '#23201f', c2: '#c79a3a', c3: '#c79a3a', ink: '#23201f', art: 'grain' }
  ];
  // Prize corks. Kept out of BRANDS so nobody is dealt one by accident. Champion comes from training; each of
  // the others comes from beating the special team that wears it. Looks only: a prize cork flicks like any other.
  const CHAMPION = { id: 'champion', name: 'Champion', drink: 'Street legend', c1: '#d9a521', c2: '#fff0b0', c3: '#2a1512', ink: '#ffd968', art: 'rays' };
  const PRIZES = [CHAMPION,
    { id: 'goslow', name: 'Go-Slow', drink: 'Lagos traffic', c1: '#e5a50a', c2: '#23201f', c3: '#23201f', ink: '#ffd23f', art: 'checks' },
    { id: 'uplight', name: 'Up Light', drink: 'Power is back', c1: '#171a3a', c2: '#ffe14d', c3: '#ffe14d', ink: '#171a3a', art: 'bulbs' },
    { id: 'harmattan', name: 'Harmattan', drink: 'Dust season', c1: '#c9a06a', c2: '#f6e3bd', c3: '#6b3c1c', ink: '#f6e3bd', art: 'swirl' },
    { id: 'owambe', name: 'Owambe', drink: 'Party cloth', c1: '#8a1f6d', c2: '#f2c94c', c3: '#f2c94c', ink: '#5a1048', art: 'coral' }
  ];
  const brandOf = id => BRANDS.find(b => b.id === id) || PRIZES.find(b => b.id === id), matching = c => (BRANDS.find(b => b.c1 === c) || BRANDS[0]).id;
  // what cork number n of a club is stamped with: a brand, or nothing when the club prints its own
  const stamp = (club, n) => club.brand === 'mix' ? BRANDS[(n * 5 + 7) % 12] : brandOf(club.brand);

  const HOME = { name: 'Orange', short: 'Orange', c1: '#f0641c', c2: '#f3e6c8', shape: 'round', sign: 'cork', cap: 'plain', brand: 'osanko' };
  // alt = away colour, worn when the two clubs look too much alike
  const RIVALS = [
    { name: 'Blue', short: 'Blue', c1: '#1d4fc4', c2: '#f3e6c8', shape: 'round', sign: 'cork', cap: 'plain', alt: '#f3e6c8' },
    { name: 'Mango Tree', short: 'Mango', c1: '#1f8a4c', c2: '#e5a50a', shape: 'shield', sign: 'tree', cap: 'halves', alt: '#e5a50a' },
    { name: 'Compound Kings', short: 'Kings', c1: '#7a1730', c2: '#e5a50a', shape: 'banner', sign: 'crown', cap: 'stripe', alt: '#6db7e8' },
    { name: 'Danfo Boys', short: 'Danfo', c1: '#e5a50a', c2: '#23201f', shape: 'diamond', sign: 'bolt', cap: 'stripe', alt: '#23201f' },
    { name: 'Mama Put FC', short: 'Mama', c1: '#c8201f', c2: '#f3e6c8', shape: 'shield', sign: 'star', cap: 'dots', alt: '#4b2f96' },
    { name: 'Keke Riders', short: 'Keke', c1: '#0f7f86', c2: '#f3e6c8', shape: 'round', sign: 'sun', cap: 'rays', alt: '#d8437f' },
    // Named after real neighbourhoods; the clubs themselves are made up. Colours and crests only, so every match stays fair.
    { name: 'Ojuelegba Riders', short: 'Ojueleg', area: 'Ojuelegba, Lagos', c1: '#23201f', c2: '#e5a50a', shape: 'diamond', sign: 'bolt', cap: 'halves', alt: '#e5a50a' },
    { name: 'Surulere Aces', short: 'Suruler', area: 'Surulere, Lagos', c1: '#c8201f', c2: '#f3e6c8', shape: 'shield', sign: 'star', cap: 'quarters', alt: '#f3e6c8' },
    { name: 'Mushin Menders', short: 'Mushin', area: 'Mushin, Lagos', c1: '#4b2f96', c2: '#e5a50a', shape: 'banner', sign: 'crown', cap: 'dots', alt: '#e5a50a' },
    { name: 'Yaba Coders', short: 'Yaba', area: 'Yaba, Lagos', c1: '#0f7f86', c2: '#e5a50a', shape: 'round', sign: 'bolt', cap: 'quarters', alt: '#d8437f' },
    { name: 'Ajegunle Drummers', short: 'Ajegunl', area: 'Ajegunle, Lagos', c1: '#1f8a4c', c2: '#f3e6c8', shape: 'round', sign: 'sun', cap: 'rays', alt: '#f0641c' },
    { name: 'Festac Lanterns', short: 'Festac', area: 'Festac Town, Lagos', c1: '#7a1730', c2: '#f3e6c8', shape: 'banner', sign: 'sun', cap: 'halves', alt: '#6db7e8' },
    { name: 'Ikeja Flyers', short: 'Ikeja', area: 'Ikeja, Lagos', c1: '#6db7e8', c2: '#1d4fc4', shape: 'shield', sign: 'star', cap: 'stripe', alt: '#7a1730' },
    { name: 'Agege Bakers', short: 'Agege', area: 'Agege, Lagos', c1: '#f3e6c8', c2: '#c8201f', shape: 'round', sign: 'crown', cap: 'dots', alt: '#1f8a4c' },
    { name: 'Bariga Boatmen', short: 'Bariga', area: 'Bariga, Lagos', c1: '#1d4fc4', c2: '#6db7e8', shape: 'shield', sign: 'tree', cap: 'stripe', alt: '#f3e6c8' },
    { name: 'Garki Traders', short: 'Garki', area: 'Garki, Abuja', c1: '#1f8a4c', c2: '#23201f', shape: 'diamond', sign: 'cork', cap: 'quarters', alt: '#e5a50a' },
    { name: 'Bodija Scholars', short: 'Bodija', area: 'Bodija, Ibadan', c1: '#d8437f', c2: '#4b2f96', shape: 'shield', sign: 'star', cap: 'rays', alt: '#0f7f86' },
    { name: 'Diobu Welders', short: 'Diobu', area: 'Diobu, Port Harcourt', c1: '#23201f', c2: '#c8201f', shape: 'banner', sign: 'bolt', cap: 'stripe', alt: '#f0641c' },
    { name: 'Ogbete Miners', short: 'Ogbete', area: 'Ogbete, Enugu', c1: '#e5a50a', c2: '#7a1730', shape: 'diamond', sign: 'sun', cap: 'halves', alt: '#4b2f96' },
    { name: 'Sabon Gari Dyers', short: 'Sabon', area: 'Sabon Gari, Kano', c1: '#1d4fc4', c2: '#f3e6c8', shape: 'round', sign: 'star', cap: 'rays', alt: '#e5a50a' },
    // Special teams. Beat one on Medium or Hard to win the cork it wears.
    { name: 'Go-Slow United', short: 'Go-Slow', prize: 'goslow', c1: '#e5a50a', c2: '#23201f', shape: 'banner', sign: 'cork', cap: 'stripe', alt: '#23201f' },
    { name: 'Up Light FC', short: 'UpLight', prize: 'uplight', c1: '#23201f', c2: '#e5a50a', shape: 'round', sign: 'bolt', cap: 'rays', alt: '#6db7e8' },
    { name: 'Harmattan XI', short: 'Dust XI', prize: 'harmattan', c1: '#f3e6c8', c2: '#7a1730', shape: 'shield', sign: 'sun', cap: 'dots', alt: '#1d4fc4' },
    { name: 'Owambe All Stars', short: 'Owambe', prize: 'owambe', c1: '#d8437f', c2: '#e5a50a', shape: 'diamond', sign: 'crown', cap: 'quarters', alt: '#1f8a4c' }
  ];
  function kit(home, r) {
    const like = gap(home.c1, r.c1) < 170, o = like ? { ...r, c1: r.alt, c2: gap(r.alt, r.c2) < 200 ? r.c1 : r.c2 } : { ...r };
    // the other side opens a mineral whose corks nobody could mistake for yours
    const mine = brandOf(home.brand), far = c => gap(c, home.c1) >= 170 && (!mine || gap(c, mine.c1) >= 170), c = [o.c1, r.c1, r.alt, ...BRANDS.map(b => b.c1)].find(far);
    const p = brandOf(r.prize || (r.friend ? r.brand : '')); // special teams and friends wear their own cork unless it looks like yours
    o.brand = p && far(p.c1) && home.brand !== p.id ? p.id : matching(c || o.c1); return o;
  }
  const shorten = n => n.split(' ')[0].slice(0, 7);
  // keep only what we know, so an old or broken save can never stop the game
  function clean(s) {
    const o = { ...HOME }; if (!s || typeof s !== 'object') return o;
    const pick = (k, L) => { if (L.some(e => e[0] === s[k])) o[k] = s[k]; };
    if (typeof s.name === 'string' && s.name.trim()) o.name = s.name.trim().slice(0, 18);
    o.short = typeof s.short === 'string' && s.short.trim() ? s.short.trim().slice(0, 7) : shorten(o.name);
    pick('c1', COLOURS); pick('c2', COLOURS); pick('shape', SHAPES); pick('sign', SIGNS); pick('cap', CAPS);
    o.brand = s.brand === 'club' || s.brand === 'mix' || brandOf(s.brand) ? s.brand : o.cap === 'plain' ? matching(o.c1) : 'club'; return o;
  }

  const crimp = (g, R, d) => { g.beginPath(); for (let i = 0; i <= 168; i++) { const a = i / 168 * TAU, r = R * (1 - d + d * Math.cos(a * 21)); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); };

  // A brand's print, for a flat top of radius F inside a cork of radius R. With a number, the name curves
  // over the paper number; without one, it runs straight across, as on a fresh cork.
  const ART = {
    checks(g, F, R) { const s = F * .3; for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) if ((i + j) % 2) g.fillRect(i * s, j * s, s, s); },
    bulbs(g, F) { for (let i = 0; i < 10; i++) { g.save(); g.rotate(i / 10 * TAU); g.beginPath(); g.arc(0, -F * .8, F * .1, 0, TAU); g.fill(); g.fillRect(-F * .045, -F * .72, F * .09, F * .12); g.restore(); } g.strokeStyle = g.fillStyle; g.lineWidth = F * .03; g.beginPath(); g.arc(0, 0, F * .6, 0, TAU); g.stroke(); },
    swirl(g, F) { g.strokeStyle = g.fillStyle; g.lineWidth = F * .08; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { g.save(); g.rotate(i / 6 * TAU); g.beginPath(); g.moveTo(F * .3, 0); g.bezierCurveTo(F * .5, F * .5, F * .8, F * .35, F * .92, F * .1); g.stroke(); g.restore(); } },
    coral(g, F) { for (const [d, n, r] of [[.88, 20, .075], [.68, 14, .07]]) for (let i = 0; i < n; i++) { const a = i / n * TAU; g.beginPath(); g.arc(Math.cos(a) * F * d, Math.sin(a) * F * d, F * r, 0, TAU); g.fill(); } },
    slice(g, F) { for (let i = 0; i < 9; i++) { g.save(); g.rotate((i + .5) / 9 * TAU); g.beginPath(); g.moveTo(0, -F * .12); g.lineTo(F * .27, -F * .82); g.quadraticCurveTo(0, -F * .98, -F * .27, -F * .82); g.fill(); g.restore(); } },
    sash(g, F, R) { g.save(); g.rotate(-.6); g.fillRect(-R, F * .2, 2 * R, F * .3); g.fillRect(-R, F * .6, 2 * R, F * .09); g.restore(); },
    petals(g, F) { for (let i = 0; i < 5; i++) { g.save(); g.rotate((i + .5) / 5 * TAU); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(F * .75, -F * .35, F * .45, -F * 1.15, 0, -F * .9); g.bezierCurveTo(-F * .45, -F * 1.15, -F * .75, -F * .35, 0, 0); g.fill(); g.restore(); } },
    seeds(g, F) { g.beginPath(); g.arc(0, 0, F * .92, 0, TAU); g.arc(0, 0, F * .84, 0, TAU, true); g.fill(); for (let i = 0; i < 14; i++) { g.save(); g.rotate(i / 14 * TAU); g.beginPath(); g.ellipse(0, -F * .7, F * .045, F * .085, 0, 0, TAU); g.fill(); g.restore(); } },
    lattice(g, F, R) { g.strokeStyle = g.fillStyle; g.lineWidth = F * .055; g.beginPath(); for (let i = -6; i <= 6; i++) for (const k of [-1, 1]) { g.moveTo(i * F * .32 - k * R, -R); g.lineTo(i * F * .32 + k * R, R); } g.stroke(); },
    rings(g, F) { g.strokeStyle = g.fillStyle; g.lineWidth = F * .07; for (const k of [.93, .75, .57]) { g.beginPath(); g.arc(0, 0, F * k, 0, TAU); g.stroke(); } },
    zigzag(g, F) { g.beginPath(); for (let i = 0; i <= 28; i++) { const a = i / 28 * TAU, r = i % 2 ? F * .66 : F * .95; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.arc(0, 0, F * .99, 0, TAU, true); g.fill(); },
    rays(g, F, R) { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, a, a + TAU / 24); g.fill(); } },
    bubbles(g, F) { for (let i = 0; i < 18; i++) { const a = i * 2.4, d = F * (.45 + (i * 7 % 10) / 21); g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, F * (.05 + i % 4 * .03), 0, TAU); g.fill(); } },
    half(g, F) { g.beginPath(); g.arc(0, 0, F * .99, .12, Math.PI - .12); g.fill(); },
    star(g, F) { g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = i % 2 ? F * .5 : F * .98; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); },
    grain(g, F) { for (let i = 0; i < 16; i++) { g.save(); g.rotate(i / 16 * TAU); for (const k of [-1, 1]) { g.beginPath(); g.ellipse(k * F * .06, -F * .8, F * .045, F * .13, k * .5, 0, TAU); g.fill(); } g.restore(); } }
  };
  function brandPrint(g, F, R, b, numbered) {
    g.save(); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip(); g.fillStyle = b.c1; g.fillRect(-R, -R, 2 * R, 2 * R); g.fillStyle = b.c2; ART[b.art](g, F, R);
    const t = b.name.toUpperCase(); g.textAlign = 'center'; g.textBaseline = 'middle';
    if (numbered) {
      const at = .26; g.strokeStyle = b.c3; g.lineWidth = F * .31; g.beginPath(); g.arc(0, 0, F * .815, -TAU / 4 - at * (t.length / 2 + .3), -TAU / 4 + at * (t.length / 2 + .3)); g.stroke();
      g.fillStyle = b.ink; g.font = `700 ${F * .3}px "Passion One",Impact,sans-serif`;
      [...t].forEach((c, i) => { g.save(); g.rotate((i - (t.length - 1) / 2) * at); g.fillText(c, 0, -F * .8); g.restore(); });
    } else {
      g.fillStyle = b.c3; g.fillRect(-R, -F * .34, 2 * R, F * .74); g.fillStyle = b.ink; g.font = '700 100px "Passion One",Impact,sans-serif'; const k = Math.min(F * .56, 100 * F * 1.7 / g.measureText(t).width);
      g.font = `700 ${k}px "Passion One",Impact,sans-serif`; g.fillText(t, 0, -F * .05);
      g.font = `700 ${F * .18}px Barlow,Arial,sans-serif`; g.fillText(b.drink.toUpperCase(), 0, F * .27);
    }
    g.restore();
  }
  // the paper number. It takes the club's colour when the cork does not, so you can always tell whose it is.
  function paper(club, b) { const own = b && (club.brand === 'mix' || gap(b.c1, club.c1) > 170); return own ? [club.c1, lum(club.c1) > .55 ? INK : '#ffffff'] : [PAPER, b ? (lum(b.c1) > .55 ? INK : mix(b.c1, '#000000', .35)) : lum(club.c1) > .72 ? INK : mix(club.c1, '#000000', .38)]; }

  // the painted back of a cork with a paper shirt number stuck on, as players remember doing
  function capFace(g, R, club, n, px, seed) {
    let q = 7 + (seed || 0) * 40 + n; const rnd = () => ((q = q * 16807 % 2147483647) - 1) / 2147483646; rnd();
    const br = stamp(club, n), [sheet, dark] = paper(club, br), plain = !br && club.cap === 'plain', r = R * .84;
    crimp(g, R * .95, .03); g.fillStyle = mix(br ? br.c1 : club.c1, '#000000', .28); g.fill();
    g.save(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = club.c1; g.fill(); g.clip(); g.fillStyle = club.c2;
    if (br) brandPrint(g, r, r, br, true);
    else if (club.cap === 'halves') g.fillRect(0, -R, R, 2 * R);
    else if (club.cap === 'stripe') g.fillRect(-R * .34, -R, R * .68, 2 * R);
    else if (club.cap === 'quarters') { g.fillRect(0, -R, R, R); g.fillRect(-R, 0, R, R); }
    else if (club.cap === 'rays') for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, a, a + TAU / 20); g.fill(); }
    else if (club.cap === 'dots') for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; g.beginPath(); g.arc(Math.cos(a) * R * .7, Math.sin(a) * R * .7, R * .095, 0, TAU); g.fill(); }
    g.restore();
    const pr = plain ? .61 : .54;
    g.beginPath(); for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, d = R * (pr + (i % 3 - 1) * .012); g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath(); g.fillStyle = sheet; g.fill(); g.strokeStyle = 'rgba(60,30,15,.4)'; g.lineWidth = px * .8; g.stroke();
    g.fillStyle = dark; g.font = `700 ${R * (n > 9 ? .86 : 1.02) * (plain ? 1 : .92)}px "Passion One",Impact,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 0, R * .06);
    for (let i = 0; i < 7; i++) { const a = rnd() * TAU, d = R * (.64 + rnd() * .16), l = R * (.1 + rnd() * .2), b = rnd() * TAU; g.strokeStyle = rnd() < .6 ? 'rgba(225,220,210,.55)' : 'rgba(50,25,15,.35)'; g.lineWidth = px * (.5 + rnd() * .6); g.beginPath(); g.moveTo(Math.cos(a) * d, Math.sin(a) * d); g.lineTo(Math.cos(a) * d + Math.cos(b) * l, Math.sin(a) * d + Math.sin(b) * l); g.stroke(); }
  }

  // the same cork for the 3D view: printed tin with the drink's name round the edge and a paper number stuck on.
  // The flat top reaches about .66 of R; beyond that the picture runs down the pleats.
  function capPrint(g, R, club, n) {
    const br = stamp(club, n), [sheet, dark] = paper(club, br);
    if (br) brandPrint(g, R * .67, R * .985, br, true); else {
    g.beginPath(); g.arc(0, 0, R * .985, 0, TAU); g.fillStyle = mix(club.c1, '#000000', .12); g.fill();
    g.save(); g.beginPath(); g.arc(0, 0, R * .985, 0, TAU); g.clip(); g.fillStyle = club.c1; g.beginPath(); g.arc(0, 0, R * .8, 0, TAU); g.fill(); g.fillStyle = club.c2;
    if (club.cap === 'halves') g.fillRect(0, -R, R, 2 * R);
    else if (club.cap === 'stripe') g.fillRect(-R * .3, -R, R * .6, 2 * R);
    else if (club.cap === 'quarters') { g.fillRect(0, -R, R, R); g.fillRect(-R, 0, R, R); }
    else if (club.cap === 'rays') for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, a, a + TAU / 20); g.fill(); }
    else if (club.cap === 'dots') for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.beginPath(); g.arc(Math.cos(a) * R * .58, Math.sin(a) * R * .58, R * .06, 0, TAU); g.fill(); }
    g.restore();
    if (club.cap === 'plain') { // drink name round the rim, as on a real mineral cork
      const t = (DRINK[club.c1] || 'MINERAL') + ' · '; g.fillStyle = gap(club.c1, club.c2) < 120 ? PAPER : club.c2; g.font = `700 ${R * .15}px "Passion One",Impact,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const k = Math.max(1, Math.round(26 / t.length)), N = t.length * k;
      for (let i = 0; i < N; i++) { g.save(); g.rotate(i / N * TAU); g.fillText(t[i % t.length], 0, -R * .575); g.restore(); }
    } }
    const q = i => 1 + ((i * 7 + n * 3) % 5 - 2) * .012;
    g.beginPath(); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, d = R * (br ? .435 : .47) * q(i); g.lineTo(Math.cos(a) * d + R * .008, Math.sin(a) * d + R * .012); } g.closePath(); g.fillStyle = 'rgba(30,15,8,.35)'; g.fill();
    g.beginPath(); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, d = R * (br ? .43 : .465) * q(i); g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath(); g.fillStyle = sheet; g.fill();
    g.fillStyle = dark; g.font = `700 ${R * (n > 9 ? .66 : .82)}px "Passion One",Impact,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 0, R * .05);
  }

  // a fresh cork for the picker: the whole brand print, no number
  function capBrand(g, R, b) {
    crimp(g, R * .95, .05); g.save(); g.fillStyle = mix(b.c1, '#000000', .3); g.fill(); g.clip(); g.restore(); brandPrint(g, R * .82, R * .82, b, false);
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = R * .03; g.beginPath(); g.arc(0, 0, R * .81, 3.4, 5.2); g.stroke();
  }

  const outline = {
    shield(g) { g.moveTo(-.78, -.86); g.lineTo(.78, -.86); g.lineTo(.78, .1); g.bezierCurveTo(.78, .6, .36, .82, 0, .97); g.bezierCurveTo(-.36, .82, -.78, .6, -.78, .1); },
    round(g) { g.arc(0, 0, .92, 0, TAU); },
    banner(g) { g.moveTo(-.74, -.92); g.lineTo(.74, -.92); g.lineTo(.74, .92); g.lineTo(0, .54); g.lineTo(-.74, .92); },
    diamond(g) { g.moveTo(0, -.97); g.lineTo(.9, 0); g.lineTo(0, .97); g.lineTo(-.9, 0); }
  };
  const sign = {
    star(g) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * TAU / 10, r = i % 2 ? .42 : 1; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); },
    sun(g) { g.beginPath(); g.arc(0, 0, .48, 0, TAU); g.fill(); for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * TAU / 8); g.beginPath(); g.moveTo(-.16, -.6); g.lineTo(.16, -.6); g.lineTo(0, -1); g.fill(); g.restore(); } },
    tree(g) { g.beginPath(); g.moveTo(-.06, -.3); g.quadraticCurveTo(.14, .3, -.02, 1); g.lineTo(.24, 1); g.quadraticCurveTo(.3, .3, .08, -.3); g.fill(); for (const [x, y, c] of [[-1, .1, -.75], [-.8, -.72, -.9], [.1, -1.05, -.8], [.86, -.66, -.9], [1, .16, -.75]]) { g.beginPath(); g.moveTo(0, -.22); g.quadraticCurveTo(x * .6, c, x, y); g.quadraticCurveTo(x * .5, c + .5, 0, -.22); g.fill(); } },
    bolt(g) { g.beginPath(); for (const [x, y] of [[.28, -1], [-.6, .16], [-.06, .16], [-.28, 1], [.6, -.2], [.06, -.2]]) g.lineTo(x, y); g.fill(); },
    crown(g) { g.beginPath(); for (const [x, y] of [[-.95, -.55], [-.45, -.02], [0, -.85], [.45, -.02], [.95, -.55], [.76, .42], [-.76, .42]]) g.lineTo(x, y); g.fill(); g.fillRect(-.76, .54, 1.52, .24); },
    cork(g) { crimp(g, .98, .07); g.arc(0, 0, .62, 0, TAU, true); g.fill('evenodd'); g.beginPath(); g.arc(0, 0, .4, 0, TAU); g.fill(); }
  };
  function crest(cv, club) {
    const g = cv.getContext('2d'), s = cv.width / 2; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.translate(s, cv.height / 2); g.scale(s, s);
    const path = () => { g.beginPath(); outline[club.shape](g); g.closePath(); };
    path(); g.fillStyle = club.c1; g.fill();
    // a lit left half gives it a folded, painted-tin look
    g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(-1, -1, 1, 2); g.restore();
    // the edge stays pale so any club shows on the dark board
    path(); g.lineJoin = 'round'; g.strokeStyle = lum(club.c1) > .75 ? mix(club.c1, '#000000', .45) : PAPER; g.lineWidth = .09; g.stroke();
    g.fillStyle = gap(club.c1, club.c2) < 120 ? (lum(club.c1) > .5 ? INK : PAPER) : club.c2; g.translate(0, club.shape === 'banner' ? -.2 : club.shape === 'shield' ? -.06 : 0); g.scale(.5, .5); sign[club.sign](g);
  }

  /* Adverts painted on the floor. Every advertiser on the floor is made up; to sell a space, change one line here.
     t = name, s = slogan, c = panel, k = lettering */
  const ADS = [
    { t: 'KOLAWA', s: 'Cold cola, sharp sharp', c: '#c8201f', k: '#fff3dc' },
    { t: 'MAMA PUT RICE', s: 'Hot. Plenty. Correct.', c: '#1f6b3c', k: '#fff0b8' },
    { t: 'ADVERTISE HERE', s: 'Your brand on this pitch', c: '#fbf4e2', k: '#7a1730' },
    { t: 'BITTAZ', s: 'Bitter lemon', c: '#1d4fc4', k: '#f4d53a' },
    { t: 'DANFO EXPRESS', s: 'Enter with your change', c: '#e5a50a', k: '#23201f' },
    { t: 'OSANKO', s: 'Squeeze the day', c: '#f0641c', k: '#fff3dc' },
    { t: 'OMIYO', s: 'Soda water', c: '#6db7e8', k: '#1a4f86' },
    { t: 'BAKIMO', s: 'Malt with muscle', c: '#23201f', k: '#e0b04a' }
  ];
  // The banners standing beside the pitch, left to right. A banner with no slogan shows the name alone.
  // Veritas (useveritasapp.com) is a real advertiser: art is its logo and address drawn by source/veritas.py for 1600 by 336.
  const BANNERS = [{ t: 'VERITAS', s: 'Get paid. Every time.', c: '#feea27', k: '#362e01', art: 'M-480.24 -60a89.24 89.24 0 1 1 178.48 0a89.24 89.24 0 1 1 -178.48 0zM-469.66 -60a78.66 78.66 0 1 0 157.32 0a78.66 78.66 0 1 0 -157.32 0zM-329.36 -60a89.24 89.24 0 1 1 178.48 0a89.24 89.24 0 1 1 -178.48 0zM-318.78 -60a78.66 78.66 0 1 0 157.32 0a78.66 78.66 0 1 0 -157.32 0zM-351.44 -60a35.88 35.88 0 1 1 71.76 0a35.88 35.88 0 1 1 -71.76 0zM-117.3 -127.8Q-119.5 -133.6 -113.1 -133.6H-99Q-93.1 -133.6 -90.9 -127.5L-63.8 -53.6Q-61.7 -47.9 -61.4 -46Q-61 -44.1 -60.6 -39.7H-60.2Q-59.8 -44.1 -59.4 -46Q-59.1 -47.9 -57.1 -53.6L-30 -127.5Q-27.8 -133.6 -21.8 -133.6H-7.7Q-1.4 -133.6 -3.6 -127.8L-45.9 -13.8Q-48.6 -6.6 -54.2 -6.6H-66.6Q-72.3 -6.6 -74.9 -13.8ZM6.9 -53.1Q6.9 -75.5 18.1 -88.4Q29.3 -101.4 49.8 -101.4Q73.5 -101.4 85 -89.2Q96.5 -76.9 96.5 -49.8Q96.5 -44.5 91.6 -44.5H33.1Q34.6 -29.8 40.4 -26Q46.2 -22.2 53.9 -22.2Q61.3 -22.2 65.2 -24.2Q69.1 -26.1 71.7 -29.5Q74.8 -33.4 79.2 -30.7L88 -25.3Q93.3 -22.1 89.5 -17.7Q84.1 -11.2 76.9 -8.1Q69.6 -4.9 53.9 -4.9Q28.5 -4.9 17.7 -17.8Q6.9 -30.7 6.9 -53.1ZM33.2 -62.2H71.7Q71.7 -71.8 67 -77.9Q62.2 -83.9 51.7 -83.9Q43.4 -83.9 38.5 -78.1Q33.7 -72.3 33.2 -62.2ZM123 -6.6Q117.7 -6.6 117.7 -12V-94.3Q117.7 -99.6 123 -99.6H137Q142.3 -99.6 142.3 -94.3V-87H142.6Q144.9 -92.7 150.3 -97Q155.7 -101.4 163.1 -101.4Q168.1 -101.4 171.4 -100.1Q174.5 -99 173.8 -95.9L171.3 -85.3Q170.5 -81.8 166.5 -83.2Q164.2 -84 162.1 -84Q153.6 -84 148 -73.8Q142.5 -63.7 142.5 -44.2V-12Q142.5 -6.6 137.2 -6.6ZM194.4 -6.6Q189.1 -6.6 189.1 -12V-94.3Q189.1 -99.6 194.4 -99.6H208.6Q213.9 -99.6 213.9 -94.3V-12Q213.9 -6.6 208.6 -6.6ZM194.4 -113.2Q189.1 -113.2 189.1 -118.5V-129.9Q189.1 -135.2 194.4 -135.2H208.6Q213.9 -135.2 213.9 -129.9V-118.5Q213.9 -113.2 208.6 -113.2ZM236.7 -81.9Q231.5 -81.9 231.5 -86.3V-95.2Q231.5 -99.6 236.7 -99.6H242.7V-102.7Q242.7 -106.7 244.6 -110L251.4 -121.9Q253.4 -125.3 256 -125.3H262.2Q267.5 -125.3 267.5 -120V-99.6H281.9Q287.1 -99.6 287.1 -95.2V-86.3Q287.1 -81.9 281.9 -81.9H267.5V-38Q267.5 -29 268.8 -25Q270.1 -21.1 275.5 -21.1Q278.2 -21.1 281.7 -22Q285.1 -22.9 287.1 -23.8Q290.2 -25.2 291.2 -21.8L293.8 -11.7Q294.6 -8.7 291.5 -7.3Q288.6 -5.9 283.5 -4.8Q278.4 -3.7 273.3 -3.7Q260.6 -3.7 251.7 -8.9Q242.7 -14.2 242.7 -30.5V-81.9ZM307.3 -31.4Q307.3 -49.1 324.3 -57.1Q341.2 -65.1 362.9 -65.6V-69.1Q362.9 -77.3 358.8 -80.7Q354.7 -84 347.5 -84Q342.3 -84 338.4 -82.6Q334.4 -81.1 331.6 -79.2Q328.7 -77.3 326.4 -75.3Q322.3 -71.8 319.7 -75L312.3 -84Q309.6 -87.4 313.6 -90.9Q316.7 -93.7 320.9 -95.7Q325 -97.7 331.8 -99.6Q338.6 -101.4 349.5 -101.4Q367.9 -101.4 377.8 -92.9Q387.7 -84.4 387.7 -67.8V-12Q387.7 -6.6 382.3 -6.6H367.8Q363 -6.6 363 -12V-14.6H362.9Q357.6 -9.6 350.3 -7.2Q343 -4.9 336.9 -4.9Q322.4 -4.9 314.9 -12Q307.3 -19.1 307.3 -31.4ZM333.6 -32Q333.6 -28.9 334.8 -26.6Q336 -24.3 338.7 -23.3Q341.3 -22.2 344.6 -22.2Q349.1 -22.2 353.4 -23.5Q357.6 -24.7 362.9 -29.3V-48.5Q348 -46.8 342.9 -44.2Q337.9 -41.5 335.7 -38.7Q333.6 -35.9 333.6 -32ZM411.7 -12.8Q407.4 -15.9 409.3 -19.5L413.8 -27.7Q416.2 -32.1 421.3 -28.8Q426.3 -25.4 433.2 -23.8Q440 -22.2 445.7 -22.2Q449.7 -22.2 453.1 -23Q456.6 -23.8 459 -26.1Q461.4 -28.4 461.4 -32.8Q461.4 -35.5 460 -37.4Q458.5 -39.2 456.3 -40.2Q454.1 -41.2 451.6 -41.8Q448.4 -42.6 442.2 -44.4Q436.1 -46.3 430.4 -48.8Q425.7 -50.8 421.2 -54.5Q416.8 -58.2 414.7 -62.7Q412.6 -67.2 412.6 -73.8Q412.6 -82.8 417.8 -89.5Q423 -96.2 431.2 -98.8Q439.4 -101.4 451.7 -101.4Q460.1 -101.4 467.9 -99Q475.8 -96.6 479.2 -94.5Q484.5 -91.1 481.8 -87.3L476.4 -79.4Q474 -75.9 468.5 -78.9Q464.3 -81.2 460.3 -82.6Q456.2 -84 451.3 -84Q447.9 -84 444.8 -83.3Q441.7 -82.6 439.6 -80.7Q437.4 -78.7 437.4 -75.5Q437.4 -72.2 439.4 -70.3Q441.4 -68.3 444 -67.5Q446.6 -66.6 449 -65.8Q453.9 -64.2 459 -62.7Q464 -61.3 469.3 -59.2Q473.8 -57.5 478 -54.2Q482.3 -50.9 484.2 -45.9Q486.2 -40.8 486.2 -34.4Q486.2 -25.8 481 -18.4Q475.9 -11.1 467.5 -8Q459.1 -4.9 447.9 -4.9Q435.4 -4.9 426.7 -6.6Q417.9 -8.4 411.7 -12.8ZM-445.3 101.3V75.1Q-445.3 72.2 -442.4 72.2H-434.8Q-432 72.2 -432 75.1V97.9Q-432 108.2 -430.6 111Q-429.2 113.7 -424.6 113.7Q-419.8 113.7 -417.3 109.8Q-414.7 105.9 -414.7 93.7V75.1Q-414.7 72.2 -411.9 72.2H-404.3Q-401.5 72.2 -401.5 75.1V119.2Q-401.5 122 -404.3 122H-411.8Q-414.6 122 -414.6 119.2V116.4H-414.8Q-417 120.2 -420.4 121.5Q-423.7 122.9 -428.3 122.9Q-435.6 122.9 -440.4 118.3Q-445.3 113.7 -445.3 101.3ZM-386.6 118.7Q-388.9 117 -387.8 115.1L-385.4 110.7Q-384.1 108.3 -381.4 110.1Q-378.7 111.9 -375.1 112.8Q-371.4 113.7 -368.4 113.7Q-366.2 113.7 -364.4 113.2Q-362.5 112.8 -361.2 111.6Q-360 110.3 -360 108Q-360 106.5 -360.7 105.5Q-361.5 104.5 -362.7 104Q-363.8 103.5 -365.2 103.2Q-366.9 102.7 -370.2 101.8Q-373.5 100.8 -376.6 99.4Q-379.1 98.3 -381.5 96.4Q-383.9 94.4 -385 92Q-386.1 89.6 -386.1 86Q-386.1 81.2 -383.3 77.6Q-380.5 74 -376.1 72.6Q-371.7 71.3 -365.1 71.3Q-360.7 71.3 -356.4 72.5Q-352.2 73.8 -350.4 75Q-347.6 76.8 -349 78.8L-351.9 83Q-353.2 84.9 -356.2 83.3Q-358.4 82.1 -360.5 81.3Q-362.7 80.6 -365.4 80.6Q-367.2 80.6 -368.8 80.9Q-370.5 81.3 -371.6 82.4Q-372.8 83.4 -372.8 85.1Q-372.8 86.9 -371.7 87.9Q-370.7 88.9 -369.3 89.4Q-367.9 89.9 -366.6 90.3Q-363.9 91.2 -361.2 92Q-358.5 92.7 -355.7 93.8Q-353.3 94.8 -351 96.5Q-348.8 98.3 -347.7 101Q-346.7 103.7 -346.7 107.2Q-346.7 111.8 -349.4 115.7Q-352.2 119.6 -356.7 121.3Q-361.2 122.9 -367.2 122.9Q-373.9 122.9 -378.5 122Q-383.2 121.1 -386.6 118.7ZM-337.6 97.1Q-337.6 85.1 -331.6 78.2Q-325.6 71.3 -314.6 71.3Q-301.9 71.3 -295.7 77.8Q-289.6 84.3 -289.6 98.9Q-289.6 101.7 -292.2 101.7H-323.5Q-322.8 109.6 -319.6 111.6Q-316.5 113.7 -312.4 113.7Q-308.4 113.7 -306.4 112.6Q-304.3 111.6 -302.9 109.8Q-301.2 107.7 -298.9 109.1L-294.1 112Q-291.3 113.7 -293.3 116.1Q-296.2 119.5 -300.1 121.2Q-304 122.9 -312.4 122.9Q-326 122.9 -331.8 116Q-337.6 109.1 -337.6 97.1ZM-323.5 92.2H-302.9Q-302.9 87.1 -305.4 83.9Q-308 80.6 -313.6 80.6Q-318 80.6 -320.6 83.7Q-323.2 86.8 -323.5 92.2ZM-279.5 75.9Q-280.7 72.2 -277.9 72.2H-269.5Q-267.2 72.2 -266.6 74.6L-259.3 102.4Q-258.6 104.7 -258.2 107Q-257.8 109.3 -257.7 110.7H-257.5Q-257.4 109.3 -257 107Q-256.6 104.7 -255.9 102.4L-248.6 74.6Q-248 72.2 -245.7 72.2H-237.3Q-234.5 72.2 -235.7 75.9L-249.4 118.8Q-250.4 122 -252.9 122H-262.3Q-264.8 122 -265.8 118.8ZM-228.1 97.1Q-228.1 85.1 -222.1 78.2Q-216.1 71.3 -205.1 71.3Q-192.4 71.3 -186.3 77.8Q-180.1 84.3 -180.1 98.9Q-180.1 101.7 -182.8 101.7H-214.1Q-213.3 109.6 -210.2 111.6Q-207 113.7 -202.9 113.7Q-199 113.7 -196.9 112.6Q-194.8 111.6 -193.4 109.8Q-191.8 107.7 -189.4 109.1L-184.7 112Q-181.9 113.7 -183.8 116.1Q-186.7 119.5 -190.6 121.2Q-194.5 122.9 -202.9 122.9Q-216.5 122.9 -222.3 116Q-228.1 109.1 -228.1 97.1ZM-214 92.2H-193.4Q-193.4 87.1 -195.9 83.9Q-198.5 80.6 -204.1 80.6Q-208.6 80.6 -211.2 83.7Q-213.8 86.8 -214 92.2ZM-163.9 122Q-166.8 122 -166.8 119.2V75.1Q-166.8 72.2 -163.9 72.2H-156.4Q-153.6 72.2 -153.6 75.1V78.9H-153.4Q-152.2 75.9 -149.3 73.6Q-146.4 71.3 -142.4 71.3Q-139.7 71.3 -138 71.9Q-136.3 72.5 -136.7 74.2L-138 79.8Q-138.5 81.7 -140.6 81Q-141.8 80.6 -143 80.6Q-147.5 80.6 -150.5 86Q-153.5 91.5 -153.5 101.9V119.2Q-153.5 122 -156.3 122ZM-123.6 122Q-126.5 122 -126.5 119.2V75.1Q-126.5 72.2 -123.6 72.2H-116.1Q-113.2 72.2 -113.2 75.1V119.2Q-113.2 122 -116.1 122ZM-123.6 64.9Q-126.5 64.9 -126.5 62.1V56Q-126.5 53.1 -123.6 53.1H-116.1Q-113.2 53.1 -113.2 56V62.1Q-113.2 64.9 -116.1 64.9ZM-99 81.7Q-101.8 81.7 -101.8 79.3V74.6Q-101.8 72.2 -99 72.2H-95.8V70.5Q-95.8 68.4 -94.8 66.7L-91.1 60.3Q-90.1 58.5 -88.6 58.5H-85.3Q-82.5 58.5 -82.5 61.3V72.2H-74.8Q-72 72.2 -72 74.6V79.3Q-72 81.7 -74.8 81.7H-82.5V105.2Q-82.5 110.1 -81.8 112.2Q-81.1 114.3 -78.2 114.3Q-76.7 114.3 -74.9 113.8Q-73 113.3 -72 112.8Q-70.3 112 -69.8 113.9L-68.4 119.3Q-68 120.9 -69.6 121.7Q-71.2 122.4 -73.9 123Q-76.6 123.6 -79.4 123.6Q-86.2 123.6 -91 120.8Q-95.8 118 -95.8 109.2V81.7ZM-59.1 108.7Q-59.1 99.2 -50.1 95Q-41 90.7 -29.4 90.4V88.5Q-29.4 84.2 -31.6 82.4Q-33.8 80.6 -37.7 80.6Q-40.4 80.6 -42.5 81.3Q-44.6 82.1 -46.2 83.1Q-47.7 84.2 -48.9 85.2Q-51.1 87.1 -52.5 85.4L-56.5 80.6Q-57.9 78.8 -55.8 76.9Q-54.1 75.4 -51.9 74.3Q-49.7 73.2 -46 72.2Q-42.4 71.3 -36.6 71.3Q-26.7 71.3 -21.4 75.8Q-16.1 80.4 -16.1 89.2V119.2Q-16.1 122 -19 122H-26.7Q-29.3 122 -29.3 119.2V117.7H-29.4Q-32.2 120.4 -36.1 121.7Q-40 122.9 -43.3 122.9Q-51.1 122.9 -55.1 119.1Q-59.1 115.3 -59.1 108.7ZM-45.1 108.4Q-45.1 110.1 -44.4 111.3Q-43.8 112.5 -42.3 113.1Q-40.9 113.7 -39.2 113.7Q-36.8 113.7 -34.5 113Q-32.2 112.3 -29.4 109.9V99.6Q-37.4 100.5 -40.1 101.9Q-42.8 103.3 -43.9 104.8Q-45.1 106.4 -45.1 108.4ZM-1.2 118.7Q-3.5 117 -2.5 115.1L-0.1 110.7Q1.2 108.3 3.9 110.1Q6.6 111.9 10.3 112.8Q14 113.7 17 113.7Q19.1 113.7 21 113.2Q22.8 112.8 24.1 111.6Q25.4 110.3 25.4 108Q25.4 106.5 24.6 105.5Q23.9 104.5 22.7 104Q21.5 103.5 20.2 103.2Q18.4 102.7 15.1 101.8Q11.8 100.8 8.8 99.4Q6.3 98.3 3.9 96.4Q1.5 94.4 0.4 92Q-0.7 89.6 -0.7 86Q-0.7 81.2 2 77.6Q4.8 74 9.2 72.6Q13.6 71.3 20.2 71.3Q24.7 71.3 28.9 72.5Q33.1 73.8 34.9 75Q37.8 76.8 36.3 78.8L33.4 83Q32.1 84.9 29.2 83.3Q26.9 82.1 24.8 81.3Q22.6 80.6 20 80.6Q18.2 80.6 16.5 80.9Q14.9 81.3 13.7 82.4Q12.5 83.4 12.5 85.1Q12.5 86.9 13.6 87.9Q14.7 88.9 16.1 89.4Q17.5 89.9 18.7 90.3Q21.4 91.2 24.1 92Q26.8 92.7 29.6 93.8Q32 94.8 34.3 96.5Q36.6 98.3 37.6 101Q38.7 103.7 38.7 107.2Q38.7 111.8 35.9 115.7Q33.2 119.6 28.7 121.3Q24.1 122.9 18.2 122.9Q11.5 122.9 6.8 122Q2.1 121.1 -1.2 118.7ZM47.8 108.7Q47.8 99.2 56.8 95Q65.9 90.7 77.5 90.4V88.5Q77.5 84.2 75.3 82.4Q73.1 80.6 69.3 80.6Q66.5 80.6 64.4 81.3Q62.3 82.1 60.7 83.1Q59.2 84.2 58 85.2Q55.8 87.1 54.4 85.4L50.4 80.6Q49 78.8 51.1 76.9Q52.8 75.4 55 74.3Q57.2 73.2 60.9 72.2Q64.5 71.3 70.3 71.3Q80.2 71.3 85.5 75.8Q90.8 80.4 90.8 89.2V119.2Q90.8 122 87.9 122H80.2Q77.6 122 77.6 119.2V117.7H77.5Q74.7 120.4 70.8 121.7Q66.9 122.9 63.6 122.9Q55.8 122.9 51.8 119.1Q47.8 115.3 47.8 108.7ZM61.8 108.4Q61.8 110.1 62.5 111.3Q63.1 112.5 64.6 113.1Q66 113.7 67.7 113.7Q70.2 113.7 72.4 113Q74.7 112.3 77.5 109.9V99.6Q69.5 100.5 66.8 101.9Q64.1 103.3 63 104.8Q61.8 106.4 61.8 108.4ZM109.5 141Q106.7 141 106.7 138.1V75.1Q106.7 72.2 109.5 72.2H117Q119.4 72.2 119.6 75.1L119.8 77.8H120Q122.4 73.7 125.5 72.5Q128.5 71.3 132.8 71.3Q143.9 71.3 148.4 79Q153 86.7 153 97.1Q153 107.5 148.4 115.2Q143.9 122.9 132.8 122.9Q128.5 122.9 125.5 121.7Q122.4 120.5 120 116.4H119.8Q120 118.3 120 120.2V138.1Q120 141 117.1 141ZM120 99.2Q120 105.6 122.5 109.6Q125 113.7 128.6 113.7Q135 113.7 137 109.2Q138.9 104.7 138.9 97.1Q138.9 89.5 137 85Q135 80.6 128.6 80.6Q125 80.6 122.5 84.6Q120 88.6 120 95ZM169.1 141Q166.2 141 166.2 138.1V75.1Q166.2 72.2 169.1 72.2H176.5Q178.9 72.2 179.1 75.1L179.3 77.8H179.5Q182 73.7 185 72.5Q188 71.3 192.3 71.3Q203.4 71.3 208 79Q212.5 86.7 212.5 97.1Q212.5 107.5 208 115.2Q203.4 122.9 192.3 122.9Q188 122.9 185 121.7Q182 120.5 179.5 116.4H179.3Q179.5 118.3 179.5 120.2V138.1Q179.5 141 176.6 141ZM179.5 99.2Q179.5 105.6 182 109.6Q184.6 113.7 188.1 113.7Q194.5 113.7 196.5 109.2Q198.5 104.7 198.5 97.1Q198.5 89.5 196.5 85Q194.5 80.6 188.1 80.6Q184.6 80.6 182 84.6Q179.5 88.6 179.5 95ZM231.5 122Q228.2 122 228.2 118.4V112.1Q228.2 108.5 231.5 108.5H238.7Q242 108.5 242 112.1V118.4Q242 122 238.7 122ZM257.8 97.1Q257.8 85 263.8 78.1Q269.9 71.3 282.5 71.3Q289.8 71.3 293.9 73.2Q298 75.1 300.4 78.9Q301.9 81.1 300 82.4L294.9 85.7Q292.8 87.1 291.2 84.6Q290.4 83.4 288.1 82Q285.8 80.6 282.5 80.6Q277.1 80.6 274.4 84.3Q271.8 88.1 271.8 97.1Q271.8 106.1 274.4 109.9Q277.1 113.7 282.5 113.7Q286.3 113.7 288.7 112Q291 110.4 293.1 107.9Q294.9 105.7 296.9 107.3L301.3 110.7Q303.3 112.3 301.6 114.9Q299.7 117.6 295.3 120.3Q290.9 122.9 282.5 122.9Q269.9 122.9 263.8 116.1Q257.8 109.2 257.8 97.1ZM312.3 97.1Q312.3 85 318.5 78.1Q324.7 71.3 337.1 71.3Q349.4 71.3 355.6 78.1Q361.9 85 361.9 97.1Q361.9 109.2 355.6 116.1Q349.4 122.9 337.1 122.9Q324.7 122.9 318.5 116.1Q312.3 109.2 312.3 97.1ZM326.3 97.1Q326.3 106.1 329.1 109.9Q331.8 113.7 337.1 113.7Q342.3 113.7 345 109.9Q347.8 106.1 347.8 97.1Q347.8 88.1 345 84.3Q342.3 80.6 337.1 80.6Q331.8 80.6 329.1 84.3Q326.3 88.1 326.3 97.1ZM377.9 122Q375.1 122 375.1 119.2V75.1Q375.1 72.2 377.9 72.2H385.4Q388.3 72.2 388.3 75.1V77.8H388.5Q389.8 74.8 393.1 73Q396.4 71.3 399.2 71.3Q404.9 71.3 408.1 73.9Q411.2 76.6 412.4 79.8H412.6Q416.7 74.5 420.1 72.9Q423.4 71.3 428.6 71.3Q435.7 71.3 440.5 75.9Q445.3 80.6 445.3 92.9V119.2Q445.3 122 442.4 122H434.8Q432 122 432 119.2V96.3Q432 86 430.6 83.3Q429.2 80.6 425.6 80.6Q422.3 80.6 419.6 84.4Q416.8 88.3 416.8 100.5V119.2Q416.8 122 414 122H406.4Q403.5 122 403.5 119.2V96.3Q403.5 86 402.1 83.3Q400.8 80.6 397.2 80.6Q393.9 80.6 391.1 84.4Q388.4 88.3 388.4 100.5V119.2Q388.4 122 385.5 122Z' }, { ...ADS[2] }];
  function adLine(g, t, w, h, y) { g.font = '700 100px "Passion One",Impact,sans-serif'; const k = Math.min(h, 100 * w / g.measureText(t).width) / 100; g.save(); g.translate(0, y); g.scale(k, k); g.fillText(t, 0, 0); g.restore(); }
  // an advert from the server (see live.js) takes a built-in one's place: spot is banner0, banner1 or board0 to board7
  function setAd(spot, c, img) { const l = spot.startsWith('banner') ? BANNERS : ADS, i = +spot.slice(-1); if (l[i]) l[i] = Object.assign(l[i], { c, img, k: 'transparent' }); }
  // one painted panel, w by h, centred on 0,0
  function adPanel(g, w, h, a) { g.fillStyle = a.c; g.fillRect(-w / 2, -h / 2, w, h); if (a.img) { const k = Math.min(w / a.img.width, h / a.img.height); g.drawImage(a.img, -a.img.width * k / 2, -a.img.height * k / 2, a.img.width * k, a.img.height * k); return; } g.fillStyle = a.k; if (a.art) { const k = Math.min(w / 1600, h / 336); g.save(); g.scale(k, k); g.fill(new Path2D(a.art)); g.restore(); return; } g.textAlign = 'center'; g.textBaseline = 'middle'; adLine(g, a.t, w * .9, h * .72, a.s ? -h * .1 : h * .03); if (!a.s) return; g.font = '600 100px Barlow,Arial,sans-serif'; const k = Math.min(h * .25, 100 * w * .86 / g.measureText(a.s.toUpperCase()).width) / 100; g.save(); g.translate(0, h * .34); g.scale(k, k); g.fillText(a.s.toUpperCase(), 0, 0); g.restore(); }
  // All floor adverts, in cm, on a pitch seen u by v: 60 by 38 lying down, 38 by 60 standing up.
  // Panels stay outside the lines. Inside them there is only faded lettering, so the ball stays easy to see.
  function floorAds(g, tall) {
    const U = tall ? 38 : 60, V = tall ? 60 : 38, put = (u, v, w, h, i, r) => { g.save(); g.translate(u, v); g.rotate(r || 0); adPanel(g, w, h, ADS[i % ADS.length]); g.restore(); };
    g.save(); g.globalAlpha = .88;
    if (tall) { // names read upright at the two ends, and along the edge on the two sides
      put(6, -2.6, 11.6, 3.6, 2); put(32, -2.6, 11.6, 3.6, 0); put(6, V + 2.05, 11.6, 3.1, 5); put(32, V + 2.05, 11.6, 3.1, 2);
      for (let i = 0; i < 4; i++) { put(-2.6, 7.5 + i * 15, 14.2, 3.6, [1, 3, 4, 7][i], -TAU / 4); put(U + 2.6, 7.5 + i * 15, 14.2, 3.6, [6, 5, 0, 1][i], TAU / 4); }
    } else {
      for (let i = 0; i < 4; i++) { put(7.5 + i * 15, -2.6, 14.2, 3.6, [0, 1, 2, 3][i]); put(7.5 + i * 15, V + 2.05, 14.2, 3.1, [4, 5, 7, 2][i]); }
      put(-2.6, 6, 11.6, 3.6, 6, -TAU / 4); put(-2.6, 32, 11.6, 3.6, 3, -TAU / 4); put(U + 2.6, 6, 11.6, 3.6, 5, TAU / 4); put(U + 2.6, 32, 11.6, 3.6, 0, TAU / 4);
    }
    g.globalAlpha = .5; g.fillStyle = '#fbf4e2'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [u, v, t] of tall ? [[19, 15.5, 'KOLAWA'], [19, 44.5, 'OSANKO']] : [[16.5, 32, 'OSANKO'], [43.5, 32, 'KOLAWA']]) { g.save(); g.translate(u, v); adLine(g, t, 17, 5.6, 0); g.restore(); }
    g.restore();
  }

  /* Pitches. Same size, same physics. Only the paint differs. */
  const PITCHES = [
    { id: 'street', name: 'Street Ground', place: 'Compound, Lagos', around: 'earth', earth: '#a4522f', blots: ['rgba(196,108,62,.28)', 'rgba(96,40,22,.25)'], stones: ['#b9683f', '#8a4527', '#c98a62', '#a89a88'], leaves: 1, shade: .2,
      face: '#6d6256', floor: '#a99d8c', stains: ['rgba(206,193,170,.22)', 'rgba(92,78,64,.15)', 'rgba(166,86,50,.16)'], grain: 1, joints: 'slab', cracks: 7, line: '#fffaf0', lines: 'chalk',
      inner: '#8b7f70', kerb: '#c9bda8', goal: ['#d8ccb4', '#2f62a8', '#fffaf0'] },
    { id: 'school', name: 'School Compound', place: 'Primary school yard', around: 'sand', earth: '#c79a62', blots: ['rgba(226,190,132,.35)', 'rgba(140,92,48,.2)'], stones: ['#a57c4c', '#dcbd8c', '#8d8474'], leaves: 0, shade: .12,
      face: '#5d6660', floor: '#8f9a92', stains: ['rgba(188,196,184,.2)', 'rgba(62,74,70,.16)', 'rgba(190,150,96,.18)'], grain: .9, joints: 'yard', cracks: 3, line: '#f7f3e2', lines: 'paint',
      inner: '#7a3b2c', kerb: '#b65a3f', goal: ['#d8ccb4', '#1f8a4c', '#fffaf0'] },
    { id: 'village', name: 'Village Arena', place: 'Village square', around: 'earth', earth: '#8a5228', blots: ['rgba(176,112,58,.3)', 'rgba(64,32,14,.28)'], stones: ['#a06a3a', '#6e4220', '#b88a58'], leaves: 1.6, shade: .26,
      face: '#5f3a1e', floor: '#b27b47', stains: ['rgba(216,170,112,.26)', 'rgba(104,60,28,.2)', 'rgba(150,82,40,.18)'], grain: 1.2, joints: 'none', cracks: 0, line: '#f6ead0', lines: 'ash',
      inner: '#7a4d29', kerb: 'stones', goal: ['#8a5e34', '#6b4422', '#c59a62'] },
    { id: 'indoor', name: 'Indoor Court', place: 'Viewing centre', around: 'tiles', earth: '#3d4a4c', blots: [], stones: [], leaves: 0, shade: 0,
      face: '#1e3a36', floor: '#b77c43', stains: ['rgba(232,176,112,.12)', 'rgba(110,62,24,.1)', 'rgba(150,90,44,.1)'], grain: .25, joints: 'boards', cracks: 0, line: '#fdf8ea', lines: 'tape',
      inner: '#28504a', kerb: '#39695f', goal: ['#e9e4d6', '#c8201f', '#ffffff'] },
    { id: 'champ', name: 'Championship Ground', place: 'The final', around: 'hall', earth: '#1c1512', blots: [], stones: [], leaves: 0, shade: 0,
      face: '#2b170c', floor: '#23694f', stains: ['rgba(70,150,116,.12)', 'rgba(8,42,30,.14)', 'rgba(40,110,84,.12)'], grain: .3, joints: 'bands', cracks: 0, line: '#ecd08a', lines: 'inlay',
      inner: '#3a2010', kerb: '#5b3319', goal: ['#e9e4d6', '#c79a3a', '#fff6dc'] }
  ];

  root.Looks = { COLOURS, SHAPES, SIGNS, CAPS, BRANDS, CHAMPION, PRIZES, brandOf, matching, capBrand, HOME, RIVALS, PITCHES, kit, clean, shorten, capFace, capPrint, crest, floorAds, adPanel, setAd, ADS, BANNERS, crimp, mix, lum, gap };
})(typeof globalThis !== 'undefined' ? globalThis : this);
