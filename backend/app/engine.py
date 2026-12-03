"""Deterministic interview controller: code picks the next question."""

from __future__ import annotations

from sqlalchemy import func, select

from . import catalog as c
from .db import Consent, Extraction, Interview, Message, SlotState, now
from .extraction import extract, rule_value, yesno
from .live import off_script
from .normalize import detect_language

T = {
    "greet": ("আসসালামু আলাইকুম। আমরা বাংলাদেশের দোকানের পণ্য, দাম আর বাজার নিয়ে একটি গবেষণা করছি। কয়েকটা প্রশ্ন করব, চাইলে যেকোনো প্রশ্ন বাদ দিতে পারবেন। আপনি কি অংশ নিতে রাজি?",
              "Hello. We are doing research on products, prices and markets in Bangladesh. I will ask a few questions and you may skip any of them. Do you agree to take part?"),
    "consent_again": ("দুঃখিত, বুঝতে পারিনি। আপনি কি অংশ নিতে রাজি? জি অথবা না বলুন।",
                      "Sorry, I did not understand. Do you agree to take part? Please say yes or no."),
    "declined": ("ঠিক আছে, কোনো সমস্যা নেই। সময় দেওয়ার জন্য ধন্যবাদ।", "That is fine. Thank you for your time."),
    "done": ("অনেক ধন্যবাদ! আপনার দেওয়া তথ্য গবেষণায় খুব কাজে লাগবে।", "Thank you very much! Your answers will help our research."),
    "clarify": ("দুঃখিত, ঠিক বুঝতে পারিনি। আরেকটু পরিষ্কার করে বলবেন? ", "Sorry, I did not quite get that. Could you say it more clearly? "),
}
# A short, neutral reaction makes the exchange sound like a conversation. It never repeats a value back.
ACKS = (("আচ্ছা।", "Okay."), ("বুঝলাম।", "I see."), ("জি, ধন্যবাদ।", "Got it, thank you."), ("ঠিক আছে।", "All right."))
RESOLVED = {"answered", "needs_review", "unknown", "not_applicable", "skipped", "refused"}
SPECIAL = {"unknown", "not_applicable", "skipped", "refused"}


def tr(key: str, lang: str) -> str:
    return T[key][1 if lang == "en" else 0]


def qtext(slot, lang: str) -> str:
    return slot[3] if lang == "en" else slot[2]


def add_message(s, iv: Interview, role: str, text: str, **kw) -> Message:
    seq = (s.scalar(select(func.max(Message.seq)).where(Message.interview_id == iv.id)) or 0) + 1
    m = Message(interview_id=iv.id, seq=seq, role=role, text=text, **kw)
    s.add(m)
    s.flush()
    return m


def states(s, iv) -> dict[str, SlotState]:
    return {x.slot: x for x in s.scalars(select(SlotState).where(SlotState.interview_id == iv.id))}


def all_slots(st: dict[str, SlotState]):
    return c.slots_for({k: v.value for k, v in st.items()})


def progress(s, iv) -> dict:
    st = states(s, iv)
    slots = all_slots(st)
    return {"resolved": sum(1 for k, *_ in slots if k in st and st[k].status in RESOLVED), "total": len(slots)}


def start(s, shop_name: str, district: str, mode: str, allow_ai: bool, voice: bool, is_sample=False) -> Interview:
    iv = Interview(shop_name=shop_name, district=district, language_mode=mode, allow_ai=allow_ai,
                   reply_language="en" if mode == "en" else "bn", is_sample=is_sample)
    s.add(iv)
    s.flush()
    s.add(Consent(interview_id=iv.id, kind="ai_processing", granted=allow_ai))
    s.add(Consent(interview_id=iv.id, kind="cloud_stt", granted=voice))
    add_message(s, iv, "ai", tr("greet", iv.reply_language), slot="consent")
    iv.current_slot = "consent"
    return iv


def ask_next(s, iv: Interview) -> None:
    st = states(s, iv)
    ack = ACKS[progress(s, iv)["resolved"] % len(ACKS)][iv.reply_language == "en"]
    for slot in all_slots(st):
        if slot[0] not in st or st[slot[0]].status not in RESOLVED:
            iv.current_slot = slot[0]
            add_message(s, iv, "ai", f"{ack} {qtext(slot, iv.reply_language)}", slot=slot[0])
            return
    iv.status, iv.current_slot, iv.completed_at = "completed", None, now()
    add_message(s, iv, "ai", tr("done", iv.reply_language))


def set_state(s, iv, key: str, status: str, value=None) -> None:
    row = s.get(SlotState, (iv.id, key))
    if row is None:
        row = SlotState(interview_id=iv.id, slot=key, status=status, clarify_count=0)
        s.add(row)
    row.status, row.value = status, value
    s.flush()


def save_answer(s, iv, text, client_turn_id, mode, stt, answer_status) -> Message:
    lang = detect_language(text) if text else None
    if iv.language_mode == "auto" and lang:
        iv.reply_language = "en" if lang == "en" else "bn"
    return add_message(s, iv, "user", text, client_turn_id=client_turn_id, input_mode=mode,
                       stt_draft=stt, language=lang, slot=iv.current_slot)


def process(s, iv: Interview, msg: Message, answer_status: str) -> bool:
    """Handle an already committed answer. Returns ai_degraded."""
    if iv.status == "consent":
        ans = None if answer_status in SPECIAL else yesno(msg.text)
        if answer_status in SPECIAL or ans is False:
            s.add(Consent(interview_id=iv.id, kind="research", granted=False))
            iv.status, iv.current_slot = "declined", None
            add_message(s, iv, "ai", tr("declined", iv.reply_language))
        elif ans:
            s.add(Consent(interview_id=iv.id, kind="research", granted=True))
            iv.status = "asking"
            ask_next(s, iv)
        else:
            add_message(s, iv, "ai", tr("consent_again", iv.reply_language), slot="consent")
        return False

    st = states(s, iv)
    slots = {x[0]: x for x in all_slots(st)}
    slot = slots[iv.current_slot]
    if answer_status in SPECIAL:
        set_state(s, iv, slot[0], answer_status)
        ask_next(s, iv)
        return False

    open_slots = [x for k, x in slots.items() if k not in st or st[k].status not in RESOLVED]
    res, degraded = extract(slot, open_slots, msg.text, iv.reply_language, iv.allow_ai, live=msg.input_mode == "live")
    got = False
    asked = s.scalar(select(Message).where(Message.interview_id == iv.id, Message.role == "ai", Message.seq < msg.seq)
                     .order_by(Message.seq.desc()).limit(1))
    if msg.input_mode == "live" and off_script(qtext(slot, iv.reply_language), asked.stt_draft):
        for f in res.facts:  # an answer to another question must wait for a person
            f.status = "needs_review"
            f.warnings = [*f.warnings, "off_script_question"]
    for f in res.facts:
        s.add(Extraction(interview_id=iv.id, message_id=msg.id, slot=f.slot, value=f.value, quote=f.quote,
                         confidence=f.confidence, status=f.status, warnings=f.warnings, provider=res.provider))
        set_state(s, iv, f.slot, "answered" if f.status == "accepted" else "needs_review", f.value)
        got = got or f.slot == slot[0]
    if got:
        ask_next(s, iv)
        return degraded

    if slot[1] == "products" and yesno(msg.text) is False:  # "no product is scarce"
        set_state(s, iv, slot[0], "not_applicable")
        ask_next(s, iv)
        return degraded
    row = s.get(SlotState, (iv.id, slot[0]))
    if row is None:
        row = SlotState(interview_id=iv.id, slot=slot[0], status="needs_clarification", clarify_count=0)
        s.add(row)
    row.clarify_count += 1
    if row.clarify_count >= 2:
        # Keep the raw answer for a person; never invent a value.
        raw = rule_value("text", msg.text, slot[0]) or {"text": msg.text}
        s.add(Extraction(interview_id=iv.id, message_id=msg.id, slot=slot[0], value={"unparsed": raw["text"]},
                         quote=msg.text, status="needs_review", warnings=["unparsed"], provider=res.provider))
        row.status = "needs_review"
        s.flush()
        ask_next(s, iv)
    else:
        row.status = "needs_clarification"
        text = res.followup or tr("clarify", iv.reply_language) + qtext(slot, iv.reply_language)
        add_message(s, iv, "ai", text, slot=slot[0])
    return degraded
