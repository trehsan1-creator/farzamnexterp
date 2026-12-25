"""Isolated, rollback-only real ERPNext v15 transaction verification for MISSION 09.01 (Farzam Treasury).
Zero real company data is modified — everything runs inside a transaction rolled back in `finally`."""

from __future__ import annotations

import json
import frappe
from erpnext.accounts.utils import get_balance_on
from erpnext.accounts.doctype.payment_entry.payment_entry import get_outstanding_reference_documents


def run() -> None:
    frappe.init(site="farzam.localhost")
    frappe.connect()
    frappe.set_user("Administrator")

    company = frappe.db.get_single_value("Global Defaults", "default_company")
    today = frappe.utils.today()
    results = {}

    try:
        # 1. Create synthetic Bank + two leaf Bank GL Accounts + Cash fund (petty cash model 1)
        bank_doc = frappe.get_doc({
            "doctype": "Bank",
            "bank_name": "بانک تست خزانه فرزام",
        }).insert()

        bank_group = frappe.db.get_value("Account", {"company": company, "is_group": 1, "account_type": "Bank"}, "name")
        cash_group = frappe.db.get_value("Account", {"company": company, "is_group": 1, "account_type": "Cash"}, "name")
        cost_center = frappe.db.get_value("Company", company, "cost_center")
        receivable = frappe.db.get_value("Company", company, "default_receivable_account")
        payable = frappe.db.get_value("Company", company, "default_payable_account")
        assert bank_group and cash_group and receivable and payable

        gl_bank_1 = frappe.get_doc({
            "doctype": "Account",
            "account_name": "TEST-TREASURY-BANK-1",
            "account_type": "Bank",
            "parent_account": bank_group,
            "company": company,
            "account_currency": "IRR",
            "is_group": 0,
        }).insert()

        gl_petty = frappe.get_doc({
            "doctype": "Account",
            "account_name": "TEST-TREASURY-PETTY-1",
            "account_type": "Cash",
            "parent_account": cash_group,
            "company": company,
            "account_currency": "IRR",
            "is_group": 0,
        }).insert()

        # Multiple Bank Accounts under the same Bank with leading zeros preserved as string
        ba1 = frappe.get_doc({
            "doctype": "Bank Account",
            "account_name": "حساب تست فروش",
            "bank": bank_doc.name,
            "account": gl_bank_1.name,
            "company": company,
            "is_company_account": 1,
            "bank_account_no": "001234567890",
            "iban": "IR820540102680020817909002",
        }).insert()
        assert ba1.bank_account_no == "001234567890", "Leading zeros must be preserved!"
        assert ba1.iban == "IR820540102680020817909002"
        results["bank_and_accounts"] = "PASS"

        # 2. Partial Receive against a real open Sales Invoice (rolled back at end)
        open_sinv = frappe.db.get_value(
            "Sales Invoice",
            {"company": company, "docstatus": 1, "is_return": 0, "outstanding_amount": [">", 1000]},
            ["name", "customer", "outstanding_amount"],
            as_dict=True,
        )
        assert open_sinv, "Expected at least one open Sales Invoice"
        before_sinv_out = float(open_sinv.outstanding_amount)
        partial_amt = round(before_sinv_out / 2, 0)

        pe_recv = frappe.get_doc({
            "doctype": "Payment Entry",
            "company": company,
            "payment_type": "Receive",
            "posting_date": today,
            "party_type": "Customer",
            "party": open_sinv.customer,
            "paid_from": receivable,
            "paid_to": gl_bank_1.name,
            "paid_amount": partial_amt,
            "received_amount": partial_amt,
            "reference_no": "000999",
            "reference_date": today,
            "cost_center": cost_center,
            "references": [{
                "reference_doctype": "Sales Invoice",
                "reference_name": open_sinv.name,
                "allocated_amount": partial_amt,
            }],
        }).insert()
        pe_recv.submit()

        after_sinv_out = float(frappe.db.get_value("Sales Invoice", open_sinv.name, "outstanding_amount"))
        assert abs(after_sinv_out - (before_sinv_out - partial_amt)) < 0.01
        assert abs(float(get_balance_on(gl_bank_1.name, company=company)) - partial_amt) < 0.01
        results["partial_receive_and_invoice_update"] = "PASS"

        # 3. Internal Transfer Bank -> Petty Cash (no income/expense GL!)
        transfer_amt = round(partial_amt / 4, 0)
        pe_tr = frappe.get_doc({
            "doctype": "Payment Entry",
            "company": company,
            "payment_type": "Internal Transfer",
            "posting_date": today,
            "paid_from": gl_bank_1.name,
            "paid_to": gl_petty.name,
            "paid_amount": transfer_amt,
            "received_amount": transfer_amt,
            "reference_no": "TR-TEST-001",
            "reference_date": today,
        }).insert()
        pe_tr.submit()

        gl_tr = frappe.get_all("GL Entry", filters={"voucher_no": pe_tr.name, "is_cancelled": 0}, fields=["account", "debit", "credit"])
        assert {g.account for g in gl_tr} == {gl_bank_1.name, gl_petty.name}, f"Unexpected GL accounts in transfer: {gl_tr}"
        assert abs(sum(float(g.debit) for g in gl_tr) - sum(float(g.credit) for g in gl_tr)) < 0.01
        bank_bal = float(get_balance_on(gl_bank_1.name, company=company))
        petty_bal = float(get_balance_on(gl_petty.name, company=company))
        assert abs((bank_bal + petty_bal) - partial_amt) < 0.01, "Internal transfer must preserve total liquid cash!"
        results["internal_transfer_neutral"] = "PASS"

        # 4. Partial Pay against a real open Purchase Invoice
        open_pinv = frappe.db.get_value(
            "Purchase Invoice",
            {"company": company, "docstatus": 1, "is_return": 0, "outstanding_amount": [">", 1000]},
            ["name", "supplier", "outstanding_amount"],
            as_dict=True,
        )
        assert open_pinv, "Expected at least one open Purchase Invoice"
        before_pinv_out = float(open_pinv.outstanding_amount)
        pay_amt = min(round(before_pinv_out / 2, 0), round(bank_bal / 2, 0))

        pe_pay = frappe.get_doc({
            "doctype": "Payment Entry",
            "company": company,
            "payment_type": "Pay",
            "posting_date": today,
            "party_type": "Supplier",
            "party": open_pinv.supplier,
            "paid_from": gl_bank_1.name,
            "paid_to": payable,
            "paid_amount": pay_amt,
            "received_amount": pay_amt,
            "reference_no": "PAY-TEST-001",
            "reference_date": today,
            "references": [{
                "reference_doctype": "Purchase Invoice",
                "reference_name": open_pinv.name,
                "allocated_amount": pay_amt,
            }],
        }).insert()
        pe_pay.submit()
        after_pinv_out = float(frappe.db.get_value("Purchase Invoice", open_pinv.name, "outstanding_amount"))
        assert abs(after_pinv_out - (before_pinv_out - pay_amt)) < 0.01
        results["partial_pay_and_invoice_update"] = "PASS"

        # 5. Server-side GL aggregation matches ERPNext get_balance_on
        agg = frappe.client.get_list(
            "GL Entry",
            fields=["account", "sum(debit) as total_debit", "sum(credit) as total_credit"],
            filters=[["company", "=", company], ["is_cancelled", "=", 0], ["account", "in", [gl_bank_1.name, gl_petty.name]]],
            group_by="account",
            limit_page_length=10,
        )
        for row in agg:
            calc = float(row["total_debit"]) - float(row["total_credit"])
            ref = float(get_balance_on(row["account"], company=company))
            assert abs(calc - ref) < 0.01
        results["gl_aggregation_matches_erpnext"] = "PASS"

        # 6. Cancel Receive restores Sales Invoice outstanding_amount cleanly
        pe_tr.cancel()
        pe_recv.cancel()
        restored_sinv_out = float(frappe.db.get_value("Sales Invoice", open_sinv.name, "outstanding_amount"))
        assert abs(restored_sinv_out - before_sinv_out) < 0.01
        results["cancel_restores_invoice_balance"] = "PASS"

        # 7. Unallocated Customer advance Payment Entry (no invoice reference)
        pe_adv = frappe.get_doc({
            "doctype": "Payment Entry",
            "company": company,
            "payment_type": "Receive",
            "posting_date": today,
            "party_type": "Customer",
            "party": open_sinv.customer,
            "paid_from": receivable,
            "paid_to": gl_bank_1.name,
            "paid_amount": 50000,
            "received_amount": 50000,
            "reference_no": "ADV-TEST-001",
            "reference_date": today,
        }).insert()
        pe_adv.submit()
        assert float(pe_adv.unallocated_amount) == 50000.0
        results["unallocated_advance"] = "PASS"

        print(json.dumps({"status": "PASS", "checks": results}, ensure_ascii=False, indent=2))
    finally:
        frappe.db.rollback()
        # Confirm zero leftover test records
        leftover = frappe.db.exists("Bank", "بانک تست خزانه فرزام")
        assert not leftover, "Rollback failed — test Bank still exists!"


if __name__ == "__main__":
    run()
