# Architecture

Status: **proposed**, awaiting approval. External facts were checked on 2026-12-03.

## 1. Project summary

Interviewer-Ai (formerly ShopInsight AI) runs interviews on any topic a researcher sets, shopkeepers' markets included, keeps exactly what they said, extracts structured facts with an LLM, validates them, and produces market analytics. It is a research platform, not shop accounting software.

Goal of this version: show that one person can build the complete path, **spoken Bangla answer → raw record → validated extraction → star schema → dashboard**, in about 4 weeks at zero cost.

| Must have | Should have | Later |
|---|---|---|
| Voice and text interview, editable transcript | Questionnaire editor in admin | Airflow |
| Bangla / English / Banglish | SCD2 shop dimension | Offline mobile app |
| Validated extraction with evidence | Excel export | Telephone / WhatsApp interviews |
| Raw → staging → core → star schema | Save and resume | Cloud deployment beyond a demo |
| Review queue for doubtful data | ETL monitoring page | Maps, dialect-specific speech models |
| Bilingual dashboard, login with roles | User management page, PDF reports | |

## 2. Constraints found on the development machine

| Finding | Effect on design |
|---|---|
| 8 GB RAM, i5-10400, no NVIDIA GPU | Large Whisper models and Airflow are not practical locally. One heavy process at a time. |
| Docker is not installed; WSL2 Ubuntu 22.04 is present | Run Docker Engine inside WSL2 rather than Docker Desktop, with only PostgreSQL in a container. |
| Python 3.15 is default; 3.14 and Anaconda 3.12 present | Pin the project to a Python 3.12 virtual environment. |
| Node 22.12 present | Meets the Next.js 16 minimum (20.9). |
| ffmpeg not installed | Not needed for cloud STT. faster-whisper decodes through PyAV. |

## 3. System diagram

```mermaid
flowchart TB
  subgraph Browser["Browser: Next.js, bn default / en"]
    IV["Interview UI<br/>voice + text"]
    AD["Admin dashboard"]
  end
  subgraph API["FastAPI"]
    AUTH["Auth + RBAC"]
    ENG["Interview engine<br/>(deterministic controller)"]
    EXT["Extraction + validation"]
    AN["Analytics + reports"]
    AIL["AI layer: LLM / STT / TTS interfaces"]
  end
  subgraph Providers["Replaceable providers"]
    GEM["Gemini Flash-Lite"]
    STT["Whisper via Groq, or local faster-whisper"]
    TTS["edge-tts, fallback browser speech"]
  end
  subgraph PG["PostgreSQL"]
    APP[("app: raw + operational")]
    STG[("staging")]
    CORE[("core: curated")]
    DW[("dw: star schema")]
    OPS[("ops: runs + review queue")]
  end
  PF["Prefect flows / plain CLI"]
  IV --> ENG
  AD --> AUTH
  AD --> AN
  ENG --> EXT
  ENG --> AIL
  EXT --> AIL
  AIL --> GEM
  AIL --> STT
  AIL --> TTS
  ENG --> APP
  EXT --> APP
  AUTH --> APP
  APP --> PF
  PF --> STG
  STG --> CORE
  CORE --> DW
  PF --> OPS
  DW --> AN
  OPS --> AN
```

One interview turn:

```mermaid
sequenceDiagram
  actor S as Shopkeeper
  participant W as Web app
  participant B as FastAPI
  participant V as STT
  participant L as LLM
  participant D as PostgreSQL
  S->>W: speaks
  W->>B: audio
  B->>V: transcribe
  V-->>B: text
  B-->>W: draft transcript
  S->>W: edits or confirms
  W->>B: confirmed text + client_turn_id
  B->>D: save raw answer (commit first)
  B->>L: answer + open slots, one call
  L-->>B: JSON: facts, quotes, follow-up wording
  B->>B: validate schema, quotes, numbers
  B->>D: save extraction and status
  B->>B: controller picks next slot
  B-->>W: next question + TTS audio
```

The answer is committed **before** the LLM is called, so an AI failure cannot lose it.

## 4. Technology choices

| Area | Choice | Considered | Why |
|---|---|---|---|
| Frontend | Next.js 16, TypeScript, Tailwind 4, shadcn/ui | Streamlit | Full control of mic UX, Bangla type and dashboard. Streamlit is faster but weaker for voice. |
| i18n | next-intl | i18next | Built for the App Router, typed message keys. |
| Charts | HTML and CSS bars | Recharts, Plotly | Same font as the page, no extra library, prints reliably. |
| Backend | FastAPI, Pydantic v2, SQLAlchemy 2, Alembic | Django | Typed validation and OpenAPI by default. |
| Database | PostgreSQL in WSL2 Docker | Neon, Supabase, SQLite | Data stays local. Neon is the fallback if Docker is a problem. Supabase free pauses after a week of low activity. |
| LLM | Gemini 3.5 Flash-Lite | Flash, local LLM | Flash is reported at only 20 requests/day free. A useful local LLM does not fit 8 GB RAM. |
| STT | Whisper, provider chosen by a measured test | Browser speech, Gemini transcribe | See [interview-engine.md](interview-engine.md). |
| TTS | edge-tts | gTTS, browser speech | bn-BD voices available. Unofficial service, so it needs a fallback. |
| ETL | Pandas + SQL, Prefect 3 | Airflow, cron | Prefect runs as normal Python. Airflow is heavy on 8 GB. |
| PDF | Browser print from a report page | WeasyPrint, ReportLab | The browser shapes Bangla conjuncts, and it adds no dependency. |

Analytics stays in Next.js. A second Streamlit/Plotly app would duplicate work.

## 5. Cost and free tiers

Planned spend: **0 BDT**.

| Service | Known limit | Confidence |
|---|---|---|
| Gemini 3.5 Flash-Lite | about 15 requests/min, 500/day. Flash models about 5/min, 20/day | Third-party reading of AI Studio on 2026-10-21 [1]. Google's page gives no fixed number for these models [2]; check the project's own AI Studio page. |
| Gemini free-tier data use | Used to improve products, human reviewers may read it, and the terms say not to submit sensitive or personal information. Users must be 18+. [3] | Official |
| Groq Whisper large-v3 / turbo | 20 requests/min, 2,000/day, 28,800 audio seconds/day [4] | Official page, but it is ambiguous whether this is the free or developer plan. Verify in console. |
| edge-tts | No published quota found; unofficial | Can break. Cached per question, with fallback. |
| Render free (optional demo) | Sleeps after 15 minutes idle, local files lost [5] | Official |
| Neon free (fallback) | 1 GB per project in the November 2026 FAQ; older pages say 0.5 GB [6] | Official, conflicting pages |
| Vercel Hobby (optional) | Not yet verified | Check before deployment |

Capacity estimate: one LLM call per answer, about 20 answers per interview plus retries, gives roughly **20 interviews per day** on 500 requests. When quota runs out the interview continues with stored questions and extraction is queued.

A Claude Pro subscription is used for development only. The app does not use it.

Sources: [1] https://imisofts.com/blog/gemini-api-free-tier-limits/ · [2] https://aistudio.google.com/docs/rate-limits · [3] https://aistudio.google.com/docs/terms and https://aistudio.google.com/docs/pricing · [4] https://console.groq.com/docs/rate-limits · [5] https://render.com/docs/free · [6] https://neon.com/faqs/free-plan-limits-and-quotas

## 6. Frontend

- Routes: `/[locale]/interview/*` and `/[locale]/admin/*`. Default locale `bn`.
- All text in `locales/bn.json` and `locales/en.json`; CI fails if keys differ or JSX contains hardcoded text.
- Hind Siliguri, self-hosted. Numbers and dates use `Intl` with `bn-BD` or `en-BD`.
- Server state in TanStack Query; API types generated from OpenAPI.
- Interview screen: one question, large mic button, editable transcript, progress, and Skip / Don't know / Not applicable / Prefer not to say. Unsent text is kept locally until the server confirms it.
- Designed at 360 px width first, contrast at WCAG AA.

## 7. Backend

A modular monolith: routers → services → repositories. AI access goes only through three small interfaces:

```text
LLMProvider.generate_structured(messages, schema) -> validated object
STTProvider.transcribe(audio, language_hint)      -> text, language, segments
TTSProvider.synthesize(text, voice)               -> audio
```

Provider and model names come from environment variables. Tests use a fake provider that cannot be enabled in production mode. Each call logs provider, latency, tokens and status, not prompt content.

## 16. Admin dashboard

| Page | Contents |
|---|---|
| Overview | Shops, interviews by status, products, locations, data quality score |
| Market insights | Top demanded products, price comparison and trend, availability, buying patterns |
| Geography | District / upazila / market tables and price comparison |
| Interviews | List, raw conversation beside extracted facts and quotes, consent, warnings |
| Review queue | Accept, correct or reject doubtful values, original always visible |
| Pipeline | Runs, step status, row counts, validation errors, duplicates |
| Reports | CSV, Excel, Bangla and English PDF |
| Settings | Questionnaire editor, users and roles |

Every chart shows sample size (n). Groups with n < 5 are marked "not enough data". Sample data carries `is_sample=true`, shows a visible banner, and is excluded by default.

## 18. Folder structure

```text
ShopInsight-AI/
├── frontend/
│   ├── app/[locale]/{interview,admin}/
│   ├── components/  features/  hooks/  lib/  types/
│   └── locales/{bn,en}.json
├── backend/
│   ├── app/{api,ai,interview,models,schemas,services,security,db}/
│   ├── migrations/
│   └── tests/
├── pipeline/
│   ├── flows/          # Prefect
│   ├── cleaning/       # numerals, currency, units, names
│   ├── transform/  validation/  warehouse/
│   ├── run.py          # no Prefect needed
│   └── tests/
├── reference/          # districts, upazilas, product aliases, units
├── evals/              # labelled answers and speech test results
├── docs/
├── docker-compose.yml
├── .env.example
└── README.md
```
