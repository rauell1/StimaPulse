"""Synthesises the film voiceover from voiceover.json with Kokoro, an open-weight
(Apache 2.0) text-to-speech model that runs locally on the CPU.

Each line is placed at its cue and sped up slightly (at most 20%) if it would
overrun its window. Writes marketing/out/voiceover.wav, which audio.mjs mixes
under the music with ducking.

Setup, once (Hugging Face is not needed; the model files are on GitHub):
    python3 -m venv .venv && .venv/bin/pip install kokoro-onnx soundfile
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin

Run:
    .venv/bin/python marketing/voiceover.py --model-dir <folder with the two files>
"""

import argparse
import json
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent
DURATION = 37.0
MAX_SPEEDUP = 1.2


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model-dir", default=".", help="folder holding kokoro-v1.0.onnx and voices-v1.0.bin")
    parser.add_argument("--voice", help="override the voice in voiceover.json, e.g. bf_emma")
    args = parser.parse_args()

    spec = json.loads((ROOT / "voiceover.json").read_text())
    voice = args.voice or spec["voice"]
    lang = "en-gb" if voice.startswith("b") else spec["lang"]
    model = Path(args.model_dir)
    kokoro = Kokoro(str(model / "kokoro-v1.0.onnx"), str(model / "voices-v1.0.bin"))

    sr = 24000
    track = np.zeros(int(DURATION * sr), dtype=np.float32)
    for line in spec["lines"]:
        window = line["by"] - line["at"]
        speed = spec["speed"]
        audio, sr = kokoro.create(line["text"], voice=voice, speed=speed, lang=lang)
        length = len(audio) / sr
        for _ in range(3):
            if length <= window or speed >= MAX_SPEEDUP:
                break
            speed = min(MAX_SPEEDUP, speed * length / window * 1.03)
            audio, sr = kokoro.create(line["text"], voice=voice, speed=speed, lang=lang)
            length = len(audio) / sr
        audio = np.trim_zeros(audio, "f")
        start = int(line["at"] * sr)
        end = min(len(track), start + len(audio))
        track[start:end] += audio[: end - start]
        flag = "  OVERRUNS" if length > window else ""
        print(f"{line['at']:5.1f}s  {length:4.2f}s of {window:4.2f}s  x{speed:.2f}  {line['text']}{flag}")

    out = ROOT / "out" / "voiceover.wav"
    out.parent.mkdir(exist_ok=True)
    sf.write(out, track, sr, subtype="PCM_16")
    print(f"wrote {out.relative_to(ROOT.parent)} ({voice})")


if __name__ == "__main__":
    main()
