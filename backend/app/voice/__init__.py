"""Recorded Bangla voice. Known sentences are joined from clips; any other text has no recording."""

import io
import json
import wave
from pathlib import Path

HERE = Path(__file__).parent
_index = HERE / "index.json"
CLIPS: dict[str, str] = json.loads(_index.read_text(encoding="utf8")) if _index.exists() else {}
GAP = 0.25  # seconds between two clips


def parts(text: str) -> list[str] | None:
    """The clips that say exactly this text, or None."""
    text = text.strip()
    if not text:
        return []
    for t in sorted(CLIPS, key=len, reverse=True):
        if text == t or text.startswith(t + " "):
            rest = parts(text[len(t):])
            if rest is not None:
                return [CLIPS[t], *rest]
    return None


def render(text: str) -> bytes | None:
    names = parts(text)
    if not names:
        return None
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        for i, name in enumerate(names):
            with wave.open(str(HERE / name)) as r:
                if i == 0:
                    w.setparams(r.getparams())
                else:
                    w.writeframes(b"\0\0" * int(r.getframerate() * GAP))
                w.writeframes(r.readframes(r.getnframes()))
    return out.getvalue()
