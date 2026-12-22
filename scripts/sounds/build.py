import sys
from pathlib import Path

import numpy as np
import soundfile

from recipes import SOUNDS
from synth import RATE, loudness, master

ROOT = Path(__file__).resolve().parents[2]
TARGET = ROOT / "src" / "renderer" / "src" / "assets" / "sounds"


def main():
    wanted = set(sys.argv[1:])
    unknown = wanted - set(SOUNDS)
    if unknown:
        raise SystemExit(f"unknown sounds: {', '.join(sorted(unknown))}")

    TARGET.mkdir(parents=True, exist_ok=True)
    if not wanted:
        for stale in TARGET.iterdir():
            if stale.stem not in SOUNDS or stale.suffix != ".ogg":
                stale.unlink()

    total = 0
    for name, (recipe, target, loop) in SOUNDS.items():
        if wanted and name not in wanted:
            continue
        data = master(recipe(), target, loop=loop)
        file = TARGET / f"{name}.ogg"
        soundfile.write(
            file, data.astype(np.float32), RATE, format="OGG", subtype="VORBIS", compression_level=0.55
        )
        decoded, _ = soundfile.read(file, always_2d=True)
        total += file.stat().st_size
        print(
            f"{name:16} {len(data) / RATE:5.2f}s"
            f"  {loudness(decoded):6.1f} LUFS"
            f"  peak {20 * np.log10(np.abs(decoded).max()):6.1f} dB"
            f"  {file.stat().st_size / 1024:5.1f} KB"
        )
    print(f"{'total':16} {total / 1024:.0f} KB")


if __name__ == "__main__":
    main()
