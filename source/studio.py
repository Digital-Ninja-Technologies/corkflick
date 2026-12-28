"""Digital Ninja Technologies: draws the studio logo shown before the title, and the cork and paper ball on the loading screen.
Letters come from Chakra Petch Bold (SIL Open Font License, github.com/google/fonts, ofl/chakrapetch).
Run from the game folder: python3 source/studio.py ChakraPetch-Bold.ttf .
It writes studio.svg and puts the moving version between the studio marks in index.html.
To use another logo: give LAYERS other drawings. Each layer is a full-size picture, moved by the rule .st-<name> in index.html."""
import math, re, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
FONT, OUT = sys.argv[1], sys.argv[2]
F = TTFont(FONT); GS = F.getGlyphSet(); CM = F.getBestCmap(); CAP = F['OS/2'].sCapHeight
W, H = 1200, 330
GREEN, INK, CREAM, SKIN, ORANGE = '#0b7a47', '#0c1712', '#fff6e2', '#8d4d2c', '#f0641c'
n = lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')

def text(s, x, y, cap, width):         # letters set to an exact width, as a list of paths
    k = cap / CAP; adv = [GS[CM[ord(c)]].width * k if c != ' ' else cap * .42 for c in s]; gap = (width - sum(adv)) / (len(s) - 1); out = []
    for c, a in zip(s, adv):
        if c != ' ':
            p = SVGPathPen(GS, ntos=lambda v: n(v)); GS[CM[ord(c)]].draw(TransformPen(p, (k, 0, 0, -k, x, y))); out.append(p.getCommands())
        x += a + gap
    return out

def cork(cx, cy, R, k=21):             # a bottle cork seen from above, with a throwing star printed on it
    ring = ''.join(('L' if i else 'M') + f'{n(cx + math.cos(t) * q)} {n(cy + math.sin(t) * q)}' for i in range(k * 6) for t in [i / (k * 6) * math.tau] for q in [R * (1 + .06 * math.cos(t * k))]) + 'Z'
    star = ''.join(('L' if i else 'M') + f'{n(cx + math.cos(t) * q)} {n(cy + math.sin(t) * q)}' for i in range(8) for t in [i * math.pi / 4 - .35] for q in [R * (.66 if i % 2 == 0 else .2)]) + 'Z'
    return (f'<path d="{ring}" fill="{ORANGE}"/><circle cx="{n(cx)}" cy="{n(cy)}" r="{n(R * .8)}" fill="#ff8a3d"/>'
            f'<path d="{star}" fill="{INK}"/><circle cx="{n(cx)}" cy="{n(cy)}" r="{n(R * .1)}" fill="#ff8a3d"/>')

def ball(c, R):                        # crushed exercise-book paper
    pt = [(c + math.cos(i / 11 * math.tau) * R * r, c + math.sin(i / 11 * math.tau) * R * r) for i, r in enumerate([1, .9, .98, .88, 1, .93, .9, 1, .9, .97, .88])]
    P = lambda q: 'M' + 'L'.join(f'{n(x)} {n(y)}' for x, y in q)
    return (f'<path d="{P(pt)}Z" fill="#fdf8ea"/><path d="{P([pt[1], (c, c), pt[3], pt[2]])}Z{P([pt[6], (c - 2, c + 3), pt[8], pt[7]])}Z" fill="#ddd3bd"/>'
            f'<path d="{P([pt[0], (c, c), pt[5]])}{P([pt[9], (c, c), pt[4]])}" fill="none" stroke="#5b8bd6" stroke-width="{n(R * .09)}"/>')

# the ninja: a round-cornered hood, a slit for the eyes, a headband whose ends break into pixels
head = f'<path d="M74 150C74 84 116 52 178 52S282 84 282 150V206C282 262 242 290 178 290S74 262 74 206Z" fill="{INK}"/><path d="M92 176Q178 158 264 176V214Q178 238 92 214Z" fill="{SKIN}"/>'
band = f'<path d="M73 128Q178 100 283 128V168Q178 142 73 168Z" fill="{CREAM}"/>'
tail = f'<path d="M76 130L40 116V146L76 166Z" fill="{CREAM}"/>'
bits = [(18, 108, 16), (20, 132, 14), (-4, 98, 13), (0, 126, 11), (-22, 110, 10), (-24, 86, 8), (-42, 118, 7), (-46, 96, 6)]
eyes = f'<path d="M108 186L158 196Q152 214 130 212T108 186Z M248 186L198 196Q204 214 226 212T248 186Z" fill="{CREAM}"/><path d="M137 192l14 3q2 14-7 15t-11-8zM219 192l-14 3q-2 14 7 15t11-8z" fill="{INK}"/>'
X, TW, TOP, BASE = 344, 846, 98, 192
word = ''.join(text('DIGITAL NINJA', X, BASE, BASE - TOP, TW)); tech = text('TECHNOLOGIES', X + 4, 258, 40, TW - 8)
cutL, cutR = 164, 130                  # where the blade went through the letters
up = f'M{X - 9} 60H{X + TW + 9}V{cutR - 2.5}L{X - 9} {cutL - 2.5}Z'; down = f'M{X - 9} {cutL + 2.5}L{X + TW + 9} {cutR + 2.5}V210H{X - 9}Z'
half = lambda i, d: f'<clipPath id="{i}"><path d="{d}"/></clipPath><path d="{word}" clip-path="url(#{i})" fill="{CREAM}"/>'
DX = 58                                # moves everything right, so the pixels have room
LAYERS = [('head', head), ('eyes', eyes), ('band', band + tail)] + [(f'bit b{i}', f'<path d="M{x} {y}h{s}v{s}h-{s}z" fill="{CREAM}"/>') for i, (x, y, s) in enumerate(bits)] + \
         [('cork', cork(178, 134, 40)), ('up', half('stu', up)), ('down', half('std', down)), ('slash', f'<path d="M{X - 40} {cutL + 3}L{X + TW + 20} {cutR - 3}L{X + 400} {(cutL + cutR) / 2 + 5}Z" fill="#fff"/>')] + \
         [(f'tech t{i}', f'<path d="{p}" fill="{CREAM}"/>') for i, p in enumerate(tech)]
VB = f'viewBox="0 0 {W + DX} {H}"'
svg = lambda body, extra='': f'<svg xmlns="http://www.w3.org/2000/svg" {VB}{extra}><g transform="translate({DX})">{body}</g></svg>'
open(OUT + '/studio.svg', 'w').write(svg(''.join(b for k, b in LAYERS if k != 'slash')))
moving = '<div class="st-lock">' + ''.join(f'<div class="st-l st-{k}">{svg(b)}</div>' for k, b in LAYERS) + '</div>'
small = lambda b: f'<svg viewBox="0 0 64 64" aria-hidden="true">{b}</svg>'
page = open(OUT + '/index.html', encoding='utf-8').read()
for name, new in (('studio', moving), ('cork', small(cork(32, 32, 28))), ('lcork', small(cork(32, 32, 28))), ('ball', small(ball(32, 29)))):
    page, k = re.subn(f'<!--{name}-->.*?<!--/{name}-->', lambda _: f'<!--{name}-->{new}<!--/{name}-->', page, flags=re.S); assert k == 1, name
open(OUT + '/index.html', 'w', encoding='utf-8').write(page)
print(len(moving), 'letters of studio markup')
