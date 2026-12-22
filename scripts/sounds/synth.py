import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

RATE = 48000


def note(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def seconds(count):
    return np.arange(count) / RATE


def samples(duration):
    return max(1, int(round(duration * RATE)))


def attack(count, duration):
    ramp = np.ones(count)
    edge = min(count, samples(duration))
    ramp[:edge] = 0.5 - 0.5 * np.cos(np.pi * np.arange(edge) / edge)
    return ramp


def release(count, duration):
    return attack(count, duration)[::-1]


def highpass(signal, cutoff, order=2):
    return sosfilt(butter(order, cutoff, "highpass", fs=RATE, output="sos"), signal, axis=0)


def lowpass(signal, cutoff, order=2):
    return sosfilt(butter(order, cutoff, "lowpass", fs=RATE, output="sos"), signal, axis=0)


def bandpass(signal, low, high, order=2):
    return sosfilt(butter(order, [low, high], "bandpass", fs=RATE, output="sos"), signal, axis=0)


def pan(signal, position=0.0):
    angle = (position + 1) * np.pi / 4
    return np.stack([signal * np.cos(angle), signal * np.sin(angle)], axis=1) * np.sqrt(2)


class Canvas:
    def __init__(self, duration):
        self.data = np.zeros((samples(duration), 2))

    def add(self, signal, at=0.0, gain=1.0, position=0.0):
        stereo = signal if signal.ndim == 2 else pan(signal, position)
        start = samples(at) if at > 0 else 0
        end = min(len(self.data), start + len(stereo))
        if end > start:
            self.data[start:end] += stereo[: end - start] * gain
        return self


def modes(frequency, ratios, levels, decays, duration, rise=0.0015, spread=0.0, seed=0):
    rng = np.random.default_rng(seed)
    count = samples(duration)
    t = seconds(count)
    channels = []
    for side in (-1, 1):
        total = np.zeros(count)
        for ratio, level, decay in zip(ratios, levels, decays):
            hertz = frequency * ratio * 2 ** (side * spread / 1200)
            if hertz >= RATE * 0.45:
                continue
            phase = rng.uniform(-0.35, 0.35) if spread else 0.0
            total += level * np.sin(2 * np.pi * hertz * t + phase) * np.exp(-t / decay)
        channels.append(total * attack(count, rise) * release(count, duration * 0.35))
    return np.stack(channels, axis=1)


def noise(duration, seed=0):
    return np.random.default_rng(seed).standard_normal(samples(duration))


def strike(duration, low, high, decay, seed=0):
    count = samples(duration)
    body = bandpass(noise(duration, seed), low, high)
    shape = np.exp(-seconds(count) / decay) * attack(count, 0.0004)
    return body * shape * release(count, duration * 0.3)


def mallet(midi, length=0.5, hardness=0.4, warmth=1.0, seed=0):
    frequency = note(midi)
    scale = (note(74) / frequency) ** 0.45
    tone = modes(
        frequency,
        [0.5, 1, 2, 3.98, 9.2],
        [0.10 * warmth, 1, 0.10, 0.30 * hardness, 0.10 * hardness],
        [length * 0.3, length * 0.42 * scale, length * 0.2, length * 0.13, length * 0.05],
        length * 2.2,
        rise=0.0012 + 0.003 * (1 - hardness),
        spread=2.2,
        seed=seed,
    )
    knock = strike(0.03, frequency * 1.6, min(frequency * 6, 14000), 0.004, seed + 1)
    tone[: len(knock)] += pan(knock, 0) * 0.22 * hardness
    return tone


def glass(midi, length=0.9, seed=0):
    return modes(
        note(midi),
        [1, 2.01, 2.76, 4.07, 5.43],
        [1, 0.28, 0.20, 0.09, 0.05],
        [length * 0.36, length * 0.22, length * 0.15, length * 0.09, length * 0.05],
        length * 2,
        rise=0.004,
        spread=4.5,
        seed=seed,
    )


def wood(frequency, damping=1.0, click=0.5, seed=0):
    tone = modes(
        frequency,
        [1, 2.57, 4.31, 6.2],
        [1, 0.42, 0.18, 0.07],
        [0.020 * damping, 0.011 * damping, 0.006 * damping, 0.004 * damping],
        0.16 * max(1.0, damping),
        rise=0.0006,
        spread=0.8,
        seed=seed,
    )
    hit = strike(0.02, 1800, 9000, 0.0016, seed + 3)
    tone[: len(hit)] += pan(hit, 0) * 0.30 * click
    return tone


def pebble(frequency, damping=1.0, seed=0):
    tone = modes(
        frequency,
        [1, 1.71, 2.63, 3.9],
        [1, 0.5, 0.25, 0.1],
        [0.0075 * damping, 0.005 * damping, 0.0035 * damping, 0.002],
        0.07 * max(1.0, damping),
        rise=0.0005,
        spread=0.8,
        seed=seed,
    )
    hit = strike(0.012, 3000, 11000, 0.001, seed + 5)
    tone[: len(hit)] += pan(hit, 0) * 0.18
    return tone


def blip(midi, length=0.12, glide=0.0, edge=0.004, seed=0):
    count = samples(length * 2)
    t = seconds(count)
    frequency = note(midi) * 2 ** (glide * np.exp(-t / 0.018) / 12)
    phase = 2 * np.pi * np.cumsum(frequency) / RATE
    tone = np.sin(phase) + 0.16 * np.sin(2 * phase) + 0.05 * np.sin(3 * phase)
    shape = np.exp(-t / (length * 0.42)) * attack(count, edge) * release(count, length * 0.7)
    return pan(tone * shape, 0)


def thud(start, end, length, drop=0.03):
    count = samples(length * 2.5)
    t = seconds(count)
    frequency = end + (start - end) * np.exp(-t / drop)
    phase = 2 * np.pi * np.cumsum(frequency) / RATE
    shape = np.exp(-t / (length * 0.5)) * attack(count, 0.002) * release(count, length * 0.8)
    return pan(np.sin(phase) * shape, 0)


def curve(points, count):
    places, values = zip(*points)
    return np.interp(np.linspace(0, 1, count), places, values)


def air(duration, tone, level, width=0.7, seed=0):
    count = samples(duration)
    centre = np.exp(curve([(p, np.log(v)) for p, v in tone], count))
    shape = curve(level, count) ** 2
    damping = width
    channels = []
    for side in range(2):
        source = noise(duration, seed * 2 + side)
        low = band = 0.0
        output = np.empty(count)
        coefficient = np.tan(np.pi * np.minimum(centre, RATE * 0.4) / RATE)
        for index in range(count):
            g = coefficient[index]
            high = (source[index] - (damping + g) * band - low) / (1 + g * (g + damping))
            first = g * high + band
            band = g * high + first
            second = g * first + low
            low = g * first + second
            output[index] = first
        channels.append(output)
    mono = sum(channels) * 0.5
    wide = [mono * 0.6 + channel * 0.55 for channel in channels]
    return np.stack(wide, axis=1) * shape[:, None]


def bloom(chord, duration, level, brightness, seed=0):
    count = samples(duration)
    t = seconds(count)
    rng = np.random.default_rng(seed)
    shape = curve(level, count) ** 1.6
    rolloff = curve(brightness, count)
    channels = []
    for side in (-1, 1):
        total = np.zeros(count)
        for midi in chord:
            for detune in (-5.0, 0.0, 6.0):
                base = note(midi) * 2 ** ((detune + side * 2.4) / 1200)
                for harmonic in range(1, 9):
                    hertz = base * harmonic
                    if hertz > 9000:
                        break
                    weight = harmonic ** (-1.0 - rolloff)
                    total += weight * np.sin(2 * np.pi * hertz * t + rng.uniform(0, 2 * np.pi))
        channels.append(total * shape / (len(chord) * 3))
    return np.stack(channels, axis=1)


def sparkle(duration, pitches, count, fade=1.0, seed=0):
    rng = np.random.default_rng(seed)
    canvas = Canvas(duration + 0.6)
    for _ in range(count):
        place = rng.beta(1.0, 2.4) * duration
        pitch = rng.choice(pitches)
        canvas.add(
            glass(pitch, 0.28 + rng.uniform(0, 0.2), seed=int(rng.integers(1 << 30))),
            at=place,
            gain=rng.uniform(0.25, 1.0) * (1 - place / duration * 0.7) ** fade,
        )
    return canvas.data


def debris(duration, count, low, high, seed=0):
    rng = np.random.default_rng(seed)
    canvas = Canvas(duration + 0.2)
    for _ in range(count):
        place = rng.beta(0.9, 2.6) * duration
        frequency = np.exp(rng.uniform(np.log(low), np.log(high)))
        grain = wood(frequency, rng.uniform(0.6, 1.5), 0.9, seed=int(rng.integers(1 << 30)))
        canvas.add(
            grain,
            at=place,
            gain=rng.uniform(0.3, 1.0) * (1 - place / duration) ** 1.2,
        )
    return canvas.data


def room(size, seed=0):
    decay = {"small": 0.09, "medium": 0.20, "large": 0.42}[size]
    duration = decay * 6
    count = samples(duration)
    t = seconds(count)
    sides = []
    for side in range(2):
        source = np.random.default_rng(900 + seed * 2 + side).standard_normal(count)
        dark = lowpass(source, 1800) * np.exp(-t / decay)
        mid = bandpass(source, 1800, 5200) * np.exp(-t / (decay * 0.62))
        bright = highpass(source, 5200) * np.exp(-t / (decay * 0.30))
        sides.append((dark * 1.0 + mid * 0.8 + bright * 0.45) * attack(count, 0.006))
    impulse = np.stack(sides, axis=1)
    impulse = np.concatenate([np.zeros((samples(0.007), 2)), impulse])
    return impulse / np.sqrt((impulse**2).sum(axis=0).mean())


def reverberate(signal, size, amount, seed=0):
    if amount <= 0:
        return signal
    impulse = room(size, seed)
    wet = np.stack(
        [fftconvolve(signal[:, side], impulse[:, side]) for side in range(2)], axis=1
    )
    wet = highpass(wet, 220)
    dry = np.concatenate([signal, np.zeros((len(wet) - len(signal), 2))])
    return dry + wet * amount


def shelf(signal, cutoff, decibels):
    high = highpass(signal, cutoff, 1)
    return signal + high * (10 ** (decibels / 20) - 1)


def loudness(signal, window=0.4):
    first = lfilter(
        [1.53512485958697, -2.69169618940638, 1.19839281085285],
        [1, -1.69065929318241, 0.73248077421585],
        signal,
        axis=0,
    )
    weighted = lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], first, axis=0)
    count = samples(window)
    power = np.concatenate([(weighted**2).sum(axis=1), np.zeros(count)])
    total = np.cumsum(np.concatenate([[0.0], power]))
    return -0.691 + 10 * np.log10(((total[count:] - total[:-count]) / count).max() + 1e-12)


def soften(signal, ceiling):
    knee = ceiling * 0.7
    magnitude = np.abs(signal)
    span = ceiling - knee
    shaped = np.where(
        magnitude <= knee, magnitude, knee + span * np.tanh((magnitude - knee) / span)
    )
    return np.sign(signal) * shaped


def master(signal, target, ceiling=-1.5, tail=-62.0, loop=None):
    shaped = shelf(highpass(signal, 65), 7500, -2.0)
    if loop:
        length = samples(loop)
        wrapped = np.zeros((length, 2))
        for start in range(0, len(shaped), length):
            part = shaped[start : start + length]
            wrapped[: len(part)] += part
        shaped = wrapped
    limit = 10 ** (ceiling / 20)
    for _ in range(3):
        shaped = shaped * 10 ** ((target - loudness(shaped)) / 20)
        shaped = soften(shaped, limit)
    if loop:
        return shaped
    envelope = np.abs(shaped).max(axis=1)
    audible = np.nonzero(envelope > envelope.max() * 10 ** (tail / 20))[0]
    end = min(len(shaped), audible[-1] + samples(0.012))
    shaped = shaped[:end]
    fade = min(0.12, end / RATE * 0.35)
    shaped = shaped * (attack(end, 0.0003) * release(end, fade))[:, None]
    return shaped
