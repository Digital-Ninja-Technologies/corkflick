"""Every street sound in the game, built from scratch with numpy. No recordings are used.
   python3 source/sounds.py OUTDIR [names]   Loops hold T seconds plus a wrapped tail, so players loop from .15 to .15+T."""
import sys, os, json, subprocess, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, lfilter
SR = 32000; R = np.random.default_rng(7); TAU = 2 * np.pi
t_ = lambda d: np.arange(int(d * SR)) / SR
def bp(x, lo, hi, n=2): return sosfilt(butter(n, [lo, hi], 'band', fs=SR, output='sos'), x)
def lp(x, f, n=2): return sosfilt(butter(n, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, n=2): return sosfilt(butter(n, f, 'high', fs=SR, output='sos'), x)
def noise(d): return R.standard_normal(int(d * SR))
def norm(x, p=.8): return x / (np.abs(x).max() + 1e-9) * p
def room(x, d=.5, wet=.3, dark=3000):
    n = int(d * SR); ir = lp(R.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n), dark); ir /= np.sqrt((ir ** 2).sum()); w = fftconvolve(x, ir); return np.concatenate([x, np.zeros(n - 1)]) * (1 - wet) + w * wet
def add(b, x, at, g=1.0, wrap=False):
    i = int(at * SR)
    if wrap:
        k = (i + np.arange(len(x))) % len(b); np.add.at(b, k, x * g)
    else:
        n = min(len(x), len(b) - i)
        if n > 0: b[i:i + n] += x[:n] * g
def curve(pts, n): p = np.array(pts, float); return np.interp(np.linspace(0, 1, n), p[:, 0], p[:, 1])
def saw(f, cut=11000):  # band-limited harmonic stack along a pitch curve
    ph = np.cumsum(f) / SR * TAU; o = np.zeros(len(f)); top = int(min(60, cut / max(f.min(), 20)))
    for k in range(1, top + 1): o += np.sin(k * ph) / k * (f * k < cut)
    return o
def res(x, fs): # vowel or body resonances: (freq, width, gain)
    o = np.zeros(len(x))
    for f, w, g in fs:
        r = np.exp(-np.pi * w / SR); o += lfilter([(1 - r) * 2], [1, -2 * r * np.cos(TAU * f / SR), r * r], x) * g
    return o
VOW = [[(730, 90, 1), (1090, 110, .6), (2440, 160, .3)], [(530, 70, 1), (1840, 110, .5), (2480, 160, .3)], [(300, 60, 1), (2250, 120, .35), (3000, 180, .25)], [(570, 80, 1), (840, 90, .7), (2410, 160, .15)], [(330, 60, 1), (870, 90, .5), (2240, 160, .1)]]
def syl(f0, f1, d, v, n=9):
    k = int(d * SR); x = saw(np.linspace(f0, f1, k), 5000) + R.standard_normal(k) * .05; return res(x, VOW[v]) * np.hanning(k) ** .6
def loopify(x, T, f=1.0):
    n, k = int(T * SR), int(f * SR); a = x[:n].copy(); u = np.linspace(0, 1, k); a[:k] = a[:k] * np.sqrt(u) + x[n:n + k] * np.sqrt(1 - u); return a

def babble(T, voices, lo=95, hi=250):
    b = np.zeros(int(T * SR))
    for _ in range(voices):
        base = R.uniform(lo, hi); g = R.uniform(.25, 1); t = R.uniform(0, 2)
        while t < T:
            for _ in range(R.integers(3, 11)): # a phrase. Tones step up and down as in Yoruba and Pidgin speech
                d = R.uniform(.11, .24); f = base * R.choice([.86, 1, 1.18]) * R.uniform(.97, 1.03); add(b, syl(f, f * R.uniform(.92, 1.06), d, R.integers(0, 5)), t, g, True)
                if R.random() < .4: add(b, bp(noise(.04), 2500, 7000) * np.hanning(int(.04 * SR)), t, g * .12, True)
                t += d * R.uniform(.85, 1.1)
            t += R.uniform(.5, 2.8)
    return b

def traffic():
    T = 20; b = loopify(lp(np.cumsum(noise(T + 1)) * .02 - 0, 420), T); b = hp(np.tile(b, 2), 60)[len(b):]; b /= b.std(); b *= .5
    for i in range(9):
        d = R.uniform(4, 7); n = int(d * SR); u = np.linspace(-1, 1, n); e = 1 / (1 + (u * R.uniform(4, 7)) ** 2) * np.hanning(n) ** .5; dop = 1 - .05 * np.tanh(u * 6)
        x = bp(noise(d), 250, 1700) * .9 + lp(saw(R.uniform(55, 95) * dop, 900), 500) * 1.1; add(b, x * e, i * T / 9 + R.uniform(0, 1), R.uniform(.5, 1.2), True)
    return b
def generator():
    T = 8; n = int(T * SR); b = np.zeros(n); r = 49; N = int(T * r)
    for i in range(N):
        k = int(.05 * SR); p = R.standard_normal(k) * np.exp(-np.arange(k) / (SR * .004)); p[:40] += 5; add(b, p, i / r + R.normal(0, .00035), (1 if i % 2 else .8) * R.uniform(.85, 1.1), True)
    b = np.tile(b, 2); b = res(b, [(98, 30, .8), (210, 60, 1), (430, 110, .8), (980, 200, .5), (2300, 400, .22)])[n:]; w = 1 + .07 * np.sin(TAU * np.arange(n) / n * 5) ; return lp(np.tile(b * w, 2), 3200)[n:]
def market(): T = 20; b = babble(T, 24); n = len(b); return room(np.tile(b, 2), .5, .45)[n:2 * n]
def rain():
    T = 12; b = loopify(bp(noise(T + 1), 900, 7500), T); b /= b.std(); b *= .35; z = np.zeros(len(b))
    for _ in range(2600):
        k = int(.03 * SR); f = R.uniform(1100, 4200); add(z, np.sin(TAU * f * np.arange(k) / SR) * np.exp(-np.arange(k) / (SR * R.uniform(.002, .007))), R.uniform(0, T), R.uniform(.2, 1) ** 2 * 1.6, True)
    zz = np.tile(z, 2); return b + res(zz, [(620, 90, .5), (1400, 160, .6), (2900, 300, .5)])[len(z):] * 1.5 + z * .4
def birds():
    T = 18; b = np.zeros(int(T * SR))
    for _ in range(17):
        s = R.uniform(0, T); f = R.uniform(2300, 4200); g = R.uniform(.3, 1); kind = R.integers(0, 3)
        for i in range(R.integers(3, 9)):
            d = [.07, .13, .045][kind]; n = int(d * SR); u = np.linspace(0, 1, n); fr = f * ([1 + .35 * np.sin(np.pi * u), 1.3 - .5 * u, 1 + .15 * np.sin(TAU * 3 * u)][kind]); add(b, np.sin(np.cumsum(fr) / SR * TAU) * np.hanning(n), s + i * d * [1.5, 1.35, 2][kind], g, True)
    n = len(b); return room(np.tile(b, 2), .7, .35, 6000)[n:2 * n]
def crickets():
    T = 10; n = int(T * SR); t = np.arange(n) / SR; b = np.zeros(n)
    for f, r, c, g in [(4300, 32, 1.6, 1), (4750, 27, 2.3, .6), (3900, 36, 1.1, .5), (5200, 40, .7, .3)]: b += g * np.sin(TAU * round(f * T) / T * t) * np.clip(np.sin(TAU * round(r * T) / T * t), 0, 1) ** 2 * np.clip(np.sin(TAU * round(c * T) / T * t + f) + .3, 0, 1)
    return b
def speaker(): # an original eight-bar groove from the shop next door, heard through a wall
    bpm = 106; q = 60 / bpm; T = 32 * q; b = np.zeros(int(round(T * SR)))
    def kick(): t = t_(.22); return np.sin(TAU * (52 * t + 26 * (1 - np.exp(-t * 32)) / 1)) * np.exp(-t * 17)
    def logd(f): t = t_(.42); return np.tanh(2.2 * np.sin(TAU * f * t + 1.6 * np.exp(-t * 22) * np.sin(TAU * f * 2 * t)) * np.exp(-t * 7))
    def shk(g): t = t_(.06); return hp(noise(.06), 4500) * np.exp(-t * 60) * g
    def rim(): t = t_(.09); return (np.sin(TAU * 1650 * t) + .6 * np.sin(TAU * 820 * t) + .3 * noise(.09)) * np.exp(-t * 62)
    def conga(f): t = t_(.25); return np.sin(TAU * f * t * (1 + .06 * np.exp(-t * 40))) * np.exp(-t * 16)
    def gtr(f, d=.24): t = t_(d); return sum(np.sin(TAU * f * k * t) / k ** 1.3 * np.exp(-t * (9 + 4 * k)) for k in range(1, 7))
    mid = lambda m: 440 * 2 ** ((m - 69) / 12); ch = [(45, [64, 69, 72]), (41, [65, 69, 72]), (48, [64, 67, 72]), (43, [62, 67, 71])]
    for bar in range(8):
        o = bar * 4 * q; root, c = ch[bar % 4]
        for s in (0, 1.5, 2, 3.5): add(b, kick(), o + s * q, .9, True)
        for s in (.75, 1.5, 2.75, 3.5): add(b, rim(), o + s * q, .32, True)
        for i in range(16): add(b, shk(.10 if i % 2 else .18), o + i * q / 4 + (.018 if i % 2 else 0), 1, True)
        for s, i in ((0, 0), (.75, 0), (1.5, 7), (2.5, 0), (3.25, 12 if bar % 2 else 7)): add(b, logd(mid(root + i)), o + s * q, .55, True)
        for s, f in ((.5, 330), (1.25, 250), (2.25, 330), (3, 250), (3.75, 330)): add(b, conga(f), o + s * q, .22, True)
        for s, i in ((.5, 0), (.75, 1), (1.25, 2), (1.75, 1), (2.5, 2), (2.75, 1), (3.25, 0), (3.5, 2)): add(b, gtr(mid(c[i] + (12 if bar in (3, 7) and s > 2 else 0))), o + s * q, .26, True)
    n = len(b); return room(np.tile(lp(np.tile(b, 1), 2400), 2), .35, .3, 1800)[n:2 * n]

def honk(d, f=(372, 468), bend=.985):
    n = int(d * SR); e = np.minimum(1, np.minimum(np.arange(n), np.arange(n)[::-1]) / (SR * .012)); x = sum(saw(np.linspace(a, a * bend, n) * (1 + .004 * np.sin(TAU * 23 * np.arange(n) / SR)), 7000) for a in f); return res(np.tanh(x * 1.4) * e, [(620, 160, .7), (1350, 260, 1), (2600, 420, .7)])
def pattern(p, f):
    b = np.zeros(int((p[-1][0] + p[-1][1] + .1) * SR))
    for s, d in p: add(b, honk(d, f), s)
    return room(b, .6, .32, 2600)
def danfo(): return pattern([(0, .1), (.16, .1), (.32, .1), (.5, .55)], (372, 468))
def horns(): a = pattern([(0, .28), (.4, .75)], (415, 523)); b = pattern([(0, .12), (.2, .12), (.55, .4)], (330, 392)); o = np.zeros(int(2.8 * SR)); add(o, a, 0); add(o, b, .85, .6); return o
def bus(): # the conductor slaps the side of the bus: go, go!
    b = np.zeros(int(1.5 * SR))
    for s, g in ((0, 1), (.21, .8), (.62, 1), (.8, .75)):
        n = int(.35 * SR); x = noise(.35) * np.exp(-np.arange(n) / (SR * .006)); x[:30] += 6; add(b, res(x, [(142, 14, 1.3), (263, 16, 1), (418, 20, .8), (733, 28, .6), (1290, 45, .4), (2150, 80, .25)]), s, g)
    return room(b, .4, .25)
def okada():
    d = 5.5; n = int(d * SR); u = np.linspace(-1, 1, n); f = curve([(0, 62), (.25, 88), (.27, 66), (.5, 92), (.75, 84), (1, 78)], n) * (1 - .07 * np.tanh(u * 7)); ph = np.cumsum(f) / SR % 1; x = np.exp(-ph * 9) - .11 + R.standard_normal(n) * np.exp(-ph * 7) * .5; x = res(x, [(170, 60, 1), (390, 110, .9), (880, 200, .7), (1900, 420, .45), (3600, 800, .2)]); e = 1 / (1 + (u * 5) ** 2) * np.hanning(n) ** .4; return x * e
def plane(): d = 13; n = int(d * SR); e = np.hanning(n) ** 1.6; x = lp(np.cumsum(noise(d)) * .02, 700); x = hp(x, 70); x /= x.std(); w = bp(noise(d), 500, 1500); return (x + w * .35 + .1 * np.sin(np.cumsum(np.linspace(1250, 930, n)) / SR * TAU)) * e
def bell(): # an ice-cream seller on a bicycle
    b = np.zeros(int(2.6 * SR))
    for i in range(9):
        t = t_(.7); x = sum(g * np.sin(TAU * f * t) * np.exp(-t * k) for f, g, k in ((1870, 1, 7), (3790, .6, 10), (5230, .5, 13), (6910, .25, 18), (1905, .5, 7))); add(b, x, i * .17 + (i % 2) * .02, (1, .7)[i % 2] * R.uniform(.8, 1))
    return room(b, .5, .25, 7000)
def bulb(): # squeezed rubber horn
    b = np.zeros(int(1.5 * SR))
    for s, d, f in ((0, .3, 455), (.34, .2, 330), (.75, .34, 455), (1.13, .2, 330)):
        n = int(d * SR); fr = curve([(0, f * .85), (.12, f), (.8, f * .98), (1, f * .7)], n); add(b, res(np.tanh(saw(fr, 6000) * 1.8) * np.hanning(n) ** .35, [(780, 90, 1), (1500, 140, .8), (2900, 260, .4)]), s)
    return room(b, .4, .22)
def cock():
    b = np.zeros(int(2.7 * SR))
    for s, d, p, g in ((0, .17, [(0, 480), (.5, 690), (1, 600)], .7), (.23, .16, [(0, 600), (.5, 780), (1, 700)], .8), (.45, .42, [(0, 690), (.3, 960), (1, 900)], 1), (.92, 1.25, [(0, 820), (.12, 1010), (.55, 900), (.85, 700), (1, 480)], 1)):
        n = int(d * SR); f = curve(p, n) * (1 + .012 * np.sin(TAU * 28 * np.arange(n) / SR)); x = saw(f, 7500) * (1 + .5 * np.sin(np.cumsum(f) / SR * np.pi)) + R.standard_normal(n) * .12; add(b, res(x, [(950, 220, 1), (1900, 260, .9), (3200, 420, .6)]) * np.minimum(1, np.minimum(np.arange(n), np.arange(n)[::-1]) / (SR * .035)), s, g)
    return room(b, .7, .3)
def goat():
    b = np.zeros(int(2.3 * SR))
    for s, d, f in ((0, .75, 330), (1.15, .95, 305)):
        n = int(d * SR); t = np.arange(n) / SR; tr = .5 + .5 * np.sin(TAU * 8.5 * t); fr = f * (1 + .06 * tr) * curve([(0, .9), (.2, 1.04), (1, .84)], n); add(b, res(saw(fr, 6000) + R.standard_normal(n) * .15, [(640, 110, 1), (1150, 150, .7), (2300, 220, .7), (3300, 320, .4)]) * (.3 + .7 * tr) * np.hanning(n) ** .4, s)
    return room(b, .4, .22)
def dog():
    b = np.zeros(int(2.6 * SR))
    for s, g in ((0, .9), (.36, 1), (1.15, .85), (1.5, 1), (1.85, .8)):
        d = .19; n = int(d * SR); f = curve([(0, 290), (.2, 470), (1, 210)], n) * R.uniform(.96, 1.04); x = np.tanh(saw(f, 6000) * 1.5) + R.standard_normal(n) * .5; add(b, res(x, [(520, 120, 1), (1050, 180, .9), (2300, 380, .4)]) * np.exp(-np.linspace(0, 3.2, n)) * np.minimum(1, np.arange(n) / 250), s, g)
    return room(b, .7, .35)
def drum(): # talking drum: the pitch slides as the cords are squeezed
    b = np.zeros(int(4.1 * SR)); L, M, H = 165, 215, 285; s = 0
    for a, z, d, gap in ((H, H, .2, .2), (H, M, .3, .32), (L, L, .3, .38), (M, H, .32, .34), (H, H, .16, .17), (H, H, .16, .17), (H, L, .5, .62), (L, L, .2, .22), (M, M, .2, .22), (L, H, .42, .44), (H, M, .6, .5)):
        n = int(d * SR); t = np.arange(n) / SR; f = a + (z - a) * (1 - np.exp(-t * 14)); p = np.cumsum(f) / SR * TAU; x = (np.sin(p) + .45 * np.sin(p * 1.59) * np.exp(-t * 20) + .25 * np.sin(p * 2.14) * np.exp(-t * 26)) * np.exp(-t * 7.5) + bp(noise(d), 900, 4000) * np.exp(-t * 160) * .5; add(b, x * np.minimum(1, np.arange(n)[::-1] / 300), s); s += gap
    return room(b, .35, .2)
def shout(d, n, up): # a crowd holding one open vowel
    N = int(d * SR); b = np.zeros(N)
    for _ in range(n):
        s = R.uniform(0, .35); k = int(R.uniform(.55, .95) * (d - s) * SR); f = R.uniform(150, 420); fr = curve([(0, f * .8), (.12, f * up), (.7, f * up * R.uniform(.92, 1.05)), (1, f * .75)], k) * (1 + .02 * np.sin(TAU * R.uniform(4, 7) * np.arange(k) / SR + R.uniform(0, 6))); add(b, res(np.tanh(saw(fr, 5500)) + R.standard_normal(k) * .15, VOW[R.choice([0, 0, 1, 1, 3])]) * curve([(0, 0), (.06, 1), (.55, .8), (1, 0)], k), s, R.uniform(.4, 1))
    return b
def claps(d, k):
    b = np.zeros(int(d * SR))
    for _ in range(k): n = int(.02 * SR); add(b, bp(noise(.02), 700, 3800) * np.exp(-np.arange(n) / (SR * .004)), R.beta(1.3, 1.8) * (d - .1), R.uniform(.2, 1))
    return b
def cheer(): return room(norm(shout(3.2, 34, 1.25)) + norm(claps(3.2, 150)) * .5, .6, .3)
def nepa(): return room(norm(shout(1.9, 26, 1.4)) + 0, .9, .45, 2200) # the whole street when the light comes back

LOOPS = dict(traffic=20, generator=8, market=20, rain=12, birds=18, crickets=10, speaker=32 * 60 / 106)
SHOTS = 'danfo horns bus okada plane bell bulb cock goat dog drum cheer nepa'.split()
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for name in sys.argv[2:] or [*LOOPS, *SHOTS]:
        R = np.random.default_rng(sum(map(ord, name))); x = np.asarray(globals()[name]()); x = x - x.mean()
        if name in LOOPS: k = int(.5 * SR); x = np.concatenate([x, x[:k]]); x = x / x.std() * .11; x = np.tanh(x * 1.2) / 1.2
        else: n = len(x); x[-800:] *= np.linspace(1, 0, 800); w = int(.05 * SR); loud = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, 'same').max()); x = np.tanh(x / loud * .28 * 1.2) / 1.2
        f = f'{out}/{name}.mp3'; subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '72k', f], input=(np.clip(x, -1, 1) * 32767).astype('<i2').tobytes(), check=True)
        print(name, round(len(x) / SR, 2), 'peak %.2f rms %.3f' % (np.abs(x).max(), x.std()), os.path.getsize(f) // 1024, 'KB', flush=True)
