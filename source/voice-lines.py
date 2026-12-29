"""The commentator and the players' calls -> voice/*.mp3, with a Nigerian lilt.
Made with the open Kokoro voice model. It knows no Nigerian accent, so every line is written out sound by sound and we set
the melody and the timing ourselves: open, even vowels, every syllable given its full weight, high and low tones instead of
English stress. It is a stand-in. A recording by a real speaker is better: save it over the file with the same name.
Needs: pip install kokoro-onnx onnx, ffmpeg. Usage: python3 source/voice-lines.py MODEL.onnx VOICES.bin OUTDIR [name ...]

How a line is written: sounds=TONElength, one per syllable. H high, M middle, L low, F falls, R rises; length 1 is a normal vowel."""
import re, subprocess, sys
import numpy as np, onnx, onnxruntime as ort
from kokoro_onnx import Kokoro

k = Kokoro(sys.argv[1], sys.argv[2]); V = k.get_voice_style
HOST = .5 * V('bm_fable') + .5 * V('im_nicola'); ONE = .5 * V('am_puck') + .5 * V('im_nicola'); TWO = .5 * V('af_heart') + .5 * V('if_sara')
TOP = {id(HOST): (150, 235), id(ONE): (150, 225), id(TWO): (205, 310)}   # lowest and highest note of each voice, Hz
LINES = {
    # Góòlù! Ó ti wọlé!  /  Goolu! Ọ banyela!  /  Ya ci ƙwallo!
    'goal-yo': (HOST, 'ɡo=H5 o=F2.4 lu=L2 ! o=H1.2 ti=M1 wɔ=M1 le=H2.6 !'),
    'goal-ig': (HOST, 'ɡo=H5 o=F2.4 lu=L2 ! ɔ=H1.2 ba=L1 ɲe=H1.2 la=M2.2 !'),
    'goal-ha': (HOST, 'ja=H1.8 tʃi=H1.4 kwal=H1.6 lo=F5 !'),
    'nogoal': (HOST, 'no=H1.4 ɡol=F1.8 ! ju=M1 di=H1 dɛnt=M1 kɔl=H1.3 sɛt=F1.5 !'),
    'cover': (HOST, 'faul=F2.6 ! ju=M1.2 kɔ=H1.5 va=L1.2 di=M1.1 bɔl=F1.8 !'),
    'flip': (HOST, 'faul=F2.6 ! ju=M1.2 nɔk=H1.5 im=M1.1 o=H1.5 va=L1.6 !'),
    'freekick': (HOST, 'fri=H1.6 kik=F1.4 !'),
    'penalty': (HOST, 'pɛ=H1.3 nal=M1.1 ti=F1.8 !'),
    'out': (HOST, 'bɔl=H1.4 aut=F1.8 !'),
    'corner': (HOST, 'kɔ=H1.7 na=L1.6 !'),
    'close': (HOST, 'a=F2.8 ! so=H1.6 klos=F2 !'),
    'half': (HOST, 'haf=H1.5 taim=F1.8 !'),
    'golden': (HOST, 'nɛks=M1.2 ɡol=H1.8 wins=F1.6 !'),
    'late': (HOST, 'taim=H1.5 ɔp=F1.3 ! nɛks=M1.2 ple=H1.3 ja=L1.5 !'),
    'orange-wins': (HOST, 'ɔ=H1.3 rɛnʤ=M1.2 win=F2 !'),
    'blue-wins': (HOST, 'blu=H1.6 win=F2 !'),
    'draw': (HOST, 'its=M1 a=M.9 drɔ=F2.4 !'),
    'you-win': (HOST, 'ju=H1.5 win=F1.9 ! wɛl=M1.2 pled=F1.9 !'),
    'computer-wins': (HOST, 'di=M.9 kɔm=L1 pju=H1.4 ta=L1 wins=F1.6 . ple=H1.3 a=M1 ɡɛn=R1.6 ?'),
    'full-time': (HOST, 'ful=H1.4 taim=F1.9 ! dats=M1.1 di=M.9 matʃ=F1.8 !'),
    'set-orange': (ONE, 'sɛt=F1.7 !'), 'set-blue': (TWO, 'sɛt=F1.7 !'),
    'ready-orange': (ONE, 'rɛ=H1.3 di=L1.6 !'), 'ready-blue': (TWO, 'rɛ=H1.3 di=L1.6 !'),
}

# the model with its own timing and melody opened up, so that ours can go in
DUR, F0 = '/encoder/Gather_output_0', '/encoder/Reshape_output_0'
def opened(put, out):
    m = onnx.load(sys.argv[1])
    for name, kind in put.items():
        for n in m.graph.node:
            for i, x in enumerate(n.input):
                if x == name: n.input[i] = name + '#'
        m.graph.input.append(onnx.helper.make_tensor_value_info(name + '#', kind, None))
    for name in out: m.graph.output.append(onnx.helper.make_empty_tensor_value_info(name))
    return ort.InferenceSession(m.SerializeToString())
INT, FL = onnx.TensorProto.INT64, onnx.TensorProto.FLOAT
timing, tune, voice = opened({}, [DUR]), opened({DUR: INT}, [F0]), opened({DUR: INT, F0: FL}, [])

VOWELS = 'aeiouɛɔ'
def make(style, line):
    low, high = TOP[id(style)]; toks, syl = [], []                    # syl: which syllable each sound belongs to
    parts = []
    for w in line.split():
        if '=' in w: s, t, n = re.match(r'(.+)=([HMLFR])([\d.]+)', w).groups(); parts.append((s, t, float(n)))
        else: parts.append((w, '', 0))
    for i, (s, t, n) in enumerate(parts):
        if t == 'H' and (i == 0 or not parts[i - 1][1]): toks.append('ˈ'); syl.append(-1)
        for c in s.replace('tʃ', 'ʧ'): toks.append(c); syl.append(i if t else -1)
    ids = np.array([[0, *(k.vocab[c] if hasattr(k, 'vocab') else k.tokenizer.vocab[c] for c in toks), 0]], np.int64)
    base = {'tokens': ids, 'style': style[len(toks)].reshape(1, 256).astype(np.float32), 'speed': np.array([1.], np.float32)}
    d = timing.run([DUR], base)[0].reshape(-1).copy(); seen = {}
    for i, c in enumerate(toks):
        j = i + 1; s = syl[i]
        if s >= 0 and c in VOWELS: n = parts[s][2]; twin = sum(x in VOWELS for x in parts[s][0]); d[j] = max(2, round(4.4 * n / twin))
        elif s >= 0: d[j] = min(max(d[j], 2), 4)
        elif c in '!.?': d[j] = 7 if i < len(toks) - 1 else 5
        else: d[j] = 1
    d[0] = min(d[0], 8); d[-1] = min(d[-1], 8)
    base[DUR + '#'] = d.astype(np.int64)
    f = tune.run([F0], base)[0]; shape = f.shape; f = f.reshape(-1).copy(); ends = np.cumsum(d) * 2
    note = {'H': (1, 1), 'M': (.5, .5), 'L': (.08, 0), 'F': (1, .1), 'R': (.35, .95)}
    xs, ys = [], []; total = ends[-1]
    for s, (_, t, n) in enumerate(parts):
        if not t: continue
        at = [i + 1 for i in range(len(toks)) if syl[i] == s]; v = [j for j in at if toks[j - 1] in VOWELS]
        a, b = ends[v[0] - 1], ends[v[-1]]; q = (b - a) * .2; drift = 1 - .12 * a / total
        for x, y in ((a + q, note[t][0]), (b - q, note[t][1])): xs.append(x); ys.append(np.log(low * (high / low) ** y * drift))
    mel = np.exp(np.interp(np.arange(len(f)), xs, ys)); mel = np.convolve(np.pad(mel, 3, 'edge'), np.ones(7) / 7, 'valid')
    f = np.where(f > 40, mel, f).astype(np.float32)
    a = voice.run(['audio'], {**base, F0 + '#': f.reshape(shape)})[0].reshape(-1)
    return a, d, mel

if __name__ == '__main__':
    for name, (style, line) in LINES.items():
        if sys.argv[4:] and name not in sys.argv[4:]: continue
        out = []                                                      # each phrase on its own, with a short breath between
        for phrase in re.findall(r'.+? [!.?](?= |$)', line):
            a = make(style, phrase)[0]; i = np.where(np.abs(a) > .012)[0]; a = a[max(0, i[0] - 900):i[-1] + 1800]
            out += [np.tanh(a / np.abs(a).max() * 2) * .8, np.zeros(1900)]
        a = np.concatenate(out[:-1])
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', '24000', '-ac', '1', '-i', '-', '-b:a', '64k', f'{sys.argv[3]}/{name}.mp3'], input=a.astype(np.float32).tobytes(), check=True)
        print(name, round(len(a) / 24000, 2), end=' | ')
