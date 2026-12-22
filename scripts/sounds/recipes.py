import numpy as np

from synth import (
    Canvas,
    air,
    bloom,
    blip,
    debris,
    glass,
    lowpass,
    mallet,
    pebble,
    reverberate,
    sparkle,
    strike,
    pan,
    thud,
    wood,
)

A3, D4, E4, F4, A4 = 57, 62, 64, 65, 69
D5, E5, FS5, A5, B5 = 74, 76, 78, 81, 83
D6, E6, FS6, A6, D7 = 86, 88, 90, 93, 98


def tap(frequency, seed):
    return Canvas(0.2).add(wood(frequency, 0.8, 0.7, seed)).data


def press():
    canvas = Canvas(0.35)
    canvas.add(wood(330, 1.3, 0.8, 11))
    canvas.add(mallet(D5, 0.12, 0.3, seed=12), 0.004, 0.16)
    return reverberate(canvas.data, "small", 0.05)


def nav():
    canvas = Canvas(0.3)
    canvas.add(wood(430, 1.1, 0.5, 21))
    canvas.add(wood(645, 0.8, 0.3, 22), 0.028, 0.45, 0.15)
    return reverberate(canvas.data, "small", 0.05)


def tab():
    return Canvas(0.12).add(pebble(1250, 1.2, 31)).data


def toggle(first, second, seed):
    canvas = Canvas(0.3)
    canvas.add(pebble(1700, 1.0, seed), 0, 0.5)
    canvas.add(mallet(first, 0.07, 0.5, seed=seed + 1), 0.002, 0.5, -0.1)
    canvas.add(mallet(second, 0.12, 0.45, seed=seed + 2), 0.052, 0.8, 0.1)
    return reverberate(canvas.data, "small", 0.05)


def open_layer():
    canvas = Canvas(0.6)
    canvas.add(wood(290, 1.6, 0.4, 41), 0, 0.9)
    canvas.add(
        air(0.26, [(0, 500), (1, 2600)], [(0, 0), (0.45, 1), (1, 0)], 0.9, 42), 0.01, 0.13
    )
    canvas.add(glass(A5, 0.28, 43), 0.075, 0.13, 0.2)
    return reverberate(canvas.data, "small", 0.08)


def close_layer():
    canvas = Canvas(0.5)
    canvas.add(
        air(0.17, [(0, 2200), (1, 480)], [(0, 0), (0.3, 1), (1, 0)], 0.9, 51), 0, 0.12
    )
    canvas.add(wood(245, 1.6, 0.35, 52), 0.085, 0.95)
    return reverberate(canvas.data, "small", 0.07)


def focus():
    return Canvas(0.1).add(pebble(980, 0.9, 61)).data


def back():
    canvas = Canvas(0.25)
    canvas.add(wood(470, 0.8, 0.4, 71), 0, 0.6)
    canvas.add(wood(335, 1.1, 0.4, 72), 0.034, 1.0)
    return canvas.data


def copy():
    canvas = Canvas(0.25)
    canvas.add(pan(strike(0.05, 2400, 8500, 0.011, 81), -0.1), 0, 0.5)
    canvas.add(pan(strike(0.07, 3000, 10500, 0.017, 82), 0.12), 0.055, 0.7)
    canvas.add(pebble(2100, 1.1, 83), 0.057, 0.4)
    return reverberate(canvas.data, "small", 0.04)


def remove():
    canvas = Canvas(0.6)
    canvas.add(wood(260, 1.4, 0.6, 91), 0, 0.8)
    canvas.add(
        air(0.4, [(0, 5200), (0.4, 2400), (1, 700)], [(0, 0), (0.06, 1), (0.35, 0.45), (1, 0)], 0.8, 92),
        0.012,
        0.2,
    )
    return reverberate(canvas.data, "small", 0.06)


def undo():
    canvas = Canvas(0.7)
    canvas.add(
        air(0.24, [(0, 500), (1, 3600)], [(0, 0), (0.75, 1), (1, 0)], 0.7, 101), 0, 0.17
    )
    canvas.add(mallet(A4, 0.14, 0.35, seed=102), 0.13, 0.45, -0.15)
    canvas.add(mallet(E5, 0.2, 0.35, seed=103), 0.2, 0.6, 0.15)
    return reverberate(canvas.data, "small", 0.12)


def drop():
    canvas = Canvas(0.5)
    canvas.add(thud(150, 72, 0.09), 0, 0.55)
    canvas.add(wood(235, 1.7, 0.9, 111), 0, 1.0)
    canvas.add(debris(0.16, 6, 420, 1100, 112), 0.03, 0.16)
    return reverberate(canvas.data, "small", 0.08)


def send():
    canvas = Canvas(0.5)
    canvas.add(
        air(0.14, [(0, 900), (1, 4800)], [(0, 0), (0.6, 1), (1, 0)], 0.7, 121), 0, 0.15
    )
    canvas.add(blip(A5, 0.09, -5, 0.004), 0.055, 0.42)
    return reverberate(canvas.data, "small", 0.08)


def shutter():
    canvas = Canvas(0.5)
    canvas.add(pan(strike(0.03, 1500, 7500, 0.0045, 131)), 0, 1.0)
    canvas.add(pebble(1500, 1.4, 132), 0, 0.7, -0.1)
    canvas.add(pan(strike(0.06, 900, 4200, 0.014, 133)), 0.03, 0.4)
    canvas.add(pan(strike(0.03, 1200, 6500, 0.005, 134)), 0.095, 0.8)
    canvas.add(pebble(1130, 1.6, 135), 0.095, 0.7, 0.1)
    return reverberate(canvas.data, "small", 0.09)


def big_mode():
    canvas = Canvas(2.2)
    canvas.add(thud(110, 52, 0.5, 0.05), 0, 0.5)
    canvas.add(
        air(1.0, [(0, 180), (0.5, 1500), (1, 500)], [(0, 0), (0.45, 1), (1, 0)], 0.9, 141), 0, 0.12
    )
    canvas.add(
        bloom([38, 45, 50, 57], 1.8, [(0, 0), (0.25, 1), (0.5, 0.6), (1, 0)], [(0, 1.5), (0.25, 0.3), (1, 1.6)], 142),
        0,
        0.42,
    )
    canvas.add(mallet(D5, 0.6, 0.3, seed=143), 0.18, 0.3, -0.25)
    canvas.add(mallet(A5, 0.8, 0.3, seed=144), 0.33, 0.3, 0.25)
    canvas.add(glass(E6, 0.9, 145), 0.48, 0.1)
    return reverberate(canvas.data, "large", 0.3)


def launch():
    canvas = Canvas(3.0)
    canvas.add(wood(210, 2.0, 0.8, 151), 0, 0.55)
    canvas.add(thud(130, 46, 0.55, 0.045), 0, 0.75)
    canvas.add(
        air(1.35, [(0, 220), (0.6, 2600), (1, 900)], [(0, 0), (0.55, 1), (1, 0)], 0.75, 152), 0.02, 0.15
    )
    canvas.add(
        bloom([38, 50, 57, 64], 2.3, [(0, 0), (0.22, 1), (0.5, 0.65), (1, 0)], [(0, 1.8), (0.24, 0.15), (1, 1.8)], 153),
        0.02,
        0.5,
    )
    for index, (pitch, place, level, side) in enumerate(
        [(D5, 0.10, 0.42, -0.3), (A5, 0.24, 0.42, 0.25), (E6, 0.38, 0.38, -0.12), (FS6, 0.60, 0.34, 0.12)]
    ):
        canvas.add(mallet(pitch, 0.75, 0.4, seed=154 + index), place, level, side)
        canvas.add(glass(pitch, 1.0, 164 + index), place + 0.004, level * 0.28, -side)
    canvas.add(sparkle(0.9, [A6, D7, E6, FS6], 12, seed=171), 0.55, 0.045)
    return reverberate(canvas.data, "large", 0.32)


def success():
    canvas = Canvas(0.8)
    canvas.add(mallet(D5, 0.22, 0.4, seed=181), 0, 0.6, -0.15)
    canvas.add(mallet(A5, 0.34, 0.45, seed=182), 0.078, 0.7, 0.15)
    canvas.add(glass(A5, 0.4, 183), 0.08, 0.12)
    return reverberate(canvas.data, "medium", 0.14)


def info():
    canvas = Canvas(0.8)
    canvas.add(glass(A5, 0.42, 191), 0, 0.5)
    canvas.add(mallet(A5, 0.24, 0.25, seed=192), 0, 0.35)
    return reverberate(canvas.data, "medium", 0.14)


def warning():
    canvas = Canvas(0.9)
    for index, place in enumerate((0, 0.135)):
        canvas.add(mallet(E5, 0.24, 0.55, seed=201 + index), place, 0.8 + 0.1 * index, 0.12 * (index * 2 - 1))
        canvas.add(wood(330, 1.4, 0.6, 203 + index), place, 0.45)
    return reverberate(canvas.data, "medium", 0.12)


def error():
    canvas = Canvas(0.9)
    canvas.add(thud(150, 80, 0.12), 0, 0.35)
    canvas.add(mallet(A4, 0.22, 0.45, 2.0, 211), 0, 0.75, -0.12)
    canvas.add(mallet(F4, 0.36, 0.4, 2.0, 212), 0.115, 0.9, 0.12)
    canvas.add(wood(196, 1.8, 0.4, 213), 0.115, 0.4)
    return reverberate(lowpass(canvas.data, 3200), "medium", 0.12)


def crash():
    canvas = Canvas(2.0)
    canvas.add(thud(170, 42, 0.42, 0.05), 0, 0.95)
    canvas.add(pan(strike(0.4, 90, 1500, 0.07, 221)), 0, 0.6)
    canvas.add(debris(0.75, 30, 170, 900, 222), 0.015, 0.42)
    canvas.add(mallet(A4, 0.32, 0.35, 2.0, 223), 0.10, 0.28, -0.2)
    canvas.add(mallet(F4, 0.42, 0.35, 2.0, 224), 0.23, 0.3, 0.2)
    canvas.add(mallet(D4, 0.6, 0.35, 2.0, 225), 0.38, 0.32)
    return reverberate(lowpass(canvas.data, 4200), "medium", 0.2)


def install_done():
    canvas = Canvas(1.9)
    for index, (pitch, place, level) in enumerate(
        [(D5, 0, 0.5), (FS5, 0.085, 0.5), (A5, 0.17, 0.55), (D6, 0.285, 0.62)]
    ):
        side = (-0.3, 0.1, -0.1, 0.25)[index]
        canvas.add(mallet(pitch, 0.42 + index * 0.08, 0.45, seed=231 + index), place, level, side)
        canvas.add(glass(pitch, 0.6 + index * 0.1, 241 + index), place, level * 0.2, -side)
    canvas.add(sparkle(0.45, [A6, D7, FS6], 7, seed=251), 0.32, 0.05)
    return reverberate(canvas.data, "medium", 0.2)


def achievement():
    canvas = Canvas(3.4)
    canvas.add(thud(120, 55, 0.4, 0.05), 0, 0.45)
    canvas.add(
        bloom([50, 57, 62, 66], 2.6, [(0, 0), (0.18, 1), (0.5, 0.55), (1, 0)], [(0, 1.5), (0.2, 0.2), (1, 1.7)], 261),
        0,
        0.45,
    )
    line = [(D5, 0), (FS5, 0.11), (A5, 0.22), (D6, 0.33), (A5, 0.50), (D6, 0.61), (FS6, 0.72), (A6, 0.86)]
    for index, (pitch, place) in enumerate(line):
        side = 0.3 * (-1) ** index
        canvas.add(mallet(pitch, 0.55, 0.5, seed=262 + index), place, 0.46, side)
        canvas.add(glass(pitch, 0.9, 272 + index), place, 0.11, -side)
    canvas.add(sparkle(1.3, [A6, D7, FS6, E6], 26, seed=281), 0.75, 0.06)
    return reverberate(canvas.data, "large", 0.28)


def alert():
    canvas = Canvas(1.3)
    for index, (pitch, place) in enumerate([(A4, 0), (F4, 0.14), (A4, 0.36), (F4, 0.50)]):
        canvas.add(mallet(pitch, 0.24, 0.65, 1.6, 291 + index), place, 0.8, 0.15 * (-1) ** index)
        canvas.add(wood(300 - 60 * (index % 2), 1.4, 0.8, 296 + index), place, 0.5)
    canvas.add(thud(120, 60, 0.3), 0, 0.3)
    return reverberate(canvas.data, "medium", 0.14)


def message():
    canvas = Canvas(0.9)
    canvas.add(blip(A5, 0.12, -3), 0, 0.42)
    canvas.add(mallet(A5, 0.2, 0.4, seed=301), 0, 0.4, -0.15)
    canvas.add(blip(D6, 0.2, -2), 0.088, 0.38)
    canvas.add(mallet(D6, 0.34, 0.4, seed=302), 0.088, 0.45, 0.15)
    canvas.add(glass(D6, 0.45, 303), 0.09, 0.1)
    return reverberate(canvas.data, "medium", 0.15)


def request():
    canvas = Canvas(1.2)
    for index, (pitch, place) in enumerate([(D5, 0), (FS5, 0.07), (B5, 0.17)]):
        canvas.add(mallet(pitch, 0.38, 0.4, seed=311 + index), place, 0.55, (-0.25, 0, 0.25)[index])
        canvas.add(glass(pitch, 0.5, 315 + index), place, 0.1, 0)
    return reverberate(canvas.data, "medium", 0.18)


def invite():
    canvas = Canvas(1.9)
    for turn in range(2):
        for index, (pitch, place) in enumerate([(D5, 0), (A5, 0.10), (E6, 0.20)]):
            at = place + turn * 0.46
            level = 0.55 - turn * 0.14
            side = (-0.28, 0.24, -0.05)[index]
            canvas.add(mallet(pitch, 0.5, 0.45, seed=321 + index + turn * 5), at, level, side)
            canvas.add(glass(pitch, 0.8, 331 + index + turn * 5), at, level * 0.24, -side)
    return reverberate(canvas.data, "medium", 0.22)


def voice(line, length, cutoff=None, gap=0.075):
    canvas = Canvas(0.9)
    for index, pitch in enumerate(line):
        canvas.add(blip(pitch, length + 0.05 * index, -1.5, 0.005), index * gap, 0.8)
        canvas.add(mallet(pitch, length, 0.3, seed=341 + index), index * gap, 0.2)
    data = lowpass(canvas.data, cutoff) if cutoff else canvas.data
    return reverberate(data, "small", 0.08)


def ptt(pitch):
    canvas = Canvas(0.15)
    canvas.add(blip(pitch, 0.035, 0, 0.002), 0, 0.8)
    canvas.add(pebble(1500, 0.8, 351), 0, 0.25)
    return canvas.data


def call_incoming():
    canvas = Canvas(4.6)
    line = [
        (D5, 0), (A5, 0.16), (E6, 0.32), (A5, 0.56), (D6, 0.72),
        (D5, 1.12), (A5, 1.28), (FS6, 1.44), (E6, 1.68), (D6, 1.84),
    ]
    for index, (pitch, place) in enumerate(line):
        side = 0.25 * (-1) ** index
        canvas.add(mallet(pitch, 0.5, 0.5, seed=361 + index), place, 0.5, side)
        canvas.add(glass(pitch, 0.7, 381 + index), place, 0.11, -side)
    for index, (pitch, place) in enumerate([(50, 0), (57, 0.56), (50, 1.12), (55, 1.68)]):
        canvas.add(mallet(pitch, 0.7, 0.3, 1.5, 395 + index), place, 0.34)
    return reverberate(canvas.data, "medium", 0.2)


def call_outgoing():
    canvas = Canvas(3.2)
    for place, level in ((0, 0.8), (0.42, 0.5)):
        for pitch in (D4, A4):
            canvas.add(blip(pitch, 0.55, 0, 0.02), place, level * 0.5)
            canvas.add(mallet(pitch, 0.6, 0.15, seed=401 + pitch), place, level * 0.35)
    return reverberate(canvas.data, "medium", 0.16)


def call_end():
    canvas = Canvas(1.1)
    for index, (pitch, place) in enumerate([(E5, 0), (A4, 0.13), (D4, 0.27)]):
        canvas.add(blip(pitch, 0.18 + index * 0.05, -0.8, 0.005), place, 0.6)
        canvas.add(mallet(pitch, 0.3, 0.3, seed=411 + index), place, 0.3)
    return reverberate(canvas.data, "medium", 0.12)


SOUNDS = {
    "tap-1": (lambda: tap(520, 1), -36, None),
    "tap-2": (lambda: tap(545, 2), -36, None),
    "tap-3": (lambda: tap(498, 3), -36, None),
    "press": (press, -31, None),
    "nav": (nav, -33, None),
    "tab": (tab, -36, None),
    "toggle-on": (lambda: toggle(E5, A5, 401), -32, None),
    "toggle-off": (lambda: toggle(A5, E5, 402), -33, None),
    "open": (open_layer, -32, None),
    "close": (close_layer, -33, None),
    "focus": (focus, -38, None),
    "back": (back, -34, None),
    "copy": (copy, -33, None),
    "remove": (remove, -30, None),
    "undo": (undo, -28, None),
    "drop": (drop, -28, None),
    "send": (send, -31, None),
    "shutter": (shutter, -27, None),
    "big-mode": (big_mode, -20, None),
    "launch": (launch, -18, None),
    "success": (success, -25, None),
    "info": (info, -27, None),
    "warning": (warning, -22, None),
    "error": (error, -21, None),
    "crash": (crash, -18, None),
    "install-done": (install_done, -19, None),
    "achievement": (achievement, -17, None),
    "alert": (alert, -18, None),
    "message": (message, -21, None),
    "request": (request, -20, None),
    "invite": (invite, -18, None),
    "voice-join": (lambda: voice([A4, E5], 0.13), -23, None),
    "voice-leave": (lambda: voice([E5, A4], 0.13), -23, None),
    "voice-mute": (lambda: voice([A4, E4], 0.06, 2600, 0.055), -27, None),
    "voice-unmute": (lambda: voice([E4, A4], 0.06, None, 0.055), -27, None),
    "voice-deafen": (lambda: voice([A4, E4, A3], 0.07, 1100, 0.06), -26, None),
    "voice-undeafen": (lambda: voice([A3, E4, A4], 0.07, None, 0.06), -26, None),
    "voice-ptt-on": (lambda: ptt(A5), -33, None),
    "voice-ptt-off": (lambda: ptt(E5), -34, None),
    "call-incoming": (call_incoming, -18, 3.6),
    "call-outgoing": (call_outgoing, -23, 3.0),
    "call-end": (call_end, -23, None),
}
