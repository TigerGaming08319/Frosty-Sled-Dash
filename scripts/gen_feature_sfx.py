import math
import os
import wave
import numpy as np

OUT_DIR = "/workspace/assets/audio"
os.makedirs(OUT_DIR, exist_ok=True)
SR = 44100


def write_wav(filename: str, sig: np.ndarray, peak_amp: float = 0.88) -> None:
    peak = float(np.max(np.abs(sig)))
    if peak > 0:
        sig = sig / peak * peak_amp
    pcm = np.int16(np.clip(sig, -1.0, 1.0) * 32767)
    path = os.path.join(OUT_DIR, filename)
    with wave.open(path, "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    print(f"Wrote {path} ({len(sig) / SR:.2f}s)")


def lowpass(x: np.ndarray, cutoff_hz: float) -> np.ndarray:
    rc = 1.0 / (2.0 * math.pi * cutoff_hz)
    dt = 1.0 / SR
    alpha = dt / (rc + dt)
    out = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += alpha * (x[i] - acc)
        out[i] = acc
    return out


# 1. sfx_jump.wav: crisp upward whoosh + snowy spring pop + subtle chime
def gen_jump() -> None:
    dur = 0.42
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    rng = np.random.default_rng(101)

    # Upward pitch-swept body thump/launch
    f_sweep = 160.0 + 520.0 * (t / dur) ** 1.35
    phase = 2.0 * math.pi * np.cumsum(f_sweep) / SR
    env = np.minimum(t / 0.015, 1.0) * np.exp(-t * 6.8)
    sweep = 0.55 * np.sin(phase) * env

    # Airy snow whoosh burst
    noise = rng.standard_normal(len(t))
    whoosh = lowpass(noise, 1800.0) - lowpass(noise, 320.0)
    whoosh_env = np.minimum(t / 0.03, 1.0) * np.exp(-t * 7.5)
    whoosh = 0.45 * whoosh * whoosh_env

    # Sparkly lift chime
    chime_env = np.minimum(t / 0.01, 1.0) * np.exp(-t * 9.5)
    chime = 0.25 * chime_env * (
        np.sin(2.0 * math.pi * 659.25 * t) + 0.6 * np.sin(2.0 * math.pi * 987.77 * t)
    )
    write_wav("sfx_jump.wav", sweep + whoosh + chime)


# 2. sfx_land.wav: soft powder snow thump + crisp snow crunch
def gen_land() -> None:
    dur = 0.30
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    rng = np.random.default_rng(202)

    # Soft low snow thump
    f_drop = 125.0 * np.exp(-t * 14.0) + 42.0
    phase = 2.0 * math.pi * np.cumsum(f_drop) / SR
    thump = 0.7 * np.sin(phase) * np.minimum(t / 0.008, 1.0) * np.exp(-t * 14.0)

    # Powder crunch
    noise = rng.standard_normal(len(t))
    crunch = lowpass(noise, 2400.0) - lowpass(noise, 450.0)
    crunch_env = np.minimum(t / 0.012, 1.0) * np.exp(-t * 11.5)
    crunch = 0.55 * crunch * crunch_env

    write_wav("sfx_land.wav", thump + crunch)


# 3. sfx_combo.wav: bright escalating crystalline chime + airy lift (pitch-shifted at runtime)
def gen_combo() -> None:
    dur = 0.48
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    sig = np.zeros_like(t)

    # Two-note sparkling fifth interval (G5 -> D6)
    notes = [
        (0.00, 783.99, 0.28, 0.55),
        (0.065, 1174.66, 0.38, 0.72),
    ]
    for start, freq, length, amp in notes:
        mask = (t >= start) & (t < start + length)
        lt = t[mask] - start
        env = np.minimum(lt / 0.008, 1.0) * np.exp(-lt * 7.2)
        tone = (
            0.70 * np.sin(2.0 * math.pi * freq * lt)
            + 0.22 * np.sin(2.0 * math.pi * freq * 2.0 * lt) * np.exp(-lt * 9.0)
            + 0.08 * np.sin(2.0 * math.pi * freq * 3.0 * lt) * np.exp(-lt * 12.0)
        )
        sig[mask] += amp * env * tone

    write_wav("sfx_combo.wav", sig)


# 4. sfx_blizzard_wind.wav: seamless 4.0s howling alpine blizzard wind loop
def gen_blizzard_wind() -> None:
    dur = 4.0
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    rng = np.random.default_rng(404)

    # Make periodic white noise by wrapping FFT spectrum so loop is click-free
    raw = rng.standard_normal(n)
    spec = np.fft.rfft(raw)
    freqs = np.fft.rfftfreq(n, d=1.0 / SR)

    # Band-shaped wind bed (warm low rumble + icy mid-high hiss)
    bed_gain = np.exp(-((freqs - 260.0) / 180.0) ** 2) * 0.85 + np.exp(
        -((freqs - 950.0) / 520.0) ** 2
    ) * 0.35
    bed_gain[0] = 0.0
    wind_bed = np.fft.irfft(spec * bed_gain, n=n)

    # Howling resonant gust layer modulated smoothly with integer cycles over dur
    howl_gain = np.exp(-((freqs - 520.0) / 95.0) ** 2)
    howl_gain[0] = 0.0
    howl = np.fft.irfft(spec * howl_gain, n=n)
    gust_mod = 0.55 + 0.45 * np.sin(2.0 * math.pi * 1.0 * t / dur) * (
        0.7 + 0.3 * np.cos(2.0 * math.pi * 2.0 * t / dur)
    )

    # Soft icy whistle shimmer
    whistle = (
        0.045
        * np.sin(2.0 * math.pi * (420.0 + 65.0 * np.sin(2.0 * math.pi * t / dur)) * t)
        * gust_mod
    )

    sig = wind_bed * (0.75 + 0.25 * gust_mod) + howl * 1.35 * gust_mod + whistle
    write_wav("sfx_blizzard_wind.wav", sig, peak_amp=0.72)


if __name__ == "__main__":
    gen_jump()
    gen_land()
    gen_combo()
    gen_blizzard_wind()
