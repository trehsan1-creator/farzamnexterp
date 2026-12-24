"""Install the approved Customer identity fields on the local site."""

import os

import frappe
from frappe.custom.doctype.custom_field.custom_field import create_custom_fields


FIELDS = [
    dict(fieldname="custom_ir_personal_national_id", label="Iranian Personal National ID", length=10,
         insert_after="customer_type", depends_on="eval:doc.customer_type == 'Individual'"),
    dict(fieldname="custom_ir_company_national_id", label="Iranian Company National ID", length=11,
         insert_after="custom_ir_personal_national_id", depends_on="eval:doc.customer_type == 'Company'"),
    dict(fieldname="custom_ir_company_registration_number", label="Iranian Company Registration Number", length=140,
         insert_after="custom_ir_company_national_id", depends_on="eval:doc.customer_type == 'Company'"),
]


def install():
    definitions = [dict(field, fieldtype="Data", reqd=0, in_list_view=0, in_standard_filter=0) for field in FIELDS]
    meta = frappe.get_meta("Customer", cached=False)
    missing = []
    for wanted in definitions:
        fieldname = wanted["fieldname"]
        rows = frappe.get_all("Custom Field", filters={"dt": "Customer", "fieldname": fieldname}, fields=["name"])
        if not rows and not meta.has_field(fieldname):
            missing.append(wanted)
            continue
        existing = meta.get_field(fieldname)
        if len(rows) != 1 or not existing or any(existing.get(key) != wanted[key] for key in
                                                ("fieldtype", "reqd", "length", "in_list_view", "in_standard_filter")):
            raise RuntimeError(f"Existing Customer field conflicts with approved definition: {fieldname}")

    if missing:
        create_custom_fields({"Customer": missing}, update=False)
        frappe.db.commit()
    for wanted in definitions:
        fieldname = wanted["fieldname"]
        assert frappe.db.has_column("Customer", fieldname)
        assert frappe.db.count("Custom Field", {"dt": "Customer", "fieldname": fieldname}) == 1
    print(f"PASS Customer identity schema: {len(missing)} created; {len(definitions)} verified")


if __name__ == "__main__":
    os.chdir("sites")
    frappe.init(site="farzam.localhost", sites_path=".")
    frappe.connect()
    try:
        frappe.set_user("Administrator")
        install()
    finally:
        frappe.destroy()
