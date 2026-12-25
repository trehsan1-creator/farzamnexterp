"""Generates all 7 required Farzam Signature Invoice sample PDFs (plus return invoice) using
synthetic data only, renders every page to PNG, verifies embedded Peyda font and logical
searchable Persian text, and writes all artifacts OUTSIDE the repository (%TEMP%)."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import fitz  # PyMuPDF

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "print" / "farzam_signature_invoice"))
import renderer  # noqa: E402

OUT_DIR = Path(tempfile.gettempdir()) / "farzam-signature-invoices"
DOCKER_BACKEND = "farzam-local-backend-1"

WEASYPRINT_SCRIPT = """
import sys, weasyprint
fetcher = weasyprint.urls.URLFetcher(allowed_protocols=("data",), allow_redirects=False)
html = sys.stdin.buffer.read().decode("utf-8")
sys.stdout.buffer.write(weasyprint.HTML(string=html, url_fetcher=fetcher).write_pdf())
""".strip()

SAMPLE_COMPANY = {
    "company_name": "شرکت آتی فرزام ایرانیان (داده آزمایشی)",
    "tax_id": "411000000001",
    "registration_details": "شماره ثبت ۱۲۳۴۵۶ · شناسه ملی ۱۰۱۰۱۰۰۰۰۰۱",
    "phone_no": "021-88000000",
    "website": "atifarzam.ir",
}
SAMPLE_COMPANY_ADDR = {
    "state": "تهران",
    "city": "تهران",
    "address_line1": "خیابان نمونه، پلاک ۱۰، واحد ۴ (نشانی آزمایشی)",
    "pincode": "1415512345",
    "phone": "021-88000000",
}
SAMPLE_BANK = {
    "account_name": "شرکت آتی فرزام ایرانیان (نمونه آزمایشی)",
    "bank": "بانک نمونه",
    "bank_account_no": "001234567890",
    "iban": "IR000000000000000000000001",
}


def html_to_pdf(html: str) -> bytes:
    proc = subprocess.run(
        ["docker", "exec", "-i", DOCKER_BACKEND, "env/bin/python", "-c", WEASYPRINT_SCRIPT],
        input=html.encode("utf-8"),
        capture_output=True,
        timeout=90,
        check=True,
    )
    return proc.stdout


def build_samples() -> list[tuple[str, dict]]:
    samples: list[tuple[str, dict]] = []

    # 1. Tracker to Individual buyer with 3 serials (leading zeros preserved)
    samples.append((
        "01-tracker-individual",
        {
            "doc": {
                "name": "ACC-SINV-2026-00101",
                "docstatus": 1,
                "posting_date": "2026-12-25",
                "due_date": "2027-01-09",
                "customer": "CUST-IND-001",
                "customer_name": "علی رضایی (آزمایشی)",
                "company": SAMPLE_COMPANY["company_name"],
                "total": 90_000_000,
                "net_total": 90_000_000,
                "discount_amount": 0,
                "total_taxes_and_charges": 0,
                "grand_total": 90_000_000,
                "outstanding_amount": 0,
                "status": "Paid",
                "remarks": "تحویل در محل دفتر مرکزی با گارانتی ۱۲ ماهه.",
                "items": [{
                    "name": "ROW-1",
                    "item_code": "GPS-FZ900",
                    "item_name": "ردیاب خودرو فرزام مدل FZ-900",
                    "description": "همراه با سیم‌کارت تستی و کابل برق اصلی",
                    "qty": 3,
                    "uom": "Nos",
                    "rate": 30_000_000,
                    "amount": 90_000_000,
                    "serial_and_batch_bundle": "BND-01",
                }],
            },
            "company": SAMPLE_COMPANY,
            "company_address": SAMPLE_COMPANY_ADDR,
            "customer": {
                "customer_name": "علی رضایی (آزمایشی)",
                "customer_type": "Individual",
                "custom_ir_personal_national_id": "0012345678",
            },
            "customer_contact": {"mobile_no": "09120000001"},
            "customer_address": {"state": "تهران", "city": "تهران", "address_line1": "میدان ونک، خیابان آزمایشی پلاک ۵", "pincode": "1991912345"},
            "bundle_entries": [
                {"parent": "BND-01", "serial_no": "003590123456789"},
                {"parent": "BND-01", "serial_no": "003590123456790"},
                {"parent": "BND-01", "serial_no": "000009876543210"},
            ],
            "options": {"serials": "auto", "unit": "تومان"},
        },
    ))

    # 2. Software license to Company buyer (zero stock, legal IDs)
    samples.append((
        "02-license-company",
        {
            "doc": {
                "name": "ACC-SINV-2026-00102",
                "docstatus": 1,
                "posting_date": "2026-12-25",
                "due_date": "2027-01-24",
                "customer": "CUST-CO-002",
                "customer_name": "شرکت حمل‌ونقل هوشمند پارس (آزمایشی)",
                "company": SAMPLE_COMPANY["company_name"],
                "total": 120_000_000,
                "net_total": 120_000_000,
                "discount_amount": 0,
                "total_taxes_and_charges": 12_000_000,
                "grand_total": 132_000_000,
                "outstanding_amount": 132_000_000,
                "status": "Unpaid",
                "taxes": [{"description": "مالیات بر ارزش افزوده ۱۰٪", "tax_amount": 12_000_000}],
                "terms": "مدت اعتبار لایسنس یک سال شمسی از تاریخ فعال‌سازی در سامانه است.",
                "items": [{
                    "name": "ROW-1",
                    "item_code": "LIC-FLEET-1Y",
                    "item_name": "لایسنس سالانه سامانه مدیریت ناوگان فرزام",
                    "description": "کاربری سازمانی با داشبورد گزارش‌گیری و نقشه آنلاین",
                    "qty": 10,
                    "uom": "Unit",
                    "rate": 12_000_000,
                    "amount": 120_000_000,
                }],
            },
            "company": SAMPLE_COMPANY,
            "company_address": SAMPLE_COMPANY_ADDR,
            "customer": {
                "customer_name": "شرکت حمل‌ونقل هوشمند پارس (آزمایشی)",
                "customer_type": "Company",
                "custom_ir_company_national_id": "14001234567",
                "custom_ir_company_registration_number": "543210",
                "tax_id": "411222333444",
            },
            "customer_contact": {"mobile_no": "021-44000002"},
            "customer_address": {"state": "تهران", "city": "تهران", "address_line1": "بزرگراه آیت‌الله حکیم، برج نمونه", "pincode": "1487654321"},
            "bank_account": SAMPLE_BANK,
            "options": {"serials": "auto", "unit": "تومان"},
        },
    ))

    # 3. Mixed invoice: tracker + software license + installation service
    samples.append((
        "03-mixed-tracker-license-service",
        {
            "doc": {
                "name": "ACC-SINV-2026-00103",
                "docstatus": 1,
                "posting_date": "2026-12-25",
                "customer_name": "مجموعه لجستیک سپهر (آزمایشی)",
                "company": SAMPLE_COMPANY["company_name"],
                "total": 165_000_000,
                "net_total": 165_000_000,
                "discount_amount": 0,
                "total_taxes_and_charges": 16_500_000,
                "grand_total": 181_500_000,
                "outstanding_amount": 181_500_000,
                "status": "Unpaid",
                "taxes": [{"description": "مالیات بر ارزش افزوده ۱۰٪", "tax_amount": 16_500_000}],
                "items": [
                    {
                        "name": "R1",
                        "item_code": "GPS-FZ900",
                        "item_name": "ردیاب خودرو فرزام مدل FZ-900",
                        "qty": 4,
                        "uom": "Nos",
                        "rate": 30_000_000,
                        "amount": 120_000_000,
                        "serial_and_batch_bundle": "BND-03",
                    },
                    {
                        "name": "R2",
                        "item_code": "LIC-FLEET-1Y",
                        "item_name": "لایسنس سالانه سامانه مدیریت ناوگان",
                        "description": "دسترسی ۴ دستگاه به پنل ردیابی",
                        "qty": 4,
                        "uom": "Unit",
                        "rate": 7_500_000,
                        "amount": 30_000_000,
                    },
                    {
                        "name": "R3",
                        "item_code": "SRV-INSTALL",
                        "item_name": "خدمات نصب و راه‌اندازی در محل",
                        "description": "نصب تخصصی و آموزش اولیه رانندگان",
                        "qty": 4,
                        "uom": "Hour",
                        "rate": 3_750_000,
                        "amount": 15_000_000,
                    },
                ],
            },
            "company": SAMPLE_COMPANY,
            "company_address": SAMPLE_COMPANY_ADDR,
            "customer": {
                "customer_name": "مجموعه لجستیک سپهر (آزمایشی)",
                "customer_type": "Company",
                "custom_ir_company_national_id": "10109998887",
                "tax_id": "411555666777",
            },
            "bundle_entries": [
                {"parent": "BND-03", "serial_no": "008651234500001"},
                {"parent": "BND-03", "serial_no": "008651234500002"},
                {"parent": "BND-03", "serial_no": "008651234500003"},
                {"parent": "BND-03", "serial_no": "008651234500004"},
            ],
            "bank_account": SAMPLE_BANK,
            "options": {"serials": "auto", "unit": "تومان"},
        },
    ))

    # 4. Discount (row + invoice) + 10% VAT + partial settlement
    samples.append((
        "04-discount-tax-partial",
        {
            "doc": {
                "name": "ACC-SINV-2026-00104",
                "docstatus": 1,
                "posting_date": "2026-12-25",
                "due_date": "2027-01-15",
                "customer_name": "شرکت پخش سریع آریا (آزمایشی)",
                "company": SAMPLE_COMPANY["company_name"],
                "total": 285_000_000,
                "discount_amount": 15_000_000,
                "net_total": 270_000_000,
                "total_taxes_and_charges": 27_000_000,
                "grand_total": 297_000_000,
                "outstanding_amount": 147_000_000,
                "status": "Partly Paid",
                "taxes": [{"description": "مالیات بر ارزش افزوده ۱۰٪", "tax_amount": 27_000_000}],
                "remarks": "مبلغ ۱۵٬۰۰۰٬۰۰۰ تومان به‌صورت علی‌الحساب دریافت شده است.",
                "terms": "تسویه مانده حداکثر ظرف ۲۰ روز کاری.",
                "items": [
                    {
                        "name": "R1",
                        "item_code": "GPS-PRO",
                        "item_name": "ردیاب حرفه‌ای ناوگان FZ-PRO",
                        "qty": 5,
                        "uom": "Nos",
                        "price_list_rate": 50_000_000,
                        "discount_percentage": 5,
                        "rate": 47_500_000,
                        "amount": 237_500_000,
                        "serial_and_batch_bundle": "BND-04",
                    },
                    {
                        "name": "R2",
                        "item_code": "SEN-FUEL",
                        "item_name": "سنسور سوخت التراسونیک",
                        "qty": 2,
                        "uom": "Nos",
                        "price_list_rate": 25_000_000,
                        "discount_amount": 1_250_000,
                        "rate": 23_750_000,
                        "amount": 47_500_000,
                    },
                ],
            },
            "company": SAMPLE_COMPANY,
            "company_address": SAMPLE_COMPANY_ADDR,
            "customer": {
                "customer_name": "شرکت پخش سریع آریا (آزمایشی)",
                "customer_type": "Company",
                "custom_ir_company_national_id": "10320001122",
                "custom_ir_company_registration_number": "987654",
                "tax_id": "411888999000",
            },
            "bundle_entries": [{"parent": "BND-04", "serial_no": f"0077000010{i}"} for i in range(1, 6)],
            "bank_account": SAMPLE_BANK,
            "options": {"serials": "auto", "unit": "تومان"},
        },
    ))

    # 5. Multi-page invoice (26 items + long descriptions)
    many_items = []
    running_total = 0
    for i in range(1, 27):
        rate = 2_500_000 + (i % 5) * 1_000_000
        qty = (i % 3) + 1
        amt = rate * qty
        running_total += amt
        many_items.append({
            "name": f"R-{i}",
            "item_code": f"ITM-{i:03d}",
            "item_name": f"تجهیزات و خدمات تکمیلی ردیف {renderer.to_persian_digits(i)} — پکیج استاندارد",
            "description": (
                "شرح فنی کامل جهت آزمون صفحه‌بندی چندصفحه‌ای، تکرار سربرگ جدول و جلوگیری از شکستن ناخواسته ردیف‌ها بین صفحات."
                if i % 3 == 0 else "مشخصات فنی مطابق کاتالوگ رسمی شرکت."
            ),
            "qty": qty,
            "uom": "Nos" if i % 2 else "Unit",
            "rate": rate,
            "amount": amt,
        })
    tax_5 = running_total // 10
    samples.append((
        "05-multipage-many-items",
        {
            "doc": {
                "name": "ACC-SINV-2026-00105",
                "docstatus": 1,
                "posting_date": "2026-12-25",
                "customer_name": "شرکت مهندسی توسعه ناوگان البرز (آزمایشی)",
                "company": SAMPLE_COMPANY["company_name"],
                "total": running_total,
                "net_total": running_total,
                "total_taxes_and_charges": tax_5,
                "grand_total": running_total + tax_5,
                "outstanding_amount": running_total + tax_5,
                "status": "Unpaid",
                "taxes": [{"description": "مالیات بر ارزش افزوده ۱۰٪", "tax_amount": tax_5}],
                "remarks": "این فاکتور صرفاً جهت بررسی کیفیت صفحه‌بندی چندصفحه‌ای تولید شده است.",
                "items": many_items,
            },
            "company": SAMPLE_COMPANY,
            "company_address": SAMPLE_COMPANY_ADDR,
            "customer": {
                "customer_name": "شرکت مهندسی توسعه ناوگان البرز (آزمایشی)",
                "customer_type": "Company",
                "custom_ir_company_national_id": "10105554433",
            },
            "bank_account": SAMPLE_BANK,
            "options": {"serials": "auto", "unit": "تومان"},
        },
    ))

    # 6. Appendix with 500 synthetic serials / IMEIs preserving leading zeros
    serials_500 = [{"parent": "BND-500", "serial_no": f"00359086{i:07d}"} for i in range(1, 501)]
    samples.append((
        "06-appendix-500-serials",
        {
            "doc": {
                "name": "ACC-SINV-2026-00106",
                "docstatus": 1,
                "posting_date": "2026-12-25",
                "customer_name": "سازمان حمل‌ونقل شهری نمونه (آزمایشی)",
                "company": SAMPLE_COMPANY["company_name"],
                "total": 12_500_000_000,
                "net_total": 12_500_000_000,
                "total_taxes_and_charges": 1_250_000_000,
                "grand_total": 13_750_000_000,
                "outstanding_amount": 0,
                "status": "Paid",
                "taxes": [{"description": "مالیات بر ارزش افزوده ۱۰٪", "tax_amount": 1_250_000_000}],
                "items": [{
                    "name": "R-500",
                    "item_code": "GPS-FZ900",
                    "item_name": "ردیاب خودرو فرزام مدل FZ-900 (سفارش عمده)",
                    "description": "۵۰۰ دستگاه همراه با پیوست کامل شماره سریال / IMEI",
                    "qty": 500,
                    "uom": "Nos",
                    "rate": 25_000_000,
                    "amount": 12_500_000_000,
                    "serial_and_batch_bundle": "BND-500",
                }],
            },
            "company": SAMPLE_COMPANY,
            "company_address": SAMPLE_COMPANY_ADDR,
            "customer": {
                "customer_name": "سازمان حمل‌ونقل شهری نمونه (آزمایشی)",
                "customer_type": "Company",
                "custom_ir_company_national_id": "14009990001",
            },
            "bundle_entries": serials_500,
            "bank_account": SAMPLE_BANK,
            "options": {"serials": "auto", "unit": "تومان"},
        },
    ))

    # 7a. Draft with watermark (toggle attempt cannot hide watermark)
    samples.append((
        "07a-draft-watermark",
        {
            "doc": {
                "name": "ACC-SINV-2026-00107",
                "docstatus": 0,
                "posting_date": "2026-12-25",
                "customer_name": "مهدی محمدی (آزمایشی)",
                "company": SAMPLE_COMPANY["company_name"],
                "total": 45_000_000,
                "net_total": 45_000_000,
                "total_taxes_and_charges": 0,
                "grand_total": 45_000_000,
                "items": [{
                    "name": "R1",
                    "item_code": "GPS-FZ900",
                    "item_name": "ردیاب خودرو فرزام مدل FZ-900",
                    "qty": 1,
                    "uom": "Nos",
                    "rate": 45_000_000,
                    "amount": 45_000_000,
                }],
            },
            "company": SAMPLE_COMPANY,
            "customer": {"customer_name": "مهدی محمدی (آزمایشی)", "customer_type": "Individual"},
            "options": {"watermark": False, "unit": "تومان"},
        },
    ))

    # 7b. Cancelled with watermark
    samples.append((
        "07b-cancelled-watermark",
        {
            "doc": {
                "name": "ACC-SINV-2026-00108",
                "docstatus": 2,
                "posting_date": "2026-12-25",
                "customer_name": "شرکت ابطال آزمایشی",
                "company": SAMPLE_COMPANY["company_name"],
                "total": 45_000_000,
                "net_total": 45_000_000,
                "total_taxes_and_charges": 4_500_000,
                "grand_total": 49_500_000,
                "taxes": [{"description": "مالیات بر ارزش افزوده ۱۰٪", "tax_amount": 4_500_000}],
                "items": [{
                    "name": "R1",
                    "item_code": "GPS-FZ900",
                    "item_name": "ردیاب خودرو فرزام مدل FZ-900",
                    "qty": 1,
                    "uom": "Nos",
                    "rate": 45_000_000,
                    "amount": 45_000_000,
                }],
            },
            "company": SAMPLE_COMPANY,
            "customer": {"customer_name": "شرکت ابطال آزمایشی", "customer_type": "Company"},
            "options": {"watermark": False, "unit": "تومان"},
        },
    ))

    # Bonus: Return invoice referencing return_against
    samples.append((
        "08-return-invoice",
        {
            "doc": {
                "name": "ACC-SINV-RET-2026-0001",
                "docstatus": 1,
                "is_return": 1,
                "return_against": "ACC-SINV-2026-00101",
                "posting_date": "2026-12-25",
                "customer_name": "علی رضایی (آزمایشی)",
                "company": SAMPLE_COMPANY["company_name"],
                "total": -30_000_000,
                "net_total": -30_000_000,
                "total_taxes_and_charges": 0,
                "grand_total": -30_000_000,
                "items": [{
                    "name": "R1",
                    "item_code": "GPS-FZ900",
                    "item_name": "ردیاب خودرو فرزام مدل FZ-900",
                    "qty": -1,
                    "uom": "Nos",
                    "rate": 30_000_000,
                    "amount": -30_000_000,
                    "serial_and_batch_bundle": "BND-RET",
                }],
            },
            "company": SAMPLE_COMPANY,
            "customer": {"customer_name": "علی رضایی (آزمایشی)", "customer_type": "Individual"},
            "bundle_entries": [{"parent": "BND-RET", "serial_no": "003590123456790"}],
            "options": {"unit": "تومان"},
        },
    ))

    return samples


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    assets = renderer.load_brand_assets()
    report = []
    for slug, payload in build_samples():
        html = renderer.render_html(payload, assets=assets)
        pdf_bytes = html_to_pdf(html)
        pdf_path = OUT_DIR / f"{slug}.pdf"
        pdf_path.write_bytes(pdf_bytes)

        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        fonts = sorted({f[3] for page in doc for f in page.get_fonts()})
        first_text = doc[0].get_text()
        has_peyda = any("Peyda" in f for f in fonts)
        has_logical_fa = ("فاکتور فروش" in first_text) or ("برگشت از فروش" in first_text)

        png_paths = []
        # Render all pages (for 500-serial appendix, render page 1, 2, and last page to keep inspection crisp)
        pages_to_render = list(range(len(doc)))
        if len(doc) > 4:
            pages_to_render = [0, 1, 2, len(doc) - 1]
        for idx in pages_to_render:
            pix = doc[idx].get_pixmap(dpi=150)
            png_path = OUT_DIR / f"{slug}-p{idx + 1}.png"
            pix.save(str(png_path))
            png_paths.append(png_path.name)

        report.append({
            "sample": slug,
            "pages": len(doc),
            "bytes": len(pdf_bytes),
            "has_peyda": has_peyda,
            "has_logical_fa": has_logical_fa,
            "fonts": fonts,
            "pngs": png_paths,
        })
        doc.close()

    print(json.dumps({"out_dir": str(OUT_DIR), "samples": report}, ensure_ascii=False, indent=2))
    failed = [r for r in report if not r["has_peyda"] or not r["has_logical_fa"]]
    if failed:
        raise SystemExit(f"Font/text verification failed for: {[f['sample'] for f in failed]}")


if __name__ == "__main__":
    main()
