"""Researcher-written topics: making them, assigning them, interviewing on them and reporting them."""

import io
import os
import uuid

import openpyxl

from fastapi.testclient import TestClient

from backend.app import db, topics
from backend.app.main import app
from pipeline import etl

from .test_users import P, person, start  # noqa: F401  (fixture)

STUDY = {
    "title_bn": "শিক্ষার্থীদের পড়াশোনা", "title_en": "Student study habits",
    "intro_bn": "আমরা শিক্ষার্থীদের পড়াশোনার অভ্যাস নিয়ে গবেষণা করছি", "intro_en": "We are doing research on how students study",
    "subject_bn": "শিক্ষার্থীর কোড", "subject_en": "Student code",
    "questions": [
        {"kind": "amount", "bn": "দিনে কত ঘণ্টা পড়েন?", "en": "How many hours do you study a day?"},
        {"kind": "choice", "bn": "কোথায় বেশি পড়েন?", "en": "Where do you study most?",
         "options": [{"bn": "বাসায়", "en": "home"}, {"bn": "লাইব্রেরি", "en": "library"}, {"bn": "কোচিং", "en": "coaching"}]},
        {"kind": "multi", "bn": "কী দিয়ে পড়েন?", "en": "What do you study with?",
         "options": [{"bn": "বই", "en": "books"}, {"bn": "মোবাইল", "en": "mobile"}, {"bn": "ল্যাপটপ", "en": "laptop"}]},
        {"kind": "yesno", "bn": "আপনার কি প্রাইভেট টিউটর আছে?", "en": "Do you have a private tutor?"},
        {"kind": "taka", "bn": "মাসে পড়াশোনায় কত টাকা খরচ হয়?", "en": "How much do you spend on study a month?"},
        {"kind": "text", "bn": "পড়াশোনায় সবচেয়ে বড় সমস্যা কী?", "en": "What is your biggest study problem?"},
    ],
}


def admin_client():
    c = TestClient(app).__enter__()
    assert c.post(P + "/auth/login", json={"password": os.environ["ADMIN_PASSWORD"]}).status_code == 200
    return c


def answer(c, iid, text):
    r = c.post(f"{P}/interviews/{iid}/turns", json={"client_turn_id": uuid.uuid4().hex, "text": text})
    assert r.status_code == 200, r.text
    return r.json()


def test_topic_life(person, monkeypatch):
    a = admin_client()
    t = a.post(P + "/topics", json=STUDY).json()
    keys = [q["key"] for q in t["items"]]
    assert keys == ["q1", "q2", "q3", "q4", "q5", "q6"] and t["languages"] == ["bn", "en"]
    assert len({o["key"] for q in t["items"] for o in q["options"]}) == 6

    # a person without an assignment gets the default topics only
    u = person()
    email = u.get(P + "/auth/me").json()["email"]
    me = {"user_id": next(x["id"] for x in a.get(P + "/users").json() if x["email"] == email)}
    assert [x["id"] for x in u.get(P + "/my/topics").json()] == [topics.SHOP]
    assert start(u, topic_id=t["id"]).status_code == 403
    assert a.post(f"{P}/users/{me['user_id']}/topics", json={"topic_ids": [t["id"]]}).status_code == 200
    assert [x["id"] for x in u.get(P + "/my/topics").json()] == [t["id"]]
    assert start(u).status_code == 403  # the shop survey is no longer theirs

    iv = start(u, topic_id=t["id"], shop_name="S-17").json()
    assert iv["topic"]["id"] == t["id"] and "পড়াশোনার অভ্যাস" in iv["messages"][0]["text"]
    iid = iv["id"]
    v = answer(u, iid, "জি")
    assert v["messages"][-1]["text"].endswith(STUDY["questions"][0]["bn"])
    for text in ("প্রায় ৪ ঘণ্টা", "লাইব্রেরিতে", "বই আর মোবাইল", "না", "২০০০ টাকা", "সময় কম পাই"):
        v = answer(u, iid, text)
    assert v["status"] == "completed", [m["text"] for m in v["messages"]]
    d = u.get(f"{P}/interviews/{iid}").json()
    got = {x["slot"]: x["value"] for x in d["answers"]}
    assert got["q1"]["minimum"] == 4 and got["q2"] == {"item": t["items"][1]["options"][1]["key"]}
    assert got["q3"]["items"] == [o["key"] for o in t["items"][2]["options"][:2]]
    assert got["q4"] == {"answer": False} and got["q5"]["currency"] == "BDT" and got["q6"]["text"] == "সময় কম পাই"
    assert all(x["section"] == "topic" for x in d["answers"])

    r = a.get(f"{P}/topics/{t['id']}/report").json()
    assert r["overview"]["completed"] == 1
    by = {x["key"]: x for x in r["questions"]}
    assert [o["people"] for o in by["q2"]["options"]] == [0, 1, 0]
    assert by["q1"]["stats"]["median"] == 4 and by["q4"]["options"][1]["people"] == 1
    assert by["q6"]["texts"][0]["text"] == "সময় কম পাই"
    # the shop survey's figures never include another topic
    assert iid not in {i["id"] for i in a.get(f"{P}/interviews?topic=shop&limit=100").json()["items"]}
    assert all(i["topic_id"] == t["id"] for i in a.get(f"{P}/interviews?topic={t['id']}").json()["items"])
    csv = a.get(f"{P}/reports/interviews.csv?topic={t['id']}").text
    assert "দিনে কত ঘণ্টা পড়েন?" in csv and "S-17" in csv
    x = a.get(f"{P}/reports/interviews.xlsx?topic={t['id']}")
    assert x.status_code == 200 and x.headers["content-type"].startswith("application/vnd.openxmlformats")
    book = openpyxl.load_workbook(io.BytesIO(x.content))
    assert book.sheetnames == ["সারাংশ", "উত্তর", "প্রশ্ন", "বিস্তারিত"]
    rows = list(book["উত্তর"].iter_rows(values_only=True))
    assert rows[0][1] == "শিক্ষার্থীর কোড" and rows[0][5] == "1. দিনে কত ঘণ্টা পড়েন?" and len(rows) == 2
    assert rows[1][1] == "S-17" and rows[1][5] == 4 and rows[1][6] == "লাইব্রেরি" and rows[1][9] == 2000
    assert len(list(book["প্রশ্ন"].iter_rows())) == 7 and len(list(book["বিস্তারিত"].iter_rows())) == 7
    assert a.get(f"{P}/reports/interviews.xlsx?topic=nope").status_code == 404

    # once answered, a question cannot vanish or change kind, but its wording can change
    body = {**STUDY, "questions": [{**q, "key": k, "options": [{**o, "key": ko["key"]} for o, ko in zip(q.get("options", []), item["options"])]}
                                   for q, k, item in zip(STUDY["questions"], keys, t["items"])]}
    body["questions"][0]["bn"] = "সাধারণত দিনে কত ঘণ্টা পড়েন?"
    assert a.post(f"{P}/topics/{t['id']}", json=body).status_code == 200
    assert a.post(f"{P}/topics/{t['id']}", json={**body, "questions": body["questions"][1:]}).status_code == 409
    changed = [dict(q) for q in body["questions"]]
    changed[5]["kind"] = "yesno"
    assert a.post(f"{P}/topics/{t['id']}", json={**body, "questions": changed}).status_code == 409
    assert a.post(f"{P}/topics/{t['id']}/delete").status_code == 409

    users = {x["id"]: x for x in a.get(P + "/users").json()}
    mine = users[me["user_id"]]
    assert mine["topic_ids"] == [t["id"]] and mine["completed"] == 1 and mine["topics"] == {t["id"]: 1}
    assert "password_hash" not in mine and mine["has_password"] is False
    a.__exit__(None, None, None)


def test_topic_checks():
    a = admin_client()
    bad = {**STUDY, "questions": [{"kind": "choice", "bn": "এক?", "en": "", "options": [{"bn": "হ্যাঁ", "en": ""}]}]}
    assert a.post(P + "/topics", json=bad).status_code == 422
    assert a.post(P + "/topics", json={**STUDY, "title_bn": "", "title_en": ""}).status_code == 422
    only_bn = {**STUDY, "questions": [{"kind": "text", "bn": "কেমন আছেন?", "en": ""}]}
    t = a.post(P + "/topics", json=only_bn).json()
    assert t["languages"] == ["bn"]
    r = a.post(P + "/interviews", json={"topic_id": t["id"], "shop_name": "x", "district": "dhaka", "is_adult": True, "language_mode": "en"})
    assert r.status_code == 422
    assert a.post(f"{P}/topics/{topics.SHOP}", json=STUDY).status_code == 409
    assert a.post(f"{P}/topics/{t['id']}/delete").status_code == 200  # nobody answered it
    a.__exit__(None, None, None)


def test_people_cannot_manage_topics(person):
    u = person()
    assert u.post(P + "/topics", json=STUDY).status_code == 403
    assert u.get(P + "/topics").status_code == 403
    assert u.get(P + "/users").status_code == 403


def test_old_interviews_belong_to_the_shop_survey():
    db.init_db()
    with db.Session() as s:
        assert s.get(topics.Topic, topics.SHOP).builtin
    assert etl.run()["status"] == "success"


def test_topic_people(person):
    """From the topic page: give a topic to several people at once, and take it back."""
    a = admin_client()
    t = a.post(P + "/topics", json=STUDY).json()
    u1, u2 = person(), person()
    ids = {x["email"]: x["id"] for x in a.get(P + "/users").json()}
    i1, i2 = (ids[u.get(P + "/auth/me").json()["email"]] for u in (u1, u2))
    assert a.post(f"{P}/topics/{t['id']}/people", json={"user_ids": [i1, i2]}).json()["people"] == 2
    # adding a topic never takes away the topics for everyone they had
    assert {x["id"] for x in u1.get(P + "/my/topics").json()} == {t["id"], topics.SHOP}
    assert a.post(f"{P}/topics/{t['id']}/people", json={"user_ids": [i2]}).status_code == 200
    assert {x["id"] for x in u1.get(P + "/my/topics").json()} == {topics.SHOP}
    assert {x["id"] for x in u2.get(P + "/my/topics").json()} == {t["id"], topics.SHOP}
    assert a.post(f"{P}/topics/{t['id']}/people", json={"user_ids": ["nobody"]}).status_code == 422
    assert a.post(f"{P}/topics/nope/people", json={"user_ids": []}).status_code == 404
    assert u1.post(f"{P}/topics/{t['id']}/people", json={"user_ids": []}).status_code == 403
    a.__exit__(None, None, None)


def test_user_report(person):
    """One person's page: their account and their interviews with answers, for the researcher only."""
    a = admin_client()
    u = person()
    email = u.get(P + "/auth/me").json()["email"]
    uid = next(x["id"] for x in a.get(P + "/users").json() if x["email"] == email)
    iid = start(u, shop_name="Dokan-9").json()["id"]
    r = a.get(f"{P}/users/{uid}/report").json()
    assert r["account"]["email"] == email and "password_hash" not in r["account"]
    assert [i["id"] for i in r["interviews"]] == [iid] and r["interviews"][0]["topic"]["id"] == topics.SHOP
    assert a.get(f"{P}/users/nobody/report").status_code == 404
    assert u.get(f"{P}/users/{uid}/report").status_code == 403
    a.__exit__(None, None, None)


def test_admin_deletes_people(person):
    """The researcher can remove an account, keeping its interviews as anonymous data or removing them too."""
    a = admin_client()
    ids = {}
    for name in ("keep", "drop"):
        u = person()
        email = u.get(P + "/auth/me").json()["email"]
        uid = next(x["id"] for x in a.get(P + "/users").json() if x["email"] == email)
        ids[name] = (uid, start(u, shop_name=f"D-{name}").json()["id"], u)
    assert a.post(f"{P}/users/{ids['keep'][0]}/delete", json={"interviews": "keep"}).json()["removed"] is False
    assert a.get(f"{P}/interviews/{ids['keep'][1]}").status_code == 200  # the research data stays
    assert ids["keep"][2].get(P + "/auth/me").status_code == 401  # signed out everywhere
    assert a.post(f"{P}/users/{ids['drop'][0]}/delete", json={"interviews": "delete"}).json()["interviews"] == 1
    assert a.get(f"{P}/interviews/{ids['drop'][1]}").status_code == 404
    assert all(x["id"] not in (ids["keep"][0], ids["drop"][0]) for x in a.get(P + "/users").json())
    assert a.post(f"{P}/users/nobody/delete", json={}).status_code == 404
    other = person()
    assert other.post(f"{P}/users/{ids['keep'][0]}/delete", json={}).status_code == 403
    a.__exit__(None, None, None)


def test_insights(person):
    """Analytics count only stored interviews, cover all 64 districts, and stay with the researcher."""
    a = admin_client()
    u = person()
    before = a.get(P + "/insights?days=30").json()
    start(u, shop_name="I-1", district="coxsbazar")
    r = a.get(P + "/insights?days=30").json()
    assert r["kpi"]["interviews"]["now"] == before["kpi"]["interviews"]["now"] + 1
    assert len(r["districts"]) == 65 and len(r["divisions"]) == 8
    cox = next(d for d in r["districts"] if d["key"] == "coxsbazar")
    assert cox["division"] == "chattogram" and cox["interviews"] >= 1
    assert sum(x["started"] for x in r["series"]) == r["kpi"]["interviews"]["now"]
    assert len(r["hours"]) == 24
    assert a.get(P + "/insights?days=0").json()["days"] == 0
    assert u.get(P + "/insights").status_code == 403
    meta = a.get(P + "/meta").json()
    assert len([d for d in meta["districts"] if d["division"]]) == 64
    a.__exit__(None, None, None)


def test_etl_overview(person):
    """The pipeline page gets counts for every layer and the run history, for the researcher only."""
    a = admin_client()
    start(person(), shop_name="E-1")
    a.post(P + "/etl/trigger", json={})
    o = a.get(P + "/etl/overview").json()
    assert o["raw"]["interviews"] >= 1 and set(o["tables"]) == set(etl.TABLES)
    assert o["tables"]["dim_location"] == 65 and "fact_interview" in o["columns"]
    runs = a.get(P + "/etl/runs").json()
    assert runs[0]["status"] == "success" and runs[0]["finished_at"] and [x["name"] for x in runs[0]["steps"]] == ["extract", "clean", "validate", "transform", "load"]
    assert person().get(P + "/etl/overview").status_code == 403
    a.__exit__(None, None, None)


def test_public_map(person):
    """The login page map is open to anyone and holds counts per district only; only finished, real interviews count."""
    from backend.app import main

    u = person()
    anyone = TestClient(app)
    main._map_cache["data"] = None
    before = anyone.get(P + "/public/map").json()
    iid = start(u, shop_name="M-1", district="sylhet").json()["id"]
    start(u, shop_name="M-2", district="sylhet")  # not finished: does not count
    with db.Session() as s:
        s.get(db.Interview, iid).status = "completed"
        s.commit()
    main._map_cache["data"] = None
    r = anyone.get(P + "/public/map").json()
    n = {d["key"]: d["n"] for d in r["districts"]}
    old = {d["key"]: d["n"] for d in before["districts"]}
    assert len(r["districts"]) == 64 and n["sylhet"] == old["sylhet"] + 1 and r["total"] == before["total"] + 1
    assert set(r["districts"][0]) == {"key", "bn", "en", "division_bn", "division_en", "n"}
    assert not any(k in str(r) for k in ("M-1", "@gmail.com", iid))


def test_live_voice_on_a_topic(person):
    """The live voice gets the study and each question's kind and choices, never the question list,
    and an answer to a question it made up is not saved as an answer to the real one."""
    from backend.app import live

    a = admin_client()
    t = a.post(P + "/topics", json=STUDY).json()
    iid = start(a, topic_id=t["id"], shop_name="L-1").json()["id"]
    v = answer(a, iid, "জি")
    assert v["guide"]["kind"] == "amount" and "choices" not in v["guide"]
    brief = live.instruction("q", False, "bn", {**STUDY, "questions": t["items"]}, v["guide"])
    assert "পড়াশোনার অভ্যাস" in brief and "6 questions" in brief and STUDY["questions"][1]["bn"] not in brief

    def live_turn(text, spoken, status="answered"):
        r = a.post(f"{P}/interviews/{iid}/turns", json={"client_turn_id": uuid.uuid4().hex, "text": text, "spoken": spoken,
                                                         "input_mode": "live", "answer_status": status})
        return r.json()
    q1 = STUDY["questions"][0]["bn"]
    v = live_turn("বলতে চাই না", "আচ্ছা, পড়াশোনা নিয়ে আপনি কি সন্তুষ্ট? কোথায় বেশি পড়েন?", "refused")
    assert v["messages"][-1]["text"] == q1 and v["progress"]["resolved"] == 0  # asked again, nothing saved
    v = live_turn("প্রায় ৩ ঘণ্টা", "আপনি সাধারণত দিনে মোটামুটি কয় ঘণ্টা পড়াশোনা করেন?")  # a free rewording is fine
    assert v["guide"]["kind"] == "choice" and v["guide"]["choices"] == ["বাসায়", "লাইব্রেরি", "কোচিং"]
    got = {x["slot"]: x for x in a.get(f"{P}/interviews/{iid}").json()["answers"]}
    assert got["q1"]["status"] == "answered" and got["q1"]["value"]["minimum"] == 3
    v = live_turn("বাসাতেই বেশি পড়ি", "কোথায় পড়তে বেশি ভালো লাগে?")
    got = {x["slot"]: x for x in a.get(f"{P}/interviews/{iid}").json()["answers"]}
    assert got["q2"]["value"] == {"item": t["items"][1]["options"][0]["key"]} and got["q2"]["status"] == "answered"
    a.__exit__(None, None, None)


def test_unsure_is_not_no_and_hints_follow_the_kind(person):
    """'জানি না' leaves a question unanswered, never a 'no'; a reply that fits no choice gets the choices as a hint."""
    a = admin_client()
    t = a.post(P + "/topics", json=STUDY).json()
    iid = start(a, topic_id=t["id"], shop_name="U-1").json()["id"]
    answer(a, iid, "জি")
    answer(a, iid, "৩ ঘণ্টা")
    v = answer(a, iid, "গাছের নিচে")  # none of the choices
    assert v["messages"][-1]["text"].endswith("যেমন: বাসায়, লাইব্রেরি অথবা কোচিং।")
    answer(a, iid, "বাসায়")
    answer(a, iid, "বই")
    answer(a, iid, "জানি না")  # do you have a tutor?
    got = {x["slot"]: x for x in a.get(f"{P}/interviews/{iid}").json()["answers"]}
    assert got["q4"]["status"] == "unknown" and got["q4"]["value"] is None
    a.__exit__(None, None, None)


def test_ai_draft_is_checked_before_the_researcher_sees_it():
    from backend.app.topics import _Draft, check_draft
    q = lambda kind, bn, en, ob=(), oe=(): {"kind": kind, "bn": bn, "en": en, "options_bn": list(ob), "options_en": list(oe)}
    d = _Draft.model_validate({"title_bn": "পড়াশোনা", "title_en": "Study", "intro_bn": "", "intro_en": "", "subject_bn": "", "subject_en": "", "questions": [
        q("amount", "দিনে কত ঘণ্টা পড়েন?", "How many hours a day do you study?"),
        q("text", "আপনার মোবাইল নম্বর কত?", "What is your mobile number?"),            # private
        q("text", "What is your favourite subject?", "What is your favourite subject?"),  # bn not in Bangla
        q("yesno", "আপনি কি লাইব্রেরিতে যান?", "Do you go to the library?"),               # already written
        q("choice", "কোথায় পড়েন?", "Where do you study?", ["বাসায়"], ["At home"]),          # one option: becomes text
        q("multi", "কী দিয়ে পড়েন?", "What do you study with?", ["বই", "ল্যাপটপ", "ফোন"], ["Books", "Laptop", "Phone"]),
        q("taka", "মাসে বইয়ে কত খরচ করেন?", "How much do you spend on books a month?"),
    ]})
    qs, dropped = check_draft(d, ["Do you go to the library?"], count=3)
    assert [x["en"] for x in qs] == ["How many hours a day do you study?", "Where do you study?", "What do you study with?"]
    assert qs[1]["kind"] == "text" and qs[1]["options"] == []
    assert qs[2]["kind"] == "multi" and [o["en"] for o in qs[2]["options"]] == ["Books", "Laptop", "Phone"]
    assert dropped == 3
