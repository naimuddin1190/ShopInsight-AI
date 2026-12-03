"""Login. People sign in with Google; the researcher signs in with the admin password.

Sessions are opaque tokens in an HttpOnly cookie. Only the hash is stored.
"""

from __future__ import annotations

import hashlib
import hmac
import logging
import os
import secrets
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base, Session, User

log = logging.getLogger("auth")
COOKIE = "si_session"
HOURS = {"admin": 12, "user": 24 * 7}
HOSTED = bool(os.getenv("RENDER"))
AUTO_ADMIN = False  # only the tests switch this on
_fails: list[float] = []


class AuthSession(Base):
    __tablename__ = "auth_sessions"
    token_hash: Mapped[str] = mapped_column(primary_key=True)
    expires_at: Mapped[str]
    role: Mapped[str | None]  # rows from before roles existed have none and no longer count
    user_id: Mapped[str | None]
    google_at: Mapped[str | None]  # when Google last vouched for the person in this session


@dataclass(frozen=True)
class Me:
    role: str
    user_id: str | None = None

    @property
    def is_admin(self) -> bool:
        return self.role == "admin"


def disabled() -> bool:
    # Localhost only: offers demo logins. A hosted server never does.
    return os.getenv("AUTH_DISABLED") == "1" and not HOSTED


def client_id() -> str:
    return (os.getenv("GOOGLE_CLIENT_ID") or "").strip()


def admin_emails() -> set[str]:
    return {x.strip().lower() for x in (os.getenv("ADMIN_EMAILS") or "").split(",") if x.strip()}


def _h(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def require(request: Request) -> Me:
    """Any signed-in person."""
    token = request.cookies.get(COOKIE)
    if token:
        with Session() as s:
            row = s.get(AuthSession, _h(token))
            if row and row.expires_at > _now() and (row.role == "admin" or (row.role == "user" and row.user_id)):
                return Me(row.role, row.user_id)
    if AUTO_ADMIN and disabled():
        return Me("admin")
    raise HTTPException(401, "login_required")


def require_admin(me: Me = Depends(require)) -> Me:
    if not me.is_admin:
        raise HTTPException(403, "admin_only")
    return me


def _open(response: Response, role: str, user_id: str | None = None, google: bool = False) -> None:
    token = secrets.token_urlsafe(32)
    with Session() as s:
        s.execute(delete(AuthSession).where(AuthSession.expires_at < _now()))
        s.add(AuthSession(token_hash=_h(token), role=role, user_id=user_id, google_at=_now() if google else None,
                          expires_at=(datetime.now(timezone.utc) + timedelta(hours=HOURS[role])).isoformat()))
        s.commit()
    response.set_cookie(COOKIE, token, max_age=HOURS[role] * 3600, httponly=True, samesite="lax", secure=HOSTED, path="/")


class LoginIn(BaseModel):
    password: str = Field(min_length=1, max_length=200)


class GoogleIn(BaseModel):
    credential: str = Field(min_length=20, max_length=5000)


router = APIRouter(prefix="/api/v1/auth")


@router.get("/config")
def config():
    """What the login page needs. The Google client id is public by design."""
    return {"google_client_id": client_id(), "demo": disabled()}


@router.get("/me")
def whoami(me: Me = Depends(require)):
    with Session() as s:
        u = s.get(User, me.user_id) if me.user_id else None
        from .profile import photo_version
        return {"role": me.role, "name": u.name if u else None, "email": u.email if u else None,
                "photo": photo_version(s, u.id) if u else None}


@router.post("/login")
def login(body: LoginIn, response: Response):
    expected = os.getenv("ADMIN_PASSWORD") or ""
    if len(expected) < 12:
        raise HTTPException(503, "admin_password_not_configured")
    cutoff = time.monotonic() - 60
    _fails[:] = [t for t in _fails if t > cutoff]
    if len(_fails) >= 10:
        raise HTTPException(429, "too_many_attempts")
    if not hmac.compare_digest(body.password.encode(), expected.encode()):
        _fails.append(time.monotonic())
        raise HTTPException(401, "wrong_password")
    _open(response, "admin")
    return {"ok": True, "role": "admin"}


def verify_google(credential: str) -> dict:
    """Checks signature, audience, expiry and issuer of a Google ID token."""
    from google.auth.transport import requests
    from google.oauth2 import id_token

    info = id_token.verify_oauth2_token(credential, requests.Request(), client_id(), clock_skew_in_seconds=10)
    if info.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise ValueError("wrong issuer")
    return info


def _owns_email(info: dict) -> bool:
    """Google vouches for the address itself only for Gmail and Workspace accounts."""
    email = (info.get("email") or "").lower()
    return info.get("email_verified") is True and (email.endswith("@gmail.com") or bool(info.get("hd")))


def _upsert(sub: str, email: str, name: str) -> str:
    with Session() as s:
        u = s.scalar(select(User).where(User.google_sub == sub))
        if u is None:
            u = User(google_sub=sub)
            s.add(u)
        u.email, u.last_login_at = email, _now()
        if not u.custom_name:
            u.name = name
        s.commit()
        return u.id


def google_identity(credential: str) -> dict:
    if not client_id():
        raise HTTPException(503, "google_not_configured")
    from google.auth.exceptions import GoogleAuthError, TransportError
    try:
        info = verify_google(credential)
    except TransportError:
        raise HTTPException(503, "google_unreachable")
    except (ValueError, GoogleAuthError) as e:
        log.warning("google token rejected: %s", type(e).__name__)
        raise HTTPException(401, "google_token_invalid")
    email = (info.get("email") or "").lower()
    if not info.get("sub") or not email or info.get("email_verified") is not True:
        raise HTTPException(403, "email_not_verified")
    return info


@router.post("/google")
def google(body: GoogleIn, response: Response):
    info = google_identity(body.credential)
    email = info["email"].lower()
    who = (info["sub"], email, (info.get("name") or email.split("@")[0])[:120])
    try:
        uid = _upsert(*who)
    except IntegrityError:  # two tabs created the same person at once
        uid = _upsert(*who)
    role = "admin" if _owns_email(info) and email in admin_emails() else "user"
    _open(response, role, uid, google=True)
    return {"ok": True, "role": role}


class DemoIn(BaseModel):
    role: Literal["admin", "user"] = "user"


@router.post("/demo")
def demo(body: DemoIn, response: Response):
    """Localhost only: look at the site as a user or as the admin without Google."""
    if not disabled():
        raise HTTPException(404, "not_found")
    if body.role == "admin":
        _open(response, "admin")
    else:
        _open(response, "user", _upsert("localhost-demo", "demo@example.test", "ডেমো ইউজার"), google=True)
    return {"ok": True, "role": body.role}


@router.post("/logout")
def logout(request: Request, response: Response):
    token = request.cookies.get(COOKIE)
    if token:
        with Session() as s:
            s.execute(delete(AuthSession).where(AuthSession.token_hash == _h(token)))
            s.commit()
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}
