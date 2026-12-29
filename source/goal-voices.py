"""The commentator's goal calls in Yoruba, Igbo and Hausa -> voice/goal-*.mp3
Made with the open Kokoro voice model, spelled out sound by sound because it doesn't know these languages.
Tones are only roughly right. A recording by a speaker is better: save it over the file with the same name.
Needs: pip install kokoro-onnx, ffmpeg. Usage: python3 source/goal-voices.py MODEL.onnx VOICES.bin OUTDIR"""
import subprocess, sys
import numpy as np
from kokoro_onnx import Kokoro
k = Kokoro(sys.argv[1], sys.argv[2])
# the commentator of the other lines, mixed with an Italian voice for open, even vowels
voice = .5 * k.get_voice_style('bm_fable') + .5 * k.get_voice_style('im_nicola')
LINES = {
    'goal-yo': ('ɡˈoːːːluː! ˈo ti wɔlˈe!', .8),    # Góòlù! Ó ti wọlé!   Goal! It has gone in!
    'goal-ig': ('ɡˈoːːːluː! ɔ baɲˈela!', .8),      # Goolu! Ọ banyela!    Goal! It has gone in!
    'goal-ha': ('ja tʃˈi kwˈalloːː!', .8),        # Ya ci ƙwallo!        They have scored!
}
for name, (say, speed) in LINES.items():
    a, sr = k.create(say, voice=voice, speed=speed, is_phonemes=True)
    a = np.asarray(a, dtype=np.float32).ravel(); i = np.where(np.abs(a) > .02)[0]
    a = a[max(0, i[0] - 600):i[-1] + 2400]; a = np.tanh(a / np.abs(a).max() * 2) * .8
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-b:a', '64k', f'{sys.argv[3]}/{name}.mp3'], input=a.tobytes(), check=True)
    print(name, round(len(a) / sr, 2), 's')
