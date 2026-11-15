"""Produce local, deterministic ambience previews. Requires Python 3 and ffmpeg."""

from array import array
from math import cos, exp, pi, sin, sqrt, tanh
from pathlib import Path
from random import Random
from subprocess import run
import sys


RATE = 24_000
SECONDS = 24
LENGTH = RATE * SECONDS
TAU = 2 * pi
OUTPUT = Path(__file__).resolve().parent / "audio"

# Rain intensity, tone, drop density, drop strength, drop pitch, decay,
# variation per loop, stereo width and distant thunder.
RAIN = {
    "light-rain": (.65, .35, 34, .28, 1650, .017, .04, .30, False),
    "rain-on-glass": (.32, .25, 12, .73, 1570, .030, .12, .65, False),
    "rain-from-eaves": (.43, .39, 7, .82, 1100, .045, .10, .75, False),
    "woodland-rain": (.58, .27, 51, .29, 880, .029, .16, .90, False),
    "rain-on-roof": (.64, .54, 79, .32, 420, .036, .09, .42, False),
    "rain-on-umbrella": (.46, .38, 46, .58, 2050, .012, .08, .25, False),
    "rain-on-asphalt": (.86, .70, 93, .20, 2800, .009, .17, .55, False),
    "night-rain": (.77, .09, 22, .30, 570, .038, .06, .40, False),
    "passing-shower": (.71, .52, 95, .44, 1870, .017, .48, .76, False),
    "distant-thunder": (.65, .20, 64, .29, 1330, .020, .18, .82, True),
}

LABELS = {
    "light-rain": "细雨", "rain-on-glass": "窗上雨", "rain-from-eaves": "屋檐雨",
    "woodland-rain": "林间雨", "rain-on-roof": "屋顶雨", "rain-on-umbrella": "雨伞",
    "rain-on-asphalt": "柏油路", "night-rain": "夜雨", "passing-shower": "阵雨",
    "distant-thunder": "远雷雨", "ocean": "海浪", "white-noise": "白噪音",
}


def noise_track(random, alpha):
    # Warm the filter with samples from the end so the loop has the same
    # filter state at its start as it does after its last sample.
    raw = array("f", (random.uniform(-1, 1) for _ in range(LENGTH)))
    low = 0
    for sample in raw[-2048:]:
        low += alpha * (sample - low)
    for index, sample in enumerate(raw):
        low += alpha * (sample - low)
        raw[index] = low
    return raw


def swell(index, cycles, offset):
    return .5 + .5 * sin(TAU * (cycles * index / LENGTH + offset))


def add_drop(channels, random, start, pitch, decay, strength, pan):
    phase = 0
    for offset in range(int(RATE * decay * 4.2)):
        age = offset / RATE
        phase += TAU * pitch * (.70 + .55 * exp(-age / .008)) / RATE
        envelope = min(1, offset / 18) * exp(-age / decay)
        ripple = sin(phase) * .50 + sin(phase * 1.49) * .14
        splash = random.uniform(-1, 1) * exp(-age / (decay * .6)) * .8
        sound = strength * envelope * (ripple + splash)
        index = (start + offset) % LENGTH
        channels[0][index] += sound * sqrt(1 - pan)
        channels[1][index] += sound * sqrt(pan)


def render(name, seed):
    random = Random(seed)
    channels = [array("f", [0]) * LENGTH for _ in range(2)]
    if name == "white-noise":
        return [noise_track(random, 1) for _ in channels]
    if name == "ocean":
        for channel in channels:
            deep, foam = noise_track(random, .08), noise_track(random, .41)
            for index in range(LENGTH):
                surf = swell(index, 4, .19) ** 2
                tide = swell(index, 3, .56)
                channel[index] = deep[index] * (.23 + .77 * tide) + foam[index] * (.08 + .72 * surf)
        return channels

    intensity, tone, density, strength, pitch, decay, variation, width, thunder = RAIN[name]
    core = noise_track(random, tone)
    for channel in channels:
        reflection = noise_track(random, tone * .75)
        for index in range(LENGTH):
            gust = (swell(index, 3, .34) + swell(index, 1, .52)) / 2
            bed = core[index] * (1 - width * .6) + reflection[index] * width * .6
            channel[index] = bed * intensity * (1 - variation + variation * 2 * gust)
    for _ in range(int(density * SECONDS)):
        start = random.randrange(LENGTH)
        if random.random() < variation * (1 - swell(start, 1, .52)):
            continue
        add_drop(
            channels, random, start, pitch * random.uniform(.63, 1.35),
            decay * random.uniform(.65, 1.35), strength * random.uniform(.10, .49),
            .5 + width * random.uniform(-.5, .5),
        )
    if thunder:
        rumble = noise_track(random, .008)
        for index in range(LENGTH):
            shape = max(swell(index, 1, .3) ** 18, .45 * swell(index, 1, .68) ** 29)
            sound = rumble[index] * shape * 1.32 + sin(TAU * 39 * index / RATE) * .06 * shape
            for channel in channels:
                channel[index] += sound
    return channels


def write_clip(name, seed):
    channels = render(name, seed)
    rms = sqrt(sum(sample * sample for channel in channels for sample in channel) / (2 * LENGTH))
    gain = .070 / rms
    pcm = array("h")
    for left, right in zip(*channels):
        pcm.extend((int(tanh(left * gain) * 32767), int(tanh(right * gain) * 32767)))
    if sys.byteorder != "little":
        pcm.byteswap()
    path = OUTPUT / f"{name}.mp3"
    run([
        "ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "2",
        "-i", "pipe:0", "-c:a", "libmp3lame", "-b:a", "80k",
        "-metadata", f"title={LABELS[name]}", str(path),
    ], input=pcm.tobytes(), check=True)
    print(name, path.stat().st_size, flush=True)


if __name__ == "__main__":
    OUTPUT.mkdir(exist_ok=True)
    for seed, clip in enumerate(LABELS, start=714):
        write_clip(clip, seed)
