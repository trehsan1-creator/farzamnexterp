"""Deterministic, offline, MCP-ready renderer for Farzam Signature Invoice (Sales Invoice)."""

from __future__ import annotations

import base64
import json
import os
import re
import sys
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

from jinja2 import Environment, FileSystemLoader, select_autoescape
from markupsafe import Markup

HERE = Path(__file__).resolve().parent
TEMPLATE_NAME = "farzam_signature_invoice.html"

# Visually validated threshold for A4: up to 6 serials per row and 12 total fit cleanly inline;
# anything larger moves automatically to the multi-column appendix page.
INLINE_MAX_PER_ROW = 6
INLINE_MAX_TOTAL = 12
APPENDIX_COLUMNS = 3

PERSIAN_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")
UOM_LABELS = {"Nos": "عدد", "Hour": "ساعت", "Unit": "واحد", "Kg": "کیلوگرم"}
JALALI_MONTHS = (
    "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
    "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
)
HTML_TAG_RE = re.compile(r"<[^>]+>")
BR_RE = re.compile(r"<\s*br\s*/?\s*>", re.IGNORECASE)
SERIAL_SPLIT_RE = re.compile(r"[\r\n\t,;]+")


def to_persian_digits(value: Any) -> str:
    return str(value).translate(PERSIAN_DIGITS)


def css_string(value: Any) -> Markup:
    """Safely escapes untrusted text for use inside a CSS double-quoted string."""
    text = str(value or "").replace("\r", " ").replace("\n", " ").replace("\x00", "")
    text = text.replace("\\", "\\\\").replace('"', '\\"').replace("<", "\\3C ").replace(">", "\\3E ")
    return Markup(text.strip())


def strip_html(value: Any) -> str:
    if not value:
        return ""
    text = BR_RE.sub("\n", str(value))
    text = HTML_TAG_RE.sub("", text)
    return "\n".join(line.strip() for line in text.splitlines() if line.strip()).strip()


def to_decimal(value: Any) -> Decimal | None:
    if value is None or value == "":
        return None
    try:
        return Decimal(str(value).strip())
    except (InvalidOperation, ValueError):
        return None


def format_number_fa(value: Any, decimals: int | None = None) -> str:
    dec = to_decimal(value)
    if dec is None:
        return "—"
    negative = dec < 0
    dec = abs(dec)
    if decimals is not None:
        quant = Decimal(10) ** -decimals
        dec = dec.quantize(quant)
    plain = format(dec, "f")
    if "." in plain:
        whole, frac = plain.split(".", 1)
        frac = frac.rstrip("0")
    else:
        whole, frac = plain, ""
    grouped = f"{int(whole):,}".replace(",", "٬")
    result = f"{grouped}٫{frac}" if frac else grouped
    if negative and result != "0":
        result = f"−{result}"
    return to_persian_digits(result)


def rial_to_toman(value: Any) -> Decimal | None:
    dec = to_decimal(value)
    if dec is None:
        return None
    return dec / Decimal(10)


def format_money_fa(value_rial: Any, unit: str = "تومان") -> str:
    dec = to_decimal(value_rial)
    if dec is None:
        return "—"
    shown = dec / Decimal(10) if unit == "تومان" else dec
    formatted = format_number_fa(shown)
    if formatted.startswith("−"):
        return f"\u2066{formatted}\u2069 {unit}"
    return f"{formatted} {unit}"


# ---------- Exact Gregorian -> Jalali conversion (no external deps) ----------

def gregorian_to_jalali(iso_date: Any) -> str:
    if not iso_date:
        return "—"
    raw = str(iso_date).strip()[:10]
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", raw):
        return to_persian_digits(raw)
    gy, gm, gd = int(raw[:4]), int(raw[5:7]), int(raw[8:10])
    g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy + 1 if gm > 2 else gy
    days = (
        355666 + (365 * gy) + ((gy2 + 3) // 4) - ((gy2 + 99) // 100)
        + ((gy2 + 399) // 400) + gd + g_d_m[gm - 1]
    )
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
    return f"{to_persian_digits(jd)} {JALALI_MONTHS[jm - 1]} {to_persian_digits(jy)}"


# ---------- Deterministic Persian Amount in Words ----------

_ONES = ("", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه")
_TEENS = ("ده", "یازده", "دوازده", "سیزده", "چهارده", "پانزده", "شانزده", "هفده", "هجده", "نوزده")
_TENS = ("", "", "بیست", "سی", "چهل", "پنجاه", "شصت", "هفتاد", "هشتاد", "نود")
_HUNDREDS = ("", "یکصد", "دویست", "سیصد", "چهارصد", "پانصد", "ششصد", "هفتصد", "هشتصد", "نهصد")
_SCALES = ("", "هزار", "میلیون", "میلیارد", "تریلیون", "کوادریلیون")


def _chunk_to_words(num: int) -> str:
    parts: list[str] = []
    if num >= 100:
        parts.append(_HUNDREDS[num // 100])
        num %= 100
    if 10 <= num < 20:
        parts.append(_TEENS[num - 10])
    else:
        if num >= 20:
            parts.append(_TENS[num // 10])
            num %= 10
        if num > 0:
            parts.append(_ONES[num])
    return " و ".join(parts)


def int_to_persian_words(value: int) -> str:
    if value == 0:
        return "صفر"
    negative = value < 0
    num = abs(value)
    groups: list[str] = []
    scale_idx = 0
    while num > 0:
        chunk = num % 1000
        if chunk > 0:
            label = _chunk_to_words(chunk)
            scale = _SCALES[scale_idx] if scale_idx < len(_SCALES) else ""
            groups.append(f"{label} {scale}".strip())
        num //= 1000
        scale_idx += 1
    groups.reverse()
    words = " و ".join(groups)
    return f"منفی {words}" if negative else words


def amount_to_persian_words(value_rial: Any, unit: str = "تومان") -> str:
    """Converts exact Rial amount into Persian words without rounding or altering the stored amount."""
    dec = to_decimal(value_rial)
    if dec is None:
        return ""
    negative = dec < 0
    abs_rial = abs(dec)
    prefix = "منفی " if negative else ""
    if unit == "تومان":
        toman_int = int(abs_rial // 10)
        rem_rial = int(abs_rial % 10)
        # Preserve exact fractional rial if present so nothing is silently rounded.
        frac_rial = abs_rial - int(abs_rial)
        if rem_rial == 0 and frac_rial == 0:
            return f"{prefix}{int_to_persian_words(toman_int)} تومان"
        parts = []
        if toman_int > 0 or rem_rial == 0:
            parts.append(f"{int_to_persian_words(toman_int)} تومان")
        if rem_rial > 0:
            parts.append(f"{int_to_persian_words(rem_rial)} ریال")
        if frac_rial > 0:
            parts.append(f"{format_number_fa(frac_rial)} ریال")
        return prefix + " و ".join(parts)
    rial_int = int(abs_rial)
    frac = abs_rial - rial_int
    if frac == 0:
        return f"{prefix}{int_to_persian_words(rial_int)} ریال"
    return f"{prefix}{int_to_persian_words(rial_int)} ممیز {to_persian_digits(format(frac, 'f').split('.', 1)[1].rstrip('0'))} ریال"


# ---------- Serials & Options ----------

def normalize_options(raw: dict[str, Any] | None) -> dict[str, Any]:
    raw = raw or {}
    serials = str(raw.get("serials", "auto")).lower()
    if serials not in ("auto", "inline", "appendix", "none"):
        serials = "auto"

    def flag(key: str, default: bool = True) -> bool:
        val = raw.get(key)
        if val is None:
            return default
        if isinstance(val, bool):
            return val
        return str(val).lower() not in ("0", "false", "no", "off")

    unit = str(raw.get("unit", "تومان"))
    if unit not in ("تومان", "ریال"):
        unit = "تومان"

    return {
        "serials": serials,
        "unit": unit,
        "payment": flag("payment", True),
        "words": flag("words", True),
        "remarks": flag("remarks", True),
        "settlement": flag("settlement", True),
        "signatures": flag("signatures", True),
        "terms": flag("terms", True),
    }


def _split_serials(text: Any) -> list[str]:
    if not text:
        return []
    out: list[str] = []
    seen: set[str] = set()
    for token in SERIAL_SPLIT_RE.split(str(text)):
        clean = token.strip()
        if not clean:
            continue
        key = clean.lower()
        if key not in seen:
            seen.add(key)
            out.append(clean)
    return out


def extract_invoice_serials(doc: dict[str, Any], bundle_entries: list[dict[str, Any]] | None = None) -> dict[str, list[str]]:
    """Extracts device identifiers strictly from the Sales Invoice itself and its linked bundles."""
    grouped: dict[str, list[str]] = {}
    bundle_to_item: dict[str, str] = {}
    for item in doc.get("items") or []:
        bundle_name = item.get("serial_and_batch_bundle")
        item_key = item.get("name") or item.get("item_code") or ""
        if bundle_name and item_key:
            bundle_to_item[bundle_name] = item_key

    for entry in bundle_entries or []:
        parent = entry.get("parent") or ""
        sn = str(entry.get("serial_no") or "").strip()
        if not sn:
            continue
        target_key = bundle_to_item.get(parent) or entry.get("voucher_detail_no") or entry.get("item_code") or ""
        if not target_key:
            continue
        bucket = grouped.setdefault(target_key, [])
        if sn.lower() not in {x.lower() for x in bucket}:
            bucket.append(sn)

    for item in doc.get("items") or []:
        item_key = item.get("name") or item.get("item_code") or ""
        if not item_key:
            continue
        if not grouped.get(item_key):
            legacy = _split_serials(item.get("serial_no"))
            if legacy:
                grouped[item_key] = legacy
    return grouped


def _format_address(addr: dict[str, Any] | None, fallback_display: Any = None) -> tuple[str, str]:
    if addr:
        parts = [addr.get("state"), addr.get("city"), addr.get("address_line1"), addr.get("address_line2")]
        line = "، ".join(str(p).strip() for p in parts if p and str(p).strip())
        return line, str(addr.get("pincode") or "").strip()
    return strip_html(fallback_display), ""


def build_invoice_view(payload: dict[str, Any]) -> dict[str, Any]:
    doc = payload.get("doc") or {}
    company = payload.get("company") or {}
    company_addr = payload.get("company_address") or None
    customer = payload.get("customer") or {}
    customer_addr = payload.get("customer_address") or None
    customer_contact = payload.get("customer_contact") or None
    bank = payload.get("bank_account") or None
    bundle_entries = payload.get("bundle_entries") or []
    options = normalize_options(payload.get("options"))
    unit = options["unit"]

    docstatus = int(doc.get("docstatus") or 0)
    is_return = bool(doc.get("is_return"))
    title = "برگشت از فروش" if is_return else "فاکتور فروش"

    watermark = None
    watermark_kind = ""
    badge_label = ""
    badge_kind = ""
    if docstatus == 0:
        watermark = "پیش‌نویس"
        watermark_kind = "draft"
        badge_label = "پیش‌نویس"
        badge_kind = "draft"
    elif docstatus == 2:
        watermark = "ابطال‌شده"
        watermark_kind = "cancelled"
        badge_label = "ابطال‌شده"
        badge_kind = "cancelled"
    elif is_return:
        badge_label = "برگشت از فروش"
        badge_kind = "return"

    seller_addr_text, seller_pin = _format_address(company_addr, doc.get("company_address_display"))
    seller_phone = (company_addr or {}).get("phone") or company.get("phone_no") or ""
    seller_website = str(company.get("website") or "").strip()
    footer_parts = [p for p in (seller_website, seller_phone) if p]

    buyer_type = str(customer.get("customer_type") or "Company")
    is_individual = buyer_type == "Individual"
    buyer_addr_text, buyer_pin = _format_address(customer_addr, doc.get("address_display"))
    buyer_phone = (
        doc.get("contact_mobile")
        or (customer_contact or {}).get("mobile_no")
        or (customer_contact or {}).get("phone")
        or (customer_addr or {}).get("phone")
        or ""
    )
    national_id = (
        customer.get("custom_ir_personal_national_id")
        if is_individual else customer.get("custom_ir_company_national_id")
    )
    buyer_tax_id = doc.get("tax_id") or customer.get("tax_id") or ""
    buyer_reg_no = "" if is_individual else (customer.get("custom_ir_company_registration_number") or "")

    # Items & serial distribution
    serial_map = extract_invoice_serials(doc, bundle_entries)
    raw_items = doc.get("items") or []
    item_serial_lists: list[list[str]] = []
    total_serials = 0
    for item in raw_items:
        key = item.get("name") or item.get("item_code") or ""
        sn_list = serial_map.get(key) or serial_map.get(item.get("item_code") or "") or []
        item_serial_lists.append(sn_list)
        total_serials += len(sn_list)

    mode = options["serials"]
    items_view: list[dict[str, Any]] = []
    appendix_groups: list[dict[str, Any]] = []
    items_gross_sum = Decimal(0)
    has_row_discount = False

    for idx, item in enumerate(raw_items, start=1):
        sn_list = item_serial_lists[idx - 1]
        if mode == "none" or not sn_list:
            serial_display = "none"
        elif mode == "inline":
            serial_display = "inline"
        elif mode == "appendix":
            serial_display = "appendix"
        else:
            serial_display = (
                "inline"
                if (len(sn_list) <= INLINE_MAX_PER_ROW and total_serials <= INLINE_MAX_TOTAL)
                else "appendix"
            )

        qty_dec = to_decimal(item.get("qty")) or Decimal(0)
        rate_dec = to_decimal(item.get("price_list_rate")) or to_decimal(item.get("rate")) or Decimal(0)
        eff_rate_dec = to_decimal(item.get("rate")) or Decimal(0)
        amt_dec = to_decimal(item.get("amount")) or (qty_dec * eff_rate_dec)
        disc_pct = to_decimal(item.get("discount_percentage")) or Decimal(0)
        disc_amt = to_decimal(item.get("discount_amount")) or Decimal(0)
        if disc_pct > 0 or disc_amt > 0:
            has_row_discount = True
            disc_fa = f"{format_number_fa(disc_pct)}٪" if disc_pct > 0 else format_number_fa(disc_amt / (Decimal(10) if unit == "تومان" else Decimal(1)))
        else:
            disc_fa = "—"

        items_gross_sum += amt_dec
        desc_text = strip_html(item.get("description"))
        if desc_text and desc_text.strip() == str(item.get("item_name") or "").strip():
            desc_text = ""

        uom_raw = str(item.get("uom") or item.get("stock_uom") or "")
        items_view.append({
            "index_fa": to_persian_digits(idx),
            "item_name": str(item.get("item_name") or item.get("item_code") or ""),
            "item_code": str(item.get("item_code") or ""),
            "description": desc_text,
            "qty_fa": format_number_fa(abs(qty_dec) if is_return else qty_dec),
            "uom_fa": UOM_LABELS.get(uom_raw, uom_raw),
            "rate_fa": format_number_fa((rate_dec if (disc_pct > 0 or disc_amt > 0) else eff_rate_dec) / (Decimal(10) if unit == "تومان" else Decimal(1))),
            "discount_fa": disc_fa,
            "amount_fa": format_number_fa(amt_dec / (Decimal(10) if unit == "تومان" else Decimal(1))),
            "serials": sn_list,
            "serial_count_fa": to_persian_digits(len(sn_list)),
            "serial_display": serial_display,
        })

        if serial_display == "appendix" and sn_list:
            cells = [{"idx_fa": to_persian_digits(i + 1), "serial": sn} for i, sn in enumerate(sn_list)]
            rows = []
            for start in range(0, len(cells), APPENDIX_COLUMNS):
                chunk = cells[start:start + APPENDIX_COLUMNS]
                while len(chunk) < APPENDIX_COLUMNS:
                    chunk.append(None)  # type: ignore[arg-type]
                rows.append(chunk)
            appendix_groups.append({
                "item_name": str(item.get("item_name") or item.get("item_code") or ""),
                "item_code": str(item.get("item_code") or ""),
                "count_fa": to_persian_digits(len(sn_list)),
                "rows": rows,
            })

    # Totals directly from ERPNext document (zero parallel financial calculation!)
    inv_total = to_decimal(doc.get("total"))
    if inv_total is None:
        inv_total = items_gross_sum
    net_total = to_decimal(doc.get("net_total"))
    if net_total is None:
        net_total = inv_total
    inv_discount = to_decimal(doc.get("discount_amount")) or Decimal(0)
    tax_total = to_decimal(doc.get("total_taxes_and_charges")) or Decimal(0)
    grand_total = to_decimal(doc.get("grand_total")) or (net_total + tax_total)
    outstanding = to_decimal(doc.get("outstanding_amount")) or Decimal(0)

    tax_rows = doc.get("taxes") or []
    tax_lines: list[dict[str, str]] = []
    for trow in tax_rows:
        t_amt = to_decimal(trow.get("tax_amount"))
        if t_amt is None:
            continue
        tax_lines.append({
            "label": str(trow.get("description") or "مالیات بر ارزش افزوده"),
            "amount_fa": format_money_fa(t_amt, unit),
        })
    if len(tax_lines) == 1:
        tax_label = tax_lines[0]["label"]
    else:
        tax_label = "مالیات بر ارزش افزوده"

    # Settlement (strictly separated from grand_total)
    show_settlement = docstatus == 1 and not is_return and grand_total > 0
    paid_dec = max(Decimal(0), grand_total - outstanding) if show_settlement else Decimal(0)
    status_raw = str(doc.get("status") or "")
    if status_raw == "Paid" or (show_settlement and grand_total > 0 and outstanding <= 0):
        settle_label = "تسویه‌شده"
    elif status_raw == "Overdue" or status_raw == "Overdue and Discounted":
        settle_label = "سررسید گذشته"
    elif status_raw in ("Partly Paid", "Partly Paid and Discounted") or (show_settlement and 0 < outstanding < grand_total):
        settle_label = "تسویه جزئی"
    elif show_settlement:
        settle_label = "تسویه‌نشده"
    else:
        settle_label = ""

    return {
        "doc": {
            "name": str(doc.get("name") or ""),
            "title": title,
            "is_return": is_return,
            "return_against": str(doc.get("return_against") or ""),
            "posting_date_jalali": gregorian_to_jalali(doc.get("posting_date")),
            "due_date_jalali": gregorian_to_jalali(doc.get("due_date")) if doc.get("due_date") else "",
            "watermark": watermark,
            "watermark_kind": watermark_kind,
            "badge_label": badge_label,
            "badge_kind": badge_kind,
            "remarks": strip_html(doc.get("remarks")),
            "terms": strip_html(doc.get("terms")),
        },
        "seller": {
            "display_name": str(company.get("company_name") or doc.get("company") or "شرکت آتی فرزام ایرانیان"),
            "tax_id": str(company.get("tax_id") or "").strip(),
            "registration_details": strip_html(company.get("registration_details")),
            "address": seller_addr_text,
            "pincode": seller_pin,
            "phone": str(seller_phone).strip(),
        },
        "buyer": {
            "name": str(doc.get("customer_name") or customer.get("customer_name") or doc.get("customer") or ""),
            "type_label": "شخص حقیقی" if is_individual else "شخص حقوقی",
            "national_id_label": "کد ملی" if is_individual else "شناسه ملی",
            "national_id": str(national_id or "").strip(),
            "tax_id": str(buyer_tax_id).strip(),
            "registration_no": str(buyer_reg_no).strip(),
            "address": buyer_addr_text,
            "pincode": buyer_pin,
            "phone": str(buyer_phone).strip(),
        },
        "bank": (
            {
                "account_name": str(bank.get("account_name") or "").strip(),
                "bank": str(bank.get("bank") or "").strip(),
                "bank_account_no": str(bank.get("bank_account_no") or "").strip(),
                "iban": str(bank.get("iban") or "").strip(),
            }
            if bank and any(bank.get(k) for k in ("account_name", "bank", "bank_account_no", "iban"))
            else None
        ),
        "items": items_view,
        "appendix_groups": appendix_groups,
        "totals": {
            "unit_label": unit,
            "has_row_discount": has_row_discount,
            "has_invoice_discount": inv_discount > 0,
            "items_total_fa": format_money_fa(inv_total, unit),
            "invoice_discount_fa": format_money_fa(inv_discount, unit),
            "net_total_fa": format_money_fa(net_total, unit),
            "tax_label": tax_label,
            "tax_lines": tax_lines,
            "tax_total_fa": format_money_fa(tax_total, unit),
            "grand_total_fa": format_money_fa(grand_total, unit),
            "grand_total_words": amount_to_persian_words(grand_total, unit),
        },
        "settlement": {
            "show": show_settlement,
            "label": settle_label,
            "paid_fa": format_money_fa(paid_dec, unit),
            "outstanding_fa": format_money_fa(outstanding, unit),
        },
        "footer": {
            "left_text": " · ".join(footer_parts) if footer_parts else "آتی فرزام ایرانیان",
        },
        "options": options,
    }


def _b64_file(path: Path) -> str:
    if not path.is_file():
        return ""
    return base64.b64encode(path.read_bytes()).decode("ascii")


def load_brand_assets(brand_dir: Path | None = None) -> dict[str, str]:
    if brand_dir is None:
        candidate = HERE.parents[1] / "frontend" / "public" / "brand"
        if candidate.is_dir():
            brand_dir = candidate
    if not brand_dir or not brand_dir.is_dir():
        return {}
    return {
        "font_regular": _b64_file(brand_dir / "fonts" / "Peyda-Regular.woff2"),
        "font_medium": _b64_file(brand_dir / "fonts" / "Peyda-Medium.woff2"),
        "font_semibold": _b64_file(brand_dir / "fonts" / "Peyda-SemiBold.woff2"),
        "font_bold": _b64_file(brand_dir / "fonts" / "Peyda-Bold.woff2"),
        "font_extrabold": _b64_file(brand_dir / "fonts" / "Peyda-ExtraBold.woff2"),
        "lockup_dark": _b64_file(brand_dir / "logo" / "lockup-dark.svg"),
        "wedge_orange": _b64_file(brand_dir / "elements" / "brand-wedge-orange.svg"),
    }


def render_html(payload: dict[str, Any], assets: dict[str, str] | None = None) -> str:
    view = build_invoice_view(payload)
    env = Environment(
        loader=FileSystemLoader(str(HERE)),
        autoescape=select_autoescape(["html", "xml"]),
    )
    env.filters["css_str"] = css_string
    template = env.get_template(TEMPLATE_NAME)
    asset_map = assets if assets is not None else (payload.get("assets") or load_brand_assets())
    return template.render(**view, assets=asset_map)


def _offline_url_fetcher(url: str, *args: Any, **kwargs: Any) -> dict[str, Any]:
    # Strictly block ALL external network and arbitrary local filesystem access!
    if url.startswith("data:"):
        import weasyprint
        if hasattr(weasyprint, "default_url_fetcher"):
            return weasyprint.default_url_fetcher(url, *args, **kwargs)
        return weasyprint.urls.URLFetcher(allowed_protocols=("data",), allow_redirects=False).fetch(url)
    raise ValueError(f"Blocked non-inlined resource in offline invoice PDF: {url[:80]}")


def render_pdf(html: str) -> bytes:
    import weasyprint
    if hasattr(weasyprint, "urls") and hasattr(weasyprint.urls, "URLFetcher"):
        fetcher = weasyprint.urls.URLFetcher(allowed_protocols=("data",), allow_redirects=False)
        return weasyprint.HTML(string=html, url_fetcher=fetcher).write_pdf()
    return weasyprint.HTML(string=html, url_fetcher=_offline_url_fetcher).write_pdf()


def main() -> None:
    mode = sys.argv[1] if len(sys.argv) > 1 else "pdf"
    payload = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    html = render_html(payload)
    if mode == "html":
        sys.stdout.buffer.write(html.encode("utf-8"))
    elif mode == "pdf":
        sys.stdout.buffer.write(render_pdf(html))
    else:
        raise SystemExit(f"Unsupported mode: {mode}")


if __name__ == "__main__":
    main()
