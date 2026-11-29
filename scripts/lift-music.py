#!/usr/bin/env python3
"""Makes JustTube's lift music: an original ~40s bossa loop in F major
(electric piano, bass, vibraphone, shaker, rim clicks), made from scratch
with numpy, so there's no licence. Writes a WAV file.

    python3 scripts/lift-music.py out.wav
"""
import sys, wave
import numpy as np

SR = 44100
BPM = 96
EIGHTH = 60 / BPM / 2
BARS = 16
LOOP = BARS * 8 * EIGHTH          # 40s
TAIL = 3.0
N = int((LOOP + TAIL) * SR)
rng = np.random.default_rng(7)

def hz(m): return 440.0 * 2 ** ((m - 69) / 12)

# ---- Chords: (piano notes, bass note) ----
C = {
    'Fmaj9': ([57, 60, 64, 67], 41), 'Dm9': ([53, 57, 60, 64], 38),
    'Gm9': ([58, 62, 65, 69], 43), 'C13': ([58, 62, 64, 69], 36),
    'Am7': ([55, 60, 64, 69], 45), 'D7b9': ([54, 60, 63, 69], 38),
    'F9': ([57, 60, 63, 67], 41), 'Bbmaj9': ([57, 62, 65, 72], 46),
    'Bbm6': ([55, 61, 65, 70], 46),
}
PROG = ['Fmaj9', 'Dm9', 'Gm9', 'C13', 'Am7', 'D7b9', 'Gm9', 'C13',
        'Fmaj9', 'F9', 'Bbmaj9', 'Bbm6', 'Am7', 'D7b9', 'Gm9', 'C13']

# ---- Melody: per bar, (eighth, length in eighths, note) ----
MEL = [
    [(2, 2, 69), (4, 2, 72), (6, 2, 76)],
    [(0, 3, 74), (3, 1, 72), (4, 4, 69)],
    [(2, 2, 70), (4, 2, 74), (6, 2, 77)],
    [(0, 3, 76), (3, 1, 74), (4, 2, 72), (6, 2, 70)],
    [(0, 2, 69), (2, 2, 72), (4, 2, 76), (6, 2, 79)],
    [(0, 3, 78), (3, 1, 75), (4, 4, 72)],
    [(0, 2, 74), (2, 2, 77), (4, 2, 81), (6, 2, 79)],
    [(0, 4, 76), (6, 2, 72)],
    [(0, 2, 69), (2, 2, 72), (4, 2, 77), (6, 2, 76)],
    [(0, 3, 75), (3, 1, 74), (4, 2, 72), (6, 2, 69)],
    [(0, 2, 74), (2, 2, 77), (4, 4, 81)],
    [(0, 3, 79), (3, 1, 77), (4, 4, 73)],
    [(0, 2, 72), (2, 2, 76), (4, 2, 79), (6, 2, 76)],
    [(0, 2, 78), (2, 2, 81), (4, 4, 75)],
    [(0, 3, 74), (3, 1, 70), (4, 2, 69), (6, 2, 70)],
    [(0, 2, 72), (2, 2, 74), (4, 4, 76)],
]

L = np.zeros(N); R = np.zeros(N)

def add(sig, start, pan, gain):
    i = int(start * SR)
    j = min(N, i + len(sig))
    sig = sig[: j - i] * gain
    L[i:j] += sig * np.sqrt(1 - pan) ; R[i:j] += sig * np.sqrt(pan)

def env(t, dur, attack, decay, release=0.08):
    e = np.minimum(1, t / attack) * np.exp(-t / decay)
    off = t > dur
    e[off] *= np.exp(-(t[off] - dur) / release)
    return e

def rhodes(m, dur, vel):
    length = dur + 0.6
    t = np.arange(int(length * SR)) / SR
    f = hz(m)
    idx = 1.1 * np.exp(-t / 0.25) + 0.12
    tone = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * t))
    tine = 0.08 * np.sin(2 * np.pi * f * 7 * t) * np.exp(-t / 0.04)
    trem = 1 + 0.12 * np.sin(2 * np.pi * 4.5 * t)
    return (tone + tine) * trem * env(t, dur, 0.004, 1.3) * vel

def vibes(m, dur, vel):
    length = dur + 1.2
    t = np.arange(int(length * SR)) / SR
    f = hz(m)
    tone = np.sin(2 * np.pi * f * t) + 0.22 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-t / 0.25)
    trem = 1 + 0.25 * np.sin(2 * np.pi * 5.2 * t)
    return tone * trem * env(t, dur, 0.003, 1.6, 0.35) * vel

def bass(m, dur, vel):
    length = dur + 0.2
    t = np.arange(int(length * SR)) / SR
    f = hz(m)
    tone = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) * np.exp(-t / 0.15) + 0.1 * np.sin(6 * np.pi * f * t) * np.exp(-t / 0.08)
    return tone * env(t, dur, 0.008, 0.7, 0.05) * vel

def shaker(vel):
    t = np.arange(int(0.08 * SR)) / SR
    n = rng.standard_normal(len(t))
    n = np.diff(n, prepend=0)          # brighter
    return n * np.exp(-t / 0.018) * np.minimum(1, t / 0.004) * vel

def rim(vel):
    t = np.arange(int(0.05 * SR)) / SR
    return (np.sin(2 * np.pi * 1750 * t) * 0.7 + rng.standard_normal(len(t)) * 0.3) * np.exp(-t / 0.008) * vel

for b, name in enumerate(PROG):
    voicing, root = C[name]
    bar = b * 8 * EIGHTH
    # Piano, two-bar bossa pattern.
    hits = [(0, 2), (3, 2), (6, 2)] if b % 2 == 0 else [(2, 2), (5, 3)]
    for e, d in hits:
        vel = 0.9 if e == 0 else 0.75
        for k, m in enumerate(voicing):
            add(rhodes(m, d * EIGHTH * 0.9, vel * (0.9 + 0.1 * rng.random())), bar + e * EIGHTH + k * 0.004, 0.38, 0.11)
    # Bass: root, root, fifth, fifth.
    fifth = root + 7 if root + 7 <= 48 else root - 5
    for e, d, m in [(0, 3, root), (3, 1, root), (4, 3, fifth), (7, 1, fifth)]:
        add(bass(m, d * EIGHTH * 0.85, 1.0 if e in (0, 4) else 0.7), bar + e * EIGHTH, 0.5, 0.22)
    # Melody.
    for e, d, m in MEL[b]:
        add(vibes(m, d * EIGHTH * 0.95, 0.9), bar + e * EIGHTH, 0.62, 0.13)
    # Shaker on eighths, rim on the clave.
    for e in range(8):
        add(shaker([1, 0.45, 0.7, 0.45][e % 4]), bar + e * EIGHTH, 0.7, 0.035)
    for e in ([0, 3, 6] if b % 2 == 0 else [2, 5]):
        add(rim(0.8), bar + e * EIGHTH, 0.3, 0.05)

# ---- Reverb: a fading noise burst ----
def reverb(x, seed):
    r = np.random.default_rng(seed)
    t = np.arange(int(1.6 * SR)) / SR
    ir = r.standard_normal(len(t)) * np.exp(-t / 0.38)
    ir /= np.sqrt(np.sum(ir ** 2))
    n = len(x) + len(ir)
    y = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[: len(x)]
    return y

L = L + 0.22 * reverb(L, 1)
R = R + 0.22 * reverb(R, 2)

# Softens the sound (low-pass at ~6 kHz).
a = np.exp(-2 * np.pi * 6000 / SR)
for ch in (L, R):
    y = 0.0
    out = np.empty_like(ch)
    for i in range(len(ch)):
        y = (1 - a) * ch[i] + a * y
        out[i] = y
    ch[:] = out

# ---- Loop: the end is folded back onto the start so it loops cleanly ----
n = int(LOOP * SR)
for ch in (L, R):
    ch[: N - n] += ch[n:]
L, R = L[:n], R[:n]

st = np.stack([L, R], axis=1)
st /= np.max(np.abs(st)) / 0.89            # peak about -1 dBFS
pcm = (st * 32767).astype('<i2')
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print(f'{LOOP:.1f}s, rms {20*np.log10(np.sqrt(np.mean(st**2))):.1f} dBFS')
