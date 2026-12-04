"""Platform analytics for the researcher: how many interviews, where, on what, and what needs attention.

Every figure is counted from stored interviews. Nothing is estimated or filled in: a district with no
interview stays at zero. Trial runs (excluded) never count; sample interviews count only when asked for.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select

from . import catalog as c
from .auth import require_admin
from .db import Interview, ReviewItem, Session, User
from .topics import Topic

P = "/api/v1"
router = APIRouter(dependencies=[Depends(require_admin)])
DHAKA = timezone(timedelta(hours=6))
STALL = timedelta(hours=24)


def _at(x: str | None) -> datetime | None:
    if not x:
        return None
    d = datetime.fromisoformat(x)
    return (d if d.tzinfo else d.replace(tzinfo=timezone.utc)).astimezone(DHAKA)


def _change(now: int | float, prev: int | float) -> dict:
    return {"now": now, "prev": prev}


@router.get(P + "/insights")
def insights(days: int = Query(30, ge=0, le=3650), include_sample: bool = False):
    """days=0 means all time, with no comparison period."""
    with Session() as s:
        q = select(Interview).where(Interview.excluded.is_(False))
        if not include_sample:
            q = q.where(Interview.is_sample.is_(False))
        ivs = list(s.scalars(q))
        topics = {t.id: t for t in s.scalars(select(Topic))}
        users = {u.id: u for u in s.scalars(select(User))}
        review_open = s.scalar(select(func.count()).select_from(ReviewItem).join(Interview, Interview.id == ReviewItem.interview_id)
                               .where(ReviewItem.decision.is_(None), Interview.excluded.is_(False),
                                      *( [] if include_sample else [Interview.is_sample.is_(False)]))) or 0

    now = datetime.now(DHAKA)
    today = now.date()
    start = (today - timedelta(days=days - 1)) if days else None
    prev_start = (start - timedelta(days=days)) if days else None
    day = {i.id: _at(i.started_at).date() for i in ivs}
    cur = [i for i in ivs if not start or day[i.id] >= start]
    prev = [i for i in ivs if start and prev_start <= day[i.id] < start]

    def done(xs):
        return [i for i in xs if i.status == "completed"]

    def rate(xs):
        return round(len(done(xs)) / len(xs), 3) if xs else None

    def joined(lo, hi):
        return sum(1 for u in users.values() if (d := _at(u.created_at)) and (not lo or d.date() >= lo) and (not hi or d.date() < hi))

    kpi = {
        "interviews": _change(len(cur), len(prev)),
        "completed": _change(len(done(cur)), len(done(prev))),
        "people": _change(len({i.user_id for i in cur if i.user_id}), len({i.user_id for i in prev if i.user_id})),
        "new_users": _change(joined(start, None), joined(prev_start, start) if start else 0),
        "districts": _change(len({i.district for i in cur if i.district != "other"}), len({i.district for i in prev if i.district != "other"})),
        "rate": _change(rate(cur), rate(prev)),
    }

    # Interviews per day (or per month for long and all-time views), started and completed.
    first = min((day[i.id] for i in ivs), default=today)
    span_start = start or first
    monthly = (today - span_start).days > 120
    buckets: dict[str, dict] = {}
    d = span_start if not monthly else span_start.replace(day=1)
    while d <= today:
        k = d.strftime("%Y-%m") if monthly else d.isoformat()
        buckets.setdefault(k, {"key": k, "started": 0, "completed": 0})
        d = d + timedelta(days=1)
    for i in cur:
        k = day[i.id].strftime("%Y-%m") if monthly else day[i.id].isoformat()
        if k in buckets:
            buckets[k]["started"] += 1
            buckets[k]["completed"] += i.status == "completed"

    by_topic: dict[str, Counter] = defaultdict(Counter)
    last: dict[str, str] = {}
    for i in cur:
        t = i.topic_id or "shop"
        by_topic[t]["interviews"] += 1
        by_topic[t]["completed"] += i.status == "completed"
        last[t] = max(last.get(t, ""), i.started_at)
    topic_rows = [{"id": k, "title_bn": topics[k].title_bn if k in topics else k, "title_en": topics[k].title_en if k in topics else k,
                   "interviews": v["interviews"], "completed": v["completed"], "last": last[k]}
                  for k, v in by_topic.items()]
    topic_rows.sort(key=lambda r: (-r["interviews"], r["title_en"]))

    dist_all = Counter(i.district for i in cur)
    dist_done = Counter(i.district for i in done(cur))
    districts = [{"key": k, "division": c.DIVISION_OF.get(k, ""), "interviews": dist_all[k], "completed": dist_done[k]} for k in c.DISTRICTS]
    div = Counter()
    for k, v in dist_all.items():
        div[c.DIVISION_OF.get(k, "")] += v
    divisions = [{"key": k, "interviews": div[k]} for k in c.DIVISIONS]

    hours = Counter(_at(i.started_at).hour for i in cur)
    people = Counter(i.user_id for i in cur if i.user_id and i.user_id in users)
    people_done = Counter(i.user_id for i in done(cur) if i.user_id)
    stalled = sorted((i for i in ivs if i.status != "completed" and now - _at(i.started_at) > STALL), key=lambda i: i.started_at, reverse=True)
    small = [r for r in topic_rows if 0 < r["completed"] < 30]

    return {
        "days": days, "start": start.isoformat() if start else None, "today": today.isoformat(), "monthly": monthly,
        "kpi": kpi,
        "series": list(buckets.values()),
        "topics": topic_rows,
        "districts": districts,
        "divisions": divisions,
        "status": [{"key": k, "n": n} for k, n in Counter(i.status for i in cur).most_common()],
        "modes": [{"key": k, "n": n} for k, n in Counter(i.mode or "text" for i in cur).most_common()],
        "languages": [{"key": k, "n": n} for k, n in Counter(i.language_mode or "auto" for i in cur).most_common()],
        "hours": [hours[h] for h in range(24)],
        "people": [{"id": u, "name": users[u].name, "interviews": n, "completed": people_done[u]} for u, n in people.most_common(5)],
        "attention": {
            "review": review_open,
            "stalled_count": len(stalled),
            "stalled": [{"id": i.id, "shop_name": i.shop_name, "district": i.district, "topic_id": i.topic_id or "shop", "started_at": i.started_at}
                        for i in stalled[:5]],
            "small": [{"id": r["id"], "title_bn": r["title_bn"], "title_en": r["title_en"], "completed": r["completed"]} for r in small[:5]],
        },
    }
