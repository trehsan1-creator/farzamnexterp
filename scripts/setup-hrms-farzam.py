"""
Idempotent setup for Mission 12.01 — Farzam Employee & Payroll (HRMS v15.64.14).
1. Verifies existing Employee fields and adds ONLY the 3 approved optional string/select Custom Fields:
   - farzam_national_id (Data)
   - farzam_insurance_no (Data)
   - farzam_insurance_status (Select)
2. Verifies Payroll Payable - AFC and Employee Advances - AFC compatibility and links them to Company defaults.
Zero fake employees, salaries, tax rates, or accounting entries are created.
"""
import json
import frappe
from frappe.custom.doctype.custom_field.custom_field import create_custom_fields

SITE = "farzam.localhost"
COMPANY = "Ati farzam Co."

CUSTOM_FIELDS = {
    "Employee": [
        {
            "fieldname": "farzam_national_id",
            "label": "کد ملی",
            "fieldtype": "Data",
            "insert_after": "gender",
            "reqd": 0,
            "length": 10,
            "description": "کد ملی ۱۰ رقمی (به‌صورت رشته با حفظ صفر ابتدایی)",
        },
        {
            "fieldname": "farzam_insurance_no",
            "label": "شماره بیمه",
            "fieldtype": "Data",
            "insert_after": "farzam_national_id",
            "reqd": 0,
            "length": 30,
            "description": "شماره بیمه تأمین اجتماعی (به‌صورت رشته با حفظ صفر ابتدایی)",
        },
        {
            "fieldname": "farzam_insurance_status",
            "label": "وضعیت بیمه",
            "fieldtype": "Select",
            "insert_after": "farzam_insurance_no",
            "options": "\nبیمه‌شده\nدر حال بررسی\nمعاف\nبدون بیمه",
            "reqd": 0,
        },
    ]
}

def main():
    frappe.init(site=SITE, sites_path="/home/frappe/frappe-bench/sites")
    frappe.connect()
    frappe.set_user("Administrator")
    report = {"custom_fields": {}, "company_defaults": {}, "warnings": []}
    try:
        # 1. Idempotent Custom Fields
        create_custom_fields(CUSTOM_FIELDS, ignore_validate=False, update=True)
        for cf in CUSTOM_FIELDS["Employee"]:
            exists = bool(frappe.db.exists("Custom Field", f"Employee-{cf['fieldname']}"))
            report["custom_fields"][cf["fieldname"]] = "OK" if exists else "MISSING"

        # 2. Verify & link existing Company accounts
        comp = frappe.get_doc("Company", COMPANY)
        targets = {
            "default_payroll_payable_account": ("Payroll Payable - AFC", "Liability", None),
            "default_employee_advance_account": ("Employee Advances - AFC", "Asset", "Payable"),
        }
        changed = False
        for fieldname, (acc_name, expected_root, expected_type) in targets.items():
            acc = frappe.db.get_value(
                "Account",
                acc_name,
                ["name", "company", "account_currency", "root_type", "account_type", "is_group", "disabled"],
                as_dict=True,
            )
            if not acc:
                report["warnings"].append(f"Account {acc_name} not found")
                continue
            valid = (
                acc["company"] == COMPANY
                and acc["account_currency"] == comp.default_currency
                and acc["root_type"] == expected_root
                and acc["is_group"] == 0
                and acc["disabled"] == 0
                and (expected_type is None or acc["account_type"] == expected_type)
            )
            if not valid:
                report["warnings"].append(f"Account {acc_name} failed compatibility check: {acc}")
                report["company_defaults"][fieldname] = "SKIPPED_INCOMPATIBLE"
                continue
            if comp.get(fieldname) != acc_name:
                comp.set(fieldname, acc_name)
                changed = True
                report["company_defaults"][fieldname] = f"SET -> {acc_name}"
            else:
                report["company_defaults"][fieldname] = f"ALREADY_SET -> {acc_name}"

        if changed:
            comp.save(ignore_permissions=True)

        frappe.db.commit()
        frappe.clear_cache(doctype="Employee")
        frappe.clear_cache(doctype="Company")
        print(json.dumps(report, ensure_ascii=False, indent=2))
    finally:
        frappe.destroy()

if __name__ == "__main__":
    main()
