"""A person's own account: name, photo, password, sessions."""

import base64

import pytest
from sqlalchemy import select

from backend.app import auth, db, profile

from .test_users import P, person, start, token  # noqa: F401

JPEG = base64.b64encode(b"\xff\xd8\xff\xe0" + b"x" * 50 + b"\xff\xd9").decode()
PW = "bhalo-dokan-42"


@pytest.fixture(autouse=True)
def clean():
    profile._tries.clear()


def stale(c):
    with db.Session() as s:
        s.get(auth.AuthSession, auth._h(c.cookies[auth.COOKIE])).google_at = "2020-01-01T00:00:00+00:00"
        s.commit()


def sign_in(c, email, pw):
    return c.post(P + "/auth/password", json={"email": email, "password": pw}).status_code


def test_name_survives_the_next_google_login(person):
    a = person("nm1")
    assert a.post(P + "/profile/name", json={"name": "  রহিম   \u202eউদ্দিন "}).status_code == 200
    assert a.get(P + "/auth/me").json()["name"] == "রহিম উদ্দিন"
    assert person("nm1").get(P + "/auth/me").json()["name"] == "রহিম উদ্দিন"
    assert a.post(P + "/profile/name", json={"name": " \u200b "}).status_code == 422


def test_photo_is_private_and_checked(person):
    a, b = person(), person()
    assert a.get(P + "/profile/photo").status_code == 404
    for bad in ("%%%", base64.b64encode(b"<svg onload=alert(1)>").decode(), base64.b64encode(b"\xff\xd8\xff" + b"x" * 151_000 + b"\xff\xd9").decode()):
        assert a.post(P + "/profile/photo", json={"jpeg": bad}).status_code == 422
    assert a.post(P + "/profile/photo", json={"jpeg": JPEG}).status_code == 200
    assert a.get(P + "/profile/photo").content == base64.b64decode(JPEG) and a.get(P + "/auth/me").json()["photo"]
    assert b.get(P + "/profile/photo").status_code == 404
    with db.Session() as s:
        uid = s.scalar(select(profile.UserPhoto.user_id).order_by(profile.UserPhoto.version))
    assert b.get(f"{P}/users/{uid}/photo").status_code == 403
    a.post(P + "/profile/photo/delete", json={})
    assert a.get(P + "/profile/photo").status_code == 404


def test_password_set_login_change(person):
    a, other = person("pw1"), person("pw1")
    email = "pw1@gmail.com"
    assert sign_in(person(), email, PW) == 401
    for weak in ("short", "aaaaaaaaaa", "12345678", email):
        assert a.post(P + "/profile/password", json={"new": weak}).status_code == 422
    assert a.post(P + "/profile/password", json={"new": PW}).status_code == 200
    assert other.get(P + "/profile").status_code == 401  # other devices are signed out
    with db.Session() as s:
        assert PW not in s.scalar(select(db.User.password_hash).where(db.User.email == email))
    c = person()
    assert sign_in(c, email.upper(), PW) == 200 and c.get(P + "/auth/me").json()["email"] == email
    assert c.get(P + "/profile").json()["fresh"] is False
    assert c.post(P + "/profile/password", json={"new": "onno-kichu-77"}).status_code == 403
    assert c.post(P + "/profile/password", json={"new": "onno-kichu-77", "current": "bhul-ta-99"}).status_code == 403
    assert c.post(P + "/profile/password", json={"new": "onno-kichu-77", "current": PW}).status_code == 200
    assert sign_in(person(), email, PW) == 401 and sign_in(person(), email, "onno-kichu-77") == 200


def test_forgotten_password_is_replaced_through_google(person):
    person("fg1").post(P + "/profile/password", json={"new": PW})
    again = person("fg1")  # signs in with Google again
    assert again.post(P + "/profile/password", json={"new": "notun-pass-55"}).status_code == 200
    assert sign_in(person(), "fg1@gmail.com", "notun-pass-55") == 200


def test_old_session_must_confirm_with_the_same_google_account(person):
    a = person("cf1")
    stale(a)
    assert a.post(P + "/profile/password", json={"new": PW}).status_code == 403
    assert a.post(P + "/profile/delete", json={}).status_code == 403
    assert a.post(P + "/profile/confirm", json={"credential": token("cf2", "cf2@gmail.com")}).status_code == 409
    assert a.post(P + "/profile/confirm", json={"credential": token("cf1", "cf1@gmail.com")}).status_code == 200
    assert a.post(P + "/profile/password", json={"new": PW}).status_code == 200


def test_guessing_is_limited_and_unknown_emails_look_the_same(person):
    person("gs1").post(P + "/profile/password", json={"new": PW})
    c = person()
    assert [sign_in(c, "gs1@gmail.com", f"x{i}") for i in range(6)] == [401] * 5 + [429]
    assert sign_in(c, "gs1@gmail.com", PW) == 429
    assert sign_in(c, "nobody@gmail.com", "x") == 401


def test_admin_addresses_use_google_only(person, monkeypatch):
    a = person("ad1")
    a.post(P + "/profile/password", json={"new": PW})
    monkeypatch.setenv("ADMIN_EMAILS", "ad1@gmail.com")
    assert sign_in(person(), "ad1@gmail.com", PW) == 403
    assert a.post(P + "/profile/password", json={"new": "onno-kichu-77"}).status_code == 403


def test_logout_others_and_delete_account(person):
    a, b = person("dl1"), person("dl1")
    iid = start(a).json()["id"]
    assert a.get(P + "/profile").json()["devices"] == 2
    a.post(P + "/profile/logout-others", json={})
    assert b.get(P + "/profile").status_code == 401 and a.get(P + "/profile").json()["devices"] == 1
    a.post(P + "/profile/photo", json={"jpeg": JPEG})
    old = a.cookies[auth.COOKIE]
    assert a.post(P + "/profile/delete", json={}).status_code == 200
    assert a.get(P + "/profile", headers={"cookie": f"{auth.COOKIE}={old}"}).status_code == 401
    with db.Session() as s:
        assert s.scalar(select(db.User).where(db.User.google_sub == "dl1")) is None
        assert s.get(db.Interview, iid).user_id == "deleted"  # kept for research, tied to no one
    again = person("dl1")
    assert again.get(f"{P}/interviews/{iid}").status_code == 404 and again.get(P + "/profile").json()["interviews"] == 0
