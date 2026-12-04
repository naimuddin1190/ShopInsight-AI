from __future__ import annotations

import csv
import hashlib
import io
import logging
import os
import time
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Literal

from .db import DATA, Consent, Extraction, EtlRun, Interview, Message, ReviewItem, Session, SlotState, User, engine

import pandas as pd
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, inspect, or_, select, text, update

from pipeline import etl

from . import auth
from . import catalog as c
from . import engine as eng
from . import insights
from . import live
from . import profile as profiles
from . import topics as tp
from . import voice as voice_clips
from . import workbook
from .auth import Me, require, require_admin

log = logging.getLogger("api")


@asynccontextmanager
async def lifespan(_):
    etl.ensure_tables()
    yield


app = FastAPI(title="Interviewer-Ai (demo)", version="0.2", lifespan=lifespan,
              **({"docs_url": None, "redoc_url": None, "openapi_url": None} if auth.HOSTED else {}))
app.include_router(auth.router)
app.include_router(profiles.router)  # each route checks the person itself
app.include_router(tp.mine)
app.include_router(tp.admin)
app.include_router(insights.router)
# Every data route goes on one of these two, so none can be left unprotected.
api = APIRouter(dependencies=[Depends(require)])  # signed-in people, each limited to their own interviews
admin = APIRouter(dependencies=[Depends(require_admin)])  # the researcher only
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
                   allow_methods=["GET", "POST"], allow_headers=["content-type"])
P = "/api/v1"


@app.get(P + "/health")
def health():
    return {"ok": True}


class StartIn(BaseModel):
    topic_id: str = Field(default=tp.SHOP, max_length=40)
    shop_name: str = Field(min_length=1, max_length=120)
    district: str
    language_mode: Literal["bn", "en", "auto"] = "auto"
    allow_ai: bool = False
    allow_voice: bool = False
    mode: Literal["voice", "text"] = "text"
    voice: Literal["female", "male"] = "female"
    is_adult: bool


class TurnIn(BaseModel):
    client_turn_id: str = Field(min_length=8, max_length=64)
    text: str = Field(default="", max_length=1000)
    stt_draft: str | None = Field(default=None, max_length=1000)
    spoken: str | None = Field(default=None, max_length=2000)  # what the live AI actually said
    input_mode: Literal["text", "voice", "live"] = "text"
    answer_status: Literal["answered", "unknown", "not_applicable", "skipped", "refused"] = "answered"


class CorrectIn(BaseModel):
    slot: str = Field(max_length=60)
    text: str = Field(min_length=1, max_length=300)


class ExcludeIn(BaseModel):
    excluded: bool


class DecisionIn(BaseModel):
    decision: Literal["accept", "reject"]


def topic_brief(s, iv: Interview) -> dict:
    t = eng.topic_of(s, iv)
    return {"id": t.id, "title_bn": t.title_bn, "title_en": t.title_en, "subject_bn": t.subject_bn, "subject_en": t.subject_en,
            "builtin": t.builtin}


def view(s, iv: Interview, degraded=False) -> dict:
    msgs = s.scalars(select(Message).where(Message.interview_id == iv.id).order_by(Message.seq))
    return {"id": iv.id, "status": iv.status, "shop_name": iv.shop_name, "district": iv.district, "topic": topic_brief(s, iv),
            "reply_language": iv.reply_language, "allow_ai": iv.allow_ai, "is_sample": iv.is_sample,
            "started_at": iv.started_at, "completed_at": iv.completed_at, "mode": iv.mode or "text",
            "voice": iv.voice or "female", "excluded": bool(iv.excluded), "progress": eng.progress(s, iv), "ai_degraded": degraded, "guide": eng.guide(s, iv),
            "messages": [{"id": m.id, "role": m.role, "text": m.text, "stt_draft": m.stt_draft,
                          "input_mode": m.input_mode, "language": m.language, "created_at": m.created_at} for m in msgs]}


def get_iv(s, iid: str, me: Me) -> Interview:
    iv = s.get(Interview, iid)
    # Someone else's interview looks exactly like one that does not exist.
    if not iv or not (me.is_admin or (me.user_id and iv.user_id == me.user_id)):
        raise HTTPException(404, "interview_not_found")
    return iv


LABELS = {k: {"bn": v[0], "en": v[1]} for cat in (c.PRODUCTS, c.CHALLENGES, c.SHOP_TYPES, c.DISTRICTS, c.PAYMENTS)
          for k, v in cat.items()}


def daily_limit() -> int:
    return int(os.getenv("INTERVIEWS_PER_DAY") or 5)


def day_ago() -> str:
    return (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()


@api.get(P + "/meta")
def meta():
    return {"ai_configured": bool(os.getenv("GEMINI_API_KEY")), "live": live.available(),
            "districts": [{"key": k, "bn": v[0], "en": v[1], "division": c.DIVISION_OF.get(k, "")} for k, v in c.DISTRICTS.items()],
            "divisions": [{"key": k, "bn": v[0], "en": v[1]} for k, v in c.DIVISIONS.items()],
            "labels": LABELS}


@api.post(P + "/interviews", status_code=201)
def create(body: StartIn, me: Me = Depends(require)):
    if body.district not in c.DISTRICTS:
        raise HTTPException(422, "unknown_district")
    if not body.is_adult:
        raise HTTPException(422, "adult_required")
    if body.mode == "voice" and not body.allow_voice:
        raise HTTPException(422, "voice_consent_required")
    if not body.shop_name.strip():
        raise HTTPException(422, "shop_name_required")
    with Session() as s:
        if body.topic_id not in tp.allowed_ids(s, me):
            raise HTTPException(403, "topic_not_assigned")
        if not me.is_admin and s.scalar(select(func.count()).select_from(Interview).where(
                Interview.user_id == me.user_id, Interview.started_at > day_ago())) >= daily_limit():
            raise HTTPException(429, "daily_limit")  # protects the free AI quota
        if body.language_mode != "auto" and body.language_mode not in tp.languages(s.get(tp.Topic, body.topic_id)):
            raise HTTPException(422, "language_not_written")
        iv = eng.start(s, body.shop_name.strip(), body.district, body.language_mode, body.allow_ai, body.allow_voice,
                       user_id=me.user_id, mode=body.mode, voice=body.voice, topic_id=body.topic_id)
        s.commit()
        return view(s, iv)


def _row(s, i: Interview) -> dict:
    tt = eng.topic_of(s, i)
    return {"id": i.id, "topic_id": tt.id, "topic": {"title_bn": tt.title_bn, "title_en": tt.title_en, "builtin": tt.builtin}, "shop_name": i.shop_name, "district": i.district, "status": i.status, "mode": i.mode or "text",
            "started_at": i.started_at, "completed_at": i.completed_at, "is_sample": i.is_sample,
            "excluded": bool(i.excluded), "progress": eng.progress(s, i)}


def _person(s, iv: Interview) -> dict | None:
    u = s.get(User, iv.user_id) if iv.user_id else None
    return {"name": u.name, "email": u.email} if u else None


@api.get(P + "/my/interviews")
def my_interviews(me: Me = Depends(require)):
    """Interviews this person gave. For the researcher, the ones taken from the admin login."""
    with Session() as s:
        stmt = select(Interview).where(Interview.user_id == me.user_id if me.user_id else Interview.user_id.is_(None),
                                       Interview.is_sample.is_(False)).order_by(Interview.started_at.desc()).limit(50)
        today = s.scalar(select(func.count()).select_from(Interview).where(Interview.user_id == me.user_id, Interview.started_at > day_ago()))
        return {"items": [_row(s, i) for i in s.scalars(stmt)],
                "left_today": None if me.is_admin else max(0, daily_limit() - today)}


_map_cache: dict = {"at": 0.0, "data": None}


@app.get(P + "/public/map")
def public_map():
    """For the login page, so open to anyone: finished interviews per district and their totals. Counts only, never a name,
    shop or answer. Sample and excluded interviews never count. Kept for a minute so a busy page cannot load the database."""
    if _map_cache["data"] is not None and time.monotonic() - _map_cache["at"] < 60:
        return _map_cache["data"]
    real = (Interview.status == "completed", Interview.is_sample.is_(False), Interview.excluded.is_(False))
    with Session() as s:
        rows = dict(s.execute(select(Interview.district, func.count()).where(*real).group_by(Interview.district)).all())
    div = c.DIVISIONS
    data = {"districts": [{"key": k, "bn": v[0], "en": v[1], "division_bn": div[c.DIVISION_OF[k]][0], "division_en": div[c.DIVISION_OF[k]][1],
                           "n": rows.get(k, 0)} for k, v in c.DISTRICTS.items() if k in c.DIVISION_OF]}
    data["total"] = sum(d["n"] for d in data["districts"])
    _map_cache.update(at=time.monotonic(), data=data)
    return data


@admin.get(P + "/interviews")
def list_interviews(include_sample: bool = False, status: str = "", district: str = "", topic: str = "", q: str = Query("", max_length=100),
                    offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100)):
    with Session() as s:
        stmt = select(Interview).outerjoin(User, User.id == Interview.user_id)
        if not include_sample:
            stmt = stmt.where(Interview.is_sample.is_(False))
        if status == "open":
            stmt = stmt.where(Interview.status.in_(("consent", "asking")))
        elif status == "excluded":
            stmt = stmt.where(Interview.excluded.is_(True))
        elif status == "review":
            stmt = stmt.where(Interview.id.in_(select(ReviewItem.interview_id).where(ReviewItem.decision.is_(None))))
        elif status:
            stmt = stmt.where(Interview.status == status)
        if district:
            stmt = stmt.where(Interview.district == district)
        if topic:
            stmt = stmt.where(Interview.topic_id == topic)
        if q.strip():
            stmt = stmt.where(or_(*(x.icontains(q.strip(), autoescape=True) for x in (Interview.shop_name, User.name, User.email))))
        total = s.scalar(select(func.count()).select_from(stmt.subquery()))
        page = list(s.scalars(stmt.order_by(Interview.started_at.desc(), Interview.id).offset(offset).limit(limit)))
        pending = dict(s.execute(select(ReviewItem.interview_id, func.count()).where(
            ReviewItem.decision.is_(None), ReviewItem.interview_id.in_([i.id for i in page])).group_by(ReviewItem.interview_id)).all())
        return {"total": total, "items": [{**_row(s, i), "person": _person(s, i), "review": pending.get(i.id, 0)} for i in page]}


@api.get(P + "/interviews/{iid}")
def detail(iid: str, me: Me = Depends(require)):
    with Session() as s:
        iv = get_iv(s, iid, me)
        d = {**view(s, iv), "answers": eng.summary(s, iv)}
        if not me.is_admin:  # review notes are for the researcher
            d["answers"] = [{**a, "reviews": [], "warnings": []} for a in d["answers"]]
            return d
        d["person"] = _person(s, iv)
        d["consents"] = [{"kind": x.kind, "granted": x.granted, "created_at": x.created_at}
                         for x in s.scalars(select(Consent).where(Consent.interview_id == iid).order_by(Consent.created_at))]
        d["flags"] = [{"id": r.id, "rule": r.rule, "detail": r.detail, "decision": r.decision}
                      for r in s.scalars(select(ReviewItem).where(ReviewItem.interview_id == iid, ReviewItem.ref == iid))]
        d["extractions"] = [{"slot": e.slot, "value": e.value, "quote": e.quote, "status": e.status,
                             "warnings": e.warnings, "provider": e.provider, "confidence": e.confidence}
                            for e in s.scalars(select(Extraction).where(Extraction.interview_id == iid).order_by(Extraction.created_at))]
        return d


@api.post(P + "/interviews/{iid}/turns")
def turn(iid: str, body: TurnIn, me: Me = Depends(require)):
    with Session() as s:
        iv = get_iv(s, iid, me)
        old = s.scalar(select(Message).where(Message.interview_id == iid, Message.client_turn_id == body.client_turn_id))
        if old:
            if old.text != body.text.strip():
                raise HTTPException(409, "turn_id_reused")
            later = s.scalar(select(func.count()).select_from(Message).where(Message.interview_id == iid, Message.seq > old.seq))
            if later:
                return view(s, iv)
            return _process(s, iv, old, body.answer_status)  # a crash happened after the raw save
        if iv.status not in ("consent", "asking"):
            raise HTTPException(409, "interview_closed")
        txt = body.text.strip()
        if body.answer_status == "answered" and not txt:
            raise HTTPException(422, "empty_answer")
        if body.spoken:
            asked = s.scalar(select(Message).where(Message.interview_id == iid, Message.role == "ai").order_by(Message.seq.desc()).limit(1))
            asked.stt_draft, asked.input_mode = body.spoken.strip(), "live"  # the planned text stays as it was
        msg = eng.save_answer(s, iv, txt, body.client_turn_id, body.input_mode, body.stt_draft, body.answer_status)
        s.commit()  # raw answer is safe before any AI call
        return _process(s, iv, msg, body.answer_status)


def _process(s, iv, msg, status):
    degraded = eng.process(s, iv, msg, status)
    s.commit()
    if iv.status == "completed":
        etl.run()
    return view(s, iv, degraded)


@api.post(P + "/interviews/{iid}/correct")
def correct(iid: str, body: CorrectIn, me: Me = Depends(require)):
    with Session() as s:
        iv = get_iv(s, iid, me)
        if iv.status != "completed":
            raise HTTPException(409, "interview_not_finished")
        n = s.scalar(select(func.count()).select_from(Message).where(Message.interview_id == iid, Message.input_mode == "correction"))
        if n >= eng.MAX_CORRECTIONS:
            raise HTTPException(429, "too_many_attempts")
        if not body.text.strip() or not eng.correct(s, iv, body.slot, body.text.strip(), me.is_admin and iv.user_id != me.user_id):
            raise HTTPException(422, "not_understood")
        s.commit()
    etl.run()
    return {"ok": True}


_tokens: dict[str, list[float]] = {}


def _token_allowed(user_id: str) -> bool:
    """Reconnecting is normal, dozens of connections an hour are not."""
    cutoff = time.monotonic() - 3600
    mine = _tokens[user_id] = [t for t in _tokens.get(user_id, []) if t > cutoff]
    if len(mine) >= 30:
        return False
    mine.append(time.monotonic())
    return True


@api.post(P + "/interviews/{iid}/live-token")
def live_token(iid: str, me: Me = Depends(require)):
    with Session() as s:
        iv = get_iv(s, iid, me)
        if not live.available():
            raise HTTPException(503, "live_unavailable")
        stt = s.scalar(select(Consent).where(Consent.interview_id == iid, Consent.kind == "cloud_stt"))
        if not iv.allow_ai or not (stt and stt.granted):
            raise HTTPException(403, "consent_required")
        if iv.status not in ("consent", "asking"):
            raise HTTPException(409, "interview_closed")
        msgs = list(s.scalars(select(Message).where(Message.interview_id == iid).order_by(Message.seq)))
        question, first, lang = next(m.text for m in reversed(msgs) if m.role == "ai"), iv.status == "consent", iv.language_mode
        voice = iv.voice
        if iv.status == "asking" and iv.current_slot:  # the bare question, without the reaction to the typed answer before it
            slot = next((x for x in eng.all_slots(s, iv, eng.states(s, iv)) if x[0] == iv.current_slot), None)
            plain = slot and eng.qtext(slot, iv.reply_language)
            question = plain if plain and question.endswith(plain) else question
        guide = eng.guide(s, iv)
        t = eng.topic_of(s, iv)
        topic = None if t.builtin else {k: getattr(t, k) for k in ("title_bn", "title_en", "intro_bn", "intro_en", "subject_bn", "subject_en", "questions")}
    if not me.is_admin and not _token_allowed(me.user_id):
        raise HTTPException(429, "too_many_attempts")
    try:
        return {"token": live.create_token(question, first, lang, voice, topic, guide), "model": live.model()}
    except Exception as e:
        log.warning("live token failed: %s", type(e).__name__)
        raise HTTPException(503, "live_unavailable")


@api.get(P + "/interviews/{iid}/messages/{mid}/audio")
async def audio(iid: str, mid: str, me: Me = Depends(require)):
    with Session() as s:
        male = get_iv(s, iid, me).voice == "male"
        m = s.get(Message, mid)
        if not m or m.interview_id != iid or m.role != "ai":
            raise HTTPException(404, "not_found")
        t = m.text
    bn = any("ঀ" <= ch <= "৿" for ch in t)
    if male and (recorded := voice_clips.render(t)):  # the recordings are a man's voice
        return Response(recorded, media_type="audio/wav", headers={"Cache-Control": "private, max-age=86400"})
    voice = (("bn-BD-PradeepNeural" if bn else "en-US-GuyNeural") if male
             else ("bn-BD-NabanitaNeural" if bn else "en-US-JennyNeural"))
    folder = DATA / "tts"
    folder.mkdir(exist_ok=True)
    path = folder / (hashlib.sha256(f"{voice}|{t}".encode()).hexdigest() + ".mp3")
    if not path.exists():
        import asyncio

        import edge_tts
        tmp = path.with_suffix(f".{mid}.part")
        try:
            await asyncio.wait_for(edge_tts.Communicate(t, voice).save(str(tmp)), 15)
            tmp.replace(path)
        except Exception:
            tmp.unlink(missing_ok=True)
            raise HTTPException(503, "tts_unavailable")
    return FileResponse(path, media_type="audio/mpeg")


def q(sql: str, **kw) -> list[dict]:
    df = pd.read_sql(text(sql), engine, params=kw)
    return df.astype(object).where(df.notna(), None).to_dict("records")


@admin.get(P + "/analytics")
def analytics(include_sample: bool = False):
    f = {"smp": 1 if include_sample else 0}
    w = "is_sample <= :smp"
    with Session() as s:
        stmt = select(Interview).where(Interview.excluded.is_(False), Interview.topic_id == tp.SHOP)
        ivs = s.scalars(stmt if include_sample else stmt.where(Interview.is_sample.is_(False))).all()
        ids = {i.id for i in ivs}
        pending = [x for x in s.scalars(select(ReviewItem).where(ReviewItem.decision.is_(None))) if x.interview_id in ids]
    responses = lambda topic: q(f"select option_key as key, count(distinct shop_key) as shops from fact_market_response "
                                f"where topic=:t and {w} group by option_key order by shops desc, key", t=topic, **f)
    fi = q(f"select count(distinct shop_key) as shops, count(distinct location_key) as locations, "
           f"sum(answered_slots)*1.0/nullif(sum(total_slots),0) as completeness from fact_interview where {w}", **f)[0]
    raw = pd.read_sql(text(f"select * from fact_product_price where {w}"), engine, params=f)
    prices, geo = [], []
    if len(raw):
        # One (latest) price per shop, product, unit and type, so repeat visits are not double-counted.
        raw = raw.sort_values("date_key").drop_duplicates(["shop_key", "product_key", "unit", "price_type"], keep="last")
        for (p, u), g in raw.groupby(["product_key", "unit"]):
            sell, buy = g[g.price_type == "selling"], g[g.price_type == "purchase"]
            prices.append({"key": p, "unit": u, "selling": float(sell.price_mid.median()) if len(sell) else None,
                           "purchase": float(buy.price_mid.median()) if len(buy) else None,
                           "n_selling": len(sell), "n_purchase": len(buy),
                           "estimated": int(g.is_estimated.sum())})
        for (p, u, l), g in raw[raw.price_type == "selling"].groupby(["product_key", "unit", "location_key"]):
            geo.append({"product": p, "unit": u, "district": l, "median": float(g.price_mid.median()),
                        "min": float(g.price_min.min()), "max": float(g.price_max.max()), "n": len(g)})
    return {"overview": {"interviews": len(ivs), "completed": sum(i.status == "completed" for i in ivs),
                         "open": sum(i.status in ("consent", "asking") for i in ivs),
                         "declined": sum(i.status == "declined" for i in ivs), "shops": fi["shops"],
                         "locations": fi["locations"], "completeness": None if fi["completeness"] is None else float(fi["completeness"]), "review": len(pending)},
            "popular": responses("popular"), "rising": responses("rising"), "scarce": responses("scarce"),
            "payments": responses("payment"), "challenges": responses("challenge"), "credit": responses("credit"),
            "districts": q(f"select location_key as key, count(distinct shop_key) as shops from fact_interview where {w} "
                           "group by location_key order by shops desc, key", **f),
            "prices": sorted(prices, key=lambda x: -x["n_selling"]), "geo": geo,
            "labels": LABELS}


@admin.get(P + "/topics/{tid}/report")
def topic_report(tid: str, include_sample: bool = False):
    """A written topic, question by question, from the checked data only. Counts are of people, not of mentions."""
    with Session() as s:
        t = s.get(tp.Topic, tid)
        if not t or t.builtin:
            raise HTTPException(404, "not_found")
        stmt = select(Interview).where(Interview.excluded.is_(False), Interview.topic_id == tid)
        ivs = s.scalars(stmt if include_sample else stmt.where(Interview.is_sample.is_(False))).all()
        ids = {i.id for i in ivs if i.status == "completed"}
        pending = s.scalar(select(func.count()).select_from(ReviewItem).where(ReviewItem.decision.is_(None),
                                                                                ReviewItem.interview_id.in_(ids))) if ids else 0
        statuses: dict[str, dict[str, int]] = {}
        for st in s.scalars(select(SlotState).where(SlotState.interview_id.in_(ids))) if ids else []:
            statuses.setdefault(st.slot, {}).setdefault(st.status, 0)
            statuses[st.slot][st.status] += 1
        questions, lang = t.questions, tp.languages(t)
    rows = pd.DataFrame(q("select * from fact_topic_answer where topic_id=:t and is_sample <= :smp", t=tid, smp=int(include_sample)),
                        columns=etl.COLS["fact_topic_answer"])
    rows = rows[rows.interview_id.isin(ids)]
    out = []
    for qn in questions:
        g = rows[rows.question_key == qn["key"]]
        item = {"key": qn["key"], "kind": qn["kind"], "bn": qn["bn"], "en": qn["en"], "people": int(g.interview_id.nunique()),
                "statuses": statuses.get(qn["key"], {})}
        if qn["kind"] in ("choice", "multi", "yesno"):
            keys = [o["key"] for o in qn["options"]] if qn["kind"] != "yesno" else ["yes", "no"]
            n_ = g.groupby("option_key").interview_id.nunique().to_dict()
            item["options"] = [{"key": k, **({"bn": o["bn"], "en": o["en"]} if (o := next((x for x in qn["options"] if x["key"] == k), None)) else {}),
                                "people": int(n_.get(k, 0))} for k in keys]
        elif qn["kind"] in ("amount", "taka"):
            mid = (g.value_min + g.value_max) / 2
            item["stats"] = None if g.empty else {"median": float(mid.median()), "min": float(g.value_min.min()), "max": float(g.value_max.max()),
                                                  "mean": float(mid.mean()), "estimated": int(g.is_estimated.sum())}
        else:
            item["texts"] = [{"interview_id": r.interview_id, "text": r.value_text} for r in g.sort_values("date_key", ascending=False).head(100).itertuples()]
        out.append(item)
    districts = pd.Series([i.district for i in ivs if i.id in ids]).value_counts().to_dict()
    by_day = pd.Series([i.started_at[:10] for i in ivs if i.id in ids]).value_counts().sort_index().to_dict()
    return {"topic": {"id": tid, "title_bn": t.title_bn, "title_en": t.title_en, "intro_bn": t.intro_bn, "intro_en": t.intro_en,
                      "subject_bn": t.subject_bn, "subject_en": t.subject_en, "languages": lang},
            "overview": {"interviews": len(ivs), "completed": len(ids), "open": sum(i.status in ("consent", "asking") for i in ivs),
                         "declined": sum(i.status == "declined" for i in ivs), "review": pending,
                         "voice": sum(i.mode == "voice" for i in ivs if i.id in ids)},
            "districts": [{"key": k, "people": int(v)} for k, v in districts.items()],
            "days": [{"day": k, "people": int(v)} for k, v in by_day.items()],
            "questions": out, "labels": LABELS}


@admin.get(P + "/etl/runs")
def runs():
    with Session() as s:
        return [{"id": r.id, "status": r.status, "steps": r.steps, "error": r.error, "started_at": r.started_at, "finished_at": r.finished_at}
                for r in s.scalars(select(EtlRun).order_by(EtlRun.started_at.desc()).limit(20))]


@admin.get(P + "/etl/overview")
def etl_overview():
    """Row counts at every layer, for the pipeline picture: raw tables, staging, and the star schema."""
    raw = {"interviews": Interview, "messages": Message, "extractions": Extraction, "slot_states": SlotState, "review_items": ReviewItem}
    with Session() as s:
        counts = {k: s.scalar(select(func.count()).select_from(m)) or 0 for k, m in raw.items()}
        reviews = [{"rule": r.split(":")[0], "decision": d or "open", "n": n}
                   for r, d, n in s.execute(select(ReviewItem.rule, ReviewItem.decision, func.count()).group_by(ReviewItem.rule, ReviewItem.decision))]
    have = set(inspect(engine).get_table_names())
    tables = {}
    with engine.connect() as conn:
        for t in etl.TABLES:
            tables[t] = conn.execute(text(f'select count(*) from "{t}"')).scalar() if t in have else 0  # names come from etl.TABLES only
    return {"raw": counts, "tables": tables, "columns": etl.COLS, "reviews": reviews}



@admin.post(P + "/etl/trigger")
def trigger():
    return etl.run()


@admin.get(P + "/review-items")
def review(include_sample: bool = False):
    with Session() as s:
        stmt = select(ReviewItem, Interview).join(Interview, Interview.id == ReviewItem.interview_id).where(
            ReviewItem.decision.is_(None), Interview.excluded.is_(False)).order_by(ReviewItem.created_at.desc())
        if not include_sample:
            stmt = stmt.where(Interview.is_sample.is_(False))
        rows = s.execute(stmt).all()
        slots = dict(s.execute(select(Extraction.id, Extraction.slot).where(Extraction.id.in_([r.ref for r, _ in rows]))).all())
        return [{"id": r.id, "rule": r.rule, "detail": r.detail, "slot": slots.get(r.ref), "shop_name": i.shop_name, "interview_id": i.id,
                 "is_sample": i.is_sample} for r, i in rows]


@admin.post(P + "/review-items/{rid}/decision")
def decision(rid: str, body: DecisionIn):
    if not etl.decide(rid, body.decision):
        raise HTTPException(404, "not_found")
    etl.run()
    return {"ok": True}


@admin.get(P + "/reports/prices.csv")
def prices_csv(include_sample: bool = False):
    rows = q("select f.date_key, l.district_en, p.name_en, p.name_bn, f.price_type, f.unit, f.price_min, f.price_max, "
             "f.is_estimated, f.is_sample from fact_product_price f join dim_product p using(product_key) "
             "join dim_location l using(location_key) where f.is_sample <= :smp order by 1,2,3", smp=int(include_sample))
    return _csv(rows, "interviewer-ai-prices.csv")


def _safe(v):
    """A shopkeeper's words must never run as a formula in a spreadsheet."""
    return "'" + v if isinstance(v, str) and v[:1] in ("=", "+", "-", "@", "\t", "\r") else v


def _csv(rows: list[dict], name: str) -> Response:
    buf = io.StringIO()
    wr = csv.DictWriter(buf, fieldnames=list(dict.fromkeys(k for r in rows for k in r)) or ["empty"])
    wr.writeheader()
    wr.writerows([{k: _safe(v) for k, v in r.items()} for r in rows])
    return Response("﻿" + buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"content-disposition": f"attachment; filename={name}"})


def _plain(v: dict | None, opts: dict | None = None) -> str:
    """One answer as text for a spreadsheet cell."""
    if not v:
        return ""
    lab = lambda k: opts[k]["bn"] if opts and k in opts else LABELS[k]["bn"] if k in LABELS else k  # noqa: E731
    if v.get("minimum") is not None:
        lo, hi = v["minimum"], v["maximum"]
        return (f"{lo:g}" if lo == hi else f"{lo:g} - {hi:g}") + (f" / {v['unit']}" if v.get("unit") else "")
    if "items" in v:
        return ", ".join(lab(x) for x in v["items"])
    if "item" in v:
        return lab(v["item"])
    if "answer" in v:
        return "হ্যাঁ" if v["answer"] else "না"
    return v.get("text") or v.get("unparsed") or ""


@admin.get(P + "/reports/interviews.csv")
def interviews_csv(include_sample: bool = False, topic: str = tp.SHOP):
    with Session() as s:
        t = s.get(tp.Topic, topic)
        if not t:
            raise HTTPException(404, "not_found")
        stmt = select(Interview).where(Interview.excluded.is_(False), Interview.status == "completed",
                                       Interview.topic_id == topic).order_by(Interview.started_at)
        if not include_sample:
            stmt = stmt.where(Interview.is_sample.is_(False))
        rows = []
        for iv in s.scalars(stmt.limit(2000)):
            row = {"id": iv.id, "date": iv.started_at[:10], (t.subject_bn or "shop") if not t.builtin else "shop": iv.shop_name,
                   "district": LABELS[iv.district]["bn"], "mode": iv.mode, "is_sample": int(iv.is_sample)}
            for a in eng.summary(s, iv):
                ok = a["status"] == "answered"
                col = a["slot"] if t.builtin else a["question"]
                row[col] = _plain(a["value"], a.get("options")) if ok else f"[{a['status']}]"
            rows.append(row)
    return _csv(rows, "interviewer-ai-interviews.csv" if t.builtin else f"topic-{t.id[:8]}-interviews.csv")


@admin.get(P + "/reports/interviews.xlsx")
def interviews_xlsx(include_sample: bool = False, topic: str = tp.SHOP):
    """The same interviews as the CSV, as an organised Excel workbook."""
    with Session() as s:
        t = s.get(tp.Topic, topic)
        if not t:
            raise HTTPException(404, "not_found")
        data = workbook.build(s, t, include_sample, LABELS)
    name = "interviewer-ai-survey.xlsx" if t.builtin else f"interviewer-ai-topic-{t.id[:8]}.xlsx"
    return Response(data, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"content-disposition": f"attachment; filename={name}"})


@admin.post(P + "/interviews/{iid}/exclude")
def exclude(iid: str, body: ExcludeIn, me: Me = Depends(require)):
    with Session() as s:
        iv = get_iv(s, iid, me)
        iv.excluded = body.excluded
        s.commit()
        done = iv.status == "completed"
    if done:
        etl.run()
    return {"ok": True}


@admin.post(P + "/interviews/{iid}/delete")
def delete_interview(iid: str, me: Me = Depends(require)):
    """For a shopkeeper who withdraws. Removes the interview and everything derived from it."""
    with Session() as s:
        get_iv(s, iid, me)
        _drop(s, [iid])
        s.commit()
    etl.run()
    return {"ok": True}


def _drop(s, ids: list[str]) -> None:
    """Removes interviews and everything derived from them."""
    for m in (ReviewItem, Extraction, SlotState, Message, Consent):
        s.execute(delete(m).where(m.interview_id.in_(ids)))
    s.execute(delete(Interview).where(Interview.id.in_(ids)))


@admin.get(P + "/users")
def users():
    """Every account with what the researcher needs to see. Never a password or its hash."""
    with Session() as s:
        counts: dict[str, dict] = {}
        for uid_, status, t_id, n_ in s.execute(select(Interview.user_id, Interview.status, Interview.topic_id, func.count())
                                                 .group_by(Interview.user_id, Interview.status, Interview.topic_id)).all():
            c_ = counts.setdefault(uid_, {"interviews": 0, "completed": 0, "topics": {}})
            c_["interviews"] += n_
            c_["completed"] += n_ if status == "completed" else 0
            c_["topics"][t_id or tp.SHOP] = c_["topics"].get(t_id or tp.SHOP, 0) + n_
        last = dict(s.execute(select(Interview.user_id, func.max(Interview.started_at)).group_by(Interview.user_id)).all())
        pics = dict(s.execute(select(profiles.UserPhoto.user_id, profiles.UserPhoto.version)).all())
        stamp = datetime.now(timezone.utc).isoformat()
        devices = dict(s.execute(select(auth.AuthSession.user_id, func.count()).where(auth.AuthSession.expires_at > stamp)
                                 .group_by(auth.AuthSession.user_id)).all())
        assigned: dict[str, list[str]] = {}
        for ut in s.scalars(select(tp.UserTopic)):
            assigned.setdefault(ut.user_id, []).append(ut.topic_id)
        defaults = list(s.scalars(select(tp.Topic.id).where(tp.Topic.is_default.is_(True), tp.Topic.archived.is_(False))))
        admins = auth.admin_emails()
        out = []
        for u in s.scalars(select(User).order_by(User.created_at.desc()).limit(500)):
            c_ = counts.get(u.id, {"interviews": 0, "completed": 0, "topics": {}})
            out.append({"id": u.id, "name": u.name, "email": u.email, "photo": pics.get(u.id), "created_at": u.created_at,
                        "last_login_at": u.last_login_at, "last_interview_at": last.get(u.id), "has_password": bool(u.password_hash),
                        "is_admin": u.email.lower() in admins, "devices": devices.get(u.id, 0), **c_,
                        "topic_ids": assigned.get(u.id, []), "uses_default": u.id not in assigned, "default_ids": defaults})
        return out


@admin.get(P + "/users/{user_id}/report")
def user_report(user_id: str):
    """One person: their account and every interview they gave, with the checked answers."""
    account = next((u for u in users() if u["id"] == user_id), None)
    if not account:
        raise HTTPException(404, "not_found")
    with Session() as s:
        ivs = s.scalars(select(Interview).where(Interview.user_id == user_id).order_by(Interview.started_at.desc()).limit(100))
        items = []
        for iv in ivs:
            answers = [{k: a[k] for k in ("slot", "section", "kind", "options", "question", "status", "value", "quote")}
                       for a in eng.summary(s, iv)] if iv.status in ("completed", "asking") else []
            items.append({**_row(s, iv), "topic": topic_brief(s, iv), "answers": answers})
    return {"account": account, "interviews": items}


class DeleteUserIn(BaseModel):
    interviews: Literal["keep", "delete"] = "keep"


@admin.post(P + "/users/{user_id}/delete")
def delete_user(user_id: str, body: DeleteUserIn, me: Me = Depends(require)):
    """The researcher removes an account. Its interviews stay as research data pointing to nobody,
    unless the researcher chose to remove them too. An admin account is never removed this way."""
    with Session() as s:
        u = s.get(User, user_id)
        if not u:
            raise HTTPException(404, "not_found")
        if u.email.lower() in auth.admin_emails() or user_id == me.user_id:
            raise HTTPException(409, "admin_account")
        ids = list(s.scalars(select(Interview.id).where(Interview.user_id == user_id)))
        if body.interviews == "delete":
            _drop(s, ids)
        else:
            s.execute(update(Interview).where(Interview.user_id == user_id).values(user_id="deleted"))
        s.execute(delete(profiles.UserPhoto).where(profiles.UserPhoto.user_id == user_id))
        s.execute(delete(tp.UserTopic).where(tp.UserTopic.user_id == user_id))
        s.execute(delete(auth.AuthSession).where(auth.AuthSession.user_id == user_id))
        s.delete(u)
        s.commit()
    if ids and body.interviews == "delete":
        etl.run()
    return {"ok": True, "interviews": len(ids), "removed": body.interviews == "delete"}


app.include_router(api)
app.include_router(admin)
