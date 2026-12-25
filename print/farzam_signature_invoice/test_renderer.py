"""Unit tests for Farzam Signature Invoice renderer (deterministic words, Jalali, serials, XSS safety)."""

from decimal import Decimal
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import renderer


def test_jalali_and_digits():
    assert renderer.to_persian_digits("2026-12-25") == "۲۰۲۶-۱۲-۲۵"
    assert renderer.gregorian_to_jalali("2026-12-25") == "۴ دی ۱۴۰۵"
    assert renderer.gregorian_to_jalali("2026-03-21") == "۱ فروردین ۱۴۰۵"
    assert renderer.gregorian_to_jalali(None) == "—"


def test_amount_to_persian_words():
    assert renderer.amount_to_persian_words(0, "تومان") == "صفر تومان"
    assert renderer.amount_to_persian_words(10, "تومان") == "یک تومان"
    assert renderer.amount_to_persian_words(15, "تومان") == "یک تومان و پنج ریال"
    assert renderer.amount_to_persian_words(2500000, "تومان") == "دویست و پنجاه هزار تومان"
    assert renderer.amount_to_persian_words(12345678900, "تومان") == "یک میلیارد و دویست و سی و چهار میلیون و پانصد و شصت و هفت هزار و هشتصد و نود تومان"
    assert renderer.amount_to_persian_words(32000, "ریال") == "سی و دو هزار ریال"
    assert renderer.amount_to_persian_words(-50000, "تومان") == "منفی پنج هزار تومان"


def test_serial_modes_and_leading_zeros():
    doc = {
        "name": "ACC-SINV-TEST-1",
        "docstatus": 1,
        "posting_date": "2026-12-25",
        "items": [
            {"name": "R1", "item_code": "GPS", "item_name": "ردیاب", "qty": 3, "uom": "Nos", "rate": 10000, "amount": 30000, "serial_and_batch_bundle": "B1"},
        ],
    }
    entries = [
        {"parent": "B1", "serial_no": "00123"},
        {"parent": "B1", "serial_no": "00456"},
        {"parent": "B1", "serial_no": "00789"},
    ]
    v_auto = renderer.build_invoice_view({"doc": doc, "bundle_entries": entries, "options": {"serials": "auto"}})
    assert v_auto["items"][0]["serial_display"] == "inline"
    assert v_auto["items"][0]["serials"] == ["00123", "00456", "00789"]
    assert v_auto["appendix_groups"] == []

    v_app = renderer.build_invoice_view({"doc": doc, "bundle_entries": entries, "options": {"serials": "appendix"}})
    assert v_app["items"][0]["serial_display"] == "appendix"
    assert len(v_app["appendix_groups"]) == 1
    assert v_app["appendix_groups"][0]["rows"][0][0]["serial"] == "00123"

    v_none = renderer.build_invoice_view({"doc": doc, "bundle_entries": entries, "options": {"serials": "none"}})
    assert v_none["items"][0]["serial_display"] == "none"

    many = [{"parent": "B1", "serial_no": f"00SN-{i:04d}"} for i in range(1, 21)]
    v_many = renderer.build_invoice_view({"doc": doc, "bundle_entries": many, "options": {"serials": "auto"}})
    assert v_many["items"][0]["serial_display"] == "appendix"
    assert len(v_many["appendix_groups"]) == 1


def test_xss_escaping_and_watermark_enforcement():
    doc = {
        "name": 'ACC-SINV-XSS-"1"',
        "docstatus": 0,
        "posting_date": "2026-12-25",
        "customer_name": "<script>alert(1)</script>",
        "remarks": "<img src=x onerror=alert(2)>",
        "items": [{"name": "R1", "item_code": "A", "item_name": "<b>کالا</b>", "qty": 1, "uom": "Nos", "rate": 1000, "amount": 1000}],
    }
    html = renderer.render_html({"doc": doc, "options": {"watermark": False}}, assets={})
    assert "<script>alert(1)</script>" not in html
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in html
    assert "onerror=alert(2)" not in html
    assert 'ACC-SINV-XSS-\\"1\\"' in html  # CSS content string escaped!
    assert "پیش‌نویس" in html  # Draft watermark cannot be disabled by options!


def test_offline_url_fetcher_blocks_external():
    for bad in ("https://example.com/a.png", "http://127.0.0.1/secret", "file:///etc/passwd"):
        try:
            renderer._offline_url_fetcher(bad)
            raise AssertionError(f"Expected block for {bad}")
        except ValueError:
            pass


if __name__ == "__main__":
    test_jalali_and_digits()
    test_amount_to_persian_words()
    test_serial_modes_and_leading_zeros()
    test_xss_escaping_and_watermark_enforcement()
    test_offline_url_fetcher_blocks_external()
    print("PASS signature invoice renderer unit tests (5/5)")
