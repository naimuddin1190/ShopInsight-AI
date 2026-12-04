from backend.app import live
from backend.tests.test_demo import P, client, say, start  # noqa: F401


def test_live_needs_key_and_both_consents(client, monkeypatch):
    iid = start(client, allow_ai=True, allow_voice=True)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    assert client.post(f"{P}/interviews/{iid}/live-token").status_code == 503
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    monkeypatch.setattr(live, "create_token", lambda q, first, lang, voice, topic=None, guide=None: "tok" if first else "later")
    assert client.post(f"{P}/interviews/{iid}/live-token").json()["token"] == "tok"
    for kw in ({"allow_ai": True}, {"allow_voice": True}):
        other = start(client, **kw)
        assert client.post(f"{P}/interviews/{other}/live-token").status_code == 403
    say(client, iid, "না")
    assert client.post(f"{P}/interviews/{iid}/live-token").status_code == 409


def test_token_failure_does_not_leak(client, monkeypatch):
    iid = start(client, allow_ai=True, allow_voice=True)
    monkeypatch.setenv("GEMINI_API_KEY", "secret-key")

    def boom(*a):
        raise RuntimeError("secret-key")
    monkeypatch.setattr(live, "create_token", boom)
    r = client.post(f"{P}/interviews/{iid}/live-token")
    assert r.status_code == 503 and "secret" not in r.text


def test_spoken_words_are_kept_next_to_the_planned_question(client):
    iid = start(client)
    planned = client.get(f"{P}/interviews/{iid}").json()["messages"][0]["text"]
    client.post(f"{P}/interviews/{iid}/turns", json={"client_turn_id": "live-turn-1", "text": "জি", "spoken": "সালাম, রাজি?", "input_mode": "live"})
    m = client.get(f"{P}/interviews/{iid}").json()["messages"]
    assert m[0]["text"] == planned and m[0]["stt_draft"] == "সালাম, রাজি?"
    assert m[1]["input_mode"] == "live"


def test_answer_to_an_unplanned_question_needs_review(client):
    assert not live.off_script("চাল এখন প্রতি কেজি কত টাকায় বিক্রি করছেন?", "আচ্ছা, এই চাল আপনারা এখন প্রতি কেজি কত করে বিক্রি করছেন?")
    iid = start(client)
    say(client, iid, "জি")
    client.post(f"{P}/interviews/{iid}/turns", json={"client_turn_id": "live-turn-2", "text": "মুদি দোকান", "spoken": "এই ডিজিটাল লেনদেন কি সুবিধা করছে?", "input_mode": "live"})
    e = client.get(f"{P}/interviews/{iid}").json()["extractions"][-1]
    assert e["status"] == "needs_review" and "off_script_question" in e["warnings"]
