/* Counters Soccer: tells the owner's desk what happens (see rooms/desk.js), and fetches the adverts that are running.
   A player is only a random code made in this browser. No name, team or address is sent. Nothing here may ever hold up
   or break the game: every failure is quiet, and the built-in adverts stay. */
(function (root) {
  'use strict';
  const KEY = 'mineral-cork-who', OFF = 'mineral-cork-uncounted';
  root.Live = function (rooms) {
    const n = root.navigator, small = Math.min(screen.width, screen.height), touch = root.matchMedia('(pointer:coarse)').matches; let who = '', used = [];
    // not for people who ask not to be tracked, the owner's own browser if they choose, or robots
    let on = !!rooms && !n.globalPrivacyControl && n.doNotTrack !== '1' && (!n.webdriver || root.__countme);
    try { if (localStorage.getItem(OFF)) on = false; if (on) { who = localStorage.getItem(KEY) || ''; if (!/^[0-9a-f]{16}$/.test(who)) { who = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem(KEY, who); } } else localStorage.removeItem(KEY); } catch (e) { on = false; }
    const device = !touch ? 'computer' : small < 600 ? 'phone' : 'tablet';
    const hit = (e, more) => { if (on) try { fetch(rooms + '/hit', { method: 'POST', keepalive: true, body: JSON.stringify({ who, e, device, ...more }) }).catch(() => { }); } catch (x) { /* never mind */ } };
    // time with the game in front of the player, told every two minutes and when they leave
    let from = document.hidden ? 0 : Date.now(); const tell = () => { if (!from) return; const s = Math.round((Date.now() - from) / 1000); from = Date.now(); if (s > 2) hit('time', { s }); };
    if (on) { setInterval(tell, 120e3); document.addEventListener('visibilitychange', () => { if (document.hidden) { tell(); from = 0; } else from = Date.now(); }); }
    return {
      hit,
      // which bought adverts are on this pitch. Standing banners can only be seen in the low 3D view
      shown: banners => used.filter(a => banners || !a.spot.startsWith('banner')).map(a => a.id),
      // put the running adverts in their places. Two in one place take turns, a visit each. Gives up after a few seconds
      async ads(set) {
        if (!rooms) return 0; const stop = new AbortController(), t = setTimeout(() => stop.abort(), 3500), get = p => fetch(rooms + p, { signal: stop.signal }).then(r => r.ok ? r : Promise.reject());
        try {
          const list = await (await get('/ads')).json(), by = {}; for (const a of list) (by[a.spot] ||= []).push(a);
          await Promise.all(Object.values(by).map(async l => { const a = l[Math.random() * l.length | 0]; try { set(a.spot, a.c, await createImageBitmap(await (await get('/ad/' + a.id)).blob())); used.push(a); } catch (e) { /* the built-in one stays */ } }));
        } catch (e) { /* offline */ } clearTimeout(t); return used.length;
      }
    };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
