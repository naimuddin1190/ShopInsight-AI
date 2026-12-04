from __future__ import annotations

import os
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import (JSON, Boolean, Float, ForeignKey, String, Text, UniqueConstraint,
                        create_engine, event, inspect, text)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")
DATA = ROOT / "data"
DATA.mkdir(exist_ok=True)
# SQLite is the demo database; PostgreSQL is the planned one.
URL = os.getenv("DATABASE_URL") or f"sqlite:///{(DATA / 'shopinsight.db').as_posix()}"
URL = re.sub(r"^postgres(ql)?://", "postgresql+psycopg://", URL)
if os.getenv("RENDER") and URL.startswith("sqlite"):
    raise RuntimeError("DATABASE_URL must point to PostgreSQL on a hosted server")
engine = create_engine(URL, pool_pre_ping=True, connect_args={"check_same_thread": False} if URL.startswith("sqlite") else {})


@event.listens_for(engine, "connect")
def _fk(conn, _):
    if URL.startswith("sqlite"):
        conn.execute("PRAGMA foreign_keys=ON")


Session = sessionmaker(engine, expire_on_commit=False)


def uid() -> str:
    return str(uuid.uuid4())


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


class Base(DeclarativeBase):
    pass


class User(Base):
    """A person who signed in with Google. Never sent to the AI."""
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=uid)
    google_sub: Mapped[str] = mapped_column(String, unique=True)  # an email can change, this cannot
    email: Mapped[str] = mapped_column(String)
    name: Mapped[str] = mapped_column(String)
    custom_name: Mapped[bool] = mapped_column(Boolean, default=False)  # chosen here, not taken from Google
    password_hash: Mapped[str | None] = mapped_column(String)
    password_at: Mapped[str | None] = mapped_column(String)
    created_at: Mapped[str] = mapped_column(String, default=now)
    last_login_at: Mapped[str | None] = mapped_column(String)


class Interview(Base):
    __tablename__ = "interviews"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=uid)
    shop_name: Mapped[str] = mapped_column(Text)  # local only, never sent to the LLM
    district: Mapped[str] = mapped_column(String)
    language_mode: Mapped[str] = mapped_column(String, default="auto")
    reply_language: Mapped[str] = mapped_column(String, default="bn")
    status: Mapped[str] = mapped_column(String, default="consent")
    allow_ai: Mapped[bool] = mapped_column(Boolean, default=False)
    current_slot: Mapped[str | None] = mapped_column(String)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=False)
    user_id: Mapped[str | None] = mapped_column(String, index=True)  # empty: taken by the researcher
    topic_id: Mapped[str | None] = mapped_column(String, index=True, default="shop")  # what the interview is about
    mode: Mapped[str | None] = mapped_column(String, default="text")  # text | voice
    voice: Mapped[str | None] = mapped_column(String, default="female")  # female | male
    excluded: Mapped[bool] = mapped_column(Boolean, default=False)  # a trial run: kept, but out of every figure
    started_at: Mapped[str] = mapped_column(String, default=now)
    completed_at: Mapped[str | None] = mapped_column(String)


class Consent(Base):
    __tablename__ = "consent_records"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=uid)
    interview_id: Mapped[str] = mapped_column(ForeignKey("interviews.id"))
    kind: Mapped[str] = mapped_column(String)
    granted: Mapped[bool] = mapped_column(Boolean)
    wording_version: Mapped[str] = mapped_column(String, default="demo-1")
    created_at: Mapped[str] = mapped_column(String, default=now)


class Message(Base):
    __tablename__ = "messages"
    __table_args__ = (UniqueConstraint("interview_id", "client_turn_id"),)
    id: Mapped[str] = mapped_column(String, primary_key=True, default=uid)
    interview_id: Mapped[str] = mapped_column(ForeignKey("interviews.id"))
    seq: Mapped[int]
    role: Mapped[str] = mapped_column(String)
    text: Mapped[str] = mapped_column(Text)  # original, never modified
    stt_draft: Mapped[str | None] = mapped_column(Text)
    input_mode: Mapped[str | None] = mapped_column(String)
    language: Mapped[str | None] = mapped_column(String)
    slot: Mapped[str | None] = mapped_column(String)
    client_turn_id: Mapped[str | None] = mapped_column(String)
    created_at: Mapped[str] = mapped_column(String, default=now)


class SlotState(Base):
    __tablename__ = "slot_states"
    interview_id: Mapped[str] = mapped_column(ForeignKey("interviews.id"), primary_key=True)
    slot: Mapped[str] = mapped_column(String, primary_key=True)
    status: Mapped[str] = mapped_column(String)
    value: Mapped[dict | None] = mapped_column(JSON)
    clarify_count: Mapped[int] = mapped_column(default=0)


class Extraction(Base):
    __tablename__ = "extraction_results"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=uid)
    interview_id: Mapped[str] = mapped_column(ForeignKey("interviews.id"))
    message_id: Mapped[str] = mapped_column(ForeignKey("messages.id"))
    slot: Mapped[str] = mapped_column(String)
    value: Mapped[dict] = mapped_column(JSON)
    quote: Mapped[str] = mapped_column(Text)
    confidence: Mapped[float | None] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String)  # accepted | needs_review
    warnings: Mapped[list] = mapped_column(JSON, default=list)
    provider: Mapped[str] = mapped_column(String)
    source: Mapped[str] = mapped_column(String, default="shopkeeper_reported")
    created_at: Mapped[str] = mapped_column(String, default=now)


class ReviewItem(Base):
    __tablename__ = "review_items"
    __table_args__ = (UniqueConstraint("ref", "rule"),)
    id: Mapped[str] = mapped_column(String, primary_key=True, default=uid)
    interview_id: Mapped[str] = mapped_column(ForeignKey("interviews.id"))
    ref: Mapped[str] = mapped_column(String)
    rule: Mapped[str] = mapped_column(String)
    detail: Mapped[str] = mapped_column(Text)
    decision: Mapped[str | None] = mapped_column(String)  # accept | reject
    created_at: Mapped[str] = mapped_column(String, default=now)


class EtlRun(Base):
    __tablename__ = "etl_runs"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=uid)
    status: Mapped[str] = mapped_column(String)
    steps: Mapped[list] = mapped_column(JSON, default=list)
    error: Mapped[str | None] = mapped_column(Text)
    started_at: Mapped[str] = mapped_column(String, default=now)
    finished_at: Mapped[str | None] = mapped_column(String)


def _add_missing_columns() -> None:
    """Additive only: new columns are appended and filled with their default. Nothing is dropped or changed."""
    for table in Base.metadata.sorted_tables:
        have = {c["name"] for c in inspect(engine).get_columns(table.name)}
        for col in [c for c in table.columns if c.name not in have]:
            with engine.begin() as conn:
                guard = "IF NOT EXISTS " if engine.dialect.name == "postgresql" else ""
                conn.execute(text(f'ALTER TABLE {table.name} ADD COLUMN {guard}{col.name} {col.type.compile(engine.dialect)}'))
                if col.default is not None and col.default.is_scalar:
                    conn.execute(table.update().where(col.is_(None)).values({col.name: col.default.arg}))
                if (table.name, col.name) == ("interviews", "mode"):  # older interviews: say how they were really given
                    conn.execute(text("UPDATE interviews SET mode = 'voice' WHERE id IN "
                                      "(SELECT interview_id FROM messages WHERE input_mode IN ('voice', 'live'))"))


_ready = False


def init_db() -> None:
    global _ready
    if not _ready:
        from . import topics  # noqa: F401  its tables belong to the same schema

        Base.metadata.create_all(engine)
        _add_missing_columns()
        with Session() as s:
            topics.ensure_builtin(s)
            s.commit()
        _ready = True
