"""Synthetic SAMPLE interviews (is_sample=True). Not market findings.

They run through the real engine with the rules extractor. Run: python -m pipeline.seed
"""

from __future__ import annotations

import random
import uuid
from datetime import datetime, timedelta, timezone

from backend.app import engine as eng
from backend.app.db import Session, init_db
from pipeline import etl

BASE = {"rice": (75, 70), "lentil": (135, 125), "oil": (175, 168), "sugar": (130, 122), "flour": (55, 49),
        "salt": (40, 35), "onion": (90, 80), "potato": (45, 38), "egg": (48, 44)}
BN = {"rice": "চাল", "lentil": "ডাল", "oil": "তেল", "sugar": "চিনি", "flour": "আটা", "salt": "লবণ",
      "onion": "পেঁয়াজ", "potato": "আলু", "egg": "ডিম"}
VARIETY = {"rice": "মিনিকেট", "lentil": "মসুর", "oil": "সয়াবিন", "egg": "লাল ডিম"}


def answers(rng: random.Random, slot: str) -> str:
    p, _, t = slot.partition(".")
    if t == "variety":
        return VARIETY.get(p, "দেশি")
    if t in ("selling", "purchase"):
        sell, buy = BASE[p]
        n = round((sell if t == "selling" else buy) * rng.uniform(0.98, 1.02))
        return rng.choice([f"{n} টাকা", f"{n} taka", f"প্রায় {n} টাকা"])
    pick = lambda n: ", ".join(BN[x] for x in rng.sample(list(BN), n))
    return {
        "shop_type": rng.choice(["মুদি দোকান", "mudi dokan", "মুদি দোকান", "সবজির দোকান"]),
        "years_in_business": f"{rng.randint(2, 25)} বছর",
        "daily_customers": (lambda n: rng.choice([f"প্রায় {n} জন", f"{n} jon", f"{n} থেকে {n + 30} জন"]))(rng.randrange(40, 200, 10)),
        "daily_sales": (lambda n: rng.choice([f"{n} হাজার টাকার মতো", f"{n} থেকে {n + 4} হাজার টাকা"]))(rng.randint(6, 28)),
        "top_products": pick(4), "rising_products": pick(2), "scarce_products": rng.choice([pick(1), "না"]),
        "payment_methods": rng.choice(["নগদ টাকা আর বিকাশ", "ক্যাশ, বিকাশ, নগদ", "cash r bkash", "ক্যাশ"]),
        "gives_credit": rng.choice(["হ্যাঁ দেই", "না"]),
        "challenges": rng.choice(["দাম বেড়ে গেছে", "বাকি আদায় হয় না", "দোকান ভাড়া বেশি", "প্রতিযোগিতা অনেক", "সাপ্লাই ঠিকমতো আসে না"]),
    }[slot]


def seed(n: int = 40) -> None:
    init_db()
    etl.clear_sample()
    rng = random.Random(7)
    districts = ["dhaka", "chattogram", "cumilla", "sylhet", "rajshahi"]
    with Session() as s:
        for k in range(n):
            iv = eng.start(s, f"SAMPLE shop {k + 1}", districts[k % 5], "bn", False, False, is_sample=True)
            at = (datetime.now(timezone.utc) - timedelta(days=rng.randint(0, 60))).isoformat()
            iv.started_at = at
            for _ in range(60):
                if iv.status == "completed":
                    break
                text = "জি" if iv.status == "consent" else answers(rng, iv.current_slot)
                m = eng.save_answer(s, iv, text, str(uuid.uuid4()), "text", None, "answered")
                eng.process(s, iv, m, "answered")
            iv.completed_at = at
        s.commit()


if __name__ == "__main__":
    seed()
    print(etl.run())
