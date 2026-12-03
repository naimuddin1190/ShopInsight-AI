"""Cut one recorded script into clips: python -m pipeline.split_voice recording.wav part

Lines come from docs/voice-script.md, so a clip always carries the exact text it was recorded from.
A recording is refused unless its pauses fit the lines.
"""

import hashlib
import json
import re
import sys
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "backend" / "app" / "voice"


def speech(x: np.ndarray, rate: int, min_gap=0.15):
    """Spoken stretches as (start, end) in seconds."""
    h = rate // 100
    e = np.sqrt((x[:len(x) // h * h].reshape(-1, h).astype(float) ** 2).mean(1))
    loud = np.flatnonzero(e >= np.percentile(e, 98) * 0.03) / 100
    cuts = np.flatnonzero(np.diff(loud) > min_gap)
    return list(zip(loud[np.r_[0, cuts + 1]], loud[np.r_[cuts, len(loud) - 1]] + 0.01))


def split(x, rate, lines):
    """Assign consecutive stretches to lines: length must follow the text, and long pauses fall between lines."""
    seg = speech(x, rate)
    n, m = len(seg), len(lines)
    if n < m:
        raise SystemExit(f"{n} spoken stretches for {m} lines")
    chars = np.array([len(re.sub(r"[^\w]", "", t)) for t in lines], float)
    stops = [len(re.findall(r"[।?!]", t)) - 1 for t in lines]  # a pause is expected after each sentence
    per = sum(b - a for a, b in seg) / chars.sum()
    cost = np.full((m + 1, n + 1), np.inf)
    back = np.zeros((m + 1, n + 1), int)
    cost[0, 0] = 0
    for i in range(1, m + 1):
        for j in range(i, n + 1):
            for k in range(i - 1, j):
                if cost[i - 1, k] == np.inf:
                    continue
                said = sum(b - a for a, b in seg[k:j])
                c = cost[i - 1, k] + np.log(said / (chars[i - 1] * per)) ** 2 + sum(seg[q + 1][0] - seg[q][1] for q in range(k, j - 1))
                c += max(0, stops[i - 1] - (j - k - 1))
                if c < cost[i, j]:
                    cost[i, j], back[i, j] = c, k
    out, j = [], n
    for i in range(m, 0, -1):
        k = back[i, j]
        out.append((seg[k][0], seg[j - 1][1]))
        j = k
    return out[::-1], per


def main(path, part):
    md = (ROOT / "docs" / "voice-script.md").read_text(encoding="utf8")
    lines = re.findall(r"```text\n(.*?)\n```", md, re.S)[int(part) - 1].split("\n\n")
    with wave.open(path) as w:
        rate = w.getframerate()
        assert (w.getnchannels(), w.getsampwidth()) == (1, 2)
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16)
    clips, per = split(x, rate, lines)
    index = OUT / "index.json"
    known = json.loads(index.read_text(encoding="utf8")) if index.exists() else {}
    for t, (a, b) in zip(lines, clips):
        ratio = (b - a) / (len(re.sub(r"[^\w]", "", t)) * per)
        print(f"{a:7.2f} {b:7.2f}  x{ratio:.2f}  {t}")
        if not 0.4 < ratio < 2.5:
            raise SystemExit("length does not fit the text, nothing more saved")
        name = hashlib.sha256(t.encode()).hexdigest()[:16] + ".wav"
        with wave.open(str(OUT / name), "wb") as w:
            w.setnchannels(1), w.setsampwidth(2), w.setframerate(rate)
            w.writeframes(x[max(0, int((a - 0.08) * rate)):int((b + 0.15) * rate)].tobytes())
        known[t] = name
    index.write_text(json.dumps(known, ensure_ascii=False, indent=1), encoding="utf8")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf8")
    main(*sys.argv[1:3])
