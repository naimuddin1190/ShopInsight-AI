# Data pipeline and warehouse

## 13. Warehouse (star schema)

```mermaid
erDiagram
  dim_date ||--o{ fact_interview : on
  dim_shop ||--o{ fact_interview : at
  dim_location ||--o{ fact_interview : in
  dim_shop_category ||--o{ fact_interview : of
  dim_date ||--o{ fact_product_price : on
  dim_shop ||--o{ fact_product_price : at
  dim_location ||--o{ fact_product_price : in
  dim_shop_category ||--o{ fact_product_price : of
  dim_product ||--o{ fact_product_price : for
  dim_date ||--o{ fact_market_response : on
  dim_shop ||--o{ fact_market_response : at
  dim_location ||--o{ fact_market_response : in
  dim_shop_category ||--o{ fact_market_response : of
  dim_product |o--o{ fact_market_response : about
  dim_topic ||--o{ fact_market_response : categorizes
```

| Fact | Grain | Measures |
|---|---|---|
| fact_interview | one completed interview | duration, answered/total slots, customers min/max, sales min/max, quality score |
| fact_product_price | interview × product × standard unit × price type (purchase or selling) | price min, max, midpoint, is_estimated |
| fact_market_response | interview × topic × answer option × optional product | always 1 |

- Join facts only through shared dimensions, never fact to fact, or rows multiply. Margin first pivots purchase and selling rows for the same interview, product and unit.
- "Shops using bKash" is `COUNT(DISTINCT` durable shop id `)`, because a shop may be interviewed many times and answers are multi-select.
- The latest price per shop and product is used for comparisons; all rows for trends. Estimated prices are included but can be filtered, and averages show n and the median.
- `dim_shop` is SCD type 2 (category, size, location); other dimensions are type 1. Unknown members use key 0.
- `is_sample` is carried on every fact.

## 14. ETL

```mermaid
flowchart LR
  A["app<br/>responses + extractions"] --> B["1 extract<br/>incremental, retry queued AI"]
  B --> C["2 clean<br/>digits, money, units, names"]
  C --> D["3 validate<br/>rules + duplicates"]
  D -->|valid| E["4 transform<br/>core tables"]
  D -->|suspicious| R["review queue"]
  R -->|human decision| C
  E --> F["5 aggregate<br/>dw star schema + marts"]
  F --> G["dashboard, reports"]
  B -.-> O["ops: runs, steps, counts"]
  C -.-> O
  D -.-> O
  E -.-> O
  F -.-> O
```

Five Prefect flows, one per numbered step, and a parent flow. The same functions run through `python -m pipeline.run` without Prefect. Airflow can later wrap those functions as five DAGs.

Staging holds both the cleaned and the original value. Validation and duplicate detection run before anything enters core.

| Rule | Action |
|---|---|
| Missing required slot | warning, lowers quality score |
| Price ≤ 0 or negative quantity | error, review |
| Outside 3×IQR for product + unit (when n ≥ 8), or a configured hard range | review |
| Purchase above selling price | review |
| Unit cannot be converted | review, not converted |
| Product match below threshold | review with suggestion |
| Same shop, same day, near-identical answers | possible duplicate, review |
| Extraction `needs_review` | review |

No suspicious record is deleted. Review decisions are stored and reapplied on later runs.

Product names: exact alias match, then trigram similarity with transliteration; new aliases are added only by a person.

Each run is **idempotent**: upsert on natural keys, a watermark with a small overlap, and one transaction per step. Re-running the same input must leave counts unchanged, and a test checks it. Reconciliation: rows in = accepted + review + rejected at each step.
