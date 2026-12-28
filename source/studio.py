"""Digital Ninja Technologies: the studio's own logo, shown before the title, and the cork and paper ball on the loading screen.
The owner's logo was sent as a small picture (199 x 56), so its shapes are redrawn here in that picture's own coordinates.
"Technologies" is set in Montserrat Regular (SIL Open Font License, github.com/google/fonts, ofl/montserrat).
Run from the game folder: python3 source/studio.py Montserrat-Regular.ttf .
It writes studio.svg and puts the moving version between the studio marks in index.html.
If the original drawing turns up, put its shapes in BLADES, LETTERS and TECH. Each layer is moved by the rule .st-<name> in index.html."""
import math, re, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
FONT, OUT = sys.argv[1], sys.argv[2]
F = TTFont(FONT); GS = F.getGlyphSet(); CM = F.getBestCmap(); CAP = F['OS/2'].sCapHeight
W, H, INK = 199, 56, '#1f1e1e'
n = lambda v: f'{v:.2f}'.rstrip('0').rstrip('.')

def text(s, x, y, cap, x1):            # a word set from x to x1, letters evenly spaced
    k = cap / CAP; g = [GS[CM[ord(c)]] for c in s]; first, last = F['hmtx'][CM[ord(s[0])]][1] * k, 0
    adv = [q.width * k for q in g]; gap = (x1 - x + first - sum(adv) + .3) / (len(s) - 1); x -= first; out = ''
    for q, a in zip(g, adv):
        p = SVGPathPen(GS, ntos=n); q.draw(TransformPen(p, (k, 0, 0, -k, x, y))); out += p.getCommands(); x += a + gap
    return out

BLADES = [('#ffa501', 'M0 0H1.4L27 9.1C32.5 11.2 36.2 15.8 38.5 23L0 16.2Z'),
          ('#ff6602', 'M11 23.2Q11 22.1 12.2 22.2L38.3 24.9Q39 25 39.1 25.6Q39.6 27.4 39.2 29Q39 29.7 38.3 29.8L12.2 32.2Q11 32.3 11 31.2Z'),
          ('#fd3600', 'M18.9 36.2Q18.9 35.1 20 34.9L39.1 31.7C37.6 41.2 31.4 48.6 20.2 51.1Q18.9 51.4 18.9 50.2Z')]
i = lambda x: f'M{x} 18V21.6M{x} 23.6V39'
O = lambda x, y=31.1, r=6.85: f'M{n(x - r)} {y}a{r} {r} 0 1 0 {2 * r} 0a{r} {r} 0 1 0 -{2 * r} 0Z'
LETTERS = ['M53.6 18.1H60.4C64.8 18.1 66.8 21 66.8 25.2V30.8C66.8 35 64.8 37.9 60.4 37.9H53.6Z', i(71), O(82) + 'M83.2 37.8C87 39.4 88.2 42.2 86.3 45.8', i(93),
           'M97.1 19.7V33.8C97.1 36.6 98.4 38 100.3 38C102.3 38 103.4 36.7 103.5 34.3M97.1 24.8H104', O(112.9) + 'M119.75 31.1V39', 'M123.8 16V34.3C123.8 36.7 124.9 37.6 127 38.3',
           'M140.2 39V19.1L152.9 37.9V18', i(157.3), 'M161.8 39V31.1a6.8 6.8 0 0 1 13.6 0V39', 'M180 18V21.6M180 23.6V44.3C180 46.7 178.8 47.6 176.5 48.3', O(190.8) + 'M197.65 31.1V39']
TECH = text('Technologies', 52.4, 54, 6.9, 128.5)

def cork(cx, cy, R, k=21):             # a bottle cork seen from above, with a throwing star printed on it
    ring = ''.join(('L' if i else 'M') + f'{n(cx + math.cos(t) * q)} {n(cy + math.sin(t) * q)}' for i in range(k * 6) for t in [i / (k * 6) * math.tau] for q in [R * (1 + .06 * math.cos(t * k))]) + 'Z'
    star = ''.join(('L' if i else 'M') + f'{n(cx + math.cos(t) * q)} {n(cy + math.sin(t) * q)}' for i in range(8) for t in [i * math.pi / 4 - .35] for q in [R * (.66 if i % 2 == 0 else .2)]) + 'Z'
    return (f'<path d="{ring}" fill="#f0641c"/><circle cx="{n(cx)}" cy="{n(cy)}" r="{n(R * .8)}" fill="#ff8a3d"/>'
            f'<path d="{star}" fill="#0c1712"/><circle cx="{n(cx)}" cy="{n(cy)}" r="{n(R * .1)}" fill="#ff8a3d"/>')

def ball(c, R):                        # crushed exercise-book paper
    pt = [(c + math.cos(i / 11 * math.tau) * R * r, c + math.sin(i / 11 * math.tau) * R * r) for i, r in enumerate([1, .9, .98, .88, 1, .93, .9, 1, .9, .97, .88])]
    P = lambda q: 'M' + 'L'.join(f'{n(x)} {n(y)}' for x, y in q)
    return (f'<path d="{P(pt)}Z" fill="#fdf8ea"/><path d="{P([pt[1], (c, c), pt[3], pt[2]])}Z{P([pt[6], (c - 2, c + 3), pt[8], pt[7]])}Z" fill="#ddd3bd"/>'
            f'<path d="{P([pt[0], (c, c), pt[5]])}{P([pt[9], (c, c), pt[4]])}" fill="none" stroke="#5b8bd6" stroke-width="{n(R * .09)}"/>')

blades = [f'<path d="{d}" fill="{c}"/>' for c, d in BLADES]
letters = [f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="2.3" stroke-linejoin="{"round" if j == 7 else "miter"}"/>' for j, d in enumerate(LETTERS)]
tech = f'<path d="{TECH}" fill="{INK}"/>'
svg = lambda b: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W + 1} {H + 1}">{b}</svg>'
open(OUT + '/studio.svg', 'w').write(svg(''.join(blades + letters) + tech))
LAYERS = [(f'blade b{j}', b) for j, b in enumerate(blades)] + [('ch', b) for b in letters] + [('tech', tech), ('cork', cork(20, 28, 9))]
# the intro has the game's dark brown ground (the owner's choice), so there the lettering is white
moving = '<div class="st-lock">' + ''.join(f'<div class="st-l st-{k}">{svg(b)}</div>' for k, b in LAYERS).replace(INK, '#fff') + '</div>'
small = lambda b: f'<svg viewBox="0 0 64 64" aria-hidden="true">{b}</svg>'
page = open(OUT + '/index.html', encoding='utf-8').read()
for name, new in (('studio', moving), ('cork', small(cork(32, 32, 28))), ('lcork', small(cork(32, 32, 28))), ('ball', small(ball(32, 29)))):
    page, k = re.subn(f'<!--{name}-->.*?<!--/{name}-->', lambda _: f'<!--{name}-->{new}<!--/{name}-->', page, flags=re.S); assert k == 1, name
open(OUT + '/index.html', 'w', encoding='utf-8').write(page)
print(len(moving), 'letters of studio markup')
