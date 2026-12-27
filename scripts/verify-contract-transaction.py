"""Rollback-only ERPNext v15 verification for MISSION 11.01 (Farzam Contracts).

Run: docker exec -i farzam-local-backend-1 env/bin/python < scripts/verify-contract-transaction.py
No commit is permitted. Synthetic parties/contracts/files use a unique suffix.
The only filesystem artifact is a synthetic private PNG removed in finally.
"""
import os
import base64
from uuid import uuid4

import frappe
from frappe.api.v1 import create_doc, delete_doc, update_doc
from frappe.client import cancel as cancel_doc
from frappe.client import get_list, submit as submit_doc


def log(message):
    print(f"PASS {message}", flush=True)


def save(doctype, data, name=None):
    frappe.local.form_dict = frappe._dict(data=data)
    return update_doc(doctype, name) if name else create_doc(doctype)


def expect_error(callback, *fragments):
    savepoint = "contract_expected_error"
    frappe.db.savepoint(savepoint)
    try:
        callback()
    except Exception as exc:
        frappe.db.rollback(save_point=savepoint)
        message = str(exc)
        error_type = type(exc).__name__
        for fragment in fragments:
            assert fragment.lower() in (message + " " + error_type).lower(), f"expected {fragment!r} in {error_type}: {message}"
        return exc
    raise AssertionError(f"expected an error containing {fragments}")


def forbid_commit():
    raise AssertionError("commit is forbidden in rollback-only contract verification")


suffix = "FZ-CONTRACT-" + uuid4().hex[:10]
private_path = None
os.chdir("/home/frappe/frappe-bench/sites")
frappe.init(site="farzam.localhost", sites_path=".")
frappe.connect()
frappe.set_user("Administrator")
try:
    financial = ["GL Entry", "Stock Ledger Entry", "Journal Entry", "Payment Entry", "Sales Invoice", "Purchase Invoice"]
    tracked = ["Contract", "File", "Customer", "Supplier", *financial]
    before = {doctype: frappe.db.count(doctype) for doctype in tracked}
    customer_group = frappe.db.get_value("Customer Group", {"is_group": 0}, "name")
    supplier_group = frappe.db.get_value("Supplier Group", {"is_group": 0}, "name")
    territory = frappe.db.get_value("Territory", {"is_group": 0}, "name")
    assert customer_group and supplier_group and territory
    today = frappe.utils.today()

    frappe.db.sql("START TRANSACTION")
    original_commit = frappe.db.commit
    frappe.db.commit = forbid_commit
    try:
        customer = save("Customer", {
            "customer_name": suffix + " Customer", "customer_type": "Company",
            "customer_group": customer_group, "territory": territory
        })
        supplier = save("Supplier", {"supplier_name": suffix + " Supplier", "supplier_group": supplier_group})
        log("synthetic customer and supplier fixtures created inside transaction")

        title = "قرارداد آزمایشی " + suffix
        terms = title + "\n\nشرایط پرداخت:\nپرداخت آزمایشی در دو مرحله\n\nموضوع و توضیحات:\nسند مصنوعی برای آزمون Rollback"
        contract = save("Contract", {
            "party_type": "Customer", "party_name": customer.name,
            "start_date": today, "end_date": frappe.utils.add_days(today, 30),
            "contract_terms": terms, "is_signed": 1, "requires_fulfilment": 0
        })
        assert contract.name.startswith("CON-")
        assert contract.docstatus == 0 and contract.status == "Active"
        assert contract.party_full_name == customer.customer_name
        assert contract.contract_terms == terms
        log("signed draft keeps docstatus draft while ERPNext computes date-based status")

        rows = get_list("Contract", fields=["name", "party_full_name", "contract_terms"],
                        filters=[["name", "=", contract.name]], limit_start=0, limit_page_length=20)
        assert len(rows) == 1 and rows[0]["contract_terms"].startswith(title)
        searched = get_list("Contract", fields=["name"], filters=[],
                            or_filters=[["contract_terms", "like", "%" + suffix + "%"]],
                            limit_start=0, limit_page_length=20)
        assert [row["name"] for row in searched] == [contract.name]
        log("standard get_list and contract_terms search return the contract")

        updated = save("Contract", {
            "modified": contract.modified, "start_date": today, "end_date": frappe.utils.add_days(today, 45),
            "contract_terms": terms + "\nویرایش آزمایشی"
        }, contract.name)
        assert updated.end_date == frappe.utils.add_days(today, 45)
        transferred = save("Contract", {
            "modified": updated.modified, "party_type": "Supplier", "party_name": supplier.name,
            "party_full_name": None,
        }, contract.name)
        assert transferred.party_full_name == supplier.supplier_name
        updated = transferred
        expect_error(lambda: save("Contract", {
            "modified": updated.modified, "start_date": frappe.utils.add_days(today, 60),
            "end_date": frappe.utils.add_days(today, 45)
        }, contract.name), "End Date cannot be before Start Date")
        log("draft edit refreshes the party label and rejects reversed dates")

        submitted = submit_doc(updated.as_dict())
        assert submitted.docstatus == 1 and submitted.status == "Active"
        assert submitted.signed_by_company == "Administrator"
        assert all(frappe.db.count(doctype) == before[doctype] for doctype in financial)
        log("signed submitted contract becomes Active without GL, stock, journal or payment effects")

        private_name = suffix + ".png"
        private_file = frappe.get_doc({
            "doctype": "File", "file_name": private_name,
            "attached_to_doctype": "Contract", "attached_to_name": contract.name,
            "is_private": 1,
            "content": base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=") + suffix.encode()
        }).insert()
        private_path = private_file.get_full_path()
        assert private_file.is_private == 1
        assert private_file.file_url.startswith("/private/files/")
        assert private_file.attached_to_doctype == "Contract" and private_file.attached_to_name == contract.name
        assert os.path.isfile(private_path)
        private_rows = get_list("File", fields=["name", "file_url", "is_private"],
                                filters=[["attached_to_doctype", "=", "Contract"],
                                         ["attached_to_name", "=", contract.name], ["is_private", "=", 1]],
                                limit_start=0, limit_page_length=20)
        assert len(private_rows) == 1 and private_rows[0]["name"] == private_file.name
        log("standard File attachment is private, linked to Contract and stored on disk")

        cancel_doc("Contract", contract.name)
        assert frappe.db.get_value("Contract", contract.name, "docstatus") == 2
        log("cancel preserves the Contract record and marks it cancelled")

        expired = save("Contract", {
            "party_type": "Supplier", "party_name": supplier.name,
            "start_date": "2020-01-01", "end_date": "2021-01-01",
            "contract_terms": "قرارداد منقضی " + suffix, "is_signed": 1
        })
        expired = submit_doc(expired.as_dict())
        assert expired.status == "Inactive"
        log("signed contract past its end date becomes Inactive for UI expired derivation")

        open_ended = save("Contract", {
            "party_type": "Supplier", "party_name": supplier.name,
            "start_date": today, "end_date": None,
            "contract_terms": "قرارداد بدون تاریخ پایان " + suffix, "is_signed": 1
        })
        open_ended = submit_doc(open_ended.as_dict())
        assert open_ended.status == "Active" and not open_ended.end_date
        log("open-ended submitted contract is supported and Active")

        unsigned = save("Contract", {
            "party_type": "Customer", "party_name": customer.name,
            "start_date": today, "contract_terms": "قرارداد امضانشده " + suffix, "is_signed": 0
        })
        unsigned = submit_doc(unsigned.as_dict())
        assert unsigned.status == "Unsigned"
        log("unsigned submitted contract remains distinct from Active")

        draft_to_delete = save("Contract", {
            "party_type": "Customer", "party_name": customer.name,
            "start_date": today, "contract_terms": "پیش‌نویس حذف " + suffix
        })
        assert delete_doc("Contract", draft_to_delete.name) == "ok"
        assert not frappe.db.exists("Contract", draft_to_delete.name)
        log("draft deletion uses standard API and preserves submitted records")

        frappe.set_user("Guest")
        assert not frappe.has_permission("Contract", "read", doc=contract.name)
        assert not frappe.has_permission("File", "read", doc=private_file.name)
        expect_error(lambda: delete_doc("Contract", unsigned.name), "permission")
        expect_error(lambda: save("Contract", {
            "party_type": "Customer", "party_name": customer.name,
            "contract_terms": "unauthorized"
        }), "permission")
        frappe.set_user("Administrator")
        log("server denies guest contract read, create, delete and private file read")

        for doctype in financial:
            assert frappe.db.count(doctype) == before[doctype], doctype
        log("no financial or inventory side effects across all contract operations")
    finally:
        frappe.set_user("Administrator")
        frappe.db.rollback()
        frappe.db.commit = original_commit
    for doctype in tracked:
        assert frappe.db.count(doctype) == before[doctype], f"rollback left {doctype} rows"
    log("database rollback removed every synthetic contract, party and File row")
    print("PASS overall — 12 contract transaction scenarios; rollback only", flush=True)
finally:
    if private_path and os.path.exists(private_path):
        os.remove(private_path)
        assert not os.path.exists(private_path)
        print("PASS synthetic private PNG removed from filesystem", flush=True)
    frappe.destroy()
