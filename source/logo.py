"""Counters Ball: draws the logo and the small icon as SVG. Letters start from Passion One (SIL Open Font License),
are bent into an arch, and get a painted-sign shade. The O is a bottle cork and the full stop is the paper ball.
Run from the game folder: python3 source/logo.py PassionOne-Bold.ttf .   (the font is at github.com/google/fonts, ofl/passionone)
It writes logo.svg and icon.svg, and puts the logo into logo.js."""
import math, random, re, sys
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
FONT = sys.argv[1]; OUT = sys.argv[2]
F = TTFont(FONT); GS = F.getGlyphSet(); CM = F.getBestCmap(); CAP = F['OS/2'].sCapHeight or 1300
INK, SHADE, CREAM, YELLOW, ORANGE = '#1c0c0a', '#a3261a', '#fbf0dc', '#ffd23f', '#f0641c'
n1 = lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')
n0 = lambda v: str(round(v))

def outline(ch):                       # -> list of contours, each a list of cubic/line segments made of points, y down, cap height 1
    p = DecomposingRecordingPen(GS); GS[CM[ord(ch)]].draw(p); out = []; cur = None
    for op, a in p.value:
        if op == 'moveTo': cur = a[0]; out.append([cur])
        elif op == 'lineTo':
            for i in range(1, 7): out[-1].append((cur[0] + (a[0][0] - cur[0]) * i / 6, cur[1] + (a[0][1] - cur[1]) * i / 6))
            cur = a[0]
        elif op == 'qCurveTo':
            q = list(a); pts = []
            if q[-1] is None:          # a contour with no corner point: start halfway between two controls
                q = q[:-1]; cur = ((q[-1][0] + q[0][0]) / 2, (q[-1][1] + q[0][1]) / 2); out.append([cur]); q.append(cur)
            for i in range(len(q) - 1): pts.append((q[i], q[-1] if i == len(q) - 2 else ((q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2)))
            for c, e in pts:
                for i in range(1, 9): t = i / 8; out[-1].append(tuple((1 - t) ** 2 * cur[k] + 2 * t * (1 - t) * c[k] + t * t * e[k] for k in (0, 1)))
                cur = e
        elif op == 'curveTo':
            for i in range(1, 11): t = i / 10; out[-1].append(tuple((1 - t) ** 3 * cur[k] + 3 * t * (1 - t) ** 2 * a[0][k] + 3 * t * t * (1 - t) * a[1][k] + t ** 3 * a[2][k] for k in (0, 1)))
            cur = a[2]
    return [[(x / CAP, -y / CAP) for x, y in c] for c in out], GS[CM[ord(ch)]].width / CAP
path = lambda cs: ''.join('M' + 'L'.join(f'{n0(x)} {n0(y)}' for x, y in c) + 'Z' for c in cs)

def cork(cx, cy, R, face, hole=True, k=21):
    ring = lambda r, a: ''.join(('L' if i else 'M') + f'{n1(cx + math.cos(t) * q)} {n1(cy + math.sin(t) * q)}' for i in range(k * 8) for t in [i / (k * 8) * math.tau] for q in [r * (1 + a * (.5 * math.cos(t * k) + .12 * math.cos(2 * t * k)))]) + 'Z'
    s = f'<path d="{ring(R, .1)}" fill="{ORANGE}"/>'
    s += '<path d="' + ''.join(f'M{n1(cx + math.cos(t) * R * .8)} {n1(cy + math.sin(t) * R * .8)}L{n1(cx + math.cos(t) * R * .95)} {n1(cy + math.sin(t) * R * .95)}' for i in range(k) for t in [(i + .5) / k * math.tau]) + f'" stroke="#b83a0c" stroke-width="{n1(R * .055)}" stroke-linecap="round"/>'
    s += '<path d="' + ''.join(f'M{n1(cx + math.cos(t) * R * .83)} {n1(cy + math.sin(t) * R * .83)}L{n1(cx + math.cos(t) * R * .97)} {n1(cy + math.sin(t) * R * .97)}' for i in range(k) for t in [i / k * math.tau] if math.cos(t + 2.36) > .1) + f'" stroke="#ffb27d" stroke-width="{n1(R * .05)}" stroke-linecap="round"/>'
    return ring(R, .1), s + face(cx, cy, R)

def ball(cx, cy, R, seed=5):           # crushed paper: flat facets, lit from the top left
    rnd = random.Random(seed); P = []
    for i in range(11): a = (i + rnd.uniform(-.28, .28)) / 11 * math.tau; r = rnd.uniform(.84, 1.07); P.append((math.cos(a) * r, math.sin(a) * r))
    hull = P[:]
    for i in range(6): a = (i + rnd.uniform(-.35, .35)) / 6 * math.tau; r = rnd.uniform(.45, .68); P.append((math.cos(a) * r, math.sin(a) * r))
    for i in range(1): P.append((rnd.uniform(-.15, .15), rnd.uniform(-.15, .15)))
    T = []
    for i in range(len(P)):
        for j in range(i + 1, len(P)):
            for k in range(j + 1, len(P)):
                (ax, ay), (bx, by), (dx, dy) = P[i], P[j], P[k]; D = 2 * (ax * (by - dy) + bx * (dy - ay) + dx * (ay - by))
                if abs(D) < 1e-6: continue
                ux = ((ax * ax + ay * ay) * (by - dy) + (bx * bx + by * by) * (dy - ay) + (dx * dx + dy * dy) * (ay - by)) / D; uy = ((ax * ax + ay * ay) * (dx - bx) + (bx * bx + by * by) * (ax - dx) + (dx * dx + dy * dy) * (bx - ax)) / D; r2 = (ax - ux) ** 2 + (ay - uy) ** 2
                if all((x - ux) ** 2 + (y - uy) ** 2 > r2 - 1e-9 for m, (x, y) in enumerate(P) if m not in (i, j, k)): T.append((i, j, k))
    h = [math.sqrt(max(0, 1.1 - x * x - y * y)) + rnd.uniform(-.26, .26) for x, y in P]; tones = {}; creases = []; rules = []
    for i, j, k in T:
        a, b, c = [(P[q][0], P[q][1], h[q]) for q in (i, j, k)]; u = [b[q] - a[q] for q in range(3)]; v = [c[q] - a[q] for q in range(3)]; n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; m = math.sqrt(sum(q * q for q in n)) or 1; n = [q / m * (1 if n[2] > 0 else -1) for q in n]
        l = max(0, min(1, .28 + .72 * (-.5 * n[0] - .6 * n[1] + .62 * n[2]))); tone = ['#c3bba9', '#d9d2c1', '#ebe5d6', '#f7f3e8', '#ffffff'][min(4, int(l * 5.2))]
        tri = [(cx + P[q][0] * R, cy + P[q][1] * R) for q in (i, j, k)]; tones.setdefault(tone, []).append(tri); creases.append(tri)
        t = rnd.uniform(-1.2, 1.2); nx, ny = math.sin(t), math.cos(t); ds = [x * nx + y * ny for x, y in tri]; q = math.ceil(min(ds) / (R * .21)) * R * .21 + rnd.uniform(0, R * .05)
        while q < max(ds) - 2:
            hit = []
            for e in range(3):
                d0, d1 = ds[e], ds[(e + 1) % 3]
                if (d0 - q) * (d1 - q) < 0: f = (q - d0) / (d1 - d0); hit.append((tri[e][0] + (tri[(e + 1) % 3][0] - tri[e][0]) * f, tri[e][1] + (tri[(e + 1) % 3][1] - tri[e][1]) * f))
            if len(hit) == 2: rules.append(hit)
            q += R * .21
    H = path([[(cx + x * R, cy + y * R) for x, y in hull]])
    return H, ''.join(f'<path d="{path(t)}" fill="{c}" stroke="{c}" stroke-width="1.2" stroke-linejoin="round"/>' for c, t in tones.items()) + '<path d="' + ''.join('M' + 'L'.join(f'{n1(x)} {n1(y)}' for x, y in q) for q in rules) + f'" stroke="#5d86c9" stroke-width="{n1(R * .034)}" opacity=".75"/><path d="{path(creases)}" fill="none" stroke="#8d8573" stroke-width="{n1(R * .022)}" stroke-linejoin="round" opacity=".55"/>'

S = 200                                # height of a capital in the first line
def build(face, shadow=(15, 17), tag=''):
    gap = .085; x = 0; L1 = []
    for ch in 'COUNTERS':
        c, w = outline(ch); lo = min(p[0] for q in c for p in q); hi = max(p[0] for q in c for p in q)
        if ch == 'O': W = 1.12; L1.append((ch, None, x + W / 2 + .02, W)); x += W + gap; continue
        L1.append((ch, [[(px - lo + x, py) for px, py in q] for q in c], x + (hi - lo) / 2, hi - lo)); x += hi - lo + gap
    W1 = x - gap; k2 = 1.42; x = 0; L2 = []
    for ch in 'BALL':
        c, w = outline(ch); lo = min(p[0] for q in c for p in q); hi = max(p[0] for q in c for p in q)
        if ch == 'L' and L2 and L2[-1][0] == 'A': x -= .01
        L2.append((ch, [[((px - lo + x) * k2, py * k2) for px, py in q] for q in c], 0, 0)); x += hi - lo + gap
    W2 = (x - gap) * k2; rise = .3
    arch = lambda x: rise * (1 - ((x - W1 / 2) / (W1 / 2)) ** 2)
    R2 = (W1 - W2 - .16) / 2 ; R2 = min(R2, .66)
    off2 = (W1 - (W2 + .16 + 2 * R2)) / 2
    A = lambda x, y: (x * S + 40, (y - arch(x)) * S + 300)
    base2 = 1.1 + k2 * .93
    def B(x, y):                       # second line: flat foot, arched top
        X = x + off2; t = -y / k2; top = base2 - k2 - arch(X) + .02; return X * S + 40, (base2 - t * (base2 - top)) * S + 300 - 200 * 1 + 0
    out = []
    def solid(name, d, body, sh=shadow):
        steps = 9; e = ''.join(f'<use href="#{tag}{name}" x="{n1(sh[0] * i / steps)}" y="{n1(sh[1] * i / steps)}"/>' for i in range(steps, 0, -1))
        return f'<g class="l" id="{tag}g{name}"><g fill="{INK}" stroke="{INK}" stroke-width="17" stroke-linejoin="round"><path id="{tag}{name}" d="{d}" stroke="inherit"/><use href="#{tag}{name}" x="{n1(sh[0] / 2)}" y="{n1(sh[1] / 2)}"/><use href="#{tag}{name}" x="{sh[0]}" y="{sh[1]}"/></g>' + body + '</g>'
    def letter(name, d, fill):
        steps = 10; e = ''.join(f'<path d="{d}" transform="translate({n1(shadow[0] * i / steps)} {n1(shadow[1] * i / steps)})"/>' for i in ())
        u = ''.join(f'<use href="#{tag}s{name}" x="{n1(shadow[0] * i / steps)}" y="{n1(shadow[1] * i / steps)}"/>' for i in range(steps, 0, -1))
        return f'<g class="l" id="{tag}g{name}"><defs><path id="{tag}s{name}" d="{d}"/></defs><g fill="{INK}" stroke="{INK}" stroke-width="16" stroke-linejoin="round">' + ''.join(f'<use href="#{tag}s{name}" x="{n1(shadow[0] * f)}" y="{n1(shadow[1] * f)}"/>' for f in (1, .5, 0)) + f'</g><g fill="{SHADE}">{u}</g><path d="{d}" fill="{fill}"/></g>'
    for i, (ch, c, mx, w) in enumerate(L1):
        if c is None:
            cx, cy = A(mx, -.5); R = .575 * S; d, s = cork(cx, cy, R, face); u = ''.join(f'<use href="#{tag}so" x="{n1(shadow[0] * j / 10)}" y="{n1(shadow[1] * j / 10)}"/>' for j in range(10, 0, -1))
            O = f'<g class="l" id="{tag}go"><defs><path id="{tag}so" d="{d}"/></defs><g fill="{INK}" stroke="{INK}" stroke-width="16" stroke-linejoin="round">' + ''.join(f'<use href="#{tag}so" x="{n1(shadow[0] * f)}" y="{n1(shadow[1] * f)}"/>' for f in (1, .5, 0)) + f'</g><g fill="#7d2508">{u}</g>{s}</g>'
        else: out.append(letter(f'{i}', path([[A(px, py) for px, py in q] for q in c]), CREAM))
    out.append(O)
    O = out.pop()                      # the cork sits on top of its neighbours
    def stripes(i, d):                 # the two black lines of a danfo bus, cut to the letter
        lo, hi = B(0, -.235)[1], 0
        return f'<clipPath id="{tag}cb{i}"><use href="#{tag}sb{i}"/></clipPath><g clip-path="url(#{tag}cb{i})" fill="{INK}"><path d="M0 {n1(lo)}H1900V{n1(lo + 12)}H0ZM0 {n1(lo + 23)}H1900V{n1(lo + 35)}H0Z"/></g>'
    for i, (ch, c, _, _) in enumerate(L2): d = path([[B(px, py) for px, py in q] for q in c]); out.append(letter(f'b{i}', d, YELLOW)[:-4] + stripes(i, d) + '</g>')
    out.append(O)
    bx = W2 + .16 + R2; X, Y = B(bx, -R2 * 1.02 / 1); Y = B(bx, 0)[1] - R2 * S * .98; d, s = ball(X, Y, R2 * S)
    out.append(f'<g class="l" id="{tag}gball"><g fill="{INK}" stroke="{INK}" stroke-width="16" stroke-linejoin="round"><path id="{tag}sb" d="{d}"/><use href="#{tag}sb" x="{shadow[0] * .7}" y="{shadow[1] * .7}"/></g>{s}</g>')
    return ''.join(out), (W1 * S + 80 + shadow[0], B(0, 0)[1] + shadow[1] + 24)

def faceStar(cx, cy, R):
    star = 'M' + 'L'.join(f'{n1(cx + math.sin(i * math.pi / 5) * R * (.44 if i % 2 == 0 else .19))} {n1(cy - math.cos(i * math.pi / 5) * R * (.44 if i % 2 == 0 else .19))}' for i in range(10)) + 'Z'
    return f'<circle cx="{n1(cx)}" cy="{n1(cy)}" r="{n1(R * .74)}" fill="{CREAM}"/><circle cx="{n1(cx)}" cy="{n1(cy)}" r="{n1(R * .56)}" fill="{INK}"/><path d="{star}" fill="{YELLOW}"/>'

def icon(size=512, pad=26):            # the cork on its own, with a C that holds the ball
    c = size / 2; R = c - pad
    def face(cx, cy, R):
        a0, a1, ro, ri = -.72, .72, R * .585, R * .3; p = lambda r, a: f'{n1(cx + math.cos(a) * r)} {n1(cy + math.sin(a) * r)}'
        C = f'<path d="M{p(ro, a0)}A{n1(ro)} {n1(ro)} 0 1 0 {p(ro, a1)}L{p(ri, a1)}A{n1(ri)} {n1(ri)} 0 1 1 {p(ri, a0)}Z" fill="{CREAM}"/>'
        h, b = ball(cx + R * .37, cy, R * .27)
        return f'<circle cx="{n1(cx)}" cy="{n1(cy)}" r="{n1(R * .75)}" fill="{INK}"/>' + C + f'<path d="{h}" stroke="{INK}" stroke-width="{n1(R * .1)}" stroke-linejoin="round"/>' + b
    d, s = cork(c, c, R, face); return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}"><path d="{d}" fill="{INK}" stroke="{INK}" stroke-width="22" stroke-linejoin="round"/>{s}</svg>'

if __name__ == '__main__':
    s, (w, h) = build(faceStar, tag='k'); art = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="24 44 {round(w) - 52} {round(h) - 56}">{s}</svg>'
    open(f'{OUT}/logo.svg', 'w').write(art); open(f'{OUT}/icon.svg', 'w').write(icon())
    js = open(f'{OUT}/logo.js').read(); open(f'{OUT}/logo.js', 'w').write(re.sub(r"const ART = '[^']*';", lambda m: f"const ART = '{art}';", js, count=1))
