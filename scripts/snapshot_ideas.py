#!/usr/bin/env python3
"""Build data/ideas.json from a CSV export of the "Yaru Ideas List" Google Sheet.

Usage:  python3 -I scripts/snapshot_ideas.py data/source/<export>.csv
        (defaults to the newest CSV in data/source/)

The app reads ONLY data/ideas.json at runtime - it never talks to Google Sheets.
IDs are slugs of the English title, so they stay stable if rows are reordered.
Thai display text comes from data/source/ideas-th.tsv (matched by English title).
"""
import csv, json, re, sys, datetime, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "source"
SHEET_URL = "https://docs.google.com/spreadsheets/d/1ZxedtPEIyHRsFDJFUJUFwm3ICPJB0GFaC2AtkjVqF7A/edit?gid=1604490434"


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def main():
    if len(sys.argv) > 1:
        csv_path = Path(sys.argv[1])
    else:
        csv_path = sorted(SRC.glob("*.csv"))[-1]
    raw = csv_path.read_bytes()
    rows = list(csv.DictReader(raw.decode("utf-8").splitlines()))

    th = {}
    for line in (SRC / "ideas-th.tsv").read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        _, en, t, s = line.split("\t")
        th[en.strip()] = (t.strip(), s.strip())

    en = {}
    for line in (SRC / "ideas-en.tsv").read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        t, summ = line.split("\t")
        en[t.strip()] = summ.strip()

    ideas, seen, missing = [], set(), []
    for r in rows:
        title = (r.get("TITLE") or "").strip()
        if not title:
            continue
        i = slug(title)
        if i in seen:
            sys.exit(f"duplicate id {i}")
        seen.add(i)
        t = th.get(title)
        if not t or title not in en:
            missing.append(title)
            t = ("", "")
        g = lambda k: (r.get(k) or "").strip()
        ideas.append({
            "id": i,
            "title": title,
            "title_th": t[0],
            "summary_th": t[1],
            "summary_en": en.get(title, ""),
            "description": g("DESCRIPTION"),
            "problem": g("PROBLEM"),
            "solution": g("SOLUTION"),
            "target_audience": g("TARGET AUDIENCE"),
            "category": g("CATEGORY"),
            "subcategory": g("SUBCATEGORY"),
            "business_model": g("BUSINESS MODEL"),
            "pricing_ideas": g("PRICING IDEAS"),
            "mvp_features": g("POTENTIAL MVP FEATURES"),
            # TAM / SAM / PAIN EXPRESSIONS intentionally not copied: unverified market numbers
            # must never reach customer-facing copy (Yaru copy rules).
        })
    if missing:
        sys.exit("missing Thai or English summary for: " + ", ".join(missing))

    out = {
        "source": SHEET_URL,
        "source_file": csv_path.name,
        "source_sha256": hashlib.sha256(raw).hexdigest(),
        "snapshot_date": datetime.date.today().isoformat(),
        "count": len(ideas),
        "ideas": ideas,
    }
    (ROOT / "data" / "ideas.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote data/ideas.json with {len(ideas)} ideas from {csv_path.name}")


if __name__ == "__main__":
    main()
