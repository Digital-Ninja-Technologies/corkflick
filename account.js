/* Counters Soccer: "Save your progress". Signs a player in with Google and keeps their team, corks and choices online
   (see rooms/player.js). Guests never need it: everything still lives in the browser first.
   No menus in here except the save screen itself. */
(function (root) {
  'use strict';
  const KEY = 'mineral-cork-account', SCRIPT = 'https://accounts.google.com/gsi/client';
  // Google refuses to sign people in inside the browsers of other apps
  const INSIDE = /FBAN|FBAV|Instagram|Snapchat|TikTok|musical_ly|BytedanceWebview|\bLine\/|Twitter|; wv\)/i.test(navigator.userAgent);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  root.Account = function (h) {
    const $ = i => document.getElementById(i), text = (i, t) => { $(i).textContent = t; }, show = (i, v) => { $(i).hidden = !v; };
    let me = { key: '', name: '', rev: 0, sent: null, offers: 0 }, timer = null, busy = false, tries = 0, found = null, closed = null, sure = false, state = 'off';
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object') me = { ...me, ...s }; } catch (e) { /* no storage */ }
    const store = () => { try { localStorage.setItem(KEY, JSON.stringify(me)); } catch (e) { /* no storage */ } };

    async function ask(method, path, body, key = me.key) {
      const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000);
      try {
        const r = await fetch(h.rooms + path, { method, body: body && JSON.stringify(body), headers: key ? { authorization: 'Bearer ' + key } : {}, signal: stop.signal });
        if (!r.ok) throw Object.assign(new Error('refused'), { status: r.status }); return await r.json();
      } finally { clearTimeout(t); }
    }
    const out = () => { me = { ...me, key: '', name: '', rev: 0, sent: null }; clearTimeout(timer); store(); h.changed(); };

    /* ---------- keeping the online copy up to date ---------- */
    // called after every change in the game; waits a moment so that a run of changes goes up once
    function changed(wait = 1500) { if (!me.key || same(h.get(), me.sent)) return; clearTimeout(timer); timer = setTimeout(push, wait); }
    async function push() {
      if (!me.key || busy) return; const now = h.get(), key = me.key; if (same(now, me.sent)) return; busy = true;
      try { const r = await ask('PUT', '/me', { save: now }); if (me.key === key) { me.sent = now; me.rev = r.rev; tries = 0; const cur = h.get(), rec = root.Rec.join(cur.rec, r.rec); if (rec !== cur.rec) { me.sent = { ...now, rec: root.Rec.join(now.rec, r.rec) }; h.record(rec); } store(); } }
      catch (e) { if (e.status === 401) out(); else timer = setTimeout(push, Math.min(60000, 3000 * 2 ** tries++)); }
      busy = false; if (tries === 0) changed();
    }
    // corks are never lost: whatever either side has won stays won
    const join = (mine, theirs, base) => ({ ...base, nick: base.nick || mine.nick || theirs.nick || '', rec: root.Rec.join(mine.rec, theirs.rec), champ: mine.champ || theirs.champ === true, won: [...new Set([mine.won, theirs.won || ''].join().split(',').filter(Boolean))].join() });
    async function pull() {
      if (!me.key || busy) return; const key = me.key;
      try {
        const r = await ask('GET', '/me'); if (me.key !== key) return; const mine = h.get(), edited = me.sent && !same(mine, me.sent);
        if (r.save && r.rev !== me.rev) { const s = join(mine, r.save, edited ? mine : r.save); me.rev = r.rev; if (!same(s, mine)) h.put(s); me.sent = edited ? null : h.get(); store(); }
        changed(200);
      } catch (e) { if (e.status === 401) out(); }
    }

    /* ---------- signing in ---------- */
    let loading = null;
    const script = () => loading ||= new Promise((ok, no) => { const s = document.createElement('script'), t = setTimeout(() => s.onerror(), 12000); s.src = SCRIPT; s.async = true; s.onload = () => { clearTimeout(t); ok(); }; s.onerror = () => { clearTimeout(t); loading = null; s.remove(); no(new Error('google')); }; document.head.append(s); });
    let ready = false;
    async function button() {
      try {
        await script(); const g = root.google.accounts.id; if (!ready) { g.initialize({ client_id: h.google, callback: r => signIn(r.credential), ux_mode: 'popup', context: 'signup' }); ready = true; }
        if (state !== 'ask') return; $('agoogle').replaceChildren(); g.renderButton($('agoogle'), { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', logo_alignment: 'center', width: Math.min(320, $('agoogle').clientWidth || 300) }); text('amsg', '');
      } catch (e) { if (state === 'ask') { text('amsg', 'Google didn’t load. Check your connection, then try again.'); show('aretry', true); } }
    }
    async function signIn(credential) {
      page('wait'); let r;
      try { r = await ask('POST', '/me/in', { credential }, ''); } catch (e) { page('ask'); text('amsg', e.status === 401 ? 'Google sign-in didn’t work. Try again.' : 'We couldn’t reach the game’s server. Try again in a moment.'); return; }
      let name = ''; try { const p = credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); name = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(p), c => c.charCodeAt(0)))).given_name || ''; } catch (e) { /* only for the greeting */ }
      me = { ...me, key: r.key, name: String(name).slice(0, 30), rev: r.rev, sent: null }; store(); h.changed();
      const mine = h.get();
      if (!r.save) { await push(); page('done'); return; }
      if (h.fresh() || same(r.save.club, mine.club)) { take(r.save); return; }
      found = r.save; page('two');
    }
    function take(s, keepMine) { const mine = h.get(); h.put(join(mine, s, keepMine ? mine : s)); found = null; changed(0); page('done'); }

    /* ---------- the save screen ---------- */
    function page(p) {
      state = p; const team = h.get().club.name, inside = p === 'ask' && INSIDE;
      text('ah', { ask: 'Save your progress', wait: 'Signing you in', two: 'You have a saved team', done: 'Progress saved', on: 'Your progress is saved', bye: 'Sign out?' }[p]);
      text('at', { ask: `You are playing as a guest, so ${team}, your record and your corks are only in this browser. Create a free account to keep them and play on any phone or computer.`, wait: 'One moment.', two: 'Which team do you want to play with? You keep every cork you have won.', done: `${team} and your corks are safe. Sign in on any phone or computer to carry on.`, on: `${me.name ? `Signed in as ${me.name}. ` : ''}${team}, your record and your corks are saved as you play.`, bye: `Your record is safe in your account and comes back when you sign in again. ${team} and your corks also stay in this browser.` }[p]);
      text('amsg', inside ? 'Google sign-in doesn’t work inside this app. Copy the link and open it in Chrome or Safari.' : ''); show('agoogle', p === 'ask' && !inside); show('acopy', inside); show('aretry', false); show('alegal', p === 'ask' || p === 'on');
      show('aold', p === 'two'); show('anew', p === 'two'); if (p === 'two') { text('aold', `Use saved team, ${found.club.name || 'My team'}`); text('anew', `Keep this one, ${team}`); }
      show('aout', p === 'on' || p === 'bye'); $('aout').classList.toggle('go', p === 'bye'); show('adel', p === 'on'); sure = false; text('adel', 'Delete my saved progress');
      show('alater', p !== 'wait' && p !== 'two'); text('alater', p === 'ask' ? 'Not now' : p === 'bye' ? 'Stay signed in' : 'Carry on'); $('alater').classList.toggle('go', p === 'done');
      if (p === 'ask' && !inside) { $('agoogle').textContent = ''; text('amsg', 'Loading Google…'); button(); }
      h.words($('ah')); $('ah').focus({ preventScroll: true });
    }
    function open(then, p) { closed = then || null; show('acct', true); h.cover(true); page(!me.key ? 'ask' : p || 'on'); }
    function close() { if (state === 'wait' || state === 'two') return; state = 'off'; show('acct', false); h.cover(false); const f = closed; closed = null; if (f) f(); }
    $('alater').onclick = close; $('aretry').onclick = () => { show('aretry', false); text('amsg', 'Loading Google…'); button(); };
    $('aold').onclick = () => take(found); $('anew').onclick = () => take(found, true);
    $('acopy').onclick = async () => { try { await navigator.clipboard.writeText(location.origin + location.pathname); text('amsg', 'Link copied. Paste it in Chrome or Safari.'); } catch (e) { text('amsg', `Open ${location.host} in Chrome or Safari.`); } };
    $('aout').onclick = async () => { const k = me.key; await push(); if (same(h.get(), me.sent) || !me.key) { ask('POST', '/me/out', null, k).catch(() => {}); out(); h.left(); h.changed(); close(); } else text('amsg', 'Your last changes aren’t saved yet. Check your connection, then try again.'); };
    $('adel').onclick = async () => {
      if (!sure) { sure = true; text('adel', 'Press again to delete it for good'); text('amsg', 'Your team stays in this browser, but the saved copy will be gone.'); return; }
      try { await ask('DELETE', '/me'); out(); close(); } catch (e) { sure = false; text('adel', 'Delete my saved progress'); text('amsg', 'That didn’t work. Check your connection, then try again.'); }
    };
    $('acct').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') close(); });
    addEventListener('online', () => { tries = 0; pull(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (me.key) push(); } else pull(); });

    return {
      open, changed, pull, get on() { return !!me.key; }, get name() { return me.name; }, get open_() { return state !== 'off'; },
      // offered once after a first finished match, and once more after winning a special cork
      offer(won, then) { if (me.key || me.offers >= (won ? 2 : 1)) return false; me.offers = won ? 2 : 1; store(); open(then); return true; }
    };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
