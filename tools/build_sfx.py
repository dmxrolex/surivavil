#!/usr/bin/env python3
"""
Builds the game's sound effects into public/sfx/ from public-domain (CC0) recordings.

Every source is listed below with its page, so the sounds can be rebuilt or
swapped. The script downloads each source once into a cache folder, cuts the
part we use, trims and fades it, evens out the loudness, and writes a small
mono MP3 (MP3 plays everywhere, including Safari and phone web views).

Needs: python3 with numpy, ffmpeg, curl.  Run:  python3 tools/build_sfx.py [cache_dir]
"""
import os, subprocess, sys, zipfile
import numpy as np

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'sfx')
CACHE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '.sfx-cache')

# All CC0. Freesound previews are the site's own encodes of the same CC0 files.
FS = 'https://cdn.freesound.org/previews/'
SOURCES = {
    'step_dirt':  FS + '545/545511_6885527-hq.mp3',    # freesound.org/s/545511  "Steps - Dirt" by kr-sound
    'step_wood':  FS + '798/798870_3821443-hq.mp3',    # freesound.org/s/798870  "Work boots on wood floor" by Stefan021
    'ladder':     FS + '767/767343_189858-hq.mp3',     # freesound.org/s/767343  "Climbing Metal Ladder" by DeqstersLab
    'rumble':     FS + '483/483287_2524442-hq.mp3',    # freesound.org/s/483287  "Long Rumble for Earthquake" by craigsmith
    'crack':      FS + '222/222521_255863-hq.mp3',     # freesound.org/s/222521  "Cracking Earthquake" by uagadugu
    'wind':       FS + '481/481141_2524442-hq.mp3',    # freesound.org/s/481141  "Blustery Wind Loop" by craigsmith
    'cave':       FS + '740/740041_13151007-hq.mp3',   # freesound.org/s/740041  "Cave Ambience" by pointlessperson1
    'fire':       FS + '459/459392_8031303-hq.mp3',    # freesound.org/s/459392  "FIRE - 2" by SamuelGremaud
    'pick':       FS + '855/855629_5287430-hq.mp3',    # freesound.org/s/855629  "Garden pickaxe hitting rock" by Sadiquecat
    'hm_low':     FS + '170/170779_377731-hq.mp3',     # freesound.org/s/170779  "OneHmm-question" by esperar
    'hm_think':   FS + '394/394231_1847127-hq.mp3',    # freesound.org/s/394231  "Hmm reflexion male voice" by daalvinz
    'hm_high':    FS + '519/519112_8351379-hq.mp3',    # freesound.org/s/519112  "approving hm" by trimono
    'sigh':       FS + '569/569568_10443988-hq.mp3',   # freesound.org/s/569568  "Sigh - man" by ValentinPetiteau
    'gasp':       FS + '344/344416_4986214-hq.mp3',    # freesound.org/s/344416  "Male Gasp 3" by jawbutch
    'laugh':      FS + '800/800973_5287430-hq.mp3',    # freesound.org/s/800973  "Short laugh" by Sadiquecat
    'effort':     FS + '803/803168_17274093-hq.mp3',   # freesound.org/s/803168  "Soft Male Vocal Efforts" by salemaudio
    'paper':      FS + '547/547980_2891553-hq.mp3',    # freesound.org/s/547980  "Paper Unfolding Quickly" by coolernow123
    'letter':     FS + '698/698199_8455865-hq.mp3',    # freesound.org/s/698199  "Opening and closing a letter" by Aurelon
    'paper_hands': FS + '693/693923_8455865-hq.mp3',   # freesound.org/s/693923  "Paper in hands" by Aurelon
    'meadow':     FS + '815/815552_1481531-hq.mp3',    # freesound.org/s/815552  "Summer meadow - Houghton Lodge" by richwise
    'crickets':   FS + '451/451570_612689-hq.mp3',     # freesound.org/s/451570  "crickets residential night" by kyles
    'dig':        FS + '618/618316_13093778-hq.mp3',   # freesound.org/s/618316  "digging - bird seed with a trowel" by chonkdonk
    'pour':       FS + '739/739415_6617261-hq.mp3',    # freesound.org/s/739415  "Watering Plant" by om.satalkar
    # The seventh stone, the Engine and the story book.
    'bowl':       FS + '271/271370_5159066-hq.mp3',    # freesound.org/s/271370  "singing bowl strike sound" by inoshirodesign
    'gem':        FS + '878/878614_19512113-hq.mp3',   # freesound.org/s/878614  "Gem Sparkle" by Qvantor
    'rock_wood':  FS + '319/319226_3443504-hq.mp3',    # freesound.org/s/319226  "Single rock hitting wood" by worthahep88
    'clockwork':  FS + '698/698991_4452941-hq.mp3',    # freesound.org/s/698991  "Clockwork motor" by robindouglasjohnson
    'gear':       FS + '315/315753_3200265-hq.mp3',    # freesound.org/s/315753  "Running Gear" by Vurca
    'shimmer':    FS + '632/632344_12672694-hq.mp3',   # freesound.org/s/632344  "Shimmer" by adh.dreaming
    # Yara's cough.
    'child_cough': FS + '395/395199_2883167-hq.mp3',  # freesound.org/s/395199  "Child Cough" by bvaudio
    'girl_cough': FS + '425/425777_7179420-hq.mp3',   # freesound.org/s/425777  "Girl Cough" by thatkellytrna
    # Jonas at the hearth.
    'man_cry':    FS + '263/263776_3399958-hq.mp3',    # freesound.org/s/263776  "Crying Man" by scottemoil
    'sniff':      FS + '157/157163_1590036-hq.mp3',    # freesound.org/s/157163  "Man Sniffling" by SteveOShore
    # Menus and choices.
    'ui_wood':    FS + '878/878238_19512113-hq.mp3',   # freesound.org/s/878238  "UI Click Wooden" by Qvantor
    'ui_confirm': FS + '851/851556_18681946-hq.mp3',   # freesound.org/s/851556  "UI Menu Click Reverb - Soft Confirm Click" by TommasoMotteran
    'ui_swish':   FS + '878/878248_19512113-hq.mp3',   # freesound.org/s/878248  "UI Hover Micro Swish" by Qvantor
    'ui_warm':    FS + '883/883407_19205925-hq.mp3',   # freesound.org/s/883407  "Warm_UI_Click_6" by SignatureSoundsOrg
    'kenney':     'https://opengameart.org/sites/default/files/RPGsounds_Kenney.zip',  # Kenney "RPG sounds", CC0
    # Music (CC0): "Catmint" by Kistol, opengameart.org/content/catmint (the looped version).
    'catmint':    'https://opengameart.org/sites/default/files/catmint_in_c_major_looped.ogg',
}

# The family theme: played on the last morning, and again at the end.
MUSIC = {
    'theme': 'catmint',
}

# name -> (source, start s, length s, fade-out s, gain to peak dB[, fade-in s])
CUTS = {
    'step-dirt-1': ('step_dirt', 0.02, 0.42, 0.12, -9), 'step-dirt-2': ('step_dirt', 2.01, 0.5, 0.15, -9),
    'step-dirt-3': ('step_dirt', 4.00, 0.46, 0.14, -9), 'step-dirt-4': ('step_dirt', 6.01, 0.4, 0.12, -9),
    'step-wood-1': ('step_wood', 1.74, 0.3, 0.1, -9), 'step-wood-2': ('step_wood', 3.40, 0.28, 0.1, -9),
    'step-wood-3': ('step_wood', 5.09, 0.26, 0.1, -9), 'step-wood-4': ('step_wood', 6.00, 0.32, 0.1, -9),
    'step-stone-1': ('kenney:footstep00', 0, 0.25, 0.08, -10), 'step-stone-2': ('kenney:footstep03', 0, 0.27, 0.08, -10),
    'step-stone-3': ('kenney:footstep05', 0, 0.28, 0.08, -10), 'step-stone-4': ('kenney:footstep07', 0, 0.28, 0.08, -10),
    'ladder-1': ('ladder', 0.48, 0.34, 0.12, -6), 'ladder-2': ('ladder', 6.85, 0.24, 0.1, -6),
    'ladder-3': ('ladder', 7.53, 0.3, 0.1, -6), 'ladder-4': ('ladder', 8.61, 0.42, 0.14, -6),
    'pick-1': ('pick', 0.42, 0.4, 0.2, -7), 'pick-2': ('pick', 2.29, 0.4, 0.2, -7), 'pick-3': ('pick', 4.25, 0.45, 0.22, -7),
    'rumble': ('rumble', 0.1, 7.5, 2.5, -2), 'crack': ('crack', 0.0, 4.5, 1.5, -4),
    'hm-low': ('hm_low', 0.0, 0.75, 0.15, -3), 'hm-think': ('hm_think', 0.57, 1.66, 0.3, -3),
    'hm-high': ('hm_high', 0.29, 0.32, 0.1, -3),
    'sigh': ('sigh', 1.86, 1.1, 0.35, -4), 'breath': ('sigh', 0.24, 1.32, 0.4, -6),
    'gasp': ('gasp', 0.2, 0.42, 0.12, -4), 'laugh': ('laugh', 0.03, 0.72, 0.2, -4),
    'effort-1': ('effort', 5.59, 0.58, 0.2, -5), 'effort-2': ('effort', 3.01, 0.28, 0.1, -5),
    'paper-1': ('paper', 0.09, 0.27, 0.1, -6), 'paper-2': ('paper', 1.44, 0.26, 0.1, -6),
    'page': ('kenney:bookFlip1', 0.25, 0.5, 0.15, -8), 'pickup': ('kenney:cloth2', 0.04, 0.38, 0.12, -6),
    'pot': ('kenney:metalPot1', 0.05, 1.3, 0.5, -8), 'thud': ('kenney:dropLeather', 0, 0.42, 0.15, -3),
    'click': ('kenney:metalClick', 0, 0.2, 0.08, -14),
    'letter-open': ('letter', 1.65, 1.6, 0.4, -6), 'letter-close': ('letter', 8.9, 1.7, 0.5, -6),
    'paper-handle': ('paper_hands', 0.9, 0.78, 0.2, -7),
    'chop': ('kenney:chop', 0, 0.5, 0.2, -5),
    'dig-1': ('dig', 1.90, 0.36, 0.12, -6), 'dig-2': ('dig', 3.86, 0.32, 0.1, -6), 'dig-3': ('dig', 5.60, 0.40, 0.12, -6),
    'water': ('pour', 3.4, 1.5, 0.5, -8),
    # The seventh stone: a tap of stone on wood, the latch of the socket, a singing bowl and a glint.
    'stone-tap': ('rock_wood', 0.15, 0.3, 0.12, -6), 'latch': ('kenney:metalLatch', 0, 0.3, 0.12, -8),
    'bowl': ('bowl', 0.0, 6.2, 2.5, -5), 'gem': ('gem', 0.0, 2.3, 1.0, -9),
    # The Engine turning over: gears winding up out of silence.
    'engine-wake': ('gear', 0.4, 6.0, 2.0, -7, 1.6),
    'shimmer': ('shimmer', 0.0, 3.2, 1.6, -10),
    'book-open': ('kenney:bookOpen', 0, 0.3, 0.1, -8), 'book-close': ('kenney:bookClose', 0, 0.3, 0.12, -7),
    'book-place': ('kenney:bookPlace1', 0, 0.3, 0.12, -8),
    'page-2': ('kenney:bookFlip2', 0, 0.45, 0.15, -8), 'page-3': ('kenney:bookFlip3', 0, 0.3, 0.12, -8),
    'cough-1': ('child_cough', 0.02, 0.85, 0.35, -5), 'cough-2': ('child_cough', 0.97, 0.9, 0.35, -5),
    'cough-3': ('child_cough', 1.97, 0.85, 0.35, -5), 'cough-4': ('girl_cough', 2.22, 1.15, 0.4, -6),
    'cry-1': ('man_cry', 1.8, 7.1, 1.2, -7), 'cry-2': ('man_cry', 9.5, 4.7, 1.0, -7),
    'sniff': ('sniff', 2.55, 0.9, 0.3, -9),
    'ui-wood': ('ui_wood', 0, 0.22, 0.1, -12), 'ui-confirm': ('ui_confirm', 0, 1.2, 0.7, -9),
    'ui-swish': ('ui_swish', 0, 0.24, 0.1, -14), 'ui-warm': ('ui_warm', 0, 0.7, 0.35, -13),
}
# Seamless loops: name -> (source, start s, length s, crossfade s, loudness as RMS dB)
LOOPS = {
    'amb-cave': ('cave', 40.0, 24.0, 3.0, -30),
    'amb-wind': ('wind', 10.0, 32.0, 3.0, -24),
    'amb-fire': ('fire', 2.0, 24.0, 3.0, -28),
    'amb-meadow': ('meadow', 20.0, 40.0, 3.0, -30),
    'amb-night': ('crickets', 4.0, 40.0, 3.0, -32),
    'amb-engine': ('clockwork', 6.0, 16.0, 2.0, -32),
}


def fetch(key):
    os.makedirs(CACHE, exist_ok=True)
    url = SOURCES[key]
    path = os.path.join(CACHE, key + os.path.splitext(url)[1])
    if not os.path.exists(path):
        subprocess.run(['curl', '-sL', '--max-time', '120', '-o', path, url], check=True)
    if key == 'kenney':
        folder = os.path.join(CACHE, 'kenney')
        if not os.path.isdir(folder):
            with zipfile.ZipFile(path) as z:
                z.extractall(folder)
        return folder
    return path


def load(src):
    if src.startswith('kenney:'):
        folder = fetch('kenney')
        path = os.path.join(folder, 'OGG', src.split(':')[1] + '.ogg')
    else:
        path = fetch(src)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def write(name, x, peak_db, rms_db=None):
    x = x - x.mean()
    if rms_db is None:
        x = x * (10 ** (peak_db / 20) / (np.abs(x).max() + 1e-9))
    else:
        # Beds are matched by average loudness; rare peaks are squashed softly so nothing clips.
        x = x * (10 ** (rms_db / 20) / (np.sqrt((x ** 2).mean()) + 1e-9))
        x = np.tanh(x * 1.2) / 1.2
    os.makedirs(OUT, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-',
                    '-ac', '1', '-b:a', '96k', os.path.join(OUT, name + '.mp3')],
                   input=x.astype(np.float32).tobytes(), check=True)


def main():
    cache = {}
    get = lambda s: cache.setdefault(s, load(s))
    for name, (src, start, length, fade, peak, *rest) in CUTS.items():
        x = get(src)[int(start * SR):int((start + length) * SR)].copy()
        n_in, n_out = int((rest[0] if rest else 0.006) * SR), min(len(x), int(fade * SR))
        x[:n_in] *= np.linspace(0, 1, n_in) ** (2 if rest else 1)
        x[-n_out:] *= np.linspace(1, 0, n_out) ** 2
        write(name, x, peak)
    for name, (src, start, length, xf, peak) in LOOPS.items():
        x = get(src)
        a, n, f = int(start * SR), int(length * SR), int(xf * SR)
        seg = x[a:a + n + f].copy()
        # Crossfade the tail into the head so the loop has no seam (equal-power curves).
        t = np.linspace(0, np.pi / 2, f)
        seg[:f] = seg[:f] * np.sin(t) + seg[n:n + f] * np.cos(t)
        write(name, seg[:n], 0, rms_db=peak)
    for name, src in MUSIC.items():
        # Music keeps its own loop points: only levelled to a quiet, even loudness.
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', fetch(src), '-af', 'loudnorm=I=-20:TP=-2:LRA=11',
                        '-ac', '1', '-ar', '44100', '-b:a', '80k', os.path.join(OUT, name + '.mp3')], check=True)
    print('wrote', len(CUTS) + len(LOOPS) + len(MUSIC), 'sounds to', OUT)


if __name__ == '__main__':
    main()
