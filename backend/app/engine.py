"""Deterministic interview controller: code picks the next question."""

from __future__ import annotations

from sqlalchemy import func, select

from . import catalog as c
from . import topics as tp
from .db import Consent, Extraction, Interview, Message, ReviewItem, SlotState, now
from .extraction import SHOP_ABOUT, extract, rule_value, unsure, yesno
from .live import off_script
from .normalize import clear_language, detect_language, parse_numbers

T = {
    "greet_topic": ("আসসালামু আলাইকুম। {intro} কয়েকটা প্রশ্ন করব, চাইলে যেকোনো প্রশ্ন বাদ দিতে পারবেন। আপনি কি অংশ নিতে রাজি?",
                    "Hello. {intro} I will ask a few questions and you may skip any of them. Do you agree to take part?"),
    "greet": ("আসসালামু আলাইকুম। আমরা বাংলাদেশের দোকানের পণ্য, দাম আর বাজার নিয়ে একটি গবেষণা করছি। কয়েকটা প্রশ্ন করব, চাইলে যেকোনো প্রশ্ন বাদ দিতে পারবেন। আপনি কি অংশ নিতে রাজি?",
              "Hello. We are doing research on products, prices and markets in Bangladesh. I will ask a few questions and you may skip any of them. Do you agree to take part?"),
    "consent_again": ("দুঃখিত, বুঝতে পারিনি। আপনি কি অংশ নিতে রাজি? জি অথবা না বলুন।",
                      "Sorry, I did not understand. Do you agree to take part? Please say yes or no."),
    "declined": ("ঠিক আছে, কোনো সমস্যা নেই। সময় দেওয়ার জন্য ধন্যবাদ।", "That is fine. Thank you for your time."),
    "done": ("অনেক ধন্যবাদ! আপনার দেওয়া তথ্য গবেষণায় খুব কাজে লাগবে।", "Thank you very much! Your answers will help our research."),
    "clarify": ("দুঃখিত, ঠিক বুঝতে পারিনি। আরেকটু পরিষ্কার করে বলবেন? ", "Sorry, I did not quite get that. Could you say it more clearly? "),
}
# For a researcher's own question, a fixed hint by kind says what kind of answer helps. A model-written follow-up
# could change the question's meaning, so these never come from the model.
HINT = {"amount": ("একটা সংখ্যা বা আনুমানিক হিসাব বললেই হবে।", "A number or a rough guess is fine."),
        "taka": ("আনুমানিক কত টাকা, সেটা বললেই হবে।", "A rough amount in taka is fine."),
        "yesno": ("হ্যাঁ বা না বললেই হবে।", "Yes or no is enough."),
        "text": ("নিজের ভাষায় একটু বলুন।", "Please say it in your own words.")}


def clarify(slot, lang: str) -> str:
    q = qtext(slot, lang)
    en = lang == "en"
    if slot[1] in ("choice", "multi") and len(slot) > 4 and slot[4]:
        names = [o[1] if en else o[0] for o in slot[4].values()]
        listed = (", ".join(names[:-1]) + (" or " if en else " অথবা ") + names[-1]) if len(names) > 1 else names[0]
        more = (" You can name more than one." if en else " একাধিকও বলতে পারেন।") if slot[1] == "multi" else ""
        return (f"Sorry, I did not quite get that. {q} For example: {listed}.{more}" if en
                else f"দুঃখিত, ঠিক বুঝতে পারিনি। {q} যেমন: {listed}।{more}")
    hint = HINT.get(slot[1], ("", ""))[1 if en else 0]
    return f"{tr('clarify', lang)}{q} {hint}".strip()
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


def topic_of(s, iv: Interview) -> tp.Topic:
    t = s.get(tp.Topic, iv.topic_id or tp.SHOP)
    if t is None:
        tp.ensure_builtin(s)
        t = s.get(tp.Topic, tp.SHOP)
    return t


def is_shop(iv: Interview) -> bool:
    return (iv.topic_id or tp.SHOP) == tp.SHOP


def about(s, iv: Interview) -> str:
    if is_shop(iv):
        return SHOP_ABOUT
    t = topic_of(s, iv)
    who = tp.pick(t.subject_bn, t.subject_en, "en")
    return (f"a research interview in Bangladesh about: {tp.pick(t.title_bn, t.title_en, 'en')} "
            f"({tp.pick(t.intro_bn, t.intro_en, 'en')}{'; each interview is about one ' + who if who else ''})")


def all_slots(s, iv: Interview, st: dict[str, SlotState]):
    if is_shop(iv):
        return c.slots_for({k: v.value for k, v in st.items()})
    return tp.slots(topic_of(s, iv))


def progress(s, iv) -> dict:
    st = states(s, iv)
    slots = all_slots(s, iv, st)
    return {"resolved": sum(1 for k, *_ in slots if k in st and st[k].status in RESOLVED), "total": len(slots)}


def start(s, shop_name: str, district: str, language_mode: str, allow_ai: bool, allow_voice: bool, is_sample=False,
          topic_id: str = tp.SHOP, **kw) -> Interview:
    iv = Interview(shop_name=shop_name, district=district, language_mode=language_mode, allow_ai=allow_ai, topic_id=topic_id,
                   reply_language="en" if language_mode == "en" else "bn", is_sample=is_sample, **kw)
    s.add(iv)
    s.flush()
    s.add(Consent(interview_id=iv.id, kind="ai_processing", granted=allow_ai))
    s.add(Consent(interview_id=iv.id, kind="cloud_stt", granted=allow_voice))
    both = " You may answer in Bangla or English." if language_mode == "auto" and not is_sample else ""
    if is_shop(iv):
        greet = tr("greet", iv.reply_language)
    else:
        t = topic_of(s, iv)
        intro = tp.pick(t.intro_bn, t.intro_en, iv.reply_language).strip()
        greet = tr("greet_topic", iv.reply_language).format(intro=intro if intro[-1:] in ".।?!" else intro + ("." if iv.reply_language == "en" else "।"))
    add_message(s, iv, "ai", greet + both, slot="consent")
    iv.current_slot = "consent"
    return iv


def guide(s, iv: Interview) -> dict | None:
    """How the live voice should ask the current question: its kind and, for choices, the names it may read out."""
    if iv.status != "asking" or not iv.current_slot or is_shop(iv):
        return None
    slot = next((x for x in all_slots(s, iv, states(s, iv)) if x[0] == iv.current_slot), None)
    if slot is None:
        return None
    names = [o[1] if iv.reply_language == "en" else o[0] for o in (slot[4] if len(slot) > 4 else {}).values()]
    return {"kind": slot[1], **({"choices": names} if slot[1] in ("choice", "multi") else {}),
            "rule": "Speak now: a few words of reaction (skip it if you already reacted), then ask this question in your own words. Never invent another question."}


def ask_next(s, iv: Interview, reaction: str | None = None) -> None:
    st = states(s, iv)
    ack = reaction or ACKS[progress(s, iv)["resolved"] % len(ACKS)][iv.reply_language == "en"]
    for slot in all_slots(s, iv, st):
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
    if iv.language_mode == "auto" and text:
        iv.reply_language = clear_language(text) or iv.reply_language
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
    slots = {x[0]: x for x in all_slots(s, iv, st)}
    slot = slots[iv.current_slot]
    asked = s.scalar(select(Message).where(Message.interview_id == iv.id, Message.role == "ai", Message.seq < msg.seq)
                     .order_by(Message.seq.desc()).limit(1))
    others = None if is_shop(iv) else [qtext(x, lang) for k, x in slots.items() if k != slot[0] for lang in ("bn", "en")]
    names = [" ".join(o[i] for o in (slot[4] if len(slot) > 4 else {}).values()) for i in (0, 1)]
    wrong = msg.input_mode == "live" and asked is not None and all(
        off_script(qtext(slot, x), asked.stt_draft, others, names[i]) for i, x in enumerate(("bn", "en")))
    if wrong and not is_shop(iv):
        row = s.get(SlotState, (iv.id, slot[0]))
        if row is None or row.clarify_count == 0:
            # The voice asked something that is not this question. Whatever the reply was, it answers that, so it is kept
            # as said but not saved as an answer, and the real question is asked once more.
            if row is None:
                row = SlotState(interview_id=iv.id, slot=slot[0], status="needs_clarification", clarify_count=0)
                s.add(row)
            row.clarify_count += 1
            add_message(s, iv, "ai", qtext(slot, iv.reply_language), slot=slot[0])
            return False
    if answer_status in SPECIAL:
        set_state(s, iv, slot[0], answer_status)
        ask_next(s, iv)
        return False

    if not is_shop(iv) and unsure(msg.text) and not parse_numbers(msg.text) and len(msg.text.split()) <= 6:
        set_state(s, iv, slot[0], "unknown")  # "জানি না" is no answer, and never a "no"
        ask_next(s, iv)
        return False
    open_slots = [x for k, x in slots.items() if k not in st or st[k].status not in RESOLVED]
    live_mode = msg.input_mode == "live"
    res, degraded = extract(slot, open_slots, msg.text, iv.reply_language, iv.allow_ai, live=live_mode, about=about(s, iv),
                            written=not is_shop(iv))
    # The live voice reacts by itself; typed and recorded answers get the extractor's few words, checked in extraction.
    reaction = res.reaction if res.reaction and not live_mode and (detect_language(res.reaction) == "bn") == (iv.reply_language == "bn") else None
    got = False
    if wrong:
        for f in res.facts:  # an answer to another question must wait for a person
            f.status = "needs_review"
            f.warnings = [*f.warnings, "off_script_question"]
    for f in res.facts:
        s.add(Extraction(interview_id=iv.id, message_id=msg.id, slot=f.slot, value=f.value, quote=f.quote,
                         confidence=f.confidence, status=f.status, warnings=f.warnings, provider=res.provider))
        set_state(s, iv, f.slot, "answered" if f.status == "accepted" else "needs_review", f.value)
        got = got or f.slot == slot[0]
    if got:
        ask_next(s, iv, reaction)
        return degraded

    if slot[1] in ("products", "multi") and yesno(msg.text) is False:  # "no product is scarce"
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
        text = clarify(slot, iv.reply_language) if not is_shop(iv) else res.followup or tr("clarify", iv.reply_language) + qtext(slot, iv.reply_language)
        add_message(s, iv, "ai", text, slot=slot[0])
    return degraded


SECTIONS = {"shop_type": "shop", "years_in_business": "shop", "daily_customers": "sales", "daily_sales": "sales",
            "top_products": "sales", "rising_products": "market", "scarce_products": "market",
            "payment_methods": "payment", "gives_credit": "payment", "challenges": "problems"}


def summary(s, iv: Interview) -> list[dict]:
    """Every question of this interview in order, with its answer and where it stands."""
    st = states(s, iv)
    latest = {e.slot: e for e in s.scalars(select(Extraction).where(Extraction.interview_id == iv.id).order_by(Extraction.created_at))}
    flags: dict[str, list[ReviewItem]] = {}
    for r in s.scalars(select(ReviewItem).where(ReviewItem.interview_id == iv.id)):
        flags.setdefault(r.ref, []).append(r)
    out = []
    shop = is_shop(iv)
    for slot in all_slots(s, iv, st):
        key, row, e = slot[0], st.get(slot[0]), latest.get(slot[0])
        status = row.status if row else "pending"
        if e is None and status in ("needs_review", "answered"):
            status = "pending"
        mine = flags.get(e.id, []) if e else []
        if e and status in ("answered", "needs_review"):
            if any(r.decision == "reject" for r in mine):
                status = "rejected"
            elif any(r.decision is None for r in mine):
                status = "needs_review"
            elif mine:
                status = "answered"
        product = key.split(".")[0] if "." in key else None
        out.append({"slot": key, "section": (product or SECTIONS[key]) if shop else "topic", "kind": slot[1],
                    "options": {k: {"bn": o[0], "en": o[1]} for k, o in (slot[4] if len(slot) > 4 else {}).items()},
                    "question": qtext(slot, iv.reply_language),
                    "status": status, "value": e.value if e else None, "quote": e.quote if e else None,
                    "warnings": (e.warnings or []) if e else [],
                    "reviews": [{"id": r.id, "rule": r.rule, "detail": r.detail, "decision": r.decision} for r in mine]})
    return out


FIXED_AFTER = {"top_products"}  # it decides which other questions exist
MAX_CORRECTIONS = 30


def correct(s, iv: Interview, slot_key: str, text: str, by_admin: bool) -> bool:
    """A new answer to an old question. The earlier words and value stay; the newest value counts."""
    st = states(s, iv)
    slot = next((x for x in all_slots(s, iv, st) if x[0] == slot_key), None)
    if slot is None or slot_key not in st or (is_shop(iv) and slot_key in FIXED_AFTER):
        return False
    res, _ = extract(slot, [slot], text, iv.reply_language, iv.allow_ai and not by_admin, live=True, about=about(s, iv))
    f = next((x for x in res.facts if x.slot == slot_key), None)
    if f is None:
        return False
    msg = add_message(s, iv, "user", text, input_mode="correction", language=detect_language(text), slot=slot_key)
    s.add(Extraction(interview_id=iv.id, message_id=msg.id, slot=slot_key, value=f.value, quote=f.quote, confidence=f.confidence,
                     status=f.status, warnings=f.warnings, provider=res.provider,
                     source="researcher_corrected" if by_admin else "shopkeeper_reported"))
    set_state(s, iv, slot_key, "answered" if f.status == "accepted" else "needs_review", f.value)
    return True
