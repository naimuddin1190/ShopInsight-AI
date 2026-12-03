# Roadmap, risks and decisions

## 20. Roadmap (solo, 4 weeks)

The prompt's 12 phases, reordered so the risky parts are tested first and there is always something to demo.

```mermaid
flowchart LR
  W1["Week 1<br/>Foundation, STT and LLM spike,<br/>text engine"] --> W2["Week 2<br/>Extraction, bilingual UI,<br/>voice"]
  W2 --> W3["Week 3<br/>Auth, ETL, review queue,<br/>warehouse"]
  W3 --> W4["Week 4<br/>Dashboard, reports,<br/>testing, demo"]
```

| # | Phase (prompt phase) | Week | Tasks | Deliverable | Needs | Done when |
|---|---|---|---|---|---|---|
| 1 | Plan (1) | 0 | These documents | Approved plan | - | Owner approves |
| 2 | Foundation (2) | 1 | WSL Docker, FastAPI, models, migrations, seed reference data | Running API and DB | 1 | Migrate up/down works, CI green |
| 3 | Spikes (new) | 1 | Compare STT, test LLM schema output, confirm quotas | Results in `evals/` | 2, API keys | Provider chosen from numbers |
| 4 | Text engine (4) | 1 | Slots, controller, consent, resume | API interview | 2 | One fake and one real run pass |
| 5 | Extraction (5) | 2 | Schema, quote and number checks, AI eval | Validated facts | 3, 4 | Eval recorded, zero fabricated accepted |
| 6 | Bilingual UI (3) | 2 | Next.js, next-intl, interview screens | Web interview | 4 | Key parity, mobile check |
| 7 | Voice (6) | 2 | Recording, STT, edit, TTS, fallbacks | Voice interview | 3, 6 | Real Bangla interview and every fallback tested |
| 8 | Auth (7) | 3 | Login, roles, audit | Protected app | 2, 6 | Authorization tests pass |
| 9 | ETL (8) | 3 | Clean, validate, duplicates, review, Prefect | Core data | 5 | Idempotency and reconciliation pass |
| 10 | Warehouse (9) | 3 | Star schema, SCD2, marts | dw | 9 | Grain and double-count tests pass |
| 11 | Dashboard (10) | 4 | Pages, exports, bn/en PDF | Admin app | 8, 10 | Numbers match SQL, Bangla PDF checked |
| 12 | Quality and demo (11, 12) | 4 | E2E, security review, README, optional deployment | Demo | all | Checklist complete |

If time runs short, cut in this order: deployment, user management page, questionnaire editor, SCD2, Excel. Do not cut consent, raw preservation, validation, review queue or warehouse tests.

Work is incremental: each phase ends with tests and a short demo. The app runs only on localhost until phase 8 adds login.

## 21. Risks

| Risk | Likelihood | Response |
|---|---|---|
| Weak Bangla speech accuracy, noise, dialect | High | Early spike, editable text, number confirmation, text mode |
| Gemini quota cuts or exhaustion | High | One call per turn, Flash-Lite, queue, stored questions, swappable provider |
| Free-tier data terms | High | Local identity form, masking, consent, form-only mode |
| 8 GB RAM | High | Only Postgres in Docker, WSL memory cap, cloud STT, no Airflow |
| Scope too large | High | Must-have list and cut order |
| Too few real interviews for conclusions | High | Show n, label sample data, claim feasibility only |
| LLM invents values | Medium | Quote and number checks, review queue |
| edge-tts breaks | Medium | Cache, browser voice, text |
| Wrong unit or product match | Medium | Never assume unit; human-approved aliases |
| Bangla PDF rendering | Medium | Browser print, visual test |

## Open decisions

Each has a default. Approving the plan accepts these unless changed.

| # | Question | Default |
|---|---|---|
| 1 | Instructor's deadline and required deliverables? | 4 weeks, live demo + repo |
| 2 | Who operates the interview? | Researcher brings phone/laptop, shopkeeper speaks |
| 3 | Database | Docker in WSL2; Neon if it fails |
| 4 | Is cloud STT acceptable (with consent)? | Yes, Groq if the spike supports it; needs a free Groq account |
| 5 | Keep audio? | No |
| 6 | Reply to Banglish in | Bangla script |
| 7 | Products per interview | 5 |
| 8 | Data retention | 12 months raw |
| 9 | Focus shops and area for first trial | Grocery (মুদি) shops, one district |
| 10 | Deploy online? | Local demo first |
| 11 | Repository visibility | Currently public; code and docs only |

Needed from the owner after approval: a free Gemini API key (and a Groq key if decision 4 is yes) in a local `.env`. Keys must never be pasted into chat or git.
