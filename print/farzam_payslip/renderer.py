"""Offline deterministic renderer for Farzam Signature Payslip (Salary Slip)."""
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


def to_dec(v: Any) -> Decimal:
    try:
        return Decimal(str(v or 0))
    except (InvalidOperation, ValueError):
        return Decimal(0)


def format_num_fa(v: Any) -> str:
    dec = to_dec(v).normalize()
    text = format(dec, "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return to_persian_digits(text or "0")


def rial_to_toman_fa(v: Any) -> str:
    dec = to_dec(v) / Decimal(10)
    neg = dec < 0
    dec = abs(dec)
    whole = int(dec)
    frac = dec - whole
    grouped = f"{whole:,}".replace(",", "٬")
    if frac > 0:
        fstr = format(frac, "f").split(".", 1)[1].rstrip("0")[:1]
        grouped = f"{grouped}٫{fstr}" if fstr else grouped
    if neg and grouped != "0":
        grouped = f"−{grouped}"
    return to_persian_digits(grouped)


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


def format_jalali_iso(iso: Any) -> str:
    text = str(iso or "")[:10]
    parts = text.split("-")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        return text or "—"
    jy, jm, jd = gregorian_to_jalali(int(parts[0]), int(parts[1]), int(parts[2]))
    return to_persian_digits(f"{jd} {JALALI_MONTHS[jm - 1]} {jy}")


_ONES = ["", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه", "ده", "یازده", "دوازده", "سیزده", "چهارده", "پانزده", "شانزده", "هفده", "هجده", "نوزده"]
_TENS = ["", "", "بیست", "سی", "چهل", "پنجاه", "شصت", "هفتاد", "هشتاد", "نود"]
_HUNDREDS = ["", "یکصد", "دویست", "سیصد", "چهارصد", "پانصد", "ششصد", "هفتصد", "هشتصد", "نهصد"]
_GROUPS = ["", "هزار", "میلیون", "میلیارد", "تریلیون"]


def int_to_persian_words(n: int) -> str:
    if n == 0:
        return "صفر"
    if n < 0:
        return "منفی " + int_to_persian_words(-n)
    parts: list[str] = []
    idx = 0
    while n > 0 and idx < len(_GROUPS):
        chunk = n % 1000
        if chunk:
            h, rem = divmod(chunk, 100)
            seg = []
            if h:
                seg.append(_HUNDREDS[h])
            if rem < 20:
                if rem:
                    seg.append(_ONES[rem])
            else:
                t, o = divmod(rem, 10)
                if t:
                    seg.append(_TENS[t])
                if o:
                    seg.append(_ONES[o])
            text = " و ".join(seg)
            if _GROUPS[idx]:
                text += " " + _GROUPS[idx]
            parts.append(text)
        n //= 1000
        idx += 1
    return " و ".join(reversed(parts))


def render_html(payload: dict[str, Any]) -> str:
    slip = payload.get("slip") or {}
    emp = payload.get("employee") or {}
    assets = payload.get("assets") or {}

    earnings = []
    deductions = []
    employer_rows = []
    for r in slip.get("earnings") or []:
        row = {"label": r.get("salary_component", ""), "amount_fa": rial_to_toman_fa(r.get("amount"))}
        if r.get("statistical_component") or r.get("do_not_include_in_total"):
            employer_rows.append(row)
        else:
            earnings.append(row)
    for r in slip.get("deductions") or []:
        row = {"label": r.get("salary_component", ""), "amount_fa": rial_to_toman_fa(r.get("amount"))}
        if r.get("statistical_component") or r.get("do_not_include_in_total"):
            employer_rows.append(row)
        else:
            deductions.append(row)

    docstatus = int(slip.get("docstatus", 0))
    status_map = {0: "پیش‌نویس", 1: "تأییدشده", 2: "لغوشده"}
    net_rial = to_dec(slip.get("net_pay", 0))
    net_toman_int = int(abs(net_rial) // 10)

    env = Environment(loader=FileSystemLoader(str(HERE)), autoescape=select_autoescape(["html", "xml"]))
    tpl = env.get_template("farzam_payslip.html")
    return tpl.render(
        slip=slip,
        employee=emp,
        assets=assets,
        company_name=payload.get("company_name") or "شرکت آتی فرزام ایرانیان",
        period_text=f"{format_jalali_iso(slip.get('start_date'))} تا {format_jalali_iso(slip.get('end_date'))}",
        posting_date_fa=format_jalali_iso(slip.get("posting_date")),
        generated_at_fa=format_jalali_iso(payload.get("generated_date") or slip.get("posting_date")),
        doc_status_fa=status_map.get(docstatus, "پیش‌نویس"),
        payment_days_fa=format_num_fa(slip.get("payment_days")),
        working_days_fa=format_num_fa(slip.get("total_working_days")),
        absent_days_fa=format_num_fa(slip.get("absent_days")),
        lwp_days_fa=format_num_fa(slip.get("leave_without_pay")),
        earnings=earnings,
        deductions=deductions,
        employer_rows=employer_rows,
        gross_fa=rial_to_toman_fa(slip.get("gross_pay")),
        total_ded_fa=rial_to_toman_fa(slip.get("total_deduction")),
        net_fa=rial_to_toman_fa(net_rial),
        net_words=("منفی " if net_rial < 0 else "") + int_to_persian_words(net_toman_int),
    )


def render_pdf(payload: dict[str, Any]) -> bytes:
    import weasyprint
    html = render_html(payload)
    fetcher = weasyprint.urls.URLFetcher(allowed_protocols=("data",), allow_redirects=False)
    return weasyprint.HTML(string=html, url_fetcher=fetcher).write_pdf()


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "html"
    payload = json.loads(sys.stdin.read())
    if mode == "pdf":
        sys.stdout.buffer.write(render_pdf(payload))
    else:
        sys.stdout.write(render_html(payload))


if __name__ == "__main__":
    main()
