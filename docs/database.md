# Database

## 11. Schemas and ER diagram

One PostgreSQL database, five schemas: `app` (operational and raw), `staging`, `core` (curated, written only by ETL), `dw` (see [data-pipeline.md](data-pipeline.md)), `ops`.

Conventions: UUID keys, `timestamptz` in UTC, `numeric(12,2)` for money, UTF-8, bilingual names as `name_bn` / `name_en`. Only Alembic changes the schema.

```mermaid
erDiagram
  roles ||--o{ users : has
  users ||--o{ auth_sessions : opens
  users ||--o{ interviews : conducts
  users ||--o{ audit_logs : causes
  locations ||--o{ shops : contains
  shop_categories ||--o{ shops : classifies
  shops ||--o{ interviews : has
  questionnaires ||--o{ questions : contains
  questionnaires ||--o{ interviews : used_by
  interviews ||--o{ interview_sessions : has
  interviews ||--o{ consent_records : requires
  interviews ||--o{ messages : contains
  interviews ||--o{ slot_states : tracks
  questions ||--o{ slot_states : defines
  questions ||--o{ responses : answered_by
  messages ||--o| responses : recorded_as
  responses ||--o{ extraction_results : yields
  products ||--o{ product_aliases : known_as
  products ||--o{ product_prices : priced
  interviews ||--o{ product_prices : reports
  extraction_results ||--o{ product_prices : sources
  interviews ||--o{ product_demand : reports
  products ||--o{ product_demand : demanded
  interviews ||--o| shop_profiles : reports
  interviews ||--o{ shop_payment_methods : reports
  payment_methods ||--o{ shop_payment_methods : used
  interviews ||--o{ shop_challenges : reports
  challenges ||--o{ shop_challenges : categorizes
  interviews ||--o{ supply_records : reports
  supplier_types ||--o{ supply_records : categorizes
  interviews ||--o{ customer_behavior : reports
  etl_runs ||--o{ etl_steps : has
  etl_runs ||--o{ review_items : raises

  interviews {
    uuid id PK
    uuid shop_id FK
    uuid interviewer_id FK
    uuid questionnaire_id FK
    text status
    text language_mode
    text channel
    boolean is_sample
    timestamptz started_at
    timestamptz completed_at
  }
  responses {
    uuid id PK
    uuid message_id FK
    uuid question_id FK
    text original_text
    text stt_draft_text
    text detected_language
    text translated_text
    timestamptz created_at
  }
  extraction_results {
    uuid id PK
    uuid response_id FK
    text slot
    jsonb value
    text quote
    numeric confidence
    text status
    text provider
    text prompt_version
  }
  product_prices {
    uuid id PK
    uuid interview_id FK
    uuid product_id FK
    uuid extraction_id FK
    text price_type
    numeric price_min
    numeric price_max
    text unit
    boolean is_estimated
    date observed_on
  }
```

The diagram shows key fields only.

## 12. Tables

### app

| Table | Purpose and important rules |
|---|---|
| roles, users | Argon2 password hash, active flag, unique email |
| auth_sessions | Hashed session token, expiry, revoked_at |
| locations | District, upazila, market. Unique together |
| shop_categories, shops | Shop belongs to a category and location. Owner name and phone are not stored |
| questionnaires, questions | Versioned. Published versions are locked; edits make a new version |
| interviews | Status, language, channel, interviewer, `is_sample` |
| interview_sessions | Each sitting, for save and resume |
| consent_records | Type (`research`, `audio`, `ai_processing`, `cloud_stt`), wording version, decision, time, withdrawal |
| messages | Ordered transcript. Unique `(interview_id, client_turn_id)` |
| responses | Immutable original answer; corrections add a new row |
| slot_states | Current status of every slot |
| extraction_results | Append-only, with status `accepted`, `needs_review`, `rejected`, `superseded` |
| products, product_aliases | Catalogue and spellings (মিনিকেট, miniket) |
| payment_methods, challenges, supplier_types | Bilingual reference lists |
| audit_logs, ai_calls | Who did what; provider usage |

### core

| Table | One row per |
|---|---|
| shop_profiles | interview: employees, customers, sales min/max, years, size, hours |
| product_prices | interview × product × standard unit × price type |
| product_demand | interview × product × signal (popular, rising, falling, scarce, seasonal) |
| shop_payment_methods | interview × method |
| shop_challenges | interview × challenge |
| supply_records | interview × supplier type |
| customer_behavior | interview × attribute × value |

### staging and ops

`staging.stg_extractions` is one normalized row per extracted value. `ops` holds `etl_runs`, `etl_steps` and `review_items` (rule, severity, original, suggestion, decision, reviewer).

Constraints: `price_min > 0`, `price_max >= price_min`, confidence 0 to 1, restricted FK delete on research data (deletion happens through the withdrawal process). Indexes on every FK, `(product_id, observed_on)`, `interviews(status, started_at)`, and trigram on product aliases.

Deviation from the master prompt: named `suppliers` became `supplier_types`, because supplier names are often personal data and are not needed for the analysis. The complete SQL schema will be produced by migrations in phase 2.
