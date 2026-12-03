# Interview engine

## 8. Design

**Code decides what to ask; the LLM understands the answer and words the follow-up.** A fully LLM-driven interview can repeat itself, skip consent or wander. A fixed form cannot adapt. This hybrid avoids both, and works in a reduced form with no LLM.

```mermaid
stateDiagram-v2
  [*] --> Greeting
  Greeting --> Consent
  Consent --> Declined: no
  Consent --> Asking: yes
  Asking --> Processing: answer
  Processing --> Clarifying: ambiguous or incomplete
  Clarifying --> Processing: answer
  Processing --> Asking: next slot
  Processing --> Summary: required slots resolved
  Summary --> Asking: correction
  Summary --> Completed: confirmed
  Asking --> Paused: leave
  Paused --> Asking: resume
  Asking --> Withdrawn: stop
  Declined --> [*]
  Completed --> [*]
  Withdrawn --> [*]
```

### Slots

Each question in the configurable bank fills one or more slots (for example `daily_customer_count`). A slot has a type, required flag, priority, conditions and bilingual wording. Its status is `open`, `answered`, `needs_clarification`, `unknown`, `not_applicable`, `skipped` or `refused`. Any status except open and needs_clarification is resolved, so it is not asked again.

Products are a repeating group: name, variety/brand, unit, purchase price, selling price. The default cap is 5 products, to keep the interview near 15 minutes.

### Turn rules

1. Save the raw answer; `client_turn_id` makes retries idempotent.
2. One LLM call extracts facts for **all** open slots and drafts a short follow-up.
3. Validate on the server.
4. Pick the next slot: clarification first (at most 2 per slot), then the rest of the current product, then by priority.
5. Use the LLM wording only if it targets that slot, contains one question, and fits the language and length limits. Otherwise use the stored wording.

### Validation of every extracted value

- Valid against the Pydantic schema for its slot.
- `quote` must occur in the saved answer after Unicode normalization.
- Each number must be derivable from that quote (digits, Bangla digits or number words such as দেড়, আড়াই, হাজার, লাখ).
- Range and unit checks; purchase price above selling price is a warning.
- "প্রায়", "around" or a range keeps `is_estimated=true` with `minimum` and `maximum`.
- Failed values are stored as `needs_review`, never silently dropped or accepted.

```json
{
  "slot": "daily_sales",
  "value": {"minimum": 10000, "maximum": 15000, "currency": "BDT", "is_estimated": true},
  "quote": "প্রায় ১০ থেকে ১৫ হাজার টাকার",
  "detected_language": "bn",
  "confidence": 0.9,
  "source": "shopkeeper_reported"
}
```

LLM confidence is self-reported and not calibrated. Rule checks, not confidence alone, decide acceptance.

Answer text is delimited and treated as data in the prompt. The model has no tools, so an instruction hidden in an answer has nothing to act with, and its output is still validated.

## 9. Language strategy

- Modes: Bangla, English, Auto. UI language and interview language are independent.
- Detection: Bangla script means `bn`; Latin script is classified as English or Banglish by the LLM, with a word-list fallback. Auto mode replies to Banglish in Bangla script, because Bangla TTS needs it. *(open decision)*
- Store original text, language, and optional translation. The original is immutable.
- Normalization: NFC, Bangla digits to ASCII, number words, currency (৭৫ টাকা, 75 taka, BDT 75 → 75.00 BDT), units (কেজি, kg, পোয়া, হালি, ডজন, লিটার, বস্তা). Bag size must be asked and is never assumed.
- Tone: short, polite "আপনি", everyday words (কাস্টমার, সাপ্লায়ার, বাকি), one question each time.

## 10. Voice

Browser capability is checked first, but no option is declared working until tested.

| STT option | For | Against |
|---|---|---|
| Groq `whisper-large-v3` | Large Whisper with no local load | Audio leaves the device, quota |
| Local `faster-whisper` (small, or a Bangla fine-tuned medium, int8) | Private, offline | CPU only, 8 GB RAM; speed unmeasured |
| Gemini `gemini-3.5-transcribe` | Listed with free audio input | Free-tier content may be reviewed by humans |
| Browser SpeechRecognition (`bn-BD`) | No server work | Browser-dependent; may use the vendor's cloud |

Published results vary widely. One fine-tuned large-v3-turbo model card reports normalized WER of 78.8 before and 11.1 after Bangla fine-tuning (https://huggingface.co/mozilla-ai/whisper-large-v3-turbo-bn). On Sylheti speech a Common Voice-trained Whisper model was reported with WER above 100 (found in search results, paper not read in full). So we measure our own recordings.

**Speech spike (first week):** record about 30 shop-style clips (quiet, noisy, numbers, Banglish), compare word error rate, **price/number accuracy**, and latency. Choose the default from results saved in `evals/`. Target: numbers correct in at least 85% of clips before editing, response under 5 seconds. Missing the target changes the default provider or makes confirmation more prominent.

Flow: play question → push to talk → `MediaRecorder` (WebM/Opus, or MP4 on Safari) → upload → draft transcript → edit/confirm → submit. The STT draft and the confirmed text are both stored.

| Failure | Handling |
|---|---|
| Mic denied / unsupported | Explain, switch to text |
| STT error or timeout | Keep the clip in memory, retry once, next consented provider, then text |
| Empty or very short speech | Do not submit; ask to try again |
| Long pause | Recording ends only on tap; 60 second cap with a warning |
| Network loss | Keep confirmed text locally, resend with the same `client_turn_id` |
| Double tap | Idempotent on `client_turn_id` |
| TTS failure | Browser speech if a Bangla voice exists, else text only |

TTS: `bn-BD-NabanitaNeural` or `bn-BD-PradeepNeural`. Audio is cached by text hash, so stored questions are generated once.

Audio is not kept by default. Storage requires a separate consent and is deleted after the retention period.
