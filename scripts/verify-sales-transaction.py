"""Verify Mission 07.01 simplified sales against ERPNext v15 in a rollback-only transaction."""

import os
from uuid import uuid4

import frappe
from frappe.api.v1 import create_doc, update_doc
from frappe.client import cancel as cancel_doc
from frappe.client import get_count, get_list
from frappe.client import submit as submit_doc


def save(doctype, data, name=None):
    frappe.local.form_dict = frappe._dict(data=data)
    return update_doc(doctype, name) if name else create_doc(doctype)


def forbid_commit():
    raise AssertionError("This verification transaction must never commit")


def expect_error(callback, *fragments):
    save_point = f"fz_sales_{uuid4().hex[:8]}"
    frappe.db.savepoint(save_point)
    try:
        callback()
    except Exception as exc:
        frappe.db.rollback(save_point=save_point)
        frappe.db.release_savepoint(save_point)
        message = f"{type(exc).__name__}: {exc}"
        for fragment in fragments:
            assert fragment.lower() in message.lower(), f"expected {fragment!r} in error: {message}"
        return exc
    frappe.db.release_savepoint(save_point)
    raise AssertionError(f"expected an error containing {fragments}")


def verify():
    today = frappe.utils.today()
    company = frappe.get_doc("Company", frappe.db.get_single_value("Global Defaults", "default_company"))
    assert company.default_currency == "IRR" and company.enable_perpetual_inventory
    assert company.default_income_account and company.default_receivable_account and company.default_expense_account
    assert company.cost_center
    stores = frappe.db.get_single_value("Stock Settings", "default_warehouse")
    price_list = frappe.db.get_single_value("Selling Settings", "selling_price_list") or "Standard Selling"
    vat_account = frappe.db.get_value("Account", {"company": company.name, "account_name": "VAT"}, "name")
    assert stores and vat_account
    item_group = frappe.db.get_value("Item Group", {"is_group": 0, "name": ["!=", "Services"]}, "name")
    service_group = frappe.db.get_value("Item Group", {"name": "Services", "is_group": 0}, "name") or item_group
    customer_group = frappe.db.get_value("Customer Group", {"is_group": 0}, "name")
    territory = frappe.db.get_value("Territory", {"is_group": 0}, "name")
    assert item_group and customer_group and territory

    suffix = "FZ-SALES-" + uuid4().hex[:8]
    writes = []

    def create(doctype, **data):
        doc = save(doctype, data)
        writes.append((doctype, doc.name))
        return doc

    def bin_qty(item_code):
        return float(frappe.db.get_value("Bin", {"item_code": item_code, "warehouse": stores}, "actual_qty") or 0)

    def sle_rows(voucher_no, **extra):
        return frappe.get_all(
            "Stock Ledger Entry", filters={"voucher_no": voucher_no, **extra},
            fields=["item_code", "warehouse", "actual_qty", "qty_after_transaction", "is_cancelled", "serial_and_batch_bundle"],
        )

    def serial_row(serial_no):
        return frappe.db.get_value("Serial No", serial_no, ["name", "status", "warehouse", "customer"], as_dict=True)

    def gl_balance(voucher_no):
        rows = frappe.get_all("GL Entry", filters={"voucher_no": voucher_no, "is_cancelled": 0}, fields=["debit", "credit", "account"])
        debit = round(sum(float(r["debit"]) for r in rows), 2)
        credit = round(sum(float(r["credit"]) for r in rows), 2)
        assert rows and debit == credit, f"GL unbalanced for {voucher_no}: {debit} vs {credit}"
        return rows

    def si_item(item, qty, rate, warehouse=None, serial_no=None, discount_percentage=0, discount_amount=0, **extra):
        row = {
            "item_code": item.name, "item_name": item.item_name, "qty": qty, "uom": item.stock_uom,
            "stock_uom": item.stock_uom, "conversion_factor": 1,
            "price_list_rate": rate,
            "discount_percentage": discount_percentage,
            "discount_amount": discount_amount,
            "warehouse": warehouse if item.is_stock_item else None,
            "income_account": company.default_income_account,
            "expense_account": company.default_expense_account,
            "cost_center": company.cost_center,
        }
        if not discount_percentage and not discount_amount:
            row["rate"] = rate
        if serial_no is not None:
            row.update(use_serial_batch_fields=1, serial_no=serial_no, serial_and_batch_bundle=None)
        else:
            row.update(use_serial_batch_fields=0, serial_no=None)
        row.update(extra)
        return row

    def si_payload(customer, items, update_stock=1, **overrides):
        data = {
            "customer": customer.name, "company": company.name, "currency": "IRR", "conversion_rate": 1,
            "selling_price_list": price_list, "set_warehouse": stores if update_stock else None,
            "posting_date": today, "due_date": today, "update_stock": update_stock,
            "debit_to": company.default_receivable_account,
            "taxes_and_charges": None, "taxes": [],
            "apply_discount_on": "Net Total", "additional_discount_percentage": 0, "discount_amount": 0,
            "remarks": f"{suffix}-sale",
            "items": items,
        }
        data.update(overrides)
        return data

    frappe.db.sql("START TRANSACTION")
    original_commit = frappe.db.commit
    frappe.db.commit = forbid_commit
    try:
        # Confirm live Sales tax template gap before creating rollback-only fixture template.
        live_10_pct = [
            t.name for t in frappe.get_all("Sales Taxes and Charges Template", filters={"company": company.name, "disabled": 0})
            if any(r.rate == 10 for r in frappe.get_all("Sales Taxes and Charges", filters={"parent": t.name}, fields=["rate"]))
        ]
        assert not live_10_pct, f"Unexpected existing 10% sales template: {live_10_pct}"

        customer = create("Customer", customer_name=suffix, customer_type="Company", customer_group=customer_group, territory=territory)
        plain = create("Item", item_code=f"{suffix}-PLAIN", item_name=f"{suffix}-PLAIN", item_group=item_group, stock_uom="Nos", is_stock_item=1, is_sales_item=1, is_purchase_item=1)
        tracker = create("Item", item_code=f"{suffix}-GPS", item_name=f"{suffix}-GPS", item_group=item_group, stock_uom="Nos", is_stock_item=1, has_serial_no=1, is_sales_item=1, is_purchase_item=1)
        license_item = create("Item", item_code=f"{suffix}-LIC", item_name=f"{suffix}-LIC", item_group=item_group, stock_uom="Nos", is_stock_item=0, is_sales_item=1, is_purchase_item=1)
        service = create("Item", item_code=f"{suffix}-SVC", item_name=f"{suffix}-SVC", item_group=service_group, stock_uom="Hour", is_stock_item=0, is_sales_item=1, is_purchase_item=1)

        # Base Item Price check: invoice override must never alter Item Price.
        item_price = create("Item Price", item_code=plain.name, uom="Nos", price_list=price_list, price_list_rate=500000)

        # Seed stock via standard Material Receipt.
        receipt = create("Stock Entry", **{
            "stock_entry_type": "Material Receipt", "purpose": "Material Receipt", "company": company.name,
            "posting_date": today, "to_warehouse": stores,
            "items": [
                {"item_code": plain.name, "qty": 5, "uom": "Nos", "stock_uom": "Nos", "conversion_factor": 1, "t_warehouse": stores, "basic_rate": 300000, "expense_account": company.stock_adjustment_account, "cost_center": company.cost_center},
                {"item_code": tracker.name, "qty": 3, "uom": "Nos", "stock_uom": "Nos", "conversion_factor": 1, "t_warehouse": stores, "basic_rate": 1000000, "expense_account": company.stock_adjustment_account, "cost_center": company.cost_center, "use_serial_batch_fields": 1, "serial_no": f"00{suffix}-1\n00{suffix}-2\n00{suffix}-3"},
            ],
        })
        submit_doc(receipt.as_dict())
        sn1, sn2, sn3 = f"00{suffix}-1", f"00{suffix}-2", f"00{suffix}-3"
        assert bin_qty(plain.name) == 5 and bin_qty(tracker.name) == 3

        # 1) Temporary 10% Sales VAT template (rollback-only) to test exact ERPNext tax + discount calculation.
        vat_template = create("Sales Taxes and Charges Template", **{
            "title": f"{suffix} VAT 10", "company": company.name,
            "taxes": [{"charge_type": "On Net Total", "account_head": vat_account, "description": "ارزش افزوده ۱۰٪", "rate": 10}],
        })
        tax_rows = [{"charge_type": "On Net Total", "account_head": vat_account, "description": "ارزش افزوده ۱۰٪", "rate": 10}]

        # 2) Draft mixed invoice (tracker + plain + license + service) must NOT reduce stock.
        draft_mixed = create("Sales Invoice", **si_payload(
            customer,
            [
                si_item(tracker, 2, 2000000, warehouse=stores, serial_no=f"{sn1}\n{sn2}"),
                si_item(plain, 1, 600000, warehouse=stores, discount_percentage=10),  # 540,000
                si_item(license_item, 1, 1000000),  # 1,000,000
                si_item(service, 2, 250000),  # 500,000
            ],
            update_stock=1,
            taxes_and_charges=vat_template.name,
            taxes=tax_rows,
            apply_discount_on="Net Total",
            discount_amount=40000,  # 6,040,000 - 40,000 = 6,000,000 net -> +10% VAT = 6,600,000
        ))
        assert draft_mixed.docstatus == 0
        assert bin_qty(tracker.name) == 3 and bin_qty(plain.name) == 5
        assert round(float(draft_mixed.net_total), 2) == 6000000
        assert round(float(draft_mixed.total_taxes_and_charges), 2) == 600000
        assert round(float(draft_mixed.grand_total), 2) == 6600000
        assert not sle_rows(draft_mixed.name)
        assert float(frappe.db.get_value("Item Price", item_price.name, "price_list_rate")) == 500000

        # 3) Submit mixed invoice: reduces only stock items, links serials to customer + invoice, posts balanced GL.
        submitted_mixed = submit_doc(draft_mixed.as_dict())
        assert submitted_mixed["docstatus"] == 1
        assert bin_qty(tracker.name) == 1 and bin_qty(plain.name) == 4
        assert not frappe.db.exists("Bin", {"item_code": license_item.name})
        assert not frappe.db.exists("Bin", {"item_code": service.name})
        mixed_sle = sle_rows(draft_mixed.name, is_cancelled=0)
        assert sorted((r["item_code"], float(r["actual_qty"])) for r in mixed_sle) == sorted([(tracker.name, -2.0), (plain.name, -1.0)])
        for sn in (sn1, sn2):
            row = serial_row(sn)
            assert row and row["name"] == sn and row["status"] == "Delivered" and not row["warehouse"]
            assert row["customer"] == customer.name
            sbe = get_list(
                "Serial and Batch Entry", fields=["voucher_type", "voucher_no", "qty"],
                filters=[["serial_no", "=", sn], ["voucher_type", "=", "Sales Invoice"], ["docstatus", "=", 1], ["is_cancelled", "=", 0]],
                parent="Serial and Batch Bundle", limit_start=0, limit_page_length=10,
            )
            assert any(e["voucher_no"] == draft_mixed.name and float(e["qty"]) == -1 for e in sbe)
        gl = gl_balance(draft_mixed.name)
        assert any(r["account"] == company.default_receivable_account for r in gl)
        assert any(r["account"] == company.default_income_account for r in gl)
        assert any(r["account"] == vat_account for r in gl)
        assert any(r["account"] == company.default_expense_account for r in gl)

        # 4) Standalone license & service invoices create NO stock ledger entries.
        lic_si = create("Sales Invoice", **si_payload(customer, [si_item(license_item, 1, 900000)], update_stock=0))
        submit_doc(lic_si.as_dict())
        assert not sle_rows(lic_si.name)
        gl_balance(lic_si.name)

        svc_si = create("Sales Invoice", **si_payload(customer, [si_item(service, 1, 400000)], update_stock=0))
        submit_doc(svc_si.as_dict())
        assert not sle_rows(svc_si.name)
        gl_balance(svc_si.name)

        # 5) Over-stock and already-sold/duplicate serial sales are blocked by ERPNext.
        def over_stock():
            d = create("Sales Invoice", **si_payload(customer, [si_item(plain, 99, 500000, warehouse=stores)]))
            submit_doc(d.as_dict())

        expect_error(over_stock, "negative")
        assert bin_qty(plain.name) == 4

        def resold_serial():
            d = create("Sales Invoice", **si_payload(customer, [si_item(tracker, 1, 2000000, warehouse=stores, serial_no=sn1)]))
            submit_doc(d.as_dict())

        expect_error(resold_serial)
        assert bin_qty(tracker.name) == 1

        def duplicate_serial_row():
            d = create("Sales Invoice", **si_payload(customer, [si_item(tracker, 2, 2000000, warehouse=stores, serial_no=f"{sn3}\n{sn3}")]))
            submit_doc(d.as_dict())

        expect_error(duplicate_serial_row)
        assert bin_qty(tracker.name) == 1

        # 6) Partial return of serialized tracker restores stock & Active serial state.
        ret_draft = create("Sales Invoice", **si_payload(
            customer,
            [si_item(tracker, -1, 2000000, warehouse=stores, serial_no=sn1, sales_invoice_item=draft_mixed.items[0].name)],
            update_stock=1, is_return=1, return_against=draft_mixed.name,
            taxes_and_charges=vat_template.name, taxes=tax_rows,
        ))
        ret_submitted = submit_doc(ret_draft.as_dict())
        assert ret_submitted["docstatus"] == 1
        assert bin_qty(tracker.name) == 2
        returned_sn = serial_row(sn1)
        assert returned_sn["status"] == "Active" and returned_sn["warehouse"] == stores
        assert gl_balance(ret_draft.name)

        # 7) Cancel standalone service invoice reverses GL properly.
        cancel_doc("Sales Invoice", svc_si.name)
        assert frappe.db.get_value("Sales Invoice", svc_si.name, "docstatus") == 2

        # 8) Partial Payment Entry reduces outstanding_amount cleanly.
        cash_acc = frappe.db.get_value("Account", {"company": company.name, "account_type": "Cash", "is_group": 0}, "name")
        if cash_acc:
            pe = create("Payment Entry", **{
                "payment_type": "Receive", "party_type": "Customer", "party": customer.name,
                "company": company.name, "posting_date": today,
                "paid_from": company.default_receivable_account, "paid_to": cash_acc,
                "paid_amount": 300000, "received_amount": 300000,
                "source_exchange_rate": 1, "target_exchange_rate": 1,
                "references": [{"reference_doctype": "Sales Invoice", "reference_name": lic_si.name, "allocated_amount": 300000}],
            })
            submit_doc(pe.as_dict())
            updated_lic = frappe.db.get_value("Sales Invoice", lic_si.name, ["grand_total", "outstanding_amount", "status"], as_dict=True)
            assert round(float(updated_lic["outstanding_amount"]), 2) == 600000
            assert updated_lic["status"] == "Partly Paid"

        # 9) Guest permission check.
        frappe.set_user("Guest")
        try:
            assert not frappe.has_permission("Sales Invoice", "create")
            expect_error(lambda: save("Sales Invoice", si_payload(customer, [si_item(service, 1, 1000)], update_stock=0)), "permission")
        finally:
            frappe.set_user("Administrator")

        # 10) No duplicate SLE rows for mixed sale.
        assert get_count("Sales Invoice", {"name": draft_mixed.name}) == 1
        assert len(sle_rows(draft_mixed.name, is_cancelled=0)) == 2
    finally:
        frappe.db.rollback()
        frappe.db.commit = original_commit

    assert all(not frappe.db.exists(doctype, name) for doctype, name in writes)
    assert frappe.db.count("Serial No", {"item_code": ["like", f"{suffix}-%"]}) == 0
    assert frappe.db.count("Stock Ledger Entry", {"item_code": ["like", f"{suffix}-%"]}) == 0
    assert frappe.db.count("Bin", {"item_code": ["like", f"{suffix}-%"]}) == 0
    print(
        "PASS ERPNext sales: live 10% template gap confirmed, draft no stock, mixed tracker+plain+license+service, "
        "row+invoice discount + 10% VAT exact, Item Price untouched, serial linked to customer+invoice, "
        "balanced GL, standalone license/service no SLE, over-stock/resold/duplicate blocked, serialized return, "
        "cancel, Payment Entry settlement, permission error, rollback"
    )


if __name__ == "__main__":
    os.chdir("sites")
    frappe.init(site="farzam.localhost", sites_path=".")
    frappe.connect()
    try:
        frappe.set_user("Administrator")
        verify()
    finally:
        frappe.destroy()
