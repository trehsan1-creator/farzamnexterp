"""Run from the local Frappe bench container with env/bin/python on stdin."""

import os
import sys
from uuid import uuid4

import frappe
from frappe.api.v1 import create_doc, read_doc, update_doc
from frappe.client import get_list


def send(handler, doctype, data=None, name=None):
    frappe.local.form_dict = frappe._dict(data=data)
    if name is None:
        return handler(doctype)
    return handler(doctype, name)


def forbid_commit():
    raise AssertionError("This customer verification transaction must never commit")


def verify():
    suffix = uuid4().hex[:12]
    names = []
    frappe.db.sql("START TRANSACTION")
    frappe.db.commit = forbid_commit
    try:
        for customer_type in ("Individual", "Company"):
            customer = send(create_doc, "Customer", {
                "customer_name": f"Farzam verification {customer_type} {suffix}",
                "customer_type": customer_type,
                "disabled": 0,
                **({"custom_ir_personal_national_id": "0123456789"} if customer_type == "Individual" else
                   {"custom_ir_company_national_id": "00123456781", "custom_ir_company_registration_number": "00012"}),
            })
            assert customer.customer_type == customer_type
            names.append(("Customer", customer.name))
            field, value = ("custom_ir_personal_national_id", "0123456789") if customer_type == "Individual" else (
                "custom_ir_company_national_id", "00123456781")
            assert send(read_doc, "Customer", name=customer.name).get(field) == value
            matches = get_list("Customer", fields=["name"], filters=[["name", "=", customer.name]],
                               or_filters=[[field, "=", value]])
            assert matches == [{"name": customer.name}]

        updated = send(update_doc, "Customer", {
            "customer_name": f"Farzam edited {suffix}",
            "disabled": 1,
            "tax_id": "00123456781",
            "customer_details": "Synthetic customer notes",
            "modified": customer.modified,
        }, customer.name)
        assert updated.name == customer.name and updated.disabled == 1
        read_customer = send(read_doc, "Customer", name=customer.name)
        assert read_customer.tax_id == "00123456781" and read_customer.customer_details == "Synthetic customer notes"
        assert read_customer.custom_ir_company_registration_number == "00012"
        assert frappe.get_meta("Sales Invoice").get_field("tax_id").fetch_from == "customer.tax_id"
        try:
            send(update_doc, "Customer", {"disabled": 0, "modified": customer.modified}, customer.name)
        except frappe.TimestampMismatchError:
            pass
        else:
            raise AssertionError("ERPNext accepted a stale update")

        links = [{"link_doctype": "Customer", "link_name": customer.name}]
        contact = send(create_doc, "Contact", {
            "first_name": f"Farzam {suffix}",
            "links": links,
            "email_ids": [{"email_id": f"{suffix}@example.invalid", "is_primary": 1}],
            "is_primary_contact": 1,
            "phone_nos": [
                {"phone": "+989123456789", "is_primary_mobile_no": 1},
                {"phone": "+982123456789", "is_primary_phone": 1},
            ],
        })
        names.append(("Contact", contact.name))
        assert contact.mobile_no == "+989123456789"
        assert contact.phone == "+982123456789" and contact.is_primary_contact == 1
        contact = send(update_doc, "Contact", {"last_name": "Edited", "modified": contact.modified}, contact.name)
        assert contact.last_name == "Edited" and contact.links[0].link_name == customer.name

        address = send(create_doc, "Address", {
            "address_title": f"Farzam {suffix}",
            "address_type": "Billing",
            "address_line1": "Synthetic verification address",
            "city": "Tehran",
            "country": "Iran",
            "pincode": "0012345678",
            "is_primary_address": 1,
            "links": links,
        })
        names.append(("Address", address.name))
        address = send(update_doc, "Address", {"city": "Karaj", "modified": address.modified}, address.name)
        assert address.city == "Karaj" and address.pincode == "0012345678" and address.is_primary_address == 1

        for doctype, linked in (("Contact", contact), ("Address", address)):
            filters = [["Dynamic Link", "link_doctype", "=", "Customer"], ["Dynamic Link", "link_name", "=", customer.name]]
            order = f"`tab{doctype}`.`creation` desc, `tab{doctype}`.`name` asc"
            assert get_list(doctype, fields=["name"], filters=filters, order_by=order) == [{"name": linked.name}]
            assert send(read_doc, doctype, name=linked.name).links[0].link_name == customer.name
        assert get_list("Customer", fields=["name"], filters=[["disabled", "=", 1]],
                        or_filters=[["customer_name", "like", f"%{suffix}%"]]) == [{"name": customer.name}]

        try:
            send(create_doc, "Address", {"address_type": "Billing", "links": links})
        except frappe.MandatoryError:
            pass
        else:
            raise AssertionError("ERPNext accepted an incomplete address")
    finally:
        frappe.db.rollback()

    assert all(not frappe.db.exists(doctype, name) for doctype, name in names)
    print("PASS ERPNext REST handlers: customer, contact and address create/update, filters, validation and rollback")


def verify_supplier():
    suffix = uuid4().hex[:12]
    names = []
    frappe.db.sql("START TRANSACTION")
    frappe.db.commit = forbid_commit
    try:
        for supplier_type in ("Individual", "Company"):
            supplier = send(create_doc, "Supplier", {
                "supplier_name": f"Farzam supplier verification {supplier_type} {suffix}",
                "supplier_type": supplier_type,
            })
            assert supplier.supplier_type == supplier_type
            names.append(("Supplier", supplier.name))

        updated = send(update_doc, "Supplier", {
            "modified": supplier.modified,
            "supplier_name": f"Farzam supplier edited {suffix}",
            "supplier_details": "Synthetic verification",
            "tax_id": "00123",
            "disabled": 1,
        }, supplier.name)
        assert updated.tax_id == "00123" and updated.disabled == 1
        assert send(read_doc, "Supplier", name=supplier.name).supplier_details == "Synthetic verification"

        links = [{"link_doctype": "Supplier", "link_name": supplier.name}]
        contact = send(create_doc, "Contact", {
            "first_name": f"Farzam supplier {suffix}",
            "links": links,
            "is_primary_contact": 1,
            "phone_nos": [{"phone": "+989123456789", "is_primary_mobile_no": 1}],
        })
        names.append(("Contact", contact.name))
        contact = send(update_doc, "Contact", {"last_name": "Edited", "modified": contact.modified}, contact.name)
        assert contact.last_name == "Edited" and contact.mobile_no == "+989123456789"

        address = send(create_doc, "Address", {
            "address_title": f"Farzam supplier {suffix}",
            "address_type": "Billing",
            "address_line1": "Synthetic verification address",
            "city": "Tehran",
            "country": "Iran",
            "pincode": "0012345678",
            "links": links,
        })
        names.append(("Address", address.name))
        address = send(update_doc, "Address", {"city": "Karaj", "modified": address.modified}, address.name)
        assert address.city == "Karaj" and address.pincode == "0012345678"
        for doctype, linked in (("Contact", contact), ("Address", address)):
            filters = [["Dynamic Link", "link_doctype", "=", "Supplier"],
                       ["Dynamic Link", "link_name", "=", supplier.name]]
            assert get_list(doctype, fields=["name"], filters=filters) == [{"name": linked.name}]
        assert get_list("Supplier", fields=["name"], filters=[["disabled", "=", 1]],
                        or_filters=[["supplier_name", "like", f"%{suffix}%"]]) == [{"name": supplier.name}]
    finally:
        frappe.db.rollback()

    assert all(not frappe.db.exists(doctype, name) for doctype, name in names)
    print("PASS ERPNext REST handlers: Supplier, Contact and Address create/update, filters and rollback")


if __name__ == "__main__":
    os.chdir("sites")
    frappe.init(site="farzam.localhost", sites_path=".")
    frappe.connect()
    try:
        frappe.set_user("Administrator")
        if "--suppliers" in sys.argv:
            verify_supplier()
        else:
            verify()
    finally:
        frappe.destroy()
