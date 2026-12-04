"""ETL: raw extractions -> staging -> validation/review -> star schema.

Demo version: a full refresh of staging and dw in one transaction, so re-running is idempotent.
Raw tables are read only. Run: python -m pipeline.etl
"""

from __future__ import annotations

import json
import threading

import pandas as pd
from sqlalchemy import Float, Integer, Text, delete, inspect, select

from backend.app import catalog as c
from backend.app import topics as tp
from backend.app.db import EtlRun, Extraction, Interview, ReviewItem, Session, SlotState, engine, init_db, now

TABLES = ["stg_extractions", "dim_date", "dim_shop", "dim_product", "dim_location", "dim_shop_category",
          "fact_interview", "fact_product_price", "fact_market_response", "dim_topic", "fact_topic_answer"]
COLS = {
    "stg_extractions": ["id", "interview_id", "slot", "kind", "value", "quote", "status", "warnings"],
    "dim_date": ["date_key", "day", "month", "year"],
    "dim_shop": ["shop_key", "shop_name", "is_sample"],
    "dim_product": ["product_key", "name_bn", "name_en"],
    "dim_location": ["location_key", "district_bn", "district_en"],
    "dim_shop_category": ["category_key", "name_bn", "name_en"],
    "fact_interview": ["interview_id", "date_key", "shop_key", "location_key", "category_key", "customers_min",
                       "customers_max", "sales_min", "sales_max", "years", "answered_slots", "total_slots", "is_sample"],
    "fact_product_price": ["interview_id", "date_key", "shop_key", "location_key", "category_key", "product_key",
                           "unit", "price_type", "price_min", "price_max", "price_mid", "is_estimated", "is_sample"],
    "fact_market_response": ["interview_id", "date_key", "shop_key", "location_key", "category_key", "topic",
                             "option_key", "response_count", "is_sample"],
    # Every researcher-written topic: one row per answer, or per chosen option.
    "dim_topic": ["topic_id", "title_bn", "title_en", "builtin"],
    "fact_topic_answer": ["interview_id", "topic_id", "date_key", "location_key", "question_key", "kind", "option_key",
                          "value_min", "value_max", "value_text", "is_estimated", "is_sample"],
}
TOPICS = {"top_products": "popular", "rising_products": "rising", "scarce_products": "scarce",
          "payment_methods": "payment", "challenges": "challenge"}


def shop_key(iv: Interview) -> str:
    return f"{iv.district}:{iv.shop_name.strip().lower()}"


NUMERIC = {"customers_min", "customers_max", "sales_min", "sales_max", "years", "price_min", "price_max", "price_mid",
           "value_min", "value_max"}
INTEGER = {"day", "month", "year", "is_sample", "is_estimated", "answered_slots", "total_slots", "response_count", "builtin"}
_lock = threading.Lock()


def run() -> dict:
    with _lock:
        return _locked_run()


def _locked_run() -> dict:
    init_db()
    with Session() as s:
        r = EtlRun(status="running", steps=[])
        s.add(r)
        s.commit()
        rid = r.id
    try:
        steps = _run()
        status, err = "success", None
    except Exception as e:
        steps, status, err = [], "failed", f"{type(e).__name__}: {e}"
    with Session() as s:
        r = s.get(EtlRun, rid)
        r.status, r.steps, r.error, r.finished_at = status, steps, err, now()
        s.commit()
        return {"id": rid, "status": status, "steps": steps, "error": err}


def _run() -> list[dict]:
    steps = []

    def step(name, rows_in, rows_out, review=0):
        steps.append({"name": name, "rows_in": rows_in, "rows_out": rows_out, "review": review})

    with Session() as s:
        # 1 extract: completed interviews only
        ivs = {i.id: i for i in s.scalars(select(Interview).where(Interview.status == "completed", Interview.excluded.is_(False)))}
        raw = [e for e in s.scalars(select(Extraction).order_by(Extraction.created_at)) if e.interview_id in ivs]
        slot_rows = list(s.scalars(select(SlotState)))
        topics = {t.id: t for t in s.scalars(select(tp.Topic))}
        shop = lambda i: (i.topic_id or tp.SHOP) == tp.SHOP  # noqa: E731
        written = {(t.id, q["key"]): q["kind"] for t in topics.values() for q in t.questions}
        step("extract", len(raw), len(raw))

        # 2 clean: newest value per interview and slot
        latest = {(e.interview_id, e.slot): e for e in raw}
        ext = list(latest.values())
        step("clean", len(raw), len(ext))

        # 3 validate
        reviews: list[tuple[str, str, str, str]] = []
        for e in ext:
            if e.status == "needs_review":
                reviews.append((e.interview_id, e.id, "extraction:" + ",".join(e.warnings or []), e.quote))
        prices = [{"iv": e.interview_id, "id": e.id, "p": e.slot.split(".")[0], "t": e.slot.split(".")[1],
                   "unit": e.value["unit"], "mid": (e.value["minimum"] + e.value["maximum"]) / 2, "q": e.quote}
                  for e in ext if e.slot.endswith((".selling", ".purchase")) and "minimum" in e.value]
        df = pd.DataFrame(prices, columns=["iv", "id", "p", "t", "unit", "mid", "q"])
        for (iv, p, unit), g in df.groupby(["iv", "p", "unit"]):
            m = dict(zip(g["t"], g["mid"]))
            if "selling" in m and "purchase" in m and m["purchase"] > m["selling"]:
                for _, x in g.iterrows():
                    reviews.append((iv, x["id"], "purchase_above_selling", f"{m['purchase']:g} > {m['selling']:g}"))
        # Sample and real data never share a distribution.
        df["sample"] = [ivs[i].is_sample for i in df["iv"]]
        for _, g in df.groupby(["sample", "p", "unit", "t"]):
            if len(g) >= 8:
                q1, q3 = g["mid"].quantile([0.25, 0.75])
                lo, hi = q1 - 3 * (q3 - q1), q3 + 3 * (q3 - q1)
                for _, x in g[(g["mid"] < lo) | (g["mid"] > hi)].iterrows():
                    reviews.append((x["iv"], x["id"], "price_outlier", x["q"]))
        seen: dict[tuple, str] = {}
        dup_ids: set[str] = set()
        for i in sorted(ivs.values(), key=lambda x: x.started_at):
            k = (i.topic_id or tp.SHOP, shop_key(i), i.started_at[:10])
            if k in seen:
                dup_ids.add(i.id)
                reviews.append((i.id, i.id, "duplicate_interview", i.shop_name))
            seen.setdefault(k, i.id)

        existing = {(x.ref, x.rule): x for x in s.scalars(select(ReviewItem))}
        for iv, ref, rule, detail in reviews:
            if (ref, rule) not in existing:
                item = ReviewItem(interview_id=iv, ref=ref, rule=rule, detail=detail)
                s.add(item)
                existing[(ref, rule)] = item
        live = {(ref, rule) for _, ref, rule, _ in reviews}
        for k, item in list(existing.items()):  # drop only undecided flags that no longer apply
            if k not in live and item.decision is None:
                s.delete(item)
                del existing[k]
        s.flush()
        blocked = {k[0] for k in live if existing[k].decision != "accept"}
        good = [e for e in ext if e.id not in blocked and e.interview_id not in blocked and "unparsed" not in e.value]
        step("validate", len(ext), len(good), len(ext) - len(good))

        # 4 transform + 5 load
        kinds = {k: kd for k, kd, _, _ in c.BASE_SLOTS + c.END_SLOTS}
        out: dict[str, list[dict]] = {t: [] for t in TABLES}
        for e in ext:
            t_id = ivs[e.interview_id].topic_id or tp.SHOP
            kind = (kinds.get(e.slot) or ("text" if e.slot.endswith(".variety") else "price")) if t_id == tp.SHOP                 else written.get((t_id, e.slot), "text")
            out["stg_extractions"].append({"id": e.id, "interview_id": e.interview_id, "slot": e.slot, "kind": kind,
                                           "value": json.dumps(e.value, ensure_ascii=False), "quote": e.quote,
                                           "status": "review" if e.id in blocked else "accepted",
                                           "warnings": ",".join(e.warnings or [])})
        out["dim_product"] = [{"product_key": k, "name_bn": v[0], "name_en": v[1]} for k, v in c.PRODUCTS.items()]
        out["dim_location"] = [{"location_key": k, "district_bn": v[0], "district_en": v[1]} for k, v in c.DISTRICTS.items()]
        out["dim_shop_category"] = [{"category_key": "unknown", "name_bn": "অজানা", "name_en": "Unknown"}] + [
            {"category_key": k, "name_bn": v[0], "name_en": v[1]} for k, v in c.SHOP_TYPES.items()]
        by_iv: dict[str, dict[str, Extraction]] = {}
        for e in good:
            by_iv.setdefault(e.interview_id, {})[e.slot] = e
        out["dim_topic"] = [{"topic_id": t.id, "title_bn": t.title_bn, "title_en": t.title_en, "builtin": int(t.builtin)}
                            for t in topics.values()]
        dates, shops = {}, {}
        for i in ivs.values():
            if i.id in blocked:
                continue
            vals = by_iv.get(i.id, {})
            d = i.started_at[:10]
            dates[d] = {"date_key": d, "day": int(d[8:]), "month": int(d[5:7]), "year": int(d[:4])}
            if not shop(i):
                row = {"interview_id": i.id, "topic_id": i.topic_id, "date_key": d, "location_key": i.district,
                       "is_sample": int(i.is_sample), "option_key": None, "value_min": None, "value_max": None,
                       "value_text": None, "is_estimated": 0}
                for slot, e in vals.items():
                    kind, v = written.get((i.topic_id, slot)), e.value
                    if kind is None:
                        continue
                    base = {**row, "question_key": slot, "kind": kind}
                    if kind in ("choice", "multi"):
                        for o in dict.fromkeys(v.get("items") or [v.get("item")]):
                            out["fact_topic_answer"].append({**base, "option_key": o})
                    elif kind == "yesno":
                        out["fact_topic_answer"].append({**base, "option_key": "yes" if v.get("answer") else "no"})
                    elif kind in ("amount", "taka"):
                        out["fact_topic_answer"].append({**base, "value_min": v["minimum"], "value_max": v["maximum"],
                                                         "is_estimated": int(bool(v.get("is_estimated")))})
                    else:
                        out["fact_topic_answer"].append({**base, "value_text": v.get("text")})
                continue
            shops[shop_key(i)] = {"shop_key": shop_key(i), "shop_name": i.shop_name, "is_sample": int(i.is_sample)}
            base = {"interview_id": i.id, "date_key": d, "shop_key": shop_key(i), "location_key": i.district,
                    "category_key": vals["shop_type"].value["item"] if "shop_type" in vals else "unknown",
                    "is_sample": int(i.is_sample)}

            def get(slot, f):
                return vals[slot].value.get(f) if slot in vals else None
            mine = {x.slot: x for x in slot_rows if x.interview_id == i.id}
            total = len(c.slots_for({k: x.value for k, x in mine.items()}))
            out["fact_interview"].append({**base, "customers_min": get("daily_customers", "minimum"),
                                          "customers_max": get("daily_customers", "maximum"),
                                          "sales_min": get("daily_sales", "minimum"), "sales_max": get("daily_sales", "maximum"),
                                          "years": get("years_in_business", "minimum"),
                                          "answered_slots": sum(x.status == "answered" for x in mine.values()),
                                          "total_slots": total})
            for slot, e in vals.items():
                if slot.endswith((".selling", ".purchase")):
                    v = e.value
                    out["fact_product_price"].append({**base, "product_key": slot.split(".")[0], "unit": v["unit"],
                                                      "price_type": slot.split(".")[1], "price_min": v["minimum"],
                                                      "price_max": v["maximum"], "price_mid": (v["minimum"] + v["maximum"]) / 2,
                                                      "is_estimated": int(v["is_estimated"])})
                elif slot in TOPICS:
                    for o in dict.fromkeys(e.value["items"]):
                        out["fact_market_response"].append({**base, "topic": TOPICS[slot], "option_key": o, "response_count": 1})
                elif slot == "gives_credit":
                    out["fact_market_response"].append({**base, "topic": "credit", "option_key": "yes" if e.value["answer"] else "no",
                                                        "response_count": 1})
        out["dim_date"], out["dim_shop"] = list(dates.values()), list(shops.values())
        n = sum(len(out[t]) for t in TABLES if t.startswith("fact"))
        step("transform", len(good), n)
        s.commit()
    with engine.begin() as conn:
        for t in TABLES:
            pd.DataFrame(out[t], columns=COLS[t]).to_sql(t, conn, if_exists="replace", index=False,
                                                     dtype={x: Float() if x in NUMERIC else Integer() if x in INTEGER else Text() for x in COLS[t]})
    step("load", n, n)
    return steps


def decide(item_id: str, decision: str) -> bool:
    with Session() as s:
        item = s.get(ReviewItem, item_id)
        if not item:
            return False
        item.decision = decision
        s.commit()
        return True


def clear_sample() -> None:
    from backend.app.db import Consent, Message
    with Session() as s:
        ids = select(Interview.id).where(Interview.is_sample.is_(True))
        for m in (ReviewItem, Extraction, SlotState, Message, Consent):
            s.execute(delete(m).where(m.interview_id.in_(ids)))
        s.execute(delete(Interview).where(Interview.is_sample.is_(True)))
        s.commit()


def ensure_tables() -> None:
    init_db()
    if not inspect(engine).has_table("fact_topic_answer"):
        run()


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))
