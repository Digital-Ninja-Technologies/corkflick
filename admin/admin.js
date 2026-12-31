/* Counters Soccer: the owner's dashboard. Numbers and adverts come from rooms/desk.js.
   Everything that comes back is put on the page as text, never as HTML. */
(function () {
  'use strict';
  const ROOMS='https://corkflick-rooms.corkflick.workers.dev', GOOGLE='125510522689-h3ieeugmnv9mo0s4hmhdglv54mn27f13.apps.googleusercontent.com';
  const KEY = 'mineral-cork-desk', CODE = 'mineral-cork-desk-code', L = window.Looks, $ = i => document.getElementById(i), put = (i, t) => { $(i).textContent = t; };
  const el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e; };
  const num = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : Math.round(n).toLocaleString('en'), many = (n, one, more = one + 's') => `${num(n)} ${n === 1 ? one : more}`;
  const pretty = d => new Date(d + 'T12:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }), today = () => new Date(Date.now() + 3600e3).toISOString().slice(0, 10);
  const lands = new Intl.DisplayNames(['en'], { type: 'region' }), land = c => { try { return c ? lands.of(c) : 'Unknown'; } catch (e) { return c; } };
  const MODE = { ai: 'Against the computer', friend: 'Friend by link', cup: 'Tournament', two: 'Two on one device', pens: 'Penalty shootout' }, DEVICE = { phone: 'Phone', tablet: 'Tablet', computer: 'Computer', '': 'Unknown' }, LEVEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
  let key = '', days = 30, code = '';
  try { const c = /^#setup=([0-9a-f]{32})$/.exec(location.hash); if (c) { sessionStorage.setItem(CODE, c[1]); history.replaceState(null, '', location.pathname); } code = sessionStorage.getItem(CODE) || ''; key = localStorage.getItem(KEY) || ''; } catch (e) { /* no storage */ }

  async function ask(method, path, body) {
    const r = await fetch(ROOMS + path, { method, body: body && JSON.stringify(body), headers: key ? { authorization: 'Bearer ' + key } : {} });
    if (r.status === 401 && key) { leave(); throw new Error('out'); } if (!r.ok) throw Object.assign(new Error('refused'), { status: r.status }); return r.json();
  }

  /* ---------- signing in ---------- */
  function leave() { key = ''; try { localStorage.removeItem(KEY); } catch (e) { } for (const i of ['stats', 'ads', 'tabs', 'out']) $(i).hidden = true; $('in').hidden = false; google(); }
  let loaded = null;
  function google() {
    if (code) put('insay', 'Sign in with the Google account you want to own this dashboard. Only that account will be able to open it.');
    loaded ||= new Promise((ok, no) => { const s = el('script', { src: 'https://accounts.google.com/gsi/client', async: true, onload: ok, onerror: no }); document.head.append(s); });
    loaded.then(() => { const g = window.google.accounts.id; g.initialize({ client_id: GOOGLE, callback: r => enter(r.credential) }); $('gbtn').replaceChildren(); g.renderButton($('gbtn'), { theme: 'filled_blue', size: 'large', text: 'signin_with' }); }, () => { loaded = null; put('inmsg', 'Google didn’t load. Check your connection, then reload the page.'); });
  }
  async function enter(credential) {
    put('inmsg', 'Signing you in.');
    try { key = ''; const r = await ask('POST', '/desk/in', { credential, code }); key = r.key; code = ''; try { localStorage.setItem(KEY, key); sessionStorage.removeItem(CODE); } catch (e) { } put('inmsg', ''); open(); }
    catch (e) { put('inmsg', e.status === 403 ? 'This Google account doesn’t own the dashboard. Try another account.' : e.status === 401 ? 'Google sign-in didn’t work. Try again.' : 'The server didn’t answer. Try again in a moment.'); }
  }
  window.deskEnter = enter;
  $('out').onclick = async () => { await ask('POST', '/desk/out').catch(() => { }); leave(); };
  function open() { $('in').hidden = true; $('tabs').hidden = $('out').hidden = false; tab(location.hash === '#ads' ? 'ads' : 'stats'); }
  function tab(t) { for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.tab === t); $('stats').hidden = t !== 'stats'; $('ads').hidden = t !== 'ads'; history.replaceState(null, '', t === 'ads' ? '#ads' : location.pathname); t === 'ads' ? shelf() : numbers(); }
  $('tabs').onclick = e => { const t = e.target.dataset.tab; if (t) tab(t); };

  /* ---------- numbers ---------- */
  const tip = (e, big, small) => { const b = $('tipbox'), r = e.getBoundingClientRect(); b.replaceChildren(big, el('span', { textContent: small })); b.hidden = false; b.style.left = Math.min(innerWidth - 80, Math.max(80, r.left + r.width / 2)) + 'px'; b.style.top = Math.max(60, r.top) + 'px'; }, hide = () => { $('tipbox').hidden = true; };
  const tidy = m => { const p = 10 ** Math.floor(Math.log10(Math.max(1, m / 4))), s = [1, 2, 5, 10].map(k => k * p).find(k => k * 4 >= m) || 1; return s; };
  function table(heads, rows) { return el('table', {}, el('thead', {}, el('tr', {}, ...heads.map(h => el('th', { textContent: h })))), el('tbody', {}, ...rows.map(r => el('tr', {}, ...r.map(c => el('td', { textContent: c })))))); }
  // columns, one per day, with the exact number on pointing or by keyboard, and as a table
  function columns(id, title, list, unit) {
    const box = $(id), W = Math.max(300, box.clientWidth || 600), H = 220, l = 38, b = 24, w = W - l, max = Math.max(4, ...list.map(d => d[1])), st = tidy(max), top = Math.ceil(max / st) * st, y = v => 8 + (H - b - 8) * (1 - v / top), step = w / list.length, bw = Math.min(24, Math.max(1, step - 2)), S = (t, a, ...k) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const n in a) e.setAttribute(n, a[n]); e.append(...k); return e; };
    const svg = S('svg', { class: 'days', viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': title }); for (let v = 0; v <= top; v += st) svg.append(S('line', { class: 'grid', x1: l, x2: W, y1: y(v), y2: y(v) }), S('text', { x: l - 8, y: y(v) + 4, 'text-anchor': 'end' }, num(v)));
    const every = Math.ceil(list.length / Math.max(2, Math.floor(w / 80)));
    list.forEach(([d, n], i) => { const x = l + step * (i + .5), h = y(0) - y(n), r = Math.min(4, bw / 2, h), g = S('g', { class: 'hot', tabindex: 0, role: 'img', 'aria-label': `${pretty(d)}: ${unit(n)}` }, S('rect', { x: l + step * i, y: 0, width: step, height: H - b, fill: 'transparent' }));
      if (n) g.append(S('path', { class: 'col', d: `M${x - bw / 2} ${y(0)}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z` })); g.onpointerenter = g.onfocus = () => tip(g.lastChild, unit(n), pretty(d)); g.onpointerleave = g.onblur = hide; svg.append(g);
      if ((list.length - 1 - i) % every === 0) svg.append(S('text', { x: i === list.length - 1 && step < 60 ? W : x, y: H - 5, 'text-anchor': i === list.length - 1 && step < 60 ? 'end' : 'middle' }, pretty(d))); });
    const sw = el('button', { type: 'button', textContent: 'Table' }), t = el('div', { className: 'scroll', hidden: true }, table(['Day', title.split(' ')[0]], [...list].reverse().map(([d, n]) => [pretty(d), num(n)])));
    sw.onclick = () => { t.hidden = !t.hidden; svg.style.display = t.hidden ? '' : 'none'; sw.textContent = t.hidden ? 'Table' : 'Chart'; }; box.replaceChildren(el('figcaption', {}, title, sw), svg, t);
  }
  function bars(id, title, list, most = 6) {
    list = list.filter(x => x[1]); if (list.length > most) list = [...list.slice(0, most - 1), ['Other', list.slice(most - 1).reduce((s, x) => s + x[1], 0)]]; const all = list.reduce((s, x) => s + x[1], 0), top = Math.max(1, ...list.map(x => x[1]));
    $(id).replaceChildren(el('figcaption', { textContent: title }), list.length ? el('div', { className: 'rows' }, ...list.map(([k, n]) => { const i = el('i'); i.style.width = n / top * 100 + '%'; const r = el('div', { className: 'r' }, el('span', { textContent: k }), el('b', { textContent: num(n) }), i); r.onpointerenter = () => tip(i, `${Math.round(n / all * 100)}%`, k); r.onpointerleave = hide; return r; })) : el('p', { className: 'none', textContent: 'Nothing yet' }));
  }
  const ago = (t, now) => { const m = Math.round((now - t) / 60e3); return m < 1 ? 'now' : m < 60 ? m + ' min' : m < 1440 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' d'; };
  const mins = s => s < 3600 ? many(Math.round(s / 60), 'min', 'min') : (s / 3600).toFixed(s < 36e3 ? 1 : 0) + ' h';
  function happened(n) {
    const from = `${DEVICE[n.device || '']} player${n.country ? ' in ' + land(n.country) : ''}`, m = n.more;
    if (n.e === 'new') return `New ${from.toLowerCase().replace(/ in .*/, '')}${n.country ? ' in ' + land(n.country) : ''}`; if (n.e === 'trained') return `${from} finished training`;
    const sc = m.sc && m.sc.length === 2 ? ' ' + m.sc.join('–') : '', how = { win: 'won' + sc, loss: 'lost' + sc, draw: 'drew' + sc }[m.won] || 'finished a match' + sc, vs = { ai: ` against the computer${m.level ? ', ' + LEVEL[m.level] : ''}`, friend: ' against a friend', cup: ' in a tournament', two: ' on one device', pens: ' on penalties' }[m.mode]; return `${from} ${how}${vs}`;
  }
  let turn = 0;
  async function numbers() {
    const me = ++turn; let s; try { s = await ask('GET', '/desk/stats?days=' + days); } catch (e) { if (e.message !== 'out') put('since', 'The server didn’t answer. Reload the page to try again.'); return; } if (me !== turn) return;
    const t = s.total, b = s.before, g = (o, k) => o[k] || 0, full = s.since && s.since <= new Date(Date.parse(s.days[0].day) - days * 864e5).toISOString().slice(0, 10);
    put('since', s.since ? `Counting since ${pretty(s.since)}. Days follow Lagos time.` : 'Counting starts with the next player. Nothing has been recorded yet.');
    // compared with the same number of days before, once there are that many
    const change = (n, was) => !full || !was ? '' : n === was ? 'Same as the period before' : `${n > was ? 'Up' : 'Down'} ${Math.round(Math.abs(n - was) / was * 100)}% on the period before`;
    const tile = (k, v, sub) => el('div', { className: 'tile' }, el('span', { textContent: k }), el('b', { textContent: v }), el('small', { textContent: sub || '' }));
    $('tiles').replaceChildren(tile('Playing now', num(s.live), 'In the last 5 minutes'), tile('Players', num(t.players), change(t.players, b.players) || `${num(g(t, 'new'))} new`), tile('Came back', t.players ? Math.round(s.back / t.players * 100) + '%' : '–', 'Played on more than one day'), tile('Matches started', num(g(t, 'start')), change(g(t, 'start'), g(b, 'start'))), tile('Matches finished', g(t, 'start') ? Math.min(100, Math.round(g(t, 'end') / g(t, 'start') * 100)) + '%' : '–', many(g(t, 'end'), 'match', 'matches')), tile('Time per player', t.players ? mins(g(t, 'secs') / t.players) : '–', mins(g(t, 'secs')) + ' in all'), tile('Accounts made', num(g(t, 'account')), `${num(g(t, 'trained'))} finished training`));
    columns('c1', 'Players per day', s.days.map(d => [d.day, d.players]), n => many(n, 'player')); columns('c2', 'Matches per day', s.days.map(d => [d.day, d.start]), n => many(n, 'match', 'matches'));
    bars('b1', 'Countries', s.country.map(r => [land(r.k), r.n])); bars('b2', 'Devices', s.device.map(r => [DEVICE[r.k] || 'Unknown', r.n])); bars('b3', 'Ways to play', Object.entries(MODE).map(([k, v]) => [v, g(t, 'mode:' + k)]).sort((x, y) => y[1] - x[1]));
    // how often players beat the computer
    const lv = Object.entries(LEVEL).map(([k, v]) => { const w = g(t, 'win:' + k), n = w + g(t, 'loss:' + k) + g(t, 'draw:' + k); return [v, w, n]; }).filter(x => x[2]);
    $('b4').replaceChildren(el('figcaption', { textContent: 'Wins against the computer' }), lv.length ? el('div', { className: 'rows' }, ...lv.map(([k, w, n]) => { const i = el('i'); i.style.width = w / n * 100 + '%'; const r = el('div', { className: 'r' }, el('span', { textContent: k }), el('b', { textContent: Math.round(w / n * 100) + '%' }), i); r.onpointerenter = () => tip(i, `${w} of ${n}`, k); r.onpointerleave = hide; return r; })) : el('p', { className: 'none', textContent: 'Nothing yet' }));
    $('news').replaceChildren(...(s.news.length ? s.news.map(n => el('li', {}, el('span', { textContent: happened(n) }), el('time', { textContent: ago(n.at, s.now), dateTime: new Date(n.at).toISOString() }))) : [el('li', { className: 'none', textContent: 'New players and finished matches show here.' })]));
    $('top').replaceChildren(...table(['Player', 'Matches', 'Won', 'Visits', 'Time', 'From', 'Last seen'], s.top.map(p => [p.who.toUpperCase(), num(p.played), num(p.won), num(p.visits), mins(p.secs), land(p.country), ago(p.last, s.now)])).childNodes);
  }
  $('range').onclick = e => { const d = +e.target.dataset.d; if (!d) return; days = d; for (const b of $('range').children) b.setAttribute('aria-pressed', b === e.target); numbers(); };
  setInterval(() => { if (key && !document.hidden && !$('stats').hidden && !$('stats').contains(document.activeElement)) numbers(); }, 60e3);
  try { $('mine').checked = !!localStorage.getItem('mineral-cork-uncounted'); $('mine').onchange = e => e.target.checked ? localStorage.setItem('mineral-cork-uncounted', '1') : localStorage.removeItem('mineral-cork-uncounted'); } catch (e) { $('mine').disabled = true; }

  /* ---------- adverts ---------- */
  // where each space is on the picture below: x, y, w, h in cm, the way floorAds in looks.js paints a wide pitch
  const TOP = 13.5, PX = 20, SPOTS = [['banner0', 'Standing banner, left'], ['banner1', 'Standing banner, right'], ['board0', 'Board 1, top edge and right end'], ['board1', 'Board 2, top edge'], ['board2', 'Board 3, top and bottom edges'], ['board3', 'Board 4, top edge and left end'], ['board4', 'Board 5, bottom edge'], ['board5', 'Board 6, bottom edge and right end'], ['board6', 'Board 7, left end'], ['board7', 'Board 8, bottom edge']];
  const AT = [['banner0', 5.4, 2, 28, 5.9], ['banner1', 36.6, 2, 28, 5.9]]; for (let i = 0; i < 4; i++) AT.push(['board' + [0, 1, 2, 3][i], 5 + .4 + i * 15, TOP - 4.4, 14.2, 3.6], ['board' + [4, 5, 7, 2][i], 5 + .4 + i * 15, TOP + 38.5, 14.2, 3.1]); for (const [b, x, y] of [[6, -4.4, .2], [3, -4.4, 26.2], [5, 60.8, .2], [0, 60.8, 26.2]]) AT.push(['board' + b, 5 + x, TOP + y, 3.6, 11.6]);
  const sizeOf = s => s.startsWith('banner') ? [1600, 336] : [1420, 360], nameOf = s => (SPOTS.find(x => x[0] === s) || [])[1];
  const ART = JSON.parse(JSON.stringify({ ADS: L.ADS, BANNERS: L.BANNERS })), runs = a => a.on && (!a.from || a.from <= today()) && (!a.to || a.to >= today()); let list = [], pic = null, edit = null; const pics = {};
  const load = src => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = src; });
  function draw() {
    const g = $('pitch').getContext('2d'); ART.ADS.forEach((a, i) => Object.assign(L.ADS[i], { img: null }, a)); ART.BANNERS.forEach((a, i) => Object.assign(L.BANNERS[i], { img: null }, a));
    for (const [s] of SPOTS) { const a = list.find(a => a.spot === s && runs(a) && pics[a.id]); if (a) L.setAd(s, a.c, pics[a.id]); } if (pic && !edit) L.setAd($('spot').value, '#ffffff', $('shot'));
    g.setTransform(PX, 0, 0, PX, 0, 0); g.fillStyle = '#a4522f'; g.fillRect(0, 0, 70, 60); g.fillStyle = '#a99d8c'; g.fillRect(0, TOP - 5, 70, 60); g.save(); g.translate(5, TOP); L.floorAds(g, false); g.strokeStyle = '#fffaf0'; g.lineWidth = .35; g.strokeRect(0, 0, 60, 38); g.beginPath(); g.moveTo(30, 0); g.lineTo(30, 38); g.moveTo(36.5, 19); g.arc(30, 19, 6.5, 0, 7); g.stroke(); g.restore();
    AT.slice(0, 2).forEach(([, x, y, w, h], i) => { g.fillStyle = '#5a3418'; g.fillRect(x - .5, y - .3, .5, h + 1.2); g.fillRect(x + w, y - .3, .5, h + 1.2); g.save(); g.translate(x + w / 2, y + h / 2); L.adPanel(g, w, h, L.BANNERS[i]); g.restore(); });
    for (const b of $('map').querySelectorAll('.sp')) b.classList.toggle('on', b.dataset.s === $('spot').value);
  }
  for (const [s, n] of SPOTS) $('spot').append(new Option(n, s));
  for (const [s, x, y, w, h] of AT) { const b = el('button', { type: 'button', className: 'sp', title: nameOf(s) }); b.dataset.s = s; b.setAttribute('aria-label', nameOf(s)); Object.assign(b.style, { left: x / 70 * 100 + '%', top: y / 57 * 100 + '%', width: w / 70 * 100 + '%', height: h / 57 * 100 + '%' }); b.onclick = () => { $('spot').value = s; $('spot').onchange(); $('name').focus({ preventScroll: true }); }; $('map').append(b); }
  $('spot').onchange = () => { const [w, h] = sizeOf($('spot').value); put('size', `Best size: ${w} by ${h} pixels. Other shapes are fitted in with a background colour.${w === 1600 ? ' Standing banners show in the 3D view only.' : ''}`); shot(); draw(); };
  // the picture as it will be sent: fitted into the space on its background
  function shot() { const c = $('shot'); c.hidden = !pic; $('bgl').hidden = !pic; if (!pic) return; const [w, h] = sizeOf($('spot').value), g = c.getContext('2d'); c.width = w; c.height = h; g.fillStyle = $('bg').value; g.fillRect(0, 0, w, h); const iw = pic.naturalWidth || w, ih = pic.naturalHeight || h, k = Math.min(w / iw, h / ih); g.imageSmoothingQuality = 'high'; g.drawImage(pic, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k); }
  // the colour in the picture's corner is a good first guess for the background
  function corner(i) { const c = el('canvas', { width: 1, height: 1 }), g = c.getContext('2d'); g.drawImage(i, 0, 0, Math.max(1, i.naturalWidth), Math.max(1, i.naturalHeight), 0, 0, Math.max(1, i.naturalWidth), Math.max(1, i.naturalHeight)); const d = g.getImageData(0, 0, 1, 1).data; return d[3] < 250 ? '#ffffff' : '#' + [...d.slice(0, 3)].map(v => v.toString(16).padStart(2, '0')).join(''); }
  async function take(f) {
    if (!f) return; put('fmsg', ''); if (!/^image\//.test(f.type) || f.size > 15e6) { put('fmsg', f.size > 15e6 ? 'That picture is over 15 MB. Choose a smaller one.' : 'That file isn’t a picture. Use PNG, JPG, WebP or SVG.'); return; }
    const u = URL.createObjectURL(f); try { pic = await load(u); $('bg').value = corner(pic); put('fsay', f.name + ' · press to change'); shot(); draw(); } catch (e) { put('fmsg', 'That picture couldn’t be opened. Try a PNG or JPG.'); } setTimeout(() => URL.revokeObjectURL(u), 5000);
  }
  $('file').onchange = e => { take(e.target.files[0]); e.target.value = ''; }; $('bg').oninput = () => { shot(); draw(); };
  const drop = $('drop'); drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over'); drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); if (!edit) take(e.dataTransfer.files[0]); };
  function clear() { edit = pic = null; for (const i of ['name', 'from', 'to']) $(i).value = ''; put('fh', 'New advert'); put('fsay', 'Choose a picture, or drop it here'); put('send', 'Put it on the pitch'); $('cancel').hidden = true; $('drop').hidden = $('size').hidden = false; shot(); draw(); }
  $('cancel').onclick = () => { clear(); put('fmsg', ''); };
  $('form').onsubmit = async e => {
    e.preventDefault(); const v = { name: $('name').value.trim(), spot: $('spot').value, from: $('from').value, to: $('to').value }; if (!v.name) return; if (v.from && v.to && v.to < v.from) { put('fmsg', 'The last day is before the first day.'); return; } if (!edit && !pic) { put('fmsg', 'Choose a picture first.'); return; }
    $('send').disabled = true; put('fmsg', 'Saving.');
    try {
      if (edit) await ask('PUT', '/desk/ads/' + edit, v); else { let q = .92, u; do { u = $('shot').toDataURL('image/webp', q); if (!u.startsWith('data:image/webp')) u = $('shot').toDataURL('image/jpeg', q); q -= .12; } while (u.length > 9e5 && q > .3); await ask('POST', '/desk/ads', { ...v, c: $('bg').value, pic: u.split(',')[1] }); }
      const said = edit ? 'Saved.' : v.from && v.from > today() ? `Saved. It starts on ${pretty(v.from)}.` : 'It is on the pitch. Players see it the next time they open the game.'; clear(); await shelf(); put('fmsg', said);
    } catch (e) { if (e.message !== 'out') put('fmsg', 'That didn’t save. Check your connection and try again.'); } $('send').disabled = false;
  };
  async function shelf() {
    try { list = await ask('GET', '/desk/ads'); } catch (e) { if (e.message !== 'out') $('list').replaceChildren(el('p', { textContent: 'The server didn’t answer. Reload the page to try again.' })); return; }
    await Promise.all([document.fonts.load('700 20px "Passion One"').catch(() => { }), document.fonts.load('600 20px Barlow').catch(() => { }), ...list.map(async a => { try { pics[a.id] ||= await load(ROOMS + '/ad/' + a.id); } catch (e) { /* drawn without it */ } })]); $('spot').onchange();
    $('list').replaceChildren(...(list.length ? list.map(row) : [el('p', { className: 'soft', textContent: 'You haven’t added any yet. The spaces show the adverts built into the game: Veritas, “Advertise here” and made-up brands.' })]));
  }
  function row(a) {
    const live = runs(a), state = !a.on ? 'Stopped' : live ? 'Running' : a.from > today() ? 'Starts ' + pretty(a.from) : 'Ended ' + pretty(a.to), when = a.from && a.to ? `${pretty(a.from)} to ${pretty(a.to)}` : a.from ? 'From ' + pretty(a.from) : a.to ? 'Until ' + pretty(a.to) : 'No end date', act = async (b, f) => { b.disabled = true; try { await f(); await shelf(); } catch (e) { b.disabled = false; if (e.message !== 'out') b.textContent = 'Try again'; } };
    const stop = el('button', { type: 'button', textContent: a.on ? 'Stop' : 'Run' }), ch = el('button', { type: 'button', textContent: 'Change' }), del = el('button', { type: 'button', textContent: 'Delete' }); let sure = false;
    stop.onclick = () => act(stop, () => ask('PUT', '/desk/ads/' + a.id, { on: !a.on }));
    ch.onclick = () => { clear(); edit = a.id; $('name').value = a.name; $('spot').value = a.spot; $('from').value = a.from; $('to').value = a.to; put('fh', 'Change ' + a.name); put('send', 'Save'); $('cancel').hidden = false; $('drop').hidden = $('size').hidden = true; put('fmsg', ''); draw(); $('form').scrollIntoView({ block: 'center' }); $('name').focus({ preventScroll: true }); };
    del.onclick = () => { if (!sure) { sure = true; del.textContent = 'Delete for good?'; setTimeout(() => { sure = false; if (!del.disabled) del.textContent = 'Delete'; }, 4000); return; } act(del, () => ask('DELETE', '/desk/ads/' + a.id)); };
    const share = list.filter(b => b.spot === a.spot && runs(b)).length; const img = el('img', { alt: '', crossOrigin: 'anonymous', src: ROOMS + '/ad/' + a.id }); img.style.background = a.c;
    return el('div', { className: 'ad' }, img, el('div', {}, el('strong', { textContent: a.name }), el('p', { className: 'soft', textContent: `${nameOf(a.spot)}. ${when}.${live && share > 1 ? ` Takes turns with ${many(share - 1, 'other')}.` : ''}` }), el('span', { className: 'state' + (live ? ' live' : ''), textContent: state })), el('div', { className: 'n' }, el('b', { textContent: num(a.seen) }), el('span', { className: 'soft', textContent: ` ${a.seen === 1 ? 'match' : 'matches'}, ${num(a.week)} this week` })), el('div', { className: 'end' }, stop, ch, del));
  }

  if (key) open(); else leave();
})();
