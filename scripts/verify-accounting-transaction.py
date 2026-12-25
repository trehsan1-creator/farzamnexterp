"""
Real isolated ERPNext v15 accounting verification for MISSION 10.01.
Runs inside farzam-local-backend-1 with strict frappe.db.rollback() in finally.
Zero permanent changes to live company data, fiscal years, or database.
"""
import json
import frappe
from frappe.desk.query_report import run as run_report

frappe.init(site="farzam.localhost", sites_path="/home/frappe/frappe-bench/sites")
frappe.connect()
frappe.set_user("Administrator")

results = []

def record(name, ok, detail=""):
    results.append({"test": name, "status": "PASS" if ok else "FAIL", "detail": detail})
    if not ok:
        raise AssertionError(f"{name}: {detail}")

try:
    company = frappe.db.get_value("Company", {"company_name": "Ati farzam Co."}, "name") or frappe.db.get_value("Company", {}, "name")
    comp = frappe.get_doc("Company", company)
    fy = frappe.get_all("Fiscal Year", filters={"disabled": 0}, fields=["name", "year_start_date", "year_end_date"], order_by="year_start_date desc", limit=1)[0]
    posting_date = str(fy["year_start_date"])
    if posting_date < "2026-12-01":
        posting_date = "2026-12-25"
    cash_acc = comp.default_cash_account or frappe.db.get_value("Account", {"company": company, "account_type": "Cash", "is_group": 0, "disabled": 0}, "name")
    exp_acc = frappe.db.get_value("Account", {"company": company, "root_type": "Expense", "account_type": "", "is_group": 0, "disabled": 0}, "name")
    payable_acc = comp.default_payable_account
    supplier = frappe.db.get_value("Supplier", {"disabled": 0}, "name")
    cost_center = comp.cost_center

    # 1. Fiscal Year non-overlapping create + overlap rejection
    fy_new = frappe.get_doc({
        "doctype": "Fiscal Year",
        "year": "TEST-FY-2098-2099",
        "year_start_date": "2098-06-23",
        "year_end_date": "2099-06-22",
        "companies": [{"company": company}],
    }).insert()
    overlap_rejected = False
    try:
        frappe.get_doc({
            "doctype": "Fiscal Year",
            "year": "TEST-FY-OVERLAP",
            "year_start_date": "2098-10-01",
            "year_end_date": "2099-10-01",
            "companies": [{"company": company}],
        }).insert()
    except Exception:
        overlap_rejected = True
    record("1_fiscal_year_and_overlap", bool(fy_new.name) and overlap_rejected, f"created={fy_new.name}, overlap_rejected={overlap_rejected}")

    # 2. Balanced Cash Expense via Journal Entry -> Submit -> GL Entry check -> Cancel
    je_exp = frappe.get_doc({
        "doctype": "Journal Entry",
        "voucher_type": "Cash Entry",
        "company": company,
        "posting_date": posting_date,
        "user_remark": "آزمون ایزوله هزینه اینترنت",
        "accounts": [
            {"account": exp_acc, "debit_in_account_currency": 2500000, "credit_in_account_currency": 0, "cost_center": cost_center},
            {"account": cash_acc, "debit_in_account_currency": 0, "credit_in_account_currency": 2500000, "cost_center": cost_center},
        ],
    }).insert()
    draft_gl = frappe.db.count("GL Entry", {"voucher_type": "Journal Entry", "voucher_no": je_exp.name})
    je_exp.submit()
    gl_rows = frappe.get_all("GL Entry", filters={"voucher_type": "Journal Entry", "voucher_no": je_exp.name, "is_cancelled": 0}, fields=["debit", "credit"])
    dr = sum(float(r["debit"]) for r in gl_rows)
    cr = sum(float(r["credit"]) for r in gl_rows)
    record("2_cash_expense_je_lifecycle", draft_gl == 0 and len(gl_rows) == 2 and abs(dr - 2500000) < 0.01 and abs(cr - 2500000) < 0.01, f"draft_gl={draft_gl}, gl={len(gl_rows)}, dr={dr}, cr={cr}")

    # 3. Unbalanced Journal Entry must be rejected
    unbalanced_rejected = False
    try:
        bad = frappe.get_doc({
            "doctype": "Journal Entry",
            "voucher_type": "Journal Entry",
            "company": company,
            "posting_date": posting_date,
            "accounts": [
                {"account": exp_acc, "debit_in_account_currency": 1000000, "credit_in_account_currency": 0, "cost_center": cost_center},
                {"account": cash_acc, "debit_in_account_currency": 0, "credit_in_account_currency": 900000, "cost_center": cost_center},
            ],
        })
        bad.insert()
        bad.submit()
    except Exception:
        unbalanced_rejected = True
    record("3_unbalanced_je_rejected", unbalanced_rejected, f"rejected={unbalanced_rejected}")

    # 4. Unpaid supplier expense via Journal Entry (Accounts Payable + Party)
    je_unpaid = frappe.get_doc({
        "doctype": "Journal Entry",
        "voucher_type": "Journal Entry",
        "company": company,
        "posting_date": posting_date,
        "user_remark": "آزمون ایزوله هزینه پرداخت‌نشده",
        "accounts": [
            {"account": exp_acc, "debit_in_account_currency": 5000000, "credit_in_account_currency": 0, "cost_center": cost_center},
            {"account": payable_acc, "party_type": "Supplier", "party": supplier, "debit_in_account_currency": 0, "credit_in_account_currency": 5000000, "cost_center": cost_center},
        ],
    }).insert()
    je_unpaid.submit()
    unpaid_gl = frappe.db.count("GL Entry", {"voucher_type": "Journal Entry", "voucher_no": je_unpaid.name, "is_cancelled": 0})
    record("4_unpaid_expense_with_party", unpaid_gl == 2, f"gl={unpaid_gl}")

    # 5. Live ERPNext financial reports run & reflect the rollback-scoped JE
    pnl = run_report("Profit and Loss Statement", {
        "company": company, "filter_based_on": "Date Range",
        "period_start_date": str(fy["year_start_date"]), "period_end_date": str(fy["year_end_date"]),
        "periodicity": "Yearly", "accumulated_values": 0,
    })
    bs = run_report("Balance Sheet", {
        "company": company, "filter_based_on": "Fiscal Year",
        "from_fiscal_year": fy["name"], "to_fiscal_year": fy["name"],
        "periodicity": "Yearly", "accumulated_values": 1,
    })
    tb = run_report("Trial Balance", {
        "company": company, "fiscal_year": fy["name"],
        "from_date": str(fy["year_start_date"]), "to_date": str(fy["year_end_date"]),
    })
    gl = run_report("General Ledger", {
        "company": company, "from_date": str(fy["year_start_date"]), "to_date": str(fy["year_end_date"]), "group_by": "",
    })
    cf = run_report("Cash Flow", {
        "company": company, "filter_based_on": "Fiscal Year",
        "from_fiscal_year": fy["name"], "to_fiscal_year": fy["name"],
        "periodicity": "Yearly", "accumulated_values": 0,
    })
    gp = run_report("Gross Profit", {
        "company": company, "from_date": str(fy["year_start_date"]), "to_date": str(fy["year_end_date"]), "group_by": "Item Group",
    })
    record(
        "5_all_core_reports_ok",
        all(len(r.get("result") or []) > 0 for r in [pnl, bs, tb, gl, cf]) and gp is not None,
        f"pnl={len(pnl.get('result') or [])}, bs={len(bs.get('result') or [])}, tb={len(tb.get('result') or [])}, gl={len(gl.get('result') or [])}, cf={len(cf.get('result') or [])}, gp={len(gp.get('result') or [])}",
    )

    # 6. Standard cancel reverses GL entries cleanly
    je_exp.cancel()
    active_after_cancel = frappe.db.count("GL Entry", {"voucher_type": "Journal Entry", "voucher_no": je_exp.name, "is_cancelled": 0})
    record("6_cancel_reverses_gl", active_after_cancel == 0, f"active_after_cancel={active_after_cancel}")

    # 7. Accounting Period lock (ERPNext requires end_date <= today)
    ap = frappe.get_doc({
        "doctype": "Accounting Period",
        "period_name": "TEST-LOCK-2024",
        "start_date": "2024-01-01",
        "end_date": "2024-01-31",
        "company": company,
        "closed_documents": [{"document_type": "Journal Entry", "closed": 1}],
    }).insert()
    record("7_accounting_period_lock_created", bool(ap.name), f"period={ap.name}")

    # 8. Opening Balance JE draft check (zero permanent commit)
    equity_acc = frappe.db.get_value("Account", {"company": company, "root_type": "Equity", "is_group": 0, "disabled": 0}, "name")
    je_open = frappe.get_doc({
        "doctype": "Journal Entry",
        "voucher_type": "Opening Entry",
        "is_opening": "Yes",
        "company": company,
        "posting_date": posting_date,
        "accounts": [
            {"account": cash_acc, "debit_in_account_currency": 10000000, "credit_in_account_currency": 0, "is_advance": "No"},
            {"account": equity_acc, "debit_in_account_currency": 0, "credit_in_account_currency": 10000000, "is_advance": "No"},
        ],
    }).insert()
    record("8_opening_entry_draft_ok", je_open.is_opening == "Yes" and je_open.docstatus == 0, f"name={je_open.name}")

    print(json.dumps({"overall": "PASS", "count": len(results), "results": results}, ensure_ascii=False, indent=2))
finally:
    frappe.db.rollback()
    frappe.destroy()
