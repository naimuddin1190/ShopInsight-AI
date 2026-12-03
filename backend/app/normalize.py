"""Bangla / English / Banglish text normalization. No AI involved."""

from __future__ import annotations

import re
import unicodedata

BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")

NUMBER_WORDS: dict[str, float] = {
    "এক": 1, "দুই": 2, "দু": 2, "তিন": 3, "চার": 4, "পাঁচ": 5, "ছয়": 6, "সাত": 7,
    "আট": 8, "নয়": 9, "দশ": 10, "এগারো": 11, "বারো": 12, "তেরো": 13, "চৌদ্দ": 14,
    "পনেরো": 15, "পনের": 15, "ষোলো": 16, "সতেরো": 17, "আঠারো": 18, "উনিশ": 19,
    "বিশ": 20, "কুড়ি": 20, "পঁচিশ": 25, "ত্রিশ": 30, "তিরিশ": 30, "পঁয়ত্রিশ": 35,
    "চল্লিশ": 40, "পঁয়তাল্লিশ": 45, "পঞ্চাশ": 50, "পঞ্চান্ন": 55, "ষাট": 60,
    "পঁয়ষট্টি": 65, "সত্তর": 70, "পঁচাত্তর": 75, "আশি": 80, "পঁচাশি": 85,
    "নব্বই": 90, "পঁচানব্বই": 95, "দেড়": 1.5, "আড়াই": 2.5,
    "ek": 1, "dui": 2, "tin": 3, "char": 4, "pach": 5, "choy": 6, "shat": 7, "sat": 7,
    "aat": 8, "noy": 9, "dosh": 10, "bish": 20, "trish": 30, "ponchash": 50, "der": 1.5,
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
    "eight": 8, "nine": 9, "ten": 10, "fifteen": 15, "twenty": 20, "thirty": 30,
    "forty": 40, "fifty": 50, "sixty": 60, "seventy": 70, "eighty": 80, "ninety": 90,
}
MULTIPLIERS: dict[str, int] = {
    "শ": 100, "শো": 100, "শত": 100, "sho": 100, "hundred": 100,
    "হাজার": 1000, "hajar": 1000, "hazar": 1000, "thousand": 1000, "k": 1000,
    "লাখ": 100_000, "লক্ষ": 100_000, "lakh": 100_000, "lac": 100_000, "lak": 100_000,
}
ESTIMATE_WORDS = ("প্রায়", "মতো", "মত", "আনুমানিক", "কমবেশি", "around", "about", "approx",
                  "roughly", "pray", "prai", "moto", "motoi", "থেকে", "theke")


def nfc(text: str) -> str:
    # NFC decomposes য় / ড় / ঢ় the same way everywhere, so both spellings compare equal.
    return unicodedata.normalize("NFC", text)


WORDS = {nfc(k): v for k, v in NUMBER_WORDS.items()}
MULTS = {nfc(k): v for k, v in MULTIPLIERS.items()}
_MULT_ALT = "|".join(sorted(map(re.escape, MULTS), key=len, reverse=True))


def tokens(text: str) -> list[str]:
    t = nfc(text).lower().translate(BN_DIGITS)
    t = re.sub(r"(?<=\d),(?=\d)", "", t)
    t = re.sub(r"(\d)\s*[-–—]\s*(\d)", r"\1 থেকে \2", t)
    t = re.sub(r"(\d)([^\d\s.])", r"\1 \2", t)
    out = []
    for tok in re.findall(r"\d+(?:\.\d+)?|[a-z]+|[ঀ-৿]+", t):
        # দুইশ / পাঁচশো
        m = re.fullmatch(rf"(.+?)({_MULT_ALT})", tok)
        if m and m.group(1) in WORDS and tok not in WORDS:
            out += [m.group(1), m.group(2)]
        else:
            out.append(tok)
    return out


def parse_numbers(text: str) -> list[float]:
    """'১০ থেকে ১৫ হাজার' -> [10000, 15000]; 'এক লাখ বিশ হাজার' -> [120000]."""
    groups: list[dict] = []
    cur: dict | None = None
    for tok in tokens(text):
        num = float(tok) if re.fullmatch(r"\d+(?:\.\d+)?", tok) else WORDS.get(tok)
        if num is not None:
            if cur and cur["mult"] and num < cur["last_mult"]:
                cur["total"] += cur["part"]
                cur["part"] = num
                cur["last_mult"], cur["pending"] = cur["mult"], True
            else:
                cur = {"total": 0.0, "part": num, "mult": 0, "last_mult": 0, "pending": False}
                groups.append(cur)
        elif tok in MULTS and cur:
            cur["part"] *= MULTS[tok]
            cur["mult"] = cur["last_mult"] = MULTS[tok]
        else:
            cur = None
    vals = [(g["total"] + g["part"], g["mult"]) for g in groups]
    out = []
    for i, (v, m) in enumerate(vals):
        if not m and i + 1 < len(vals):
            nv, nm = vals[i + 1]
            if nm and v * nm <= nv and re.search("থেকে|theke| to ", " ".join(tokens(text))):
                v *= nm
        out.append(v)
    return out


def is_estimated(text: str) -> bool:
    toks = set(tokens(text))
    return any(nfc(w) in toks for w in ESTIMATE_WORDS) or " to " in text.lower()


def detect_language(text: str) -> str:
    if re.search(r"[ঀ-৿]", text):
        return "bn"
    banglish = {"amar", "dokan", "dokane", "protidin", "jon", "ashe", "taka", "kore", "hoy",
                "bikri", "chal", "dal", "tel", "chini", "ache", "nai", "ji", "theke", "hajar",
                "mudi", "bochor", "beshi", "kinni", "baki", "din", "er", "na"}
    words = re.findall(r"[a-z]+", text.lower())
    return "banglish" if any(w in banglish for w in words) else "en"


def clear_language(text: str) -> str | None:
    """The language to reply in, or None when a bare number or a single name does not say."""
    lang = detect_language(text)
    if lang != "en":
        return "bn"
    words = re.findall(r"[a-z]+", text.lower())
    return "en" if len(words) > 1 or words in (["yes"], ["no"], ["okay"], ["sure"]) else None


def mask_personal(text: str) -> str:
    """Best-effort masking of phone and NID-like numbers before any external call."""
    return re.sub(r"(?<![\d০-৯])\+?[\d০-৯][\d০-৯ -]{8,}[\d০-৯]", "[masked]", text)
