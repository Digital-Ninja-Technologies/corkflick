"""Counters Soccer: the game's two music tracks, written and played here in code.
Tunes, chords and drum patterns are our own; nothing is sampled from any song.
Instruments: FluidR3 GM by Frank Wen (MIT licence) played by fluidsynth, plus drums made from sines and noise.
Run: SF2=/path/to/FluidR3_GM.sf2 python source/music.py OUTDIR      needs numpy, scipy, mido, ffmpeg, fluidsynth"""
import os, subprocess, sys, tempfile
import numpy as np, mido
from scipy.signal import butter, sosfilt, fftconvolve
SR = 44100; TAU = 2*np.pi; SF2 = os.environ.get('SF2', 'FluidR3_GM.sf2'); OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
R = np.random.default_rng(7); T = lambda d: np.arange(int(d*SR))/SR; nz = lambda d: R.standard_normal(int(d*SR)); hz = lambda m: 440*2**((m-69)/12)
def filt(x, lo=None, hi=None, n=2):
    s = butter(n, [lo, hi], 'band', fs=SR, output='sos') if lo and hi else butter(n, lo or hi, 'high' if lo else 'low', fs=SR, output='sos')
    return sosfilt(s, x, axis=0)

# ---- drums made here ----
def kick(): a = T(.32); return np.sin(TAU*(50*a + 110*(1-np.exp(-a*34))/34))*np.exp(-a*10) + filt(nz(.32), hi=2500)*np.exp(-a*350)*.2
def clap(): a = T(.24); return filt(nz(.24), 1000, 5000)*sum(np.where(a >= o, np.exp(-(a-o)*(170 if o < .02 else 26)), 0) for o in (0, .009, .02))
def rim(): a = T(.09); return (np.sin(TAU*1720*a)+.6*np.sin(TAU*820*a))*np.exp(-a*65) + filt(nz(.09), lo=2500)*np.exp(-a*130)*.35
def shaker(l): a = T(l*3); return filt(nz(l*3), lo=6000)*np.minimum(1, a/.01)*np.exp(-a/l*1.7)
def talk(f0, f1, d=.3): # talking drum, the note bends as the strings are squeezed
    a = T(d); p = TAU*np.cumsum(f0+(f1-f0)*np.minimum(1, a/(d*.55)))/SR
    return (np.sin(p)+.45*np.sin(p*1.59)*np.exp(-a*20)+.2*np.sin(p*2.14)*np.exp(-a*30))*np.exp(-a*8.5) + filt(nz(d), 800, 3500)*np.exp(-a*160)*.5
def log(m, d=.45): # log drum, the deep wooden bass; the overtones let phone speakers carry it
    a = T(d); p = TAU*np.cumsum(hz(m)*(1+.55*np.exp(-a*50)))/SR; s = np.tanh(2.4*np.sin(p)*np.exp(-a*5.5)); return s + .3*np.sin(2*p)*np.exp(-a*11) + .16*np.sin(4*p)*np.exp(-a*22)
def riser(d): a = T(d); return filt(nz(d), 1500, 9000)*(a/d)**2.5

class Song:
    def __init__(s, bpm, bars, tail=3.0, swing=.10):
        s.bpm, s.six, s.swing, s.bars = bpm, 15/bpm, swing, bars; s.n = int((bars*16*s.six+tail)*SR); s.stems = {}; s.parts = {}
    def at(s, bar, q): return (bar*16+q + (s.swing if int(q) % 2 else 0))*s.six
    def hit(s, stem, x, bar, q, g=1., pan=0.):
        b = s.stems.setdefault(stem, np.zeros((s.n, 2))); i = int((s.at(bar, q)+R.uniform(0, .004))*SR); n = min(len(x), s.n-i)
        if n > 0: b[i:i+n, 0] += x[:n]*g*np.sqrt(1-pan); b[i:i+n, 1] += x[:n]*g*np.sqrt(1+pan)
    def note(s, part, prog, bar, q, m, length, vel=96):
        p = s.parts.setdefault(part, (prog, [])); t = s.at(bar, q)+R.uniform(0, .006)
        for k in (m if isinstance(m, (list, tuple)) else [m]): p[1].append((t, k, length*s.six, int(np.clip(vel+R.integers(-6, 7), 1, 127))))
    def play(s): # each part is played on its own so that it can be mixed on its own
        for name, (prog, ev) in s.parts.items():
            f = mido.MidiFile(ticks_per_beat=960); tr = mido.MidiTrack(); f.tracks.append(tr); tr.append(mido.MetaMessage('set_tempo', tempo=500000))
            ch = 9 if prog == 'drum' else 0
            if ch == 0: tr.append(mido.Message('program_change', program=prog))
            m = sorted([(t, 1, k, v) for t, k, d, v in ev]+[(t+d, 0, k, 0) for t, k, d, v in ev]); last = 0
            for t, on, k, v in m: tick = round(t*1920); tr.append(mido.Message('note_on' if on else 'note_off', channel=ch, note=k, velocity=v, time=tick-last)); last = tick
            with tempfile.TemporaryDirectory() as d:
                f.save(d+'/a.mid'); subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '.7', '-r', str(SR), '-F', d+'/a.wav', SF2, d+'/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', d+'/a.wav', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).astype(float)
            b = np.zeros((s.n, 2)); n = min(len(x), s.n); b[:n] = x[:n]; s.stems[name] = b
    def mix(s, name, levels, kicks, air=.35):
        """levels: stem -> (loudness in dB, room 0..1, low cut in Hz, pan, how much the kick pushes it down)"""
        a = T(1.3); ir = np.stack([filt(R.standard_normal(len(a)), 350, 6500)*np.exp(-a*5.2) for _ in (0, 1)], 1); ir /= np.sqrt((ir**2).sum(0))
        duck = np.zeros(s.n); a = T(.2)
        for bar, q in kicks: i = int(s.at(bar, q)*SR); n = min(len(a), s.n-i); duck[i:i+n] = np.maximum(duck[i:i+n], np.exp(-a[:n]*16))
        dry = np.zeros((s.n, 2)); send = np.zeros((s.n, 2))
        for k, x in s.stems.items():
            db, room, lo, pan, pump = levels[k]; x = filt(x, lo=lo) if lo else x; loud = np.abs(x).max(1) > np.abs(x).max()*.02
            x = x*(10**(db/20)/np.sqrt((x[loud]**2).mean()+1e-12))*np.array([np.sqrt(1-pan), np.sqrt(1+pan)])*(1-pump*duck)[:, None]; dry += x; send += x*room
        wet = np.stack([fftconvolve(send[:, c], ir[:, c])[:s.n] for c in (0, 1)], 1); y = dry+wet*.55
        side = filt((y[:, 0]-y[:, 1])/2, lo=160); mid = (y[:, 0]+y[:, 1])/2; y = np.stack([mid+side*1.4, mid-side*1.4], 1) # keep the bass in the middle
        y = y+filt(y, lo=3500, n=1)*air # a little brightness, for small speakers
        y = np.tanh(y/np.percentile(np.abs(y), 99.8)*1.15); k = int(1.2*SR); y[-k:] *= np.linspace(1, 0, k)[:, None]**1.5
        p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'loudnorm=I=-15:TP=-1.5:LRA=8', '-ar', '44100', '-b:a', '128k', '-map_metadata', '-1', f'{OUT}/{name}.mp3'], input=y.astype(np.float32).tobytes(), check=True)

# ---------------------------------------------------------------- 1. Street Final: 112 bpm street pop, crowd chant, log drum, horns
def street_final():
    s = Song(112, 40); K = []
    CH = [(45, [57, 60, 64]), (41, [57, 60, 65]), (48, [55, 60, 64]), (43, [55, 59, 62])]           # A minor, F, C, G
    HOOK = [[(0, 76, 2), (3, 76, 2), (6, 74, 1), (8, 72, 2), (10, 74, 2), (12, 76, 4)], [(0, 72, 2), (3, 72, 2), (6, 69, 2), (8, 72, 2), (11, 74, 2), (14, 72, 2)],
            [(0, 79, 2), (3, 79, 2), (6, 76, 1), (8, 74, 2), (10, 76, 2), (12, 79, 4)], [(0, 74, 2), (3, 76, 2), (6, 74, 1), (8, 71, 3), (12, 74, 2), (14, 76, 2)]]
    VERSE = [[(2, 69, 1), (4, 72, 1), (5, 74, 1), (7, 72, 2), (11, 69, 1), (13, 67, 2)], [(2, 65, 1), (4, 69, 1), (5, 72, 1), (7, 69, 3)],
             [(2, 67, 1), (4, 72, 1), (5, 74, 1), (7, 76, 2), (11, 74, 1), (13, 72, 2)], [(2, 71, 1), (4, 74, 1), (5, 71, 1), (7, 67, 3), (12, 67, 1), (14, 69, 1)]]
    CHANT = {0: [(0, 69, 3), (4, 69, 3), (8, 72, 6)], 1: [(0, 69, 3), (4, 67, 3), (8, 65, 6)], 2: [(0, 67, 3), (4, 67, 3), (8, 72, 6)], 3: [(0, 74, 3), (4, 72, 3), (8, 71, 6)]}
    LOG = [(0, 0), (3, 0), (6, 12), (8, 7), (11, 0), (14, 10)], [(0, 0), (3, 12), (6, 0), (7, 0), (10, 7), (12, 12), (14, 7)]
    # intro 4, hook 8, verse 8, hook 8, break 4, last hook 8
    part = lambda b: 'intro' if b < 4 else 'hook' if b < 12 else 'verse' if b < 20 else 'hook2' if b < 28 else 'break' if b < 32 else 'last'
    for b in range(40):
        P = part(b); root, tri = CH[b % 4]; big = P in ('hook', 'hook2', 'last'); fill = b in (3, 11, 19, 27, 31, 39)
        if P != 'break' and (P != 'intro' or b >= 2):
            for q in ((0, 4, 8, 12) if big else (0, 7, 10)):
                if not (fill and q > 8): s.hit('kick', kick(), b, q); K.append((b, q))
        if P != 'intro':
            for q in (3, 6, 10, 14) if P == 'verse' else (3, 6, 12) if P == 'break' else (3, 6, 10, 12, 14): s.hit('rim', rim(), b, q, .8 if q in (3, 6, 12) else .45, .2)
        if big:
            for q in (4, 12): s.hit('clap', clap(), b, q)
        for q in range(16): s.hit('shaker', shaker(.06 if q % 4 == 2 else .035), b, q, (1 if q % 4 == 2 else .55 if q % 2 == 0 else .38)*(.6 if P in ('intro', 'break') else 1), .3)
        for q, k, v in ((0, 64, 95), (3, 63, 80), (4, 62, 90), (7, 63, 75), (8, 64, 95), (10, 63, 85), (11, 63, 70), (14, 62, 95)): s.note('conga', 'drum', b, q, k, 1, v)
        if big or P == 'verse':
            for q in (0, 3, 6, 10, 12): s.note('bell', 'drum', b, q, 67 if q in (0, 6) else 68, 1, 80)
        # the talking drum speaks at the end of lines and leads the opening and the break
        T4 = [(0, 150, 95), (3, 120, 170), (6, 170, 110), (8, 110, 180), (11, 180, 180), (12, 180, 120), (14, 120, 200)]
        if P in ('intro', 'break') or b % 4 == 3:
            for q, x, y in T4:
                if P in ('intro', 'break') or q >= 6: s.hit('talk', talk(x, y), b, q, .9 if q % 4 == 0 else .7, -.3)
        elif P == 'verse':
            for q, x, y in ((10, 140, 200), (13, 200, 140)): s.hit('talk', talk(x, y, .24), b, q, .6, -.3)
        if P != 'intro':
            for q, i in LOG[b % 2] if P != 'break' else LOG[0][:2]:
                if not (fill and q > 11): s.hit('log', log(root-12+i), b, q, 1 if q in (0, 6) else .8)
        if P != 'intro' and P != 'break': # guitar chop
            for q in (2, 5, 10, 13): s.note('guitar', 28, b, q, [n+12 for n in tri], 1, 88 if q in (2, 10) else 70)
        mel = HOOK[b % 4] if big else VERSE[b % 4] if P == 'verse' else HOOK[b % 4][:3] if P == 'intro' and b >= 2 else []
        for q, n, l in mel:
            s.note('mallet', 114 if big else 108, b, q, n, l, 104)
            if big: s.note('lead', 80, b, q, n, l*.8, 90)
            if P in ('hook2', 'last'): s.note('low', 12, b, q, n-12, l, 90)
        if P in ('hook2', 'last'):
            for q, l in ((0, 1), (3, 1), (6, 1.5)) if b % 2 == 0 else ((8, 1), (11, 1), (14, 2)): s.note('horns', 61, b, q, [n+12 for n in tri], l, 108)
        if P in ('break', 'last') or (P == 'hook' and b >= 8):
            for q, n, l in CHANT[b % 4]: s.note('chant', 52, b, q, [n-12, n], l, 112); s.note('chant2', 53, b, q, n, l, 105)
        if fill and b != 39: s.hit('rise', riser(1.0), b, 16-1.0/s.six, 1)
        if fill and b not in (3, 39):
            for i, q in enumerate((8, 9, 10, 11, 12, 13, 14, 15)): s.hit('clap', clap(), b, q, .35+.06*i)
        if P != 'intro' and b % 8 == 4: s.note('crash', 'drum', b, 0, 49, 8, 100)
    s.hit('kick', kick(), 40, 0); s.hit('log', log(33, 1.1), 40, 0); s.hit('clap', clap(), 40, 0); s.note('horns', 61, 40, 0, [69, 72, 76, 81], 5, 115); s.note('chant', 52, 40, 0, [57, 69, 72], 5, 115); s.hit('talk', talk(210, 90, .6), 40, 2); s.note('crash', 'drum', 40, 0, 49, 10, 110); K.append((40, 0))
    s.play()
    s.mix('street-final', dict(kick=(-15.5, .02, 0, 0, 0), clap=(-16, .3, 0, 0, 0), rim=(-17, .25, 0, 0, 0), shaker=(-26, .1, 0, 0, 0), conga=(-20, .2, 120, -.35, 0), bell=(-27, .3, 0, .45, 0), talk=(-16, .25, 70, 0, .2), log=(-16.5, .04, 0, 0, .55),
        guitar=(-20.5, .25, 250, .4, .2), mallet=(-14, .3, 200, -.12, .15), lead=(-21.5, .35, 300, .12, .25), low=(-22, .3, 200, .25, .2), horns=(-16.5, .35, 200, 0, .25), chant=(-17, .5, 180, -.15, .25), chant2=(-22, .5, 200, .2, .25), rise=(-28, .3, 0, 0, 0), crash=(-26, .3, 300, 0, .2)), K, air=.8)

# ---------------------------------------------------------------- 2. Sunday Evening: 120 bpm highlife, two guitars talking to each other, horns
def sunday_evening():
    s = Song(120, 40, swing=.14); K = []
    CH = [(36, [60, 64, 67]), (41, [60, 65, 69]), (43, [59, 62, 67]), (36, [60, 64, 67])]           # C, F, G, C
    G1 = [[(0, 79), (2, 76), (3, 72), (5, 76), (6, 79), (8, 81), (10, 79), (11, 76), (13, 72), (14, 76)], [(0, 81), (2, 77), (3, 72), (5, 77), (6, 81), (8, 84), (10, 81), (11, 77), (13, 72), (14, 77)],
          [(0, 79), (2, 74), (3, 71), (5, 74), (6, 79), (8, 83), (10, 79), (11, 77), (13, 74), (14, 71)], [(0, 72), (2, 76), (3, 79), (5, 76), (6, 84), (8, 79), (10, 76), (11, 79), (13, 76), (14, 72)]]
    HORN = [[(0, 67, 2), (3, 72, 2), (6, 76, 4), (11, 74, 1), (12, 72, 3)], [(0, 69, 2), (3, 72, 2), (6, 77, 4), (11, 76, 1), (12, 74, 3)], [(0, 74, 2), (3, 79, 2), (6, 77, 2), (8, 74, 3), (12, 71, 3)], [(0, 72, 6), (8, 76, 1), (9, 74, 1), (10, 72, 5)]]
    SAX = [[(4, 76, 1), (5, 79, 1), (6, 81, 3), (10, 79, 1), (12, 76, 3)], [(2, 77, 1), (4, 81, 2), (7, 79, 1), (8, 77, 4), (14, 76, 1)], [(0, 74, 3), (4, 77, 1), (6, 79, 2), (9, 77, 1), (10, 74, 4)], [(0, 76, 2), (3, 74, 1), (4, 72, 6), (12, 67, 1), (14, 69, 1)]]
    part = lambda b: 'intro' if b < 4 else 'horn' if b < 12 else 'sax' if b < 20 else 'horn' if b < 28 else 'drums' if b < 32 else 'last'
    for b in range(40):
        P = part(b); root, tri = CH[b % 4]; full = P not in ('intro', 'drums')
        if full or b in (2, 3):
            for q in (0, 4, 8, 12): s.hit('kick', kick(), b, q, 1 if q % 8 == 0 else .75); K.append((b, q))
        for q in range(16): s.hit('shaker', shaker(.05 if q % 4 == 2 else .03), b, q, 1 if q % 4 == 2 else .5, .3)
        for q in (0, 3, 6, 8, 11, 14): s.note('bell', 'drum', b, q, 56 if P == 'drums' else 67 if q in (0, 6, 11) else 68, 1, 85)      # the bell pattern that holds it all together
        for q, k, v in ((0, 64, 95), (2, 62, 70), (4, 62, 95), (6, 63, 85), (7, 63, 75), (8, 64, 90), (10, 62, 70), (12, 63, 95), (14, 63, 85), (15, 63, 75)): s.note('conga', 'drum', b, q, k, 1, v)
        if full:
            for q in (4, 12): s.hit('rim', rim(), b, q, 1, .15); s.hit('clap', clap(), b, q, .6 if P == 'sax' else 1)
        if P == 'drums' or b % 4 == 3:
            for q, x, y in ((0, 130, 190), (2, 190, 190), (3, 190, 130), (6, 120, 200), (8, 200, 150), (10, 150, 200), (12, 200, 110), (14, 110, 180), (15, 180, 180)):
                if P == 'drums' or q >= 10: s.hit('talk', talk(x, y, .26), b, q, .95 if q % 4 == 0 else .7, -.25)
        if P != 'drums':
            for q, i in ((0, 0), (3, 7), (4, 12), (6, 7), (8, 0), (10, 4 if b % 4 != 2 else 5), (12, 7), (14, 9)):
                if P != 'intro' or b >= 2: s.note('bass', 33, b, q, root+i if root+i >= 36 else root+i+12, 1.6, 104 if q % 8 == 0 else 90)
            for q, n in G1[b % 4]: s.note('g1', 27, b, q, n, 1.4, 96 if q % 4 == 0 else 80)
            if b >= 4 or b % 2:
                for q in (2, 6, 10, 14): s.note('g2', 24, b, q, tri, 1.3, 86)
                for q in (3, 7, 11): s.note('g2', 24, b, q, tri[1:], .8, 62)
        if P in ('horn', 'last'):
            for q, n, l in HORN[b % 4]: s.note('horns', 61, b, q, [n, n+4 if n in (72, 67, 77, 65, 79) else n+3], l, 100); s.note('bone', 57, b, q, n-12, l, 88)
        if P in ('sax', 'last'):
            for q, n, l in SAX[b % 4]: s.note('sax', 66, b, q, n-(12 if P == 'last' else 0), l, 104)
        if P == 'last' or b in range(24, 28):
            for q, n in ((0, tri[2]), (6, tri[1]), (8, tri[2])): s.note('chant', 52, b, q, [n-12, n], 5 if q else 4, 105)
        if b in (4, 12, 20, 32): s.note('crash', 'drum', b, 0, 49, 8, 95)
        if b in (3, 11, 19, 27, 31): s.hit('rise', riser(.9), b, 16-.9/s.six, 1)
    s.hit('kick', kick(), 40, 0); K.append((40, 0)); s.note('bass', 33, 40, 0, 36, 8, 110); s.note('g1', 27, 40, 0, [72, 76, 79, 84], 10, 96); s.note('horns', 61, 40, 0, [67, 72, 76], 5, 108); s.hit('talk', talk(200, 90, .6), 40, 2); s.note('crash', 'drum', 40, 0, 49, 10, 100)
    s.play()
    s.mix('sunday-evening', dict(kick=(-15, .02, 0, 0, 0), clap=(-22, .3, 0, 0, 0), rim=(-21, .25, 0, 0, 0), shaker=(-29, .1, 0, 0, 0), conga=(-20, .2, 120, -.35, 0), bell=(-28, .25, 0, .45, 0), talk=(-16, .25, 70, 0, .1), bass=(-13, .03, 0, 0, .3),
        g1=(-17.5, .25, 200, .35, .1), g2=(-23, .2, 200, -.4, .1), horns=(-18, .35, 200, .1, .15), bone=(-22, .3, 120, -.15, .15), sax=(-17.5, .35, 180, -.05, .1), chant=(-23, .5, 180, 0, .15), rise=(-31, .3, 0, 0, 0), crash=(-28, .3, 300, 0, 0)), K)

for f in (street_final, sunday_evening):
    if len(sys.argv) < 3 or f.__name__ in sys.argv[2:]: f()
