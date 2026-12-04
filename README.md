# Interviewer-Ai

(Formerly ShopInsight AI. The hosts shopinsight-ai.vercel.app and shopinsight-api.onrender.com keep their old names.)

> দোকানের কথা, বাজারের তথ্য

An AI-powered market research platform for Bangladesh. It interviews shopkeepers by **voice or text** in Bangla, English or Banglish, turns the conversation into validated structured data, and runs it through an ETL pipeline into a star schema and a bilingual dashboard.

**Status: working demo. The full plan below is in progress.**

## বাংলায় সংক্ষেপে

AI দোকানদারের সাথে বাংলায় কথা বলে একটা একটা করে প্রশ্ন করবে। উত্তর লেখা হয়ে স্ক্রিনে আসবে, ভুল থাকলে ঠিক করা যাবে। মূল উত্তর আলাদা রাখা হবে। সেখান থেকে দাম, পণ্য, বিক্রি ইত্যাদি বের করে যাচাই করা হবে, তারপর ETL পাইপলাইন দিয়ে warehouse এ যাবে এবং ড্যাশবোর্ডে দেখা যাবে।

## Plan documents

| Document | Covers (master prompt section 20 item) |
|---|---|
| [docs/architecture.md](docs/architecture.md) | Summary, architecture, stack, cost, frontend, backend, dashboard, folders (1-7, 16, 18) |
| [docs/interview-engine.md](docs/interview-engine.md) | Interview engine, language, voice (8-10) |
| [docs/database.md](docs/database.md) | ER diagram, tables (11-12) |
| [docs/data-pipeline.md](docs/data-pipeline.md) | Warehouse, ETL (13-14) |
| [docs/api.md](docs/api.md) | REST endpoints (15) |
| [docs/security-and-testing.md](docs/security-and-testing.md) | Security, privacy, testing (17, 19) |
| [docs/roadmap.md](docs/roadmap.md) | Roadmap, risks, open decisions (20-21) |

## Planned stack

Next.js, TypeScript, Tailwind, shadcn/ui, next-intl · FastAPI, Pydantic, SQLAlchemy, Alembic · PostgreSQL · Gemini API behind a provider-independent layer · Whisper (STT), edge-tts (TTS) · Pandas, Prefect.

Setup, run and test instructions will be added as each part is built and tested.

## Demo

Text and browser-voice interview, rule-based or Gemini extraction, ETL to a star schema, bilingual dashboard. It uses browser speech recognition instead of the planned Whisper, SQLite locally and PostgreSQL online. Online it needs one admin password; multiple roles are not built yet. Prefect is not included yet.

```powershell
python -m venv .venv            # Python 3.12
.venv\Scripts\python -m pip install -r requirements-dev.txt
npm --prefix frontend install
npm --prefix frontend run build
.venv\Scripts\python -m pipeline.seed   # optional, clearly labelled SAMPLE data
powershell -ExecutionPolicy Bypass -File start-demo.ps1
```

Open http://localhost:3000. Tests: `.venv\Scripts\python -m pytest backend`.

For Gemini, copy `.env.example` to `.env`, set `GEMINI_API_KEY`, and restart. Never commit `.env`.

Known limits: spoken Bangla accuracy and the Gemini path are not yet tested with a real microphone or key. Number words cover common values only.

## Deploy (free tiers)

1. **Neon**: create a project and copy the connection string.
2. **Render**: New > Blueprint, choose this repository (`render.yaml`). Fill `DATABASE_URL`, `ADMIN_PASSWORD` (12+ characters) and optionally `GEMINI_API_KEY`. Copy the service URL.
3. **Vercel**: set Root Directory to `frontend`, Framework Preset to Next.js, add `BACKEND_URL` with the Render URL, and redeploy.

Render free sleeps after 15 minutes idle, so the first request can take about a minute.
