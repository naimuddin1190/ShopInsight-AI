"""Single-admin login. Opaque session token in an HttpOnly cookie, only its hash is stored."""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import time
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base, Session

COOKIE = "si_session"
HOURS = 12
HOSTED = bool(os.getenv("RENDER"))
_fails: list[float] = []


class AuthSession(Base):
    __tablename__ = "auth_sessions"
    token_hash: Mapped[str] = mapped_column(primary_key=True)
    expires_at: Mapped[str]


def disabled() -> bool:
    # Only for a localhost run; a hosted server can never turn login off.
    return os.getenv("AUTH_DISABLED") == "1" and not HOSTED


def _h(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def require(request: Request) -> None:
    if disabled():
        return
    token = request.cookies.get(COOKIE)
    if token:
        with Session() as s:
            row = s.get(AuthSession, _h(token))
            if row and row.expires_at > _now():
                return
    raise HTTPException(401, "login_required")


class LoginIn(BaseModel):
    password: str = Field(min_length=1, max_length=200)


router = APIRouter(prefix="/api/v1/auth")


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
    token = secrets.token_urlsafe(32)
    with Session() as s:
        s.execute(delete(AuthSession).where(AuthSession.expires_at < _now()))
        s.add(AuthSession(token_hash=_h(token),
                          expires_at=(datetime.now(timezone.utc) + timedelta(hours=HOURS)).isoformat()))
        s.commit()
    response.set_cookie(COOKIE, token, max_age=HOURS * 3600, httponly=True, samesite="lax", secure=HOSTED, path="/")
    return {"ok": True}


@router.post("/logout")
def logout(request: Request, response: Response):
    token = request.cookies.get(COOKIE)
    if token:
        with Session() as s:
            s.execute(delete(AuthSession).where(AuthSession.token_hash == _h(token)))
            s.commit()
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}
