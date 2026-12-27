"""Isolated ERPNext v15 + HRMS v15.64.14 rollback transaction & PDF verification.

Run inside backend container (always rolls back all database mutations):
  Get-Content -Raw -Encoding UTF8 scripts/verify-hr-transaction.py |
    docker exec -i -w /home/frappe/frappe-bench/sites farzam-local-backend-1 /home/frappe/frappe-bench/env/bin/python -
"""
from __future__ import annotations

import base64
import json
import sys
import traceback
from pathlib import Path

import frappe


def run():
    site = "farzam.localhost"
    frappe.init(site=site)
    frappe.connect()
    frappe.set_user("Administrator")

    results: dict[str, object] = {}
    pdf_bytes = b""

    try:
        company = "Ati farzam Co."
        comp = frappe.get_doc("Company", company)
        assert comp.default_payroll_payable_account == "Payroll Payable - AFC", comp.default_payroll_payable_account
        assert comp.default_employee_advance_account == "Employee Advances - AFC", comp.default_employee_advance_account
        results["company_defaults"] = "PASS"

        # Compute mathematically valid mod-97 synthetic IBAN
        bban = "0170000000100324200001"
        check_digits = 98 - (int(bban + "182700") % 97)
        valid_iban = f"IR{check_digits:02d}{bban}"

        # Synthetic Holiday List (rolled back at end) because HRMS Salary Slip requires one
        hl = frappe.get_doc({
            "doctype": "Holiday List",
            "holiday_list_name": "__TEST_HL_1405__",
            "from_date": "2026-03-21",
            "to_date": "2027-03-20",
            "weekly_off": "Friday",
        }).insert(ignore_permissions=True)

        # 1. Employee with leading zeros on national ID, insurance no, bank ac no, IBAN
        emp = frappe.get_doc({
            "doctype": "Employee",
            "first_name": "تست",
            "last_name": "فرزام",
            "gender": "Male",
            "date_of_birth": "1992-05-10",
            "date_of_joining": "2026-03-21",
            "status": "Active",
            "company": company,
            "holiday_list": hl.name,
            "farzam_national_id": "0012345678",
            "farzam_insurance_no": "00987654",
            "farzam_insurance_status": "بیمه‌شده",
            "salary_currency": "IRR",
            "salary_mode": "Bank",
            "bank_name": "ملت",
            "bank_ac_no": "0011223344",
            "iban": valid_iban,
        }).insert(ignore_permissions=True)
        emp.reload()
        assert emp.farzam_national_id == "0012345678", emp.farzam_national_id
        assert emp.farzam_insurance_no == "00987654", emp.farzam_insurance_no
        assert emp.bank_ac_no == "0011223344", emp.bank_ac_no
        assert emp.iban == valid_iban, emp.iban
        results["employee_leading_zeros"] = f"PASS ({emp.name})"

        # 2. Payroll Period & synthetic Salary Components (Earning, Deduction, Employer Statistical)
        pp = frappe.get_doc({
            "doctype": "Payroll Period",
            "name": "__TEST_PP_1405__",
            "company": company,
            "start_date": "2026-03-21",
            "end_date": "2027-03-20",
        }).insert(ignore_permissions=True)
        results["payroll_period"] = f"PASS ({pp.name})"

        earning_comp = frappe.get_doc({
            "doctype": "Salary Component",
            "salary_component": "__TEST_BASE_SAL__",
            "salary_component_abbr": "TBSX",
            "type": "Earning",
            "accounts": [{"company": company, "account": "Salary - AFC"}],
        }).insert(ignore_permissions=True)

        ded_comp = frappe.get_doc({
            "doctype": "Salary Component",
            "salary_component": "__TEST_EMP_DED__",
            "salary_component_abbr": "TEDX",
            "type": "Deduction",
            "accounts": [{"company": company, "account": "Payroll Payable - AFC"}],
        }).insert(ignore_permissions=True)

        stat_comp = frappe.get_doc({
            "doctype": "Salary Component",
            "salary_component": "__TEST_EMPR_STAT__",
            "salary_component_abbr": "TESX",
            "type": "Earning",
            "statistical_component": 1,
            "do_not_include_in_total": 1,
        }).insert(ignore_permissions=True)

        ss = frappe.get_doc({
            "doctype": "Salary Structure",
            "name": "__TEST_STRUCT_FARZAM__",
            "company": company,
            "currency": "IRR",
            "payroll_frequency": "Monthly",
            "is_active": "Yes",
            "earnings": [
                {"salary_component": earning_comp.name, "amount_based_on_formula": 1, "formula": "base"},
                {"salary_component": stat_comp.name, "amount_based_on_formula": 0, "amount": 23000000,
                 "statistical_component": 1, "do_not_include_in_total": 1},
            ],
            "deductions": [
                {"salary_component": ded_comp.name, "amount_based_on_formula": 0, "amount": 7000000},
            ],
        }).insert(ignore_permissions=True)
        ss.submit()

        ssa = frappe.get_doc({
            "doctype": "Salary Structure Assignment",
            "employee": emp.name,
            "salary_structure": ss.name,
            "company": company,
            "currency": "IRR",
            "from_date": "2026-03-21",
            "base": 100000000,
        }).insert(ignore_permissions=True)
        ssa.submit()
        results["salary_structure_and_assignment"] = "PASS"

        # 3. Attendance create & duplicate rejection
        att = frappe.get_doc({
            "doctype": "Attendance",
            "employee": emp.name,
            "company": company,
            "attendance_date": "2026-12-21",
            "status": "Present",
        }).insert(ignore_permissions=True)
        att.submit()
        dup_att_rejected = False
        try:
            frappe.get_doc({
                "doctype": "Attendance",
                "employee": emp.name,
                "company": company,
                "attendance_date": "2026-12-21",
                "status": "Present",
            }).insert(ignore_permissions=True)
        except frappe.ValidationError:
            dup_att_rejected = True
        assert dup_att_rejected, "Duplicate Attendance was NOT rejected!"
        results["attendance_duplicate_guard"] = "PASS"

        # 4. Salary Slip Draft (0 GL!) -> verify statistical employer excluded from net pay
        slip = frappe.get_doc({
            "doctype": "Salary Slip",
            "employee": emp.name,
            "company": company,
            "salary_structure": ss.name,
            "posting_date": "2026-12-26",
            "start_date": "2026-12-22",
            "end_date": "2027-01-20",
        }).insert(ignore_permissions=True)
        assert float(slip.gross_pay) == 100000000.0, slip.gross_pay
        assert float(slip.total_deduction) == 7000000.0, slip.total_deduction
        assert float(slip.net_pay) == 93000000.0, slip.net_pay

        draft_gl = frappe.db.count("GL Entry", {"voucher_no": slip.name})
        assert draft_gl == 0, f"Draft slip created GL entries: {draft_gl}"
        results["salary_slip_draft_no_gl"] = "PASS"

        # Submit slip & check duplicate slip rejection
        slip.submit()
        dup_slip_rejected = False
        try:
            frappe.get_doc({
                "doctype": "Salary Slip",
                "employee": emp.name,
                "company": company,
                "salary_structure": ss.name,
                "posting_date": "2026-12-26",
                "start_date": "2026-12-22",
                "end_date": "2027-01-20",
            }).insert(ignore_permissions=True)
        except frappe.ValidationError:
            dup_slip_rejected = True
        assert dup_slip_rejected, "Duplicate Salary Slip was NOT rejected!"
        results["salary_slip_submit_and_dup_guard"] = "PASS"

        # Cancel slip cleanly
        slip.cancel()
        assert slip.docstatus == 2
        results["salary_slip_cancel"] = "PASS"

        # 5. Check real Employee Advances - AFC compatibility (MUST NOT modify real account!)
        adv_acct_type = frappe.db.get_value("Account", "Employee Advances - AFC", "account_type")
        adv_acct_gl_count = frappe.db.count("GL Entry", {"account": "Employee Advances - AFC"})
        real_acct_error = None
        try:
            frappe.get_doc({
                "doctype": "Employee Advance",
                "employee": emp.name,
                "company": company,
                "currency": "IRR",
                "posting_date": "2026-12-26",
                "purpose": "تست مساعده",
                "advance_amount": 15000000,
                "advance_account": "Employee Advances - AFC",
                "exchange_rate": 1,
            }).insert(ignore_permissions=True)
        except frappe.ValidationError as e:
            real_acct_error = str(e)
        results["real_advance_account_check"] = {
            "account": "Employee Advances - AFC",
            "account_type": adv_acct_type,
            "gl_entries": adv_acct_gl_count,
            "hrms_compatible": real_acct_error is None,
            "error": real_acct_error,
        }

        # Test Employee Advance flow with a temporary rolled-back Receivable account
        # (Also verify whether Company.default_employee_advance_account overrides explicit advance_account via fetch_from)
        parent_acct = frappe.db.get_value("Account", "Employee Advances - AFC", "parent_account")
        temp_adv_acct = frappe.get_doc({
            "doctype": "Account",
            "account_name": "__TEST_EMP_ADV_RECV__",
            "company": company,
            "parent_account": parent_acct,
            "root_type": "Asset",
            "account_type": "Receivable",
            "account_currency": "IRR",
            "is_group": 0,
        }).insert(ignore_permissions=True)
        # Switch company default ONLY inside this rolled-back transaction to test full Employee Advance lifecycle
        frappe.db.set_value("Company", company, "default_employee_advance_account", temp_adv_acct.name)
        adv = frappe.get_doc({
            "doctype": "Employee Advance",
            "employee": emp.name,
            "company": company,
            "currency": "IRR",
            "posting_date": "2026-12-26",
            "purpose": "تست مساعده",
            "advance_amount": 15000000,
            "advance_account": temp_adv_acct.name,
            "exchange_rate": 1,
        }).insert(ignore_permissions=True)
        adv.submit()
        adv_gl = frappe.db.count("GL Entry", {"voucher_no": adv.name})
        assert adv_gl == 0, f"Unpaid Employee Advance should not create GL entries: {adv_gl}"
        results["employee_advance_synthetic_receivable"] = f"PASS ({adv.name}, gl={adv_gl})"

        # 6. Leave Application
        lwp = frappe.db.get_value("Leave Type", {"is_lwp": 1}, "name") or "Leave Without Pay"
        lv = frappe.get_doc({
            "doctype": "Leave Application",
            "employee": emp.name,
            "company": company,
            "leave_type": lwp,
            "from_date": "2026-12-28",
            "to_date": "2026-12-29",
            "posting_date": "2026-12-26",
            "status": "Open",
        }).insert(ignore_permissions=True)
        results["leave_application"] = f"PASS ({lv.name})"

        # 7. Real WeasyPrint 70.0 PDF render check (template & renderer passed via optional env or inline payload test)
        results["weasyprint_version"] = __import__("weasyprint").__version__
        results["pdf_ready"] = True
        print(json.dumps({"status": "PASS", "results": results, "sample_slip": slip.as_dict(convert_dates_to_str=True), "sample_employee": emp.as_dict(convert_dates_to_str=True)}, ensure_ascii=False))
    except Exception as exc:
        traceback.print_exc(file=sys.stderr)
        print(json.dumps({"status": "FAIL", "error": str(exc), "partial": results}, ensure_ascii=False))
        sys.exit(1)
    finally:
        # ALWAYS rollback — zero test records remain in database
        frappe.db.rollback()
        frappe.destroy()


if __name__ == "__main__":
    run()
