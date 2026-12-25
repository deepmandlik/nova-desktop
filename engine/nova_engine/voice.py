"""Nova's voice and ears, on this Mac only.

Speaking: Supertonic 3 by Supertone (code MIT, model OpenRAIL-M). Listening: Parakeet TDT 0.6B v2 by NVIDIA (CC BY 4.0), run with onnx-asr (MIT).
"""

from __future__ import annotations

import io
import json
import re
import threading
import time
import wave
from pathlib import Path
from unicodedata import normalize

import numpy as np

from .models import Models

VOICES = [{"id": "F2", "name": "Luna", "note": "Bright and lively"}, {"id": "F4", "name": "Maya", "note": "Clear and confident"}, {"id": "F1", "name": "Iris", "note": "Calm and low"},
          {"id": "F3", "name": "Claire", "note": "News presenter"}, {"id": "F5", "name": "Ella", "note": "Soft and kind"}, {"id": "M1", "name": "Leo", "note": "Upbeat and quick"},
          {"id": "M3", "name": "James", "note": "Polished and sure"}, {"id": "M2", "name": "Victor", "note": "Deep and serious"}, {"id": "M4", "name": "Sam", "note": "Friendly and young"},
          {"id": "M5", "name": "Theo", "note": "Warm storyteller"}]
STEPS, REST = 8, 300  # quality steps; seconds of quiet after which the models leave memory
ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "zero ten twenty thirty forty fifty sixty seventy eighty ninety".split()


def number(n: int) -> str:
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + (f" {ONES[n % 10]}" if n % 10 else "")
    for size, word in ((1_000_000_000, "billion"), (1_000_000, "million"), (1000, "thousand"), (100, "hundred")):
        if n >= size:
            return f"{number(n // size)} {word}" + (f" {number(n % size)}" if n % size else "")
    return ""


def _num(m: re.Match) -> str:
    sign, cur, whole, dec, pct = m.groups()
    out = number(int(whole.replace(",", "")))
    if dec and dec.strip("0"):
        out += " point " + " ".join(ONES[int(c)] for c in dec)
    return ("minus " if sign else "") + out + {"$": " dollars", "₹": " rupees", "€": " euros", "£": " pounds"}.get(cur or "", "") + (" percent" if pct else "")


SAID = {r"\bRSI\b": "R S I", r"\bEMA\b": "E M A", r"\bETFs?\b": "E T F", r"\bATR\b": "A T R", r"\bNVDA\b": "Nvidia"}


def speakable(text: str) -> str:
    """Numbers as words: models stumble over 131.57, never over "one hundred thirty one point five seven"."""
    for k, v in SAID.items():
        text = re.sub(k, v, text)
    text = re.sub(r"(?<![\w.])([-−])?([$₹€£])?(\d{1,3}(?:,\d{2,3})+|\d{1,12})(?:\.(\d+))?(%)?", _num, text)
    text = normalize("NFKD", text)
    for a, b in {"–": "-", "—": ", ", "\u201c": '"', "\u201d": '"', "\u2018": "'", "\u2019": "'", "&": " and ", "@": " at "}.items():
        text = text.replace(a, b)
    text = re.sub(r"\s+", " ", re.sub(r"[^\w\s.,!?;:'\"()\-]|_", " ", text)).strip()
    return text if re.search(r"[.!?;:,'\")]$", text) else text + "."


# How the listener writes Nova's name when it is said quickly or with an accent.
NAME = re.compile(r"^(\s*(?:hey|hi|okay|ok|hello)?[\s,]*)(?:noah|nova|novah|no a|noa)\b", re.I)


def heard(text: str) -> str:
    return NAME.sub(lambda m: f"{m.group(1)}Nova", text.strip())


class Voice:
    def __init__(self, models: Models):
        self.models, self.root = models, models.root
        self.speaking, self.listening = threading.Lock(), threading.Lock()
        self.tts: dict | None = None
        self.asr = None
        self.used = 0.0

    def _touch(self) -> None:
        """Frees over a gigabyte once Nova has been quiet for a while."""
        self.used = time.monotonic()

        def check(at: float) -> None:
            if self.used == at:
                with self.speaking, self.listening:
                    self.tts = self.asr = None

        t = threading.Timer(REST, check, [self.used])
        t.daemon = True
        t.start()

    def _load_tts(self) -> dict:
        if self.tts is None:
            import onnxruntime as ort

            d = self.root / "voice/onnx"
            o = ort.SessionOptions()
            o.log_severity_level = 3
            net = {k: ort.InferenceSession(str(d / f"{k}.onnx"), o, providers=["CPUExecutionProvider"]) for k in ("duration_predictor", "text_encoder", "vector_estimator", "vocoder")}
            self.tts = {**net, "cfg": json.loads((d / "tts.json").read_text()), "index": json.loads((d / "unicode_indexer.json").read_text()), "style": {}}
        return self.tts

    @staticmethod
    def _style(path: Path) -> tuple[np.ndarray, np.ndarray]:
        s = json.loads(path.read_text())
        return tuple(np.array(s[k]["data"], np.float32).reshape(1, *s[k]["dims"][1:]) for k in ("style_ttl", "style_dp"))

    def say(self, text: str, voice: str = "F2", speed: float = 1.0) -> bytes:
        """One or two sentences as a WAV file."""
        voice = voice if any(v["id"] == voice for v in VOICES) else "F2"
        with self.speaking:
            t = self._load_tts()
            if voice not in t["style"]:
                t["style"][voice] = self._style(self.root / f"voice/voice_styles/{voice}.json")
            ttl, dp = t["style"][voice]
            ids = [t["index"][ord(c)] for c in f"<en>{speakable(text)[:600]}</en>" if ord(c) < len(t["index"])]
            ids = np.array([[i for i in ids if i >= 0]], np.int64)
            mask = np.ones((1, 1, ids.shape[1]), np.float32)
            dur = t["duration_predictor"].run(None, {"text_ids": ids, "style_dp": dp, "text_mask": mask})[0] / (1.05 * min(1.4, max(0.7, speed)))
            emb = t["text_encoder"].run(None, {"text_ids": ids, "style_ttl": ttl, "text_mask": mask})[0]
            cfg, rate = t["cfg"], t["cfg"]["ae"]["sample_rate"]
            pack = cfg["ttl"]["chunk_compress_factor"]
            size = max(1, int(np.ceil(float(dur[0]) * rate / (cfg["ae"]["base_chunk_size"] * pack))))
            x, lm = np.random.default_rng(11).standard_normal((1, cfg["ttl"]["latent_dim"] * pack, size)).astype(np.float32), np.ones((1, 1, size), np.float32)
            for i in range(STEPS):
                x = t["vector_estimator"].run(None, {"noisy_latent": x, "text_emb": emb, "style_ttl": ttl, "text_mask": mask, "latent_mask": lm,
                                                     "current_step": np.array([i], np.float32), "total_step": np.array([STEPS], np.float32)})[0]
            wav = t["vocoder"].run(None, {"latent": x})[0][0][: int(float(dur[0]) * rate)]
            self._touch()
        out = io.BytesIO()
        with wave.open(out, "wb") as f:
            f.setnchannels(1)
            f.setsampwidth(2)
            f.setframerate(rate)
            f.writeframes((np.clip(wav, -1, 1) * 32767).astype("<i2").tobytes())
        return out.getvalue()

    def warm(self) -> None:
        """Loads the listener while you are still talking, so the first words do not wait for it."""
        with self.listening:
            if self.asr is None:
                import onnx_asr

                self.asr = onnx_asr.load_model("nemo-parakeet-tdt-0.6b-v2", str(self.root / "ears"), quantization="int8", providers=["CPUExecutionProvider"])
            self._touch()

    def hear(self, pcm: bytes) -> str:
        """16 kHz, 16 bit, one channel. Nothing is written to disk."""
        a = np.frombuffer(pcm[: len(pcm) // 2 * 2], "<i2").astype(np.float32) / 32768
        if len(a) < 4000 or np.sqrt((a * a).mean()) < 0.0008:  # shorter than a quarter of a second, or silence
            return ""
        self.warm()
        with self.listening:
            asr = self.asr
            return heard(str(asr.recognize(a, sample_rate=16000))) if asr else ""
