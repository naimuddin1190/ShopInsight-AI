# Security, privacy and testing

## 17. Security

- Argon2id passwords; opaque session token in an HttpOnly, SameSite=Lax cookie (Secure outside localhost); CSRF token on writes.
- Role and ownership checks on the server for every route. Researchers see only their interviews.
- Rate limits: login 5/min/IP; turns and audio per user; a global daily AI budget guard.
- CORS allowlist, security headers, parameterized SQL only, React escaping, no raw HTML.
- Upload checks: type, 10 MB, 60 seconds.
- Secrets only in `.env`; `.env.example` has names only. Secret scanning in CI.
- Audit log for logins, views of raw interviews, edits, exports, review decisions and deletion.
- The GitHub repository is public: no research data, audio, dumps or keys may be committed.

### Privacy

The Gemini free terms say not to submit sensitive or personal information and that human reviewers may read content. Therefore:

- Shop name and exact address go into a form saved locally and are **not sent to the LLM**. Only answer text and slot context are sent.
- Phone numbers and NID-like numbers are masked before LLM calls, and no such question is asked. Masking is best-effort, so the interviewer is also reminded not to record names.
- Consent states in plain Bangla that answers are processed by an external AI service. Declining AI processing gives a form-only interview.
- Voice is identifiable. Cloud STT requires its own consent; otherwise use text or local Whisper. Gemini transcription stays off by default.
- Every question can be skipped. Interviews can be withdrawn, removing that shopkeeper's raw data, and their core and warehouse rows on the next run.
- Proposed retention: audio off by default, 30 days if consented; raw interviews 12 months. *(open decision)*
- Participants must be adults; consent confirms it.

Open point: whether free-tier use suits real shopkeeper data at larger scale. For the feasibility demo, use consented, non-sensitive answers only; a wider study should use a paid tier or a local model. This is engineering guidance, not legal advice.

## 19. Testing

| Level | Tool | Covers |
|---|---|---|
| Unit | pytest | Numerals, number words, money, units, quote check, slot selection |
| API | pytest + httpx + PostgreSQL | Auth, RBAC, turns, idempotency, degraded AI |
| Pipeline | pytest | Each rule, duplicates, idempotency, reconciliation, no double-count |
| Frontend | Vitest, Testing Library | Language switch, mic-denied fallback, key parity |
| End to end | Playwright | Login, text interview, ETL, dashboard; Bangla print check |
| AI evaluation | `evals/` | About 60 labelled answers: 20 bn, 20 en, 20 Banglish |
| Speech evaluation | `evals/` | About 30 clips across providers |
| Manual | checklist | Chrome, Edge, Firefox, Android Chrome; a real microphone |

CI uses fake providers and never consumes quota. Real-provider evaluations run by hand and results are saved with model name and date.

Targets: field accuracy ≥ 90% per language, **zero** fabricated values accepted, estimates preserved ≥ 95%. These are goals until measured. No feature is called working without a recorded test.
