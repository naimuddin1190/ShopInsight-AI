"""One topic's interviews as an Excel workbook, laid out for a researcher.

Sheets: a cover with what the file holds, one row per person with one column per question,
the questions themselves, and every answer as its own row (the tidy form for analysis).
Values are the checked answers; the respondent's own words stay beside them. Nothing is invented.
"""
from __future__ import annotations

import io
from datetime import datetime, timezone

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from sqlalchemy import select

from . import engine as eng
from . import topics as tp
from .db import Interview

BRAND = "0B6B5C"
SOFT = "E2F3EE"
HEAD = Font(bold=True, color="FFFFFF")
FILL = PatternFill("solid", fgColor=BRAND)
SOFT_FILL = PatternFill("solid", fgColor=SOFT)
AMBER = PatternFill("solid", fgColor="FEF3C7")
GREY = Font(color="7A8A86", italic=True)
LINE = Border(bottom=Side(style="thin", color="E2E9E6"))
WRAP = Alignment(wrap_text=True, vertical="top")
KINDS = {"text": "লেখা উত্তর", "amount": "সংখ্যা", "taka": "টাকা", "yesno": "হ্যাঁ / না", "choice": "একটি বাছাই", "multi": "একাধিক বাছাই"}
STATUS = {"answered": "উত্তর আছে", "needs_review": "যাচাই বাকি", "rejected": "বাতিল", "unknown": "জানেন না", "refused": "বলতে চাননি",
          "skipped": "বাদ", "pending": "জিজ্ঞেস হয়নি"}


def safe(v):
    """A respondent's words must never run as a formula."""
    return "'" + v if isinstance(v, str) and v[:1] in ("=", "+", "-", "@", "\t", "\r") else v


LABELS: dict = {}  # filled by the caller with the catalogue names


def label(k: str, opts: dict | None) -> str:
    if opts and k in opts:
        return opts[k]["bn"] or opts[k]["en"]
    return LABELS[k]["bn"] if k in LABELS else k


def cell_value(a: dict):
    """A number stays a number, so the column can be summed and charted."""
    v = a["value"]
    if a["status"] not in ("answered", "needs_review") or not v:
        return None
    if v.get("minimum") is not None:
        lo, hi = v["minimum"], v["maximum"]
        if lo == hi:
            return lo
        return f"{lo:g} - {hi:g}"
    if "items" in v:
        return ", ".join(label(x, a.get("options")) for x in v["items"])
    if "item" in v:
        return label(v["item"], a.get("options"))
    if "answer" in v:
        return "হ্যাঁ" if v["answer"] else "না"
    return v.get("text") or v.get("unparsed") or ""


def _table(ws, head: list[str], rows: list[list], widths: list[int], start: int = 1):
    for j, h in enumerate(head, 1):
        c = ws.cell(start, j, h)
        c.font, c.fill, c.alignment = HEAD, FILL, Alignment(wrap_text=True, vertical="center")
    ws.row_dimensions[start].height = 36
    for i, r in enumerate(rows, start + 1):
        for j, v in enumerate(r, 1):
            c = ws.cell(i, j, safe(v))
            c.alignment, c.border = WRAP, LINE
            if i % 2 == 0:
                c.fill = PatternFill("solid", fgColor="F7FAF9")
    for j, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(j)].width = w
    ws.freeze_panes = ws.cell(start + 1, 3 if len(head) > 3 else 1)
    if rows:
        ws.auto_filter.ref = f"A{start}:{get_column_letter(len(head))}{start + len(rows)}"


def build(s, topic: tp.Topic, include_sample: bool, labels: dict) -> bytes:
    LABELS.update(labels)
    stmt = select(Interview).where(Interview.excluded.is_(False), Interview.status == "completed",
                                   Interview.topic_id == topic.id).order_by(Interview.started_at)
    if not include_sample:
        stmt = stmt.where(Interview.is_sample.is_(False))
    ivs = list(s.scalars(stmt.limit(5000)))
    answers = {iv.id: eng.summary(s, iv) for iv in ivs}

    # Question order: the topic's own for a written topic; the order first met for the shop survey.
    cols: dict[str, dict] = {}
    if not topic.builtin:
        for key, kind, bn, en, opts in tp.slots(topic):
            cols[key] = {"q": bn or en, "kind": kind, "options": opts}
    for iv in ivs:
        for a in answers[iv.id]:
            cols.setdefault(a["slot"], {"q": a["question"], "kind": a["kind"], "options": {}})
    subject = (topic.subject_bn or topic.subject_en or "উত্তরদাতা") if not topic.builtin else "দোকান"
    title = topic.title_bn or topic.title_en

    wb = Workbook()
    cover = wb.active
    cover.title = "সারাংশ"
    cover.sheet_view.showGridLines = False
    cover.column_dimensions["A"].width = 26
    cover.column_dimensions["B"].width = 70
    cover["A1"] = "ShopInsight AI"
    cover["A1"].font = Font(bold=True, size=16, color=BRAND)
    cover["A2"] = title
    cover["A2"].font = Font(bold=True, size=14)
    cover["A3"] = topic.intro_bn or topic.intro_en
    cover["A3"].alignment = WRAP
    cover.merge_cells("A2:B2")
    cover.merge_cells("A3:B3")
    cover.row_dimensions[3].height = 36
    facts = [("তৈরির সময়", datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")),
             ("সম্পন্ন ইন্টারভিউ", len(ivs)), ("প্রশ্ন", len(cols)),
             ("নমুনা ডেটা", "যুক্ত আছে, এটা আসল গবেষণা নয়" if include_sample else "নেই, শুধু আসল ইন্টারভিউ"),
             ("শিটগুলো", "উত্তর: একজন এক সারি, প্রতিটি প্রশ্ন এক কলাম। প্রশ্ন: প্রশ্নের তালিকা। "
                         "বিস্তারিত: প্রতিটি উত্তর আলাদা সারিতে, বিশ্লেষণের জন্য।"),
             ("কীভাবে তৈরি", "উত্তর কথোপকথন থেকে আলাদা করে নিয়ম দিয়ে যাচাই করা। \"নিজের কথায়\" কলামে উত্তরদাতার নিজের কথা। "
                            "হলুদ ঘর মানে যাচাই বাকি।"),
             ("গোপনীয়তা", "শুধু গবেষণার কাজে ব্যবহার করুন। নাম বা ফোন নম্বর এই ফাইলে নেই।")]
    for i, (k, v) in enumerate(facts, 5):
        cover.cell(i, 1, k).font = Font(bold=True, color=BRAND)
        c = cover.cell(i, 2, v)
        c.alignment = Alignment(wrap_text=True, vertical="top", horizontal="left")
        cover.cell(i, 1).fill = cover.cell(i, 2).fill = SOFT_FILL if i % 2 else PatternFill()
        cover.row_dimensions[i].height = 34 if len(str(v)) > 60 else 20

    # One row per person.
    ws = wb.create_sheet("উত্তর")
    head = ["ক্রম", subject, "জেলা", "তারিখ", "মাধ্যম"] + [f"{i}. {c['q']}" for i, c in enumerate(cols.values(), 1)] + ["উত্তর দেওয়া", "আইডি"]
    rows, review_cells = [], []
    for n, iv in enumerate(ivs, 1):
        by = {a["slot"]: a for a in answers[iv.id]}
        vals = []
        for j, key in enumerate(cols, 6):
            a = by.get(key)
            vals.append(cell_value(a) if a else None)
            if a and a["status"] == "needs_review":
                review_cells.append((n + 1, j))
        done = sum(1 for a in by.values() if a["status"] in ("answered", "needs_review"))
        rows.append([n, iv.shop_name, LABELS.get(iv.district, {}).get("bn", iv.district), iv.started_at[:10],
                     "কথা" if iv.mode == "voice" else "লিখে", *vals, f"{done} / {len(by)}", iv.id])
    _table(ws, head, rows, [6, 22, 12, 12, 8] + [24] * len(cols) + [12, 38])
    for r, c_ in review_cells:
        ws.cell(r, c_).fill = AMBER
    for r in range(2, len(rows) + 2):
        for c_ in range(6, 6 + len(cols)):
            if ws.cell(r, c_).value is None:
                ws.cell(r, c_).value, ws.cell(r, c_).font = "—", GREY

    # The questions.
    qs = wb.create_sheet("প্রশ্ন")
    qrows = []
    for i, (key, col) in enumerate(cols.items(), 1):
        got = sum(1 for iv in ivs for a in answers[iv.id] if a["slot"] == key and a["status"] in ("answered", "needs_review"))
        opts = ", ".join((o[0] if isinstance(o, tuple) else o.get("bn", "")) for o in (col["options"] or {}).values())
        qrows.append([i, key, col["q"], KINDS.get(col["kind"], col["kind"]), opts, got])
    _table(qs, ["ক্রম", "কোড", "প্রশ্ন", "উত্তরের ধরন", "বাছাইয়ের অপশন", "কতজন উত্তর দিয়েছেন"], qrows, [6, 12, 50, 16, 40, 14])

    # Every answer on its own row.
    tidy = wb.create_sheet("বিস্তারিত")
    trows = []
    for iv in ivs:
        for a in answers[iv.id]:
            v = a["value"] or {}
            trows.append([iv.id, iv.started_at[:10], iv.shop_name, a["slot"], a["question"], KINDS.get(a["kind"], a["kind"]),
                          cell_value(a), v.get("minimum"), v.get("maximum"), v.get("unit") or ("টাকা" if v.get("currency") else None),
                          STATUS.get(a["status"], a["status"]), a.get("quote")])
    _table(tidy, ["আইডি", "তারিখ", subject, "প্রশ্নের কোড", "প্রশ্ন", "ধরন", "উত্তর", "সর্বনিম্ন", "সর্বোচ্চ", "একক",
                  "অবস্থা", "নিজের কথায়"], trows, [38, 12, 20, 14, 40, 14, 26, 10, 10, 10, 14, 40])

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
