"""The models Nova runs on this Mac: its voice and its ears. Each is fetched once, checked against a known fingerprint, and kept next to Nova's data."""

from __future__ import annotations

import hashlib
import shutil
import threading
from pathlib import Path

import httpx

HF = "https://huggingface.co"
_TTS, _EARS = f"{HF}/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323", f"{HF}/istupakov/parakeet-tdt-0.6b-v2-onnx/resolve/13288b36e8b7a7e90d46f10cae60d9c5ec7b1d45"
# pack -> [(file, where from, bytes, sha256)]
PACKS: dict[str, list[tuple[str, str, int, str]]] = {
    "voice": [(n, f"{_TTS}/{n}", size, sha) for n, size, sha in [
        ("onnx/tts.json", 8253, "42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09"),
        ("onnx/unicode_indexer.json", 277676, "9bf7346e43883a81f8645c81224f786d43c5b57f3641f6e7671a7d6c493cb24f"),
        ("onnx/duration_predictor.onnx", 3700147, "c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db"),
        ("onnx/text_encoder.onnx", 36416150, "c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff"),
        ("onnx/vector_estimator.onnx", 256534781, "883ac868ea0275ef0e991524dc64f16b3c0376efd7c320af6b53f5b780d7c61c"),
        ("onnx/vocoder.onnx", 101424195, "085de76dd8e8d5836d6ca66826601f615939218f90e519f70ee8a36ed2a4c4ba"),
        ("voice_styles/F1.json", 292046, "bbdec6ee00231c2c742ad05483df5334cab3b52fda3ba38e6a07059c4563dbc2"),
        ("voice_styles/F2.json", 292423, "7c722c6a72707b1a77f035d67f0d1351ba187738e06f7683e8c72b1df3477fc6"),
        ("voice_styles/F3.json", 290794, "12f6ef2573baa2defa1128069cb59f203e3ab67c92af77b42df8a0e3a2f7c6ab"),
        ("voice_styles/F4.json", 291808, "c2fa764c1225a76dfc3e2c73e8aa4f70d9ee48793860eb34c295fff01c2e032b"),
        ("voice_styles/F5.json", 291479, "45966e73316415626cf41a7d1c6f3b4c70dbc1ba2bee5c1978ef0ce33244fc8d"),
        ("voice_styles/M1.json", 291748, "e35604687f5d23694b8e91593a93eec0e4eca6c0b02bb8ed69139ab2ea6b0a5b"),
        ("voice_styles/M2.json", 292055, "b76cbf62bac707c710cf0ae5aba5e31eea1a6339a9734bfae33ab98499534a50"),
        ("voice_styles/M3.json", 290198, "ea1ac35ccb91b0d7ecad533a2fbd0eec10c91513d8951e3b25fbba99954e159b"),
        ("voice_styles/M4.json", 291522, "ca8eefad4fcd989c9379032ff3e50738adc547eeb5e221b82593a6d7b3bac303"),
        ("voice_styles/M5.json", 291469, "dd22b92740314321f8ae11c5e87f8dd60d060f15dd3a632b5adf77f471f77af2")]],
    "ears": [(n, f"{_EARS}/{n}", size, sha) for n, size, sha in [
        ("config.json", 221, "eaab520009b972fb278a2ecdadb80661031aac7d14cda8b23b6a89eefe1ddd1c"),
        ("vocab.txt", 9384, "ec182b70dd42113aff6c5372c75cac58c952443eb22322f57bbd7f53977d497d"),
        ("nemo128.onnx", 138778, "52a876971ab68a567d3654ae5790234601146ca2808381204e00fdc5b99a3c07"),
        ("decoder_joint-model.int8.onnx", 9716793, "097d6c656ab40d266b8030c369a4d836934cb7f3aaea7b8827a37784a1b6ee19"),
        ("encoder-model.int8.onnx", 636386400, "4aa078000b297e76b2620d1d07becfb1fd612971845fd3e27fcca35e9114d89d")]],
}


class Models:
    def __init__(self, root: Path, packs: dict | None = None, client: httpx.Client | None = None):
        self.root, self.packs = root, packs or PACKS
        self.client = client
        self.lock = threading.Lock()
        self.thread: threading.Thread | None = None
        self.got, self.error, self.stopping = 0, None, False

    def ready(self, pack: str) -> bool:
        """Size is checked each time; the fingerprint was checked before the file got its name."""
        return all((p := self.root / pack / n).is_file() and p.stat().st_size == size for n, _, size, _ in self.packs[pack])

    def status(self) -> dict:
        busy = bool(self.thread and self.thread.is_alive())
        have = {p: self.ready(p) for p in self.packs}
        left = sum(f[2] for p, files in self.packs.items() if not have[p] for f in files if not (self.root / p / f[0]).is_file())
        return {**have, "busy": busy, "left": left, "total": sum(f[2] for files in self.packs.values() for f in files), "got": self.got, "error": self.error}

    def start(self) -> dict:
        with self.lock:
            if not (self.thread and self.thread.is_alive()):
                need = self.status()["left"]
                self.root.mkdir(parents=True, exist_ok=True)
                self.got, self.error, self.stopping = 0, None, False
                if shutil.disk_usage(self.root).free < need + 1_000_000_000:
                    self.error = "There is not enough free space on this Mac."
                else:
                    self.thread = threading.Thread(target=self._run, daemon=True)
                    self.thread.start()
        return self.status()

    def stop(self) -> dict:
        self.stopping = True
        if self.thread:
            self.thread.join(5)
        return self.status()

    def _run(self) -> None:
        client = self.client or httpx.Client(follow_redirects=True, timeout=30)
        try:
            for pack, files in self.packs.items():
                for name, url, size, sha in files:
                    to = self.root / pack / name
                    if to.is_file() and to.stat().st_size == size:
                        continue
                    to.parent.mkdir(parents=True, exist_ok=True)
                    self._fetch(client, url, to, sha)
                    if self.stopping:
                        return
        except (httpx.HTTPError, OSError):
            self.error = "The download stopped. Check your connection and try again."
        except ValueError as e:
            self.error = str(e)

    def _fetch(self, client: httpx.Client, url: str, to: Path, sha: str) -> None:
        part, h = to.with_name(to.name + ".part"), hashlib.sha256()
        with client.stream("GET", url) as r:
            r.raise_for_status()
            with part.open("wb") as fh:
                for chunk in r.iter_bytes(1 << 18):
                    if self.stopping:
                        break
                    fh.write(chunk)
                    h.update(chunk)
                    self.got += len(chunk)
        if self.stopping:
            part.unlink(missing_ok=True)
            return
        if h.hexdigest() != sha:
            part.unlink(missing_ok=True)
            raise ValueError("A downloaded file was not the one Nova expected, so it was thrown away. Try again later.")
        part.rename(to)
