"""A person's own account: name, photo, password, sessions.

Google is the proof of identity. It is also how a forgotten password is replaced,
so no reset email is needed. Admin addresses never sign in with a password of this kind.
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import hmac
import secrets
import threading
import time
import unicodedata
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy import LargeBinary, delete, func, select, update
from sqlalchemy.orm import Mapped, mapped_column

from . import auth
from .auth import COOKIE, AuthSession, GoogleIn, Me, admin_emails, require, require_admin
from .db import Base, Interview, Session, User
from .topics import UserTopic

FRESH_MINUTES = 10
MAX_PHOTO = 150_000
_SCRYPT = {"n": 2**14, "r": 8, "p": 5, "dklen": 32}
_slots = threading.BoundedSemaphore(2)  # each hash needs 16 MB; the free server has little memory
_tries: dict[str, list[float]] = {}


class UserPhoto(Base):
    __tablename__ = "user_photos"
    user_id: Mapped[str] = mapped_column(primary_key=True)
    jpeg: Mapped[bytes] = mapped_column(LargeBinary)
    version: Mapped[str]


def _scrypt(password: str, salt: bytes) -> bytes:
    with _slots:
        return hashlib.scrypt(unicodedata.normalize("NFKC", password).encode(), salt=salt, **_SCRYPT)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return f"scrypt${salt.hex()}${_scrypt(password, salt).hex()}"


def check_password(password: str, stored: str | None) -> bool:
    _, salt, want = (stored or f"scrypt${'00' * 16}${'00' * 32}").split("$")
    ok = hmac.compare_digest(_scrypt(password, bytes.fromhex(salt)), bytes.fromhex(want))
    return ok and stored is not None


def _allowed(key: str, limit: int = 5, minutes: int = 15) -> bool:
    """Counts an attempt. Call before the password is checked, so parallel guesses are counted too."""
    now = time.monotonic()
    for k in [k for k, v in list(_tries.items()) if not v or v[-1] < now - minutes * 60]:
        _tries.pop(k, None)
    mine = [t for t in _tries.get(key, []) if t > now - minutes * 60]
    if len(mine) >= limit:
        return False
    _tries[key] = mine + [now]
    return True


def me_user(me: Me = Depends(require)) -> Me:
    if not me.user_id:
        raise HTTPException(403, "no_account")
    return me


def _row(s, request: Request) -> AuthSession | None:
    return s.get(AuthSession, auth._h(request.cookies.get(COOKIE) or ""))


def _fresh(row: AuthSession | None) -> bool:
    cutoff = (datetime.now(timezone.utc) - timedelta(minutes=FRESH_MINUTES)).isoformat()
    return bool(row and row.google_at and row.google_at > cutoff)


def _drop_others(s, me: Me, request: Request) -> None:
    s.execute(delete(AuthSession).where(AuthSession.user_id == me.user_id,
                                        AuthSession.token_hash != auth._h(request.cookies.get(COOKIE) or "")))


class NameIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class PhotoIn(BaseModel):
    jpeg: str = Field(max_length=MAX_PHOTO * 4 // 3 + 8)


class PasswordIn(BaseModel):
    new: str = Field(min_length=8, max_length=128)
    current: str | None = Field(default=None, max_length=128)


class PasswordLogin(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)


router = APIRouter(prefix="/api/v1")
P = "/profile"


@router.post("/auth/password")
def password_login(body: PasswordLogin, response: Response):
    email = body.email.strip().lower()
    if not _allowed("login:" + hashlib.sha256(email.encode()).hexdigest()) or not _allowed("login-all", 60, 1):
        raise HTTPException(429, "too_many_attempts")
    with Session() as s:
        found = s.scalars(select(User).where(User.email == email).order_by(User.last_login_at.desc()).limit(3)).all()
        who = [(u.id, u.password_hash) for u in found if u.password_hash]
    uid = next((i for i, h in who or [("", None)] if check_password(body.password, h)), None)
    if not uid:
        raise HTTPException(401, "wrong_password")
    if email in admin_emails():  # only after the right password, so this tells a stranger nothing
        raise HTTPException(403, "admin_uses_google")
    _tries.pop("login:" + hashlib.sha256(email.encode()).hexdigest(), None)
    with Session() as s:
        s.execute(update(User).where(User.id == uid).values(last_login_at=auth._now()))
        s.commit()
    auth._open(response, "user", uid)
    return {"ok": True, "role": "user"}


@router.get(P)
def profile(request: Request, me: Me = Depends(me_user)):
    with Session() as s:
        u = s.get(User, me.user_id)
        return {"name": u.name, "email": u.email, "created_at": u.created_at, "last_login_at": u.last_login_at,
                "has_password": bool(u.password_hash), "password_at": u.password_at, "photo": photo_version(s, u.id),
                "fresh": _fresh(_row(s, request)), "can_password": u.email not in admin_emails(),
                "interviews": s.scalar(select(func.count()).select_from(Interview).where(Interview.user_id == u.id)),
                "devices": s.scalar(select(func.count()).select_from(AuthSession).where(
                    AuthSession.user_id == u.id, AuthSession.expires_at > auth._now()))}


@router.post(P + "/name")
def set_name(body: NameIn, me: Me = Depends(me_user)):
    name = " ".join("".join(ch for ch in body.name if ch in "‌‍" or unicodedata.category(ch)[0] != "C" or ch.isspace()).split())
    if not any(ch.isalnum() for ch in name):
        raise HTTPException(422, "empty_name")
    with Session() as s:
        u = s.get(User, me.user_id)
        u.name, u.custom_name = name, True  # the next Google sign-in keeps it
        s.commit()
    return {"ok": True}


def photo_version(s, user_id: str) -> str | None:
    return s.scalar(select(UserPhoto.version).where(UserPhoto.user_id == user_id))


def _photo(user_id: str) -> Response:
    with Session() as s:
        row = s.get(UserPhoto, user_id)
        if not row:
            raise HTTPException(404, "no_photo")
        return Response(row.jpeg, media_type="image/jpeg", headers={
            "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'"})


@router.get(P + "/photo")
def get_photo(me: Me = Depends(me_user)):
    return _photo(me.user_id)


@router.get("/users/{uid}/photo")
def user_photo(uid: str, _: Me = Depends(require_admin)):
    return _photo(uid)


@router.post(P + "/photo")
def set_photo(body: PhotoIn, me: Me = Depends(me_user)):
    try:
        raw = base64.b64decode(body.jpeg, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(422, "not_a_photo")
    # The browser crops and re-encodes to JPEG, which also drops location data. Nothing else is accepted.
    if not (raw.startswith(b"\xff\xd8\xff") and raw.endswith(b"\xff\xd9") and len(raw) <= MAX_PHOTO):
        raise HTTPException(422, "not_a_photo")
    with Session() as s:
        s.merge(UserPhoto(user_id=me.user_id, jpeg=raw, version=secrets.token_hex(6)))
        s.commit()
    return {"ok": True}


@router.post(P + "/photo/delete")
def delete_photo(me: Me = Depends(me_user)):
    with Session() as s:
        s.execute(delete(UserPhoto).where(UserPhoto.user_id == me.user_id))
        s.commit()
    return {"ok": True}


@router.post(P + "/confirm")
def confirm(body: GoogleIn, request: Request, me: Me = Depends(me_user)):
    """Proves again, with Google, that this is the same person."""
    info = auth.google_identity(body.credential)
    with Session() as s:
        if s.get(User, me.user_id).google_sub != info["sub"]:
            raise HTTPException(409, "another_account")
        _row(s, request).google_at = auth._now()
        s.commit()
    return {"ok": True}


@router.post(P + "/password")
def set_password(body: PasswordIn, request: Request, me: Me = Depends(me_user)):
    if not _allowed("set:" + me.user_id, 10):
        raise HTTPException(429, "too_many_attempts")
    with Session() as s:
        u = s.get(User, me.user_id)
        if u.email in admin_emails():
            raise HTTPException(403, "admin_uses_google")
        if not _fresh(_row(s, request)) and not (body.current and check_password(body.current, u.password_hash)):
            raise HTTPException(403, "confirm_first")
        if len(set(body.new)) < 4 or body.new.lower() in (u.email, u.email.split("@")[0]) or body.new in ("12345678", "123456789", "1234567890", "password", "password1", "qwerty123"):
            raise HTTPException(422, "weak_password")
        u.password_hash, u.password_at = hash_password(body.new), auth._now()
        _drop_others(s, me, request)
        s.commit()
    return {"ok": True}


@router.post(P + "/logout-others")
def logout_others(request: Request, me: Me = Depends(me_user)):
    with Session() as s:
        _drop_others(s, me, request)
        s.commit()
    return {"ok": True}


@router.post(P + "/delete")
def delete_account(request: Request, me: Me = Depends(me_user)):
    """Removes the person. Their interviews stay as research data that no longer points to anyone."""
    with Session() as s:
        if not _fresh(_row(s, request)):
            raise HTTPException(403, "confirm_first")
        s.execute(update(Interview).where(Interview.user_id == me.user_id).values(user_id="deleted"))
        s.execute(delete(UserPhoto).where(UserPhoto.user_id == me.user_id))
        s.execute(delete(UserTopic).where(UserTopic.user_id == me.user_id))
        s.execute(delete(AuthSession).where(AuthSession.user_id == me.user_id))
        s.execute(delete(User).where(User.id == me.user_id))
        s.commit()
    out = JSONResponse({"ok": True})
    out.delete_cookie(COOKIE, path="/")
    return out
