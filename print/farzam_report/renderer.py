"""Offline deterministic WeasyPrint renderer for Farzam unified reports."""
from __future__ import annotations

import json
import sys
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

from jinja2 import Environment, FileSystemLoader, select_autoescape

HERE = Path(__file__).resolve().parent
PERSIAN_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")
JALALI_MONTHS = (
    "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
    "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
)


def to_persian_digits(v: Any) -> str:
    return str(v).translate(PERSIAN_DIGITS)


def gregorian_to_jalali(gy: int, gm: int, gd: int) -> tuple[int, int, int]:
    g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy + 1 if gm > 2 else gy
    days = 355666 + (365 * gy) + ((gy2 + 3) // 4) - ((gy2 + 99) // 100) + ((gy2 + 399) // 400) + gd + g_d_m[gm - 1]
    jy = -1595 + (33 * (days // 12053))
    days %= 12053
    jy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        jy += (days - 1) // 365
        days = (days - 1) % 365
    if days < 186:
        jm = 1 + (days // 31)
        jd = 1 + (days % 31)
    else:
        jm = 7 + ((days - 186) // 30)
        jd = 1 + ((days - 186) % 30)
    return jy, jm, jd


def format_jalali(iso: Any) -> str:
    s = str(iso or "")[:10]
    parts = s.split("-")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        return s or "—"
    jy, jm, jd = gregorian_to_jalali(int(parts[0]), int(parts[1]), int(parts[2]))
    return to_persian_digits(f"{jd} {JALALI_MONTHS[jm - 1]} {jy}")


def fmt_currency_toman(val: Any, unit: str = "toman") -> str:
    try:
        dec = Decimal(str(val or 0))
    except (InvalidOperation, ValueError):
        return "—"
    if unit == "toman":
        dec = dec / Decimal(10)
    neg = dec < 0
    dec = abs(dec)
    whole = int(dec)
    grouped = f"{whole:,}".replace(",", "٬")
    if neg and grouped != "0":
        grouped = f"−{grouped}"
    return to_persian_digits(grouped)


def fmt_num(val: Any) -> str:
    try:
        dec = Decimal(str(val or 0)).normalize()
    except (InvalidOperation, ValueError):
        return to_persian_digits(val)
    text = format(dec, "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return to_persian_digits(text or "0")


def render_html(payload: dict[str, Any]) -> str:
    columns = payload.get("columns") or []
    raw_rows = payload.get("rows") or []
    unit = payload.get("currency_unit") or "toman"
    unit_label = "تومان" if unit == "toman" else "ریال"
    landscape = len(columns) > 6

    rows = []
    for r in raw_rows[:2000]:
        row_cells = []
        for c in columns:
            key = c.get("key", "")
            ctype = c.get("type", "text")
            val = r.get(key)
            if val is None or val == "":
                text = "—"
            elif ctype == "currency":
                text = fmt_currency_toman(val, unit)
            elif ctype == "number":
                text = fmt_num(val)
            elif ctype == "percent":
                text = f"{fmt_num(val)}٪"
            elif ctype == "date":
                text = format_jalali(val)
            else:
                text = str(val)
            row_cells.append({
                "text": text,
                "is_num": ctype in ("currency", "number", "percent"),
                "is_code": ctype == "code",
            })
        rows.append(row_cells)

    from_date = payload.get("from_date")
    to_date = payload.get("to_date")
    range_text = f"{format_jalali(from_date)} تا {format_jalali(to_date)}" if from_date and to_date else "همه سوابق"

    env = Environment(loader=FileSystemLoader(str(HERE)), autoescape=select_autoescape(["html", "xml"]))
    tpl = env.get_template("farzam_report.html")
    return tpl.render(
        title=payload.get("title") or "گزارش سازمانی",
        description=payload.get("description") or "",
        range_text=range_text,
        generated_at_fa=format_jalali(payload.get("generated_date")),
        total_count_fa=to_persian_digits(len(raw_rows)),
        unit_label=unit_label,
        landscape=landscape,
        columns=columns,
        rows=rows,
        summary=payload.get("summary") or [],
        notes=payload.get("notes") or [],
        assets=payload.get("assets") or {},
    )


def render_pdf(payload: dict[str, Any]) -> bytes:
    import weasyprint
    html = render_html(payload)
    fetcher = weasyprint.urls.URLFetcher(allowed_protocols=("data",), allow_redirects=False)
    return weasyprint.HTML(string=html, url_fetcher=fetcher).write_pdf()


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "pdf"
    payload = json.loads(sys.stdin.read())
    if mode == "html":
        sys.stdout.write(render_html(payload))
    else:
        sys.stdout.buffer.write(render_pdf(payload))


if __name__ == "__main__":
    main()
