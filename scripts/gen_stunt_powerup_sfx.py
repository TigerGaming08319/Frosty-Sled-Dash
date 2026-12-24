import os
import wave
import numpy as np

OUT_DIR = "/workspace/assets/audio"
os.makedirs(OUT_DIR, exist_ok=True)
SR = 44100


def save_wav(filename: str, samples: np.ndarray) -> None:
    peak = np.max(np.abs(samples))
    if peak > 0.96:
        samples = samples * (0.92 / peak)
    pcm = np.clip(samples * 32767.0, -32768, 32767).astype(np.int16)
    path = os.path.join(OUT_DIR, filename)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    print(f"Wrote {path} ({len(samples)/SR:.2f}s)")


def gen_flip_complete():
    dur = 0.46
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    # Crisp airy whoosh + sparkling ascending triad chime (C6, E6, G6, C7)
    noise = np.random.uniform(-1, 1, len(t))
    whoosh_env = np.exp(-t * 10.0) * np.sin(np.minimum(1.0, t / 0.14) * np.pi)
    # Simple moving average lowpass on noise
    k = np.ones(18) / 18.0
    whoosh = np.convolve(noise, k, mode="same") * whoosh_env * 0.28

    notes = [(0.0, 1046.5), (0.055, 1318.5), (0.11, 1568.0), (0.165, 2093.0)]
    chime = np.zeros_like(t)
    for start, freq in notes:
        dt = np.maximum(0.0, t - start)
        mask = (t >= start).astype(float)
        env = mask * np.exp(-dt * 12.5) * np.minimum(1.0, dt / 0.008)
        chime += (np.sin(2 * np.pi * freq * dt) * 0.55 + np.sin(2 * np.pi * freq * 2.0 * dt) * 0.22) * env

    save_wav("sfx_flip_complete.wav", whoosh + chime * 0.62)


def gen_bail_wobble():
    dur = 0.44
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    # Heavy snow thump + wooden sled rattle
    thump_freq = 135 * np.exp(-t * 9.5) + 42
    thump_phase = 2 * np.pi * np.cumsum(thump_freq) / SR
    thump = np.sin(thump_phase) * np.exp(-t * 8.5) * 0.65

    rattle = np.sin(2 * np.pi * 240 * t) * np.sin(2 * np.pi * 26 * t) * np.exp(-t * 7.0) * 0.28
    noise = np.random.uniform(-1, 1, len(t))
    k = np.ones(12) / 12.0
    snow_skid = np.convolve(noise, k, mode="same") * np.exp(-t * 6.5) * 0.38
    save_wav("sfx_bail_wobble.wav", thump + rattle + snow_skid)


def gen_animal_warn():
    dur = 0.38
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    # Crisp woodland snow rustle + bright 2-note alpine wildlife chirp telegraph
    noise = np.random.uniform(-1, 1, len(t))
    k = np.ones(10) / 10.0
    rustle = np.convolve(noise, k, mode="same") * np.exp(-t * 7.5) * 0.24

    chirp1_mask = (t < 0.14).astype(float)
    f1 = 760 + 480 * np.sin(np.minimum(1.0, t / 0.14) * np.pi)
    p1 = 2 * np.pi * np.cumsum(f1) / SR
    c1 = np.sin(p1) * chirp1_mask * np.sin(np.minimum(1.0, t / 0.14) * np.pi) * 0.42

    t2 = np.maximum(0.0, t - 0.15)
    chirp2_mask = ((t >= 0.15) & (t < 0.34)).astype(float)
    f2 = 980 + 520 * np.sin(np.minimum(1.0, t2 / 0.19) * np.pi)
    p2 = 2 * np.pi * np.cumsum(f2) / SR
    c2 = np.sin(p2) * chirp2_mask * np.sin(np.minimum(1.0, t2 / 0.19) * np.pi) * 0.48

    save_wav("sfx_animal_warn.wav", rustle + c1 + c2)


def gen_magnet_pickup():
    dur = 0.56
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    # Electric magnetic hum + rising sci-fi resonant shimmer
    freq = 280 + 620 * (1 - np.exp(-t * 5.2))
    phase = 2 * np.pi * np.cumsum(freq) / SR
    vibrato = 1.0 + 0.18 * np.sin(2 * np.pi * 18 * t)
    hum = (np.sin(phase) * 0.5 + np.sin(phase * 1.5) * 0.25) * vibrato * np.exp(-t * 3.8) * np.minimum(1.0, t / 0.02)

    sparkle = np.sin(2 * np.pi * 1760 * t) * np.exp(-np.maximum(0.0, t - 0.12) * 9.0) * (t >= 0.12) * 0.28
    save_wav("sfx_magnet_pickup.wav", hum * 0.72 + sparkle)


def gen_plough_pickup():
    dur = 0.58
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    # Heavy metallic armor lock-on clank + heroic power-up brassy swell
    clank_f = 540 * np.exp(-t * 22.0) + 180
    clank_p = 2 * np.pi * np.cumsum(clank_f) / SR
    clank = (np.sin(clank_p) + 0.4 * np.sin(clank_p * 2.4)) * np.exp(-t * 14.0) * 0.55

    # Rising power chord (D4 + A4 + D5)
    t_sw = np.maximum(0.0, t - 0.05)
    sw_env = (t >= 0.05).astype(float) * np.minimum(1.0, t_sw / 0.06) * np.exp(-t_sw * 4.2)
    swell = (
        np.sin(2 * np.pi * 293.66 * t_sw) * 0.45
        + np.sin(2 * np.pi * 440.0 * t_sw) * 0.35
        + np.sin(2 * np.pi * 587.33 * t_sw) * 0.30
    ) * sw_env
    save_wav("sfx_plough_pickup.wav", clank + swell * 0.75)


if __name__ == "__main__":
    gen_flip_complete()
    gen_bail_wobble()
    gen_animal_warn()
    gen_magnet_pickup()
    gen_plough_pickup()
