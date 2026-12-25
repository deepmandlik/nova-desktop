import hashlib
import time

import httpx
import pytest
from fastapi.testclient import TestClient

from nova_engine.api import create_app
from nova_engine.models import PACKS, Models
from nova_engine.voice import VOICES, heard, number, speakable


def test_numbers_are_spoken_as_words():
    assert number(1_205) == "one thousand two hundred five"
    assert speakable("Support at $131.57") == "Support at one hundred thirty one point five seven dollars."
    assert speakable("Up 4.6%, RSI is 47") == "Up four point six percent, R S I is forty seven."
    assert speakable("₹4,776.00 now") == "four thousand seven hundred seventy six rupees now."
    assert "crore" not in speakable("1,25,000 shares") and speakable("1,25,000").startswith("one hundred twenty five thousand")


def test_nova_hears_its_own_name():
    assert heard("Hey Noah, analyse Titan.") == "Hey Nova, analyse Titan."
    assert heard("Show me Noah Holdings") == "Show me Noah Holdings"


def _pack(body=b"hello", sha=None):
    return {"p": [("a.bin", "https://x.test/a.bin", len(body), sha or hashlib.sha256(body).hexdigest())]}


@pytest.mark.parametrize("sha,ok", [(None, True), ("0" * 64, False)])
def test_download_is_checked(tmp_path, sha, ok):
    m = Models(tmp_path, _pack(sha=sha), httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(200, content=b"hello"))))
    assert m.status()["p"] is False and m.status()["left"] == 5
    m.start()
    m.thread.join(5)
    s = m.status()
    assert s["p"] is ok and bool(s["error"]) is not ok
    assert ok == (tmp_path / "p/a.bin").exists() and not (tmp_path / "p/a.bin.part").exists()


def test_download_without_a_connection(tmp_path):
    def off(r):
        raise httpx.ConnectError("off")

    m = Models(tmp_path, _pack(), httpx.Client(transport=httpx.MockTransport(off)))
    m.start()
    m.thread.join(5)
    assert "connection" in m.status()["error"]


def test_every_voice_and_file_is_pinned():
    assert {f"voice_styles/{v['id']}.json" for v in VOICES} <= {f[0] for f in PACKS["voice"]}
    assert all(len(sha) == 64 and url.startswith("https://huggingface.co/") for files in PACKS.values() for _, url, _, sha in files)


def test_api_says_when_nothing_is_downloaded(tmp_path):
    c = TestClient(create_app(str(tmp_path / "n.db"), token="t"), headers={"Authorization": "Bearer t"})
    s = c.get("/v1/voice").json()
    assert not s["voice"] and not s["busy"] and s["left"] == s["total"] and len(s["voices"]) == 10
    r = c.post("/v1/voice/say", json={"text": "hi"})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "not_downloaded"
    assert TestClient(create_app(str(tmp_path / "n.db"), token="t")).get("/v1/voice").status_code == 401


def test_thread_ends(tmp_path):
    m = Models(tmp_path, _pack(), httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(200, content=b"hello"))))
    m.start()
    m.stop()
    time.sleep(0.05)
    assert not m.status()["busy"]
