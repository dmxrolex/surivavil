#!/usr/bin/env python3
"""
Voices the narrator. Finds every narrator line in the scenes (a line with
text and no speaker), reads it with the Kokoro text-to-speech model, gives
it a little warmth and room, and writes public/vo/<id>.mp3, where <id> is a
hash of the line's text (the game hashes the same way to find the file).
Each line can carry a mood (calm, light, wonder, ominous, grave, tender)
that sets pace, pauses, pitch and room; see MOODS. public/vo/index.json
records how each file was made, so re-running only voices new lines or
lines whose mood changed. Files for lines that no longer exist are removed.

Kokoro-82M is Apache-2.0 licensed (github.com/hexgrad/kokoro); run through
kokoro-onnx (github.com/thewh1teagle/kokoro-onnx, MIT).

Needs: python3 with kokoro-onnx, soundfile and numpy, and ffmpeg.
  pip install kokoro-onnx soundfile
  Model files: kokoro-v1.0.onnx and voices-v1.0.bin from the kokoro-onnx
  "model-files-v1.0" release, in the folder given as the first argument.
Run:  python3 tools/build_vo.py <model_dir> [--force]
"""
import glob, json, os, re, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'vo')
LANG = 'en-gb'

# How each mood is read. The voice is George (bm_george), softened with a
# little of Fable (bm_fable) for tender and wondering lines.
#   fable: share of the softer voice; speed: reading pace; pitch: <1 is lower;
#   pause: seconds between sentences; room: echo strength; air: high cut (Hz).
MOODS = {
    'calm':    dict(fable=0.0,  speed=0.90, pitch=1.00, pause=0.45, room=0.16, air=9000),
    'light':   dict(fable=0.1,  speed=0.97, pitch=1.01, pause=0.35, room=0.12, air=10000),
    'wonder':  dict(fable=0.25, speed=0.83, pitch=1.00, pause=0.70, room=0.28, air=10000),
    'ominous': dict(fable=0.0,  speed=0.84, pitch=0.96, pause=0.65, room=0.22, air=7500),
    'grave':   dict(fable=0.0,  speed=0.80, pitch=0.97, pause=0.80, room=0.18, air=7000),
    'tender':  dict(fable=0.4,  speed=0.84, pitch=1.00, pause=0.60, room=0.14, air=6500),
}
VERSION = 2  # bump when the presets change, to re-voice everything


def chain(m: dict, sr: int) -> str:
    """Pitch (keeping the pace), warmth, a soft top, the room, and even loudness."""
    p = m['pitch']
    return (f'asetrate={sr}*{p},aresample={sr},atempo={1 / p:.4f},'
            f'highpass=f=70,equalizer=f=180:t=q:w=1:g=2.5,equalizer=f=3200:t=q:w=1.2:g=1.2,'
            f"lowpass=f={m['air']},aecho=0.8:0.6:45|95:{m['room']}|{m['room'] * 0.55:.3f},"
            'loudnorm=I=-18:TP=-2')

# A narrator line: an object that starts with `text:` (speakers start with `who:`), with an optional mood.
LINE = re.compile(r"\{\s*text:\s*'((?:[^'\\]|\\.)*)'(?:,\s*mood:\s*'(\w+)')?")


def line_id(text: str) -> str:
    """FNV-1a over UTF-16 code units; must match voiceId() in src/audio/sound.ts."""
    h = 0x811C9DC5
    units = text.encode('utf-16-le')
    for i in range(0, len(units), 2):
        h ^= units[i] | (units[i + 1] << 8)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f'{h:08x}'


def narrator_lines() -> list[tuple[str, str]]:
    seen, out = set(), []
    for path in sorted(glob.glob(os.path.join(ROOT, 'src', 'scenes', '*.ts'))):
        for m in LINE.finditer(open(path, encoding='utf-8').read()):
            t = m.group(1).replace("\\'", "'")
            if t not in seen:
                seen.add(t)
                out.append((t, m.group(2) or 'calm'))
    return out


def main() -> None:
    model_dir = sys.argv[1]
    force = '--force' in sys.argv
    import numpy as np, soundfile as sf
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(model_dir, 'kokoro-v1.0.onnx'), os.path.join(model_dir, 'voices-v1.0.bin'))
    os.makedirs(OUT, exist_ok=True)
    george, fable = k.get_voice_style('bm_george'), k.get_voice_style('bm_fable')
    index_path = os.path.join(OUT, 'index.json')
    old_index = json.load(open(index_path)) if os.path.exists(index_path) else {}
    lines = narrator_lines()
    index, keep, made = {}, {'index.json'}, 0
    for text, mood in lines:
        if mood not in MOODS:
            sys.exit(f'Unknown mood {mood!r} for: {text}')
        name = line_id(text)
        tag = f'{mood}@{VERSION}'
        index[name] = tag
        keep.add(name + '.mp3')
        dst = os.path.join(OUT, name + '.mp3')
        if os.path.exists(dst) and old_index.get(name) == tag and not force:
            continue
        m = MOODS[mood]
        style = george * (1 - m['fable']) + fable * m['fable']
        audio, sr = k.create(text, voice=style, speed=m['speed'], lang=LANG,
                             sentence_pause=m['pause'], clause_pause=m['pause'] * 0.35)
        # A breath of silence at the end so the room can ring out.
        audio = np.concatenate([audio, np.zeros(int(sr * 0.4), np.float32)])
        with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
            sf.write(tmp.name, audio, sr)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp.name, '-af', chain(m, sr), '-ac', '1', '-ar', '44100',
                            '-b:a', '80k', dst], check=True)
        made += 1
    json.dump(index, open(index_path, 'w'), indent=0, sort_keys=True)
    for old in os.listdir(OUT):
        if old.endswith('.mp3') and old not in keep:
            os.remove(os.path.join(OUT, old))
    print(f'{len(lines)} narrator lines, {made} voiced now, in {OUT}')


if __name__ == '__main__':
    main()
