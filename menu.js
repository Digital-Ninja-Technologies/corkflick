/* Counters Soccer: words that are flicked into place.
   A cork runs along the line and knocks each letter up into its spot. When it is over the element holds plain text again,
   so screen readers, copying and anything that reads the text never see loose letters. */
(function (root) {
  'use strict';
  const running = new WeakMap();
  const wide = 7; // how far the cork is drawn across, in tenths of the letter height

  function end(el) { const r = running.get(el); if (!r) return; running.delete(el); clearTimeout(r.t); if (r.box.parentNode === el) { r.box.remove(); el.textContent = r.text; } if (r.label) el.removeAttribute('aria-label'); }

  // Sizes come from the layout, not the screen, so they hold when the page is turned sideways.
  // Split into words (which never break) of single letters. Lines made with <br> are left to the caller.
  function split(el) {
    end(el); const text = el.textContent, box = document.createElement('span'), letters = [], label = !el.hasAttribute('aria-label') && !el.closest('[aria-hidden]');
    box.className = 'fl'; box.setAttribute('aria-hidden', 'true');
    text.split(/(\s+)/).forEach(w => { if (!w.trim()) { box.append(w); return; } const s = document.createElement('span'); for (const ch of w) { const i = document.createElement('i'); i.textContent = ch; s.append(i); letters.push(i); } box.append(s); });
    if (label) el.setAttribute('aria-label', text); el.replaceChildren(box); const r = { box, text, label, t: 0 }; running.set(el, r); return { r, letters };
  }

  /* flick(el, {cork, slow, wait}): cork is a function that paints a cork on a canvas. */
  function flick(el, o = {}) {
    if (!el || o.calm || !el.offsetWidth || !el.textContent.trim() || !el.animate) return 0;
    const { r, letters } = split(el), size = parseFloat(getComputedStyle(el).fontSize), lines = [];
    for (const i of letters) { const y = i.offsetTop, x = i.offsetLeft, wd = i.offsetWidth; let l = lines.find(l => Math.abs(l.y - y) < size * .4); if (!l) lines.push(l = { y, h: i.offsetHeight, x0: 1e9, x1: -1e9, all: [] }); l.x0 = Math.min(l.x0, x); l.x1 = Math.max(l.x1, x + wd); l.all.push([i, x + wd / 2]); }
    let at = o.wait || 0, last = 0; const pace = o.slow ? 1.5 : 1;
    for (const l of lines) {
      const w = l.x1 - l.x0, run = Math.min(620, 210 + w * .75) * pace, big = size * wide / 10;
      l.all.forEach(([i, x], n) => { const d = at + (x - l.x0) / w * run * .8, turn = n % 2 ? 1 : -1; last = Math.max(last, d + 420 * pace);
        i.animate([{ opacity: 0, transform: `translate(-.3em,.34em) rotate(${-70 - 25 * turn}deg) scale(.6)` }, { opacity: 1, transform: `translate(.05em,-.22em) rotate(${14 + 6 * turn}deg) scale(1.06)`, offset: .5 }, { transform: 'translate(0,.03em) rotate(-4deg)', offset: .78 }, { opacity: 1, transform: 'none' }], { duration: 420 * pace, delay: d, easing: 'ease-out', fill: 'backwards' }); });
      if (o.cork) { const k = document.createElement('canvas'); k.width = k.height = 96; o.cork(k); k.style.cssText = `position:absolute;left:0;top:${l.y + l.h - big * .92}px;width:${big}px;height:${big}px;pointer-events:none`; r.box.append(k);
        k.animate([{ opacity: 1, transform: `translateX(${l.x0 - big * 1.6}px) rotate(0)` }, { opacity: 1, offset: .82 }, { opacity: 0, transform: `translateX(${l.x1 + big * .5}px) rotate(${Math.round(w / big * 130)}deg)` }], { duration: run, delay: at, easing: 'cubic-bezier(.3,.6,.6,1)', fill: 'both' }); }
      at += run * .55;
    }
    r.t = setTimeout(end, last + 40, el); return last;
  }

  // letters that are already there jump in turn, as if knocked from below
  function hop(el, calm) {
    if (!el || calm || running.has(el) || !el.offsetWidth || !el.animate) return; const { r, letters } = split(el);
    letters.forEach((i, n) => i.animate([{ transform: 'none' }, { transform: `translateY(-.17em) rotate(${n % 2 ? 9 : -9}deg)`, offset: .4 }, { transform: 'none' }], { duration: 260, delay: n * 22, easing: 'ease-out' }));
    r.t = setTimeout(end, letters.length * 22 + 300, el);
  }
  root.Flick = { flick, hop, end };
})(typeof globalThis !== 'undefined' ? globalThis : this);
