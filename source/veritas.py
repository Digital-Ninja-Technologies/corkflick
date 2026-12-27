# Draws the Veritas advert (logo and address) as one outline, so no extra font has to load.
# Usage: python3 veritas.py IstokWeb-Bold.ttf   (Istok Web, SIL Open Font License)
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
f = TTFont(sys.argv[1]); gs = f.getGlyphSet(); cm = f.getBestCmap(); cap = f['OS/2'].sCapHeight or 1434
out = []
def text(t, x, y, height, track=0):
    k = height / cap
    for c in t:
        p = SVGPathPen(gs, lambda v: format(round(v, 1), 'g')); gs[cm[ord(c)]].draw(TransformPen(p, (k, 0, 0, -k, x, y))); out.append(p.getCommands()); x += gs[cm[ord(c)]].width * k + track
    return x - track
def disc(x, y, r, back=0): out.append(f'M{x-r:g} {y:g}a{r:g} {r:g} 0 1 {1-back} {2*r:g} 0a{r:g} {r:g} 0 1 {1-back} {-2*r:g} 0z')
# logo, measured from the header of the website, then centred on 0,0 of a 1600 by 336 banner
K = .92; ox, oy = -562 * K, -60 - 167 * K; P = lambda x, y: (ox + x * K, oy + y * K)
for x in (137, 301): disc(*P(x, 167), 97 * K); disc(*P(x, 167), 85.5 * K, 1)
disc(*P(219, 167), 39 * K); text('Veritas', *P(428, 225), 138 * K, 2 * K)
a = 'useveritasapp.com'; n = len(out); w = text(a, 0, 0, 68, 3); del out[n:]; text(a, -w / 2, 122, 68, 3)
print(''.join(out))
