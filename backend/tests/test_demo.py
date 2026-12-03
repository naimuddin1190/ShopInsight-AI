import uuid

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from backend.app import catalog as c
from backend.app.db import engine
from backend.app.extraction import Fact, extract_rules, validate, yesno
from backend.app.main import app
from backend.app.normalize import detect_language, is_estimated, mask_personal, parse_numbers
from pipeline import etl, seed

P = "/api/v1"


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as cl:
        yield cl


@pytest.mark.parametrize("txt,exp", [
    ("৭৫ টাকা", [75]), ("75 taka", [75]), ("BDT 75", [75]), ("পঁচাত্তর টাকা", [75]),
    ("১০ থেকে ১৫ হাজার টাকা", [10000, 15000]), ("10-15 hajar", [10000, 15000]),
    ("৮ হাজার থেকে ১০ হাজার", [8000, 10000]), ("দেড় লাখ", [150000]), ("আড়াই হাজার", [2500]),
    ("এক লাখ বিশ হাজার", [120000]), ("12,500 টাকা", [12500]), ("দুইশ টাকা", [200]), ("জানি না", []),
])
def test_numbers(txt, exp):
    assert parse_numbers(txt) == exp


@pytest.mark.parametrize("txt,lang", [
    ("আমার দোকানে প্রতিদিন প্রায় ১০০ জন কাস্টমার আসে।", "bn"),
    ("Around 100 customers visit my shop daily.", "en"),
    ("Amar dokane protidin 100 jon customer ashe", "banglish"),
])
def test_three_languages_same_fact(txt, lang):
    assert detect_language(txt) == lang
    f = extract_rules(c.BASE_SLOTS[2], txt).facts[0]
    assert (f.value["minimum"], f.value["maximum"]) == (100, 100)


def test_estimate_kept():
    f = extract_rules(c.BASE_SLOTS[3], "প্রতিদিন ১৫ হাজার টাকার মতো বিক্রি হয়").facts[0]
    assert f.value["is_estimated"] and f.value["minimum"] == 15000
    assert not is_estimated("৭৫ টাকা")


def test_fabricated_values_rejected():
    ans = "চাল বিক্রি করি"
    assert validate(Fact("rice.selling", {"minimum": 75, "maximum": 75, "unit": "kg"}, ans), "price", ans) is None
    assert validate(Fact("rice.selling", {"minimum": 75, "maximum": 75, "unit": "kg"}, "৭৫ টাকা"), "price", ans) is None


def test_different_unit_goes_to_review():
    f = extract_rules(("rice.selling", "price", "", ""), "বস্তা ৩৫০০ টাকা").facts[0]
    assert f.status == "needs_review"


def test_catalog_and_yesno():
    assert c.match(c.PRODUCTS, "চাল, ডাল, তেল, চিনি।") == ["rice", "lentil", "oil", "sugar"]
    assert c.match(c.PRODUCTS, "chal dal tel") == ["rice", "lentil", "oil"]
    assert c.match(c.PAYMENTS, "নগদ টাকা আর বিকাশ") == ["cash", "bkash"]
    assert yesno("জি") is True and yesno("না") is False and yesno("কী?") is None


def test_mask():
    assert "01712" not in mask_personal("আমার নম্বর 01712345678")


def start(client, **kw):
    r = client.post(P + "/interviews", json={"shop_name": "টেস্ট", "district": "dhaka", "is_adult": True, **kw})
    assert r.status_code == 201
    return r.json()["id"]


def say(client, iid, text, status="answered", tid=None):
    return client.post(f"{P}/interviews/{iid}/turns",
                       json={"client_turn_id": tid or str(uuid.uuid4()), "text": text, "answer_status": status})


def test_full_interview_to_warehouse(client):
    iid = start(client)
    for a in ["জি", "মুদি দোকান", "১০ বছর", "প্রায় ১০০ জন", "১০ থেকে ১৫ হাজার টাকা", "চাল", "মিনিকেট", "৭৫ টাকা", "৭০ টাকা",
              "ডাল", "না", "ক্যাশ আর বিকাশ", "হ্যাঁ", "দাম বেড়ে গেছে"]:
        r = say(client, iid, a)
        assert r.status_code == 200, (a, r.text)
    d = client.get(f"{P}/interviews/{iid}").json()
    assert d["status"] == "completed"
    assert any(m["text"].endswith("চাল এখন প্রতি কেজি কত টাকায় বিক্রি করছেন?") for m in d["messages"])
    assert len({m["text"] for m in d["messages"] if m["role"] == "ai"}) == sum(m["role"] == "ai" for m in d["messages"])
    a = client.get(P + "/analytics").json()
    rice = next(x for x in a["prices"] if x["key"] == "rice")
    assert (rice["selling"], rice["purchase"]) == (75, 70)
    assert a["overview"]["completed"] == 1


def test_idempotent_and_conflict(client):
    iid, tid = start(client), str(uuid.uuid4())
    n = len(say(client, iid, "জি", tid=tid).json()["messages"])
    assert len(say(client, iid, "জি", tid=tid).json()["messages"]) == n
    assert say(client, iid, "না", tid=tid).status_code == 409


def test_decline_clarify_skip_empty(client):
    iid = start(client)
    assert say(client, iid, "না").json()["status"] == "declined"
    assert say(client, iid, "জি").status_code == 409
    iid = start(client)
    assert say(client, iid, "").status_code == 422
    say(client, iid, "জি")
    r = say(client, iid, "হুম").json()
    assert "বুঝতে পারিনি" in r["messages"][-1]["text"] and r["progress"]["resolved"] == 0
    assert say(client, iid, "", "skipped").json()["progress"]["resolved"] == 1


def test_english_mode(client):
    iid = start(client, language_mode="en")
    assert say(client, iid, "yes").json()["messages"][-1]["text"].endswith("What type of shop do you have?")


def test_etl_idempotent_and_sample_isolated(client):
    before = client.get(P + "/analytics").json()
    seed.seed(10)
    assert etl.run()["status"] == "success"
    counts = lambda: {t: len(pd.read_sql(f"select * from {t}", engine)) for t in etl.TABLES}
    a = counts()
    etl.run()
    assert counts() == a
    assert client.get(P + "/analytics").json()["prices"] == before["prices"]
    assert client.get(P + "/analytics?include_sample=true").json()["overview"]["completed"] == before["overview"]["completed"] + 10
    g = pd.read_sql("select * from fact_product_price", engine)
    assert not g.duplicated(["interview_id", "product_key", "unit", "price_type"]).any()
    assert client.get(P + "/reports/prices.csv?include_sample=true").status_code == 200


def test_review_flow(client):
    iid = start(client, shop_name="রিভিউ")
    for a in ["জি", "মুদি", "৫ বছর", "৫০ জন", "৫ হাজার", "চিনি", "দেশি", "১০০ টাকা", "১২০ টাকা", "চাল", "না", "ক্যাশ", "না", "ভাড়া"]:
        say(client, iid, a)
    items = [x for x in client.get(P + "/review-items").json() if x["interview_id"] == iid]
    assert {x["rule"] for x in items} == {"purchase_above_selling"}
    sugar = lambda: [x for x in client.get(P + "/analytics").json()["prices"] if x["key"] == "sugar"]
    assert not sugar()
    for x in items:
        client.post(f"{P}/review-items/{x['id']}/decision", json={"decision": "accept"})
    assert sugar()[0]["purchase"] == 120


@pytest.mark.parametrize("slot,txt,ok", [(2, "প্রায় এক জন আসে", False), (2, "১০ জন", True), (3, "৫০ টাকা", False), (3, "১০ হাজার টাকা", True), (1, "১ বছর", True)])
def test_too_small_numbers_need_review(slot, txt, ok):
    f = extract_rules(c.BASE_SLOTS[slot], txt).facts[0]
    assert (f.status == "accepted") is ok


def test_language_choice(client):
    last = lambda r: r.json()["messages"][-1]["text"]
    en = start(client, language_mode="en")
    assert client.get(f"{P}/interviews/{en}").json()["messages"][0]["text"].startswith("Hello")
    say(client, en, "yes")
    assert last(say(client, en, "মুদি দোকান")).endswith("How many years have you run this shop?")  # stays English
    bn = start(client, language_mode="bn")
    say(client, bn, "yes")
    assert last(say(client, bn, "grocery shop")).endswith("কত বছর ধরে এই দোকান চালাচ্ছেন?")  # stays Bangla
    both = start(client, language_mode="auto")
    assert "Bangla or English" in client.get(f"{P}/interviews/{both}").json()["messages"][0]["text"]
    say(client, both, "yes")
    assert last(say(client, both, "It is a grocery shop")).endswith("How many years have you run this shop?")
    assert last(say(client, both, "১০ বছর")).endswith("প্রতিদিন আনুমানিক কতজন কাস্টমার আসে?")
    assert "বিক্রি" in last(say(client, both, "100"))  # a bare number does not change the language


def test_switching_language_is_not_off_script(client):
    iid = start(client, language_mode="auto")
    say(client, iid, "জি")
    client.post(f"{P}/interviews/{iid}/turns", json={"client_turn_id": "lang-turn-1", "text": "It is a grocery shop", "input_mode": "live",
                                                     "spoken": "আচ্ছা, আপনার দোকানটি কী ধরনের?"})
    assert client.get(f"{P}/interviews/{iid}").json()["extractions"][-1]["status"] == "accepted"
