#!/usr/bin/env python3
"""
Voices the narrator. Finds every narrator line in the scenes (a line with
text and no speaker), reads it with the Kokoro text-to-speech model, gives
it a little warmth and room, and writes public/vo/<id>.mp3, where <id> is a
hash of the line's text (the game hashes the same way to find the file).
Lines that already have a file are skipped, so re-running only voices new
or changed lines. Files for lines that no longer exist are removed.

Kokoro-82M is Apache-2.0 licensed (github.com/hexgrad/kokoro); run through
kokoro-onnx (github.com/thewh1teagle/kokoro-onnx, MIT).

Needs: python3 with kokoro-onnx, soundfile and numpy, and ffmpeg.
  pip install kokoro-onnx soundfile
  Model files: kokoro-v1.0.onnx and voices-v1.0.bin from the kokoro-onnx
  "model-files-v1.0" release, in the folder given as the first argument.
Run:  python3 tools/build_vo.py <model_dir> [--force]
"""
import glob, os, re, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'vo')
VOICE, LANG, SPEED = 'bm_george', 'en-gb', 0.88
# Warm the low end, lift clarity a touch, and add a small room.
FILTER = ('highpass=f=70,equalizer=f=180:t=q:w=1:g=2.5,equalizer=f=3200:t=q:w=1.2:g=1.5,'
          'aecho=0.8:0.6:45|90:0.16|0.09,loudnorm=I=-18:TP=-2')

# A narrator line: an object that starts with `text:` (speakers start with `who:`).
LINE = re.compile(r"\{\s*text:\s*'((?:[^'\\]|\\.)*)'")


def line_id(text: str) -> str:
    """FNV-1a over UTF-16 code units; must match voiceId() in src/audio/sound.ts."""
    h = 0x811C9DC5
    units = text.encode('utf-16-le')
    for i in range(0, len(units), 2):
        h ^= units[i] | (units[i + 1] << 8)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f'{h:08x}'


def narrator_lines() -> list[str]:
    seen, out = set(), []
    for path in sorted(glob.glob(os.path.join(ROOT, 'src', 'scenes', '*.ts'))):
        for m in LINE.finditer(open(path, encoding='utf-8').read()):
            t = m.group(1).replace("\\'", "'")
            if t not in seen:
                seen.add(t)
                out.append(t)
    return out


def main() -> None:
    model_dir = sys.argv[1]
    force = '--force' in sys.argv
    import numpy as np, soundfile as sf
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(model_dir, 'kokoro-v1.0.onnx'), os.path.join(model_dir, 'voices-v1.0.bin'))
    os.makedirs(OUT, exist_ok=True)
    lines = narrator_lines()
    keep = set()
    made = 0
    for text in lines:
        name = line_id(text)
        keep.add(name + '.mp3')
        dst = os.path.join(OUT, name + '.mp3')
        if os.path.exists(dst) and not force:
            continue
        audio, sr = k.create(text, voice=VOICE, speed=SPEED, lang=LANG)
        # A short breath of silence at the end so the room echo can ring out.
        audio = np.concatenate([audio, np.zeros(int(sr * 0.35), np.float32)])
        with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
            sf.write(tmp.name, audio, sr)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp.name, '-af', FILTER, '-ac', '1', '-ar', '44100',
                            '-b:a', '80k', dst], check=True)
        made += 1
    for old in os.listdir(OUT):
        if old.endswith('.mp3') and old not in keep:
            os.remove(os.path.join(OUT, old))
    print(f'{len(lines)} narrator lines, {made} voiced now, in {OUT}')


if __name__ == '__main__':
    main()
