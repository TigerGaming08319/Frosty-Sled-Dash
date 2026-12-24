import math
import os
import wave
import struct
import numpy as np

OUT_PATH = "/workspace/assets/audio/sfx_level_complete.wav"
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)

sr = 44100
dur = 1.65
t = np.linspace(0, dur, int(sr * dur), endpoint=False)
sig = np.zeros_like(t)

# Bright alpine bell arpeggio + warm chord swell (C5, E5, G5, C6, E6)
notes = [
    (0.00, 523.25, 0.55, 0.32),
    (0.11, 659.25, 0.55, 0.32),
    (0.22, 783.99, 0.65, 0.36),
    (0.34, 1046.50, 1.15, 0.44),
    (0.46, 1318.51, 1.10, 0.28),
]

for start, freq, length, amp in notes:
    mask = (t >= start) & (t < start + length)
    lt = t[mask] - start
    env = np.minimum(lt / 0.012, 1.0) * np.exp(-lt * 3.4)
    # Bell-like harmonic stack
    tone = (
        0.65 * np.sin(2 * math.pi * freq * lt)
        + 0.22 * np.sin(2 * math.pi * freq * 2.0 * lt) * np.exp(-lt * 5.0)
        + 0.13 * np.sin(2 * math.pi * freq * 3.0 * lt) * np.exp(-lt * 8.0)
    )
    sig[mask] += amp * env * tone

# Soft sparkling chime shimmer tail
shimmer_mask = t >= 0.34
st = t[shimmer_mask] - 0.34
shimmer_env = np.minimum(st / 0.08, 1.0) * np.exp(-st * 2.2)
sig[shimmer_mask] += 0.12 * shimmer_env * (
    np.sin(2 * math.pi * 2093.0 * st) + 0.6 * np.sin(2 * math.pi * 2637.02 * st)
)

# Normalize safely
peak = np.max(np.abs(sig))
if peak > 0:
    sig = sig / peak * 0.88

pcm = np.int16(sig * 32767)
with wave.open(OUT_PATH, "w") as wf:
    wf.setnchannels(1)
    wf.setsampwidth(2)
    wf.setframerate(sr)
    wf.writeframes(pcm.tobytes())

print(f"Wrote {OUT_PATH} ({dur}s)")
