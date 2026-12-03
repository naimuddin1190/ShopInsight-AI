# API specification

## 15. Endpoints

Base `/api/v1`. JSON, OpenAPI at `/docs`. Errors use RFC 9457 problem details with a stable `code` the UI translates. Lists take `page`, `page_size` (max 100), `sort` and filters. S = Super Admin, A = Admin, R = Researcher (own interviews only). S can do everything A can.

| Method and path | Access | Purpose |
|---|---|---|
| POST /auth/login, /auth/logout | public / any | Start, end session |
| GET /auth/me | any | Current user |
| GET, POST /users · PATCH /users/{id} | S | User management |
| GET, POST /shops · GET, PATCH /shops/{id} | A, R | Shops |
| GET /locations, /shop-categories, /products | any | Reference data |
| POST /interviews · GET /interviews · GET /interviews/{id} | A, R | Create, list, detail |
| POST /interviews/{id}/consents | A, R | Record decision |
| POST /interviews/{id}/turns | A, R | Submit confirmed answer, get next question |
| POST /interviews/{id}/pause, /resume, /complete, /withdraw | A, R | Lifecycle |
| GET /interviews/{id}/transcript, /extractions | A, R | Raw and structured data |
| POST /interviews/{id}/transcriptions | A, R | Audio to draft text (max 60 s) |
| GET /tts/{hash} | A, R | Cached question audio |
| GET /voice/capabilities | any | Configured providers |
| GET, POST /questionnaires · PATCH /questionnaires/{id} · POST /questionnaires/{id}/publish | A | Questionnaire versions |
| GET /review-items · POST /review-items/{id}/decision | A | Review queue |
| GET /analytics/overview, /product-prices, /demand, /geography, /payments, /challenges | A | Aggregates |
| GET /etl/status, /etl/runs, /etl/runs/{id} | A | Monitoring |
| POST /etl/trigger | A | Queue a run; 409 if one is running |
| GET /reports/export?type=&format=csv or xlsx | A | Export, formula-injection safe |
| GET /health | public | Liveness |

Changes from the prompt: the public `/ai/*` endpoints are internal services, because exposing them would let clients spend quota and bypass validation. `/responses` became `/turns` since each submission also returns the next question. PDF is produced by a print page.

### Turn example

Request:

```json
{
  "client_turn_id": "6f8d4c1e-5b2a-4f53-9a59-0c8c1d3f7a10",
  "question_id": "b1a5...",
  "input_mode": "voice",
  "stt_draft_text": "পঁচাত্তর টাকা",
  "text": "৭৫ টাকা",
  "answer_status": "answered"
}
```

Response:

```json
{
  "interview_status": "asking",
  "extractions": [{"slot": "selling_price", "status": "accepted"}],
  "next": {"question_id": "c7e2...", "text": "কত টাকায় কিনছেন?", "language": "bn", "tts_hash": "9d..."},
  "progress": {"resolved": 9, "total": 22},
  "ai_degraded": false
}
```

Status codes: 400 malformed, 401, 403, 404, 409 conflict (a state error, or the same turn id with different content), 413 audio too large, 422 validation, 429 rate limit, 503 provider down. A turn still succeeds with `ai_degraded=true` when only the LLM fails.
