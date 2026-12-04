"""People who sign in with Google: what they may and may not see."""

import datetime as dt
import time
import uuid

import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from fastapi.testclient import TestClient
from google.auth import crypt, jwt
from google.oauth2 import id_token
from sqlalchemy import create_engine, inspect, text

from backend.app import auth, db, live, main
from backend.app.main import app

P = "/api/v1"
CID = "test-client.apps.googleusercontent.com"
KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "test")])
_t = dt.datetime.now(dt.timezone.utc)
CERT = (x509.CertificateBuilder().subject_name(_name).issuer_name(_name).public_key(KEY.public_key()).serial_number(1)
        .not_valid_before(_t - dt.timedelta(days=1)).not_valid_after(_t + dt.timedelta(days=1)).sign(KEY, hashes.SHA256())
        .public_bytes(serialization.Encoding.PEM).decode())


def token(sub="u1", email="u1@gmail.com", key=KEY, **kw):
    pem = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
    now = int(time.time())
    body = {"iss": "https://accounts.google.com", "aud": CID, "sub": sub, "email": email, "email_verified": True,
            "name": "ক", "iat": now - 5, "exp": now + 600, **kw}
    return jwt.encode(crypt.RSASigner.from_string(pem, "k1"), body).decode()


@pytest.fixture
def person(monkeypatch):
    monkeypatch.setenv("AUTH_DISABLED", "0")
    monkeypatch.setenv("GOOGLE_CLIENT_ID", CID)
    monkeypatch.setattr(id_token, "_fetch_certs", lambda *a, **k: {"k1": CERT})
    opened = []

    def make(sub=None, **kw):
        c = TestClient(app).__enter__()
        opened.append(c)
        sub = sub or uuid.uuid4().hex
        c.login = c.post(P + "/auth/google", json={"credential": token(sub, kw.pop("email", f"{sub}@gmail.com"), **kw)})
        return c
    yield make
    for c in opened:
        c.__exit__(None, None, None)


def start(c, **kw):
    return c.post(P + "/interviews", json={"shop_name": "দোকান", "district": "dhaka", "is_adult": True, **kw})


def test_google_login_and_role(person, monkeypatch):
    c = person("a1")
    assert c.login.status_code == 200 and "httponly" in c.login.headers["set-cookie"].lower()
    me = c.get(P + "/auth/me").json()
    assert (me["role"], me["email"]) == ("user", "a1@gmail.com")
    monkeypatch.setenv("ADMIN_EMAILS", "Boss@gmail.com, x@corp.test")
    assert person("a2", email="boss@gmail.com").login.json()["role"] == "admin"
    # An address Google does not vouch for never becomes admin.
    assert person("a3", email="x@corp.test").login.json()["role"] == "user"


@pytest.mark.parametrize("kw,code", [
    ({"aud": "another-app"}, 401), ({"iss": "https://evil.test"}, 401), ({"exp": int(time.time()) - 900}, 401),
    ({"key": rsa.generate_private_key(public_exponent=65537, key_size=2048)}, 401), ({"email_verified": False}, 403),
])
def test_bad_google_tokens_are_refused(person, kw, code):
    c = person(**kw)
    assert c.login.status_code == code and c.get(P + "/meta").status_code == 401


def test_google_off_without_client_id(person, monkeypatch):
    monkeypatch.delenv("GOOGLE_CLIENT_ID")
    assert person().login.status_code == 503


def test_users_never_see_each_other_or_admin_pages(person):
    a, b = person(), person()
    iid = start(a).json()["id"]
    mid = a.get(f"{P}/interviews/{iid}").json()["messages"][0]["id"]
    assert [x["id"] for x in a.get(P + "/my/interviews").json()["items"]] == [iid]
    assert b.get(P + "/my/interviews").json()["items"] == []
    for method, path, body in [("GET", "", None), ("GET", f"/messages/{mid}/audio", None), ("POST", "/live-token", {}),
                               ("POST", "/turns", {"client_turn_id": "12345678", "text": "জি"})]:
        assert b.request(method, f"{P}/interviews/{iid}{path}", json=body).status_code == 404
    admin_routes = [(m, r.path) for r in main.admin.routes for m in r.methods]
    assert len(admin_routes) >= 10
    for method, path in admin_routes:
        assert a.request(method, path.replace("{", "").replace("}", ""), json={}).status_code == 403, path
    d = a.get(f"{P}/interviews/{iid}").json()
    assert "person" not in d and "extractions" not in d and "consents" not in d


def test_admin_sees_who_gave_it(person):
    a = person("seen1")
    iid = start(a, mode="voice", allow_voice=True, voice="male").json()["id"]
    with TestClient(app) as c:
        c.post(P + "/auth/login", json={"password": main.os.environ["ADMIN_PASSWORD"]})
        r = c.get(P + "/interviews?q=SEEN1@").json()
        assert r["total"] == 1 and r["items"][0]["id"] == iid and r["items"][0]["person"]["email"] == "seen1@gmail.com"
        assert c.get(P + "/interviews?q=%25").json()["total"] == 0  # a wildcard is just text
        assert c.get(P + "/interviews?status=open&district=dhaka&limit=1").json()["total"] >= 1
        d = c.get(f"{P}/interviews/{iid}").json()
        assert (d["mode"], d["voice"], d["person"]["email"]) == ("voice", "male", "seen1@gmail.com")
        assert any(u["email"] == "seen1@gmail.com" and u["interviews"] == 1 for u in c.get(P + "/users").json())


def test_daily_limit_and_voice_consent(person, monkeypatch):
    monkeypatch.setenv("INTERVIEWS_PER_DAY", "2")
    c = person()
    assert start(c, mode="voice").status_code == 422
    assert start(c, shop_name="   ").status_code == 422
    assert start(c).status_code == 201 and start(c).status_code == 201
    assert start(c).status_code == 429 and c.get(P + "/my/interviews").json()["left_today"] == 0


def test_live_token_gets_the_chosen_voice(person, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    got = []
    monkeypatch.setattr(live, "create_token", lambda q, f, lang, voice, topic=None, guide=None: got.append(voice) or "t")
    c = person()
    for v in ("female", "male"):
        iid = start(c, mode="voice", allow_voice=True, allow_ai=True, voice=v).json()["id"]
        assert c.post(f"{P}/interviews/{iid}/live-token").status_code == 200
    assert got == ["female", "male"] and live.voice_name("male") != live.voice_name("female")
    codes = [c.post(f"{P}/interviews/{iid}/live-token").status_code for _ in range(30)]
    assert codes[-1] == 429


def test_grouped_answers_exclude_and_csv(monkeypatch):
    monkeypatch.setenv("AUTH_DISABLED", "1")
    with TestClient(app) as c:
        iid = start(c, shop_name="=HYPERLINK(1)").json()["id"]
        for a in ["জি", "মুদি", "৫ বছর", "৫০ জন", "", "লবণ", "দেশি", "৪০ টাকা", "৫০ টাকা", "চাল", "না", "ক্যাশ", "না", "ভাড়া"]:
            r = c.post(f"{P}/interviews/{iid}/turns", json={"client_turn_id": str(uuid.uuid4()), "text": a,
                                                            "answer_status": "answered" if a else "refused"})
            assert r.status_code == 200
        d = c.get(f"{P}/interviews/{iid}").json()
        by = {x["slot"]: x for x in d["answers"]}
        assert [x["section"] for x in d["answers"]][:3] == ["shop", "shop", "sales"]
        assert by["daily_sales"]["status"] == "refused" and by["salt.selling"]["section"] == "salt"
        assert by["salt.purchase"]["status"] == "needs_review"
        for x in by["salt.purchase"]["reviews"] + by["salt.selling"]["reviews"]:
            c.post(f"{P}/review-items/{x['id']}/decision", json={"decision": "reject"})
        assert {x["slot"]: x["status"] for x in c.get(f"{P}/interviews/{iid}").json()["answers"]}["salt.selling"] == "rejected"

        csv_text = c.get(P + "/reports/interviews.csv").text
        assert "'=HYPERLINK(1)" in csv_text and "[refused]" in csv_text and "[rejected]" in csv_text
        shops = lambda: {x["key"]: x["shops"] for x in c.get(P + "/analytics").json()["popular"]}.get("salt", 0)
        before, done = shops(), c.get(P + "/analytics").json()["overview"]["completed"]
        c.post(f"{P}/interviews/{iid}/exclude", json={"excluded": True})
        assert shops() == before - 1 and c.get(P + "/analytics").json()["overview"]["completed"] == done - 1
        assert len(c.get(f"{P}/interviews/{iid}").json()["messages"]) > 20  # kept, only left out
        c.post(f"{P}/interviews/{iid}/exclude", json={"excluded": False})
        assert shops() == before
        c.post(f"{P}/interviews/{iid}/delete", json={})
        assert c.get(f"{P}/interviews/{iid}").status_code == 404 and shops() == before - 1


def test_old_database_gets_the_new_columns(tmp_path, monkeypatch):
    e = create_engine(f"sqlite:///{(tmp_path / 'old.db').as_posix()}")
    with e.begin() as conn:
        conn.execute(text("create table interviews (id varchar primary key, shop_name text, district varchar, language_mode varchar, "
                          "reply_language varchar, status varchar, allow_ai boolean, current_slot varchar, is_sample boolean, "
                          "started_at varchar, completed_at varchar)"))
        conn.execute(text("insert into interviews values ('x','পুরনো','dhaka','bn','bn','completed',0,null,0,'2026-01-01','2026-01-01')"))
        conn.execute(text("create table auth_sessions (token_hash varchar primary key, expires_at varchar)"))
    monkeypatch.setattr(db, "engine", e)
    monkeypatch.setattr(db, "_ready", False)
    db.init_db()
    assert {"user_id", "mode", "voice", "excluded"} <= {c["name"] for c in inspect(e).get_columns("interviews")}
    with e.connect() as conn:
        r = conn.execute(text("select shop_name, mode, voice, excluded, user_id from interviews")).one()
    assert tuple(r) == ("পুরনো", "text", "female", 0, None)
    monkeypatch.setattr(db, "_ready", False)
    db.init_db()  # a second start changes nothing


def test_demo_login_is_localhost_only(monkeypatch):
    with TestClient(app) as c:
        monkeypatch.setenv("AUTH_DISABLED", "0")
        assert c.post(P + "/auth/demo", json={}).status_code == 404
        monkeypatch.setenv("AUTH_DISABLED", "1")
        monkeypatch.setattr(auth, "AUTO_ADMIN", False)
        assert c.get(P + "/auth/me").status_code == 401  # nobody is admin without signing in, not even on localhost
        c.post(P + "/auth/demo", json={})
        assert c.get(P + "/auth/me").json()["role"] == "user" and c.get(P + "/users").status_code == 403
        c.post(P + "/auth/logout")
        assert c.get(P + "/auth/me").status_code == 401 and c.get(P + "/users").status_code == 401
        c.post(P + "/auth/demo", json={"role": "admin"})
        assert c.get(P + "/users").status_code == 200 and c.get(P + "/profile").status_code == 403


def test_a_person_can_correct_their_own_answer(person):
    a, b = person(), person()
    iid = start(a).json()["id"]
    url = f"{P}/interviews/{iid}/correct"
    assert a.post(url, json={"slot": "salt.purchase", "text": "৩৫ টাকা"}).status_code == 409
    for t in ["জি", "মুদি", "৫ বছর", "৫০ জন", "৯ হাজার", "লবণ", "দেশি", "৪০ টাকা", "৪০ টাকা", "চাল", "না", "ক্যাশ", "না", "ভাড়া"]:
        a.post(f"{P}/interviews/{iid}/turns", json={"client_turn_id": str(uuid.uuid4()), "text": t})
    assert b.post(url, json={"slot": "salt.purchase", "text": "৩৫ টাকা"}).status_code == 404
    assert a.post(url, json={"slot": "salt.purchase", "text": "৩৫ টাকা"}).status_code == 200
    for slot, txt in [("salt.purchase", "হুম"), ("top_products", "চাল"), ("nothing", "৫")]:
        assert a.post(url, json={"slot": slot, "text": txt}).status_code == 422
    d = a.get(f"{P}/interviews/{iid}").json()
    got = {x["slot"]: x for x in d["answers"]}["salt.purchase"]
    assert got["value"]["minimum"] == 35 and got["quote"] == "৩৫ টাকা"
    assert any(m["text"] == "৪০ টাকা" for m in d["messages"])  # the first words are still there
    from sqlalchemy import select
    with db.Session() as s:
        assert [e.value["minimum"] for e in s.scalars(select(db.Extraction).where(
            db.Extraction.interview_id == iid, db.Extraction.slot == "salt.purchase").order_by(db.Extraction.created_at))] == [40, 35]
    with db.engine.connect() as conn:
        assert conn.execute(text("select price_min from fact_product_price where interview_id=:i and price_type='purchase'"), {"i": iid}).scalar() == 35
