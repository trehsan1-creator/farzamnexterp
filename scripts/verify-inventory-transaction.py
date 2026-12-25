"""Verify Mission 06.01 inventory against ERPNext in a rollback-only transaction."""

import os
from uuid import uuid4

import frappe
from frappe.api.v1 import create_doc, delete_doc, update_doc
from frappe.client import cancel as cancel_doc
from frappe.client import get_count, get_list
from frappe.client import submit as submit_doc


def save(doctype, data, name=None):
    frappe.local.form_dict = frappe._dict(data=data)
    return update_doc(doctype, name) if name else create_doc(doctype)


def forbid_commit():
    raise AssertionError("This verification transaction must never commit")


def expect_error(callback, *fragments):
    # A failed HTTP request is rolled back by Frappe; emulate that with a savepoint so partial
    # stock ledger writes from a rejected submit cannot leak into later assertions.
    save_point = f"fz_verify_{uuid4().hex[:8]}"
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
    assert company.default_expense_account and company.stock_adjustment_account and company.cost_center
    stores = frappe.db.get_single_value("Stock Settings", "default_warehouse")
    assert stores and frappe.db.get_value("Warehouse", {
        "name": stores, "company": company.name, "is_group": 0, "disabled": 0,
    }), "Default warehouse must be an active leaf warehouse"
    finished = frappe.db.get_value("Warehouse", {
        "name": ["!=", stores], "company": company.name, "is_group": 0, "disabled": 0,
    }, "name")
    group_warehouse = frappe.db.get_value("Warehouse", {
        "company": company.name, "is_group": 1, "disabled": 0,
    }, "name")
    assert finished and group_warehouse
    item_group = frappe.db.get_value("Item Group", {"is_group": 0}, "name")
    supplier_group = frappe.db.get_value("Supplier Group", {"is_group": 0}, "name")
    price_list = frappe.db.get_single_value("Buying Settings", "buying_price_list")
    assert item_group and supplier_group

    suffix = "FZ-INVENTORY-" + uuid4().hex[:10]
    writes = []

    def create(doctype, **data):
        doc = save(doctype, data)
        writes.append((doctype, doc.name))
        return doc

    def stock_item(code, serialized=False):
        return create(
            "Item", item_code=f"{suffix}-{code}", item_name=f"{suffix}-{code}",
            item_group=item_group, stock_uom="Nos", is_stock_item=1,
            has_serial_no=1 if serialized else 0, is_sales_item=0, is_purchase_item=1,
        )

    def service_item(code):
        return create(
            "Item", item_code=f"{suffix}-{code}", item_name=f"{suffix}-{code}",
            item_group=item_group, stock_uom="Nos", is_stock_item=0,
            is_sales_item=0, is_purchase_item=1,
        )

    def entry_payload(kind, items, **overrides):
        purpose = {"receipt": "Material Receipt", "issue": "Material Issue", "transfer": "Material Transfer"}[kind]
        data = {
            "stock_entry_type": purpose, "purpose": purpose, "company": company.name,
            "posting_date": today, "remarks": f"{suffix}-{kind}",
            "from_warehouse": stores if kind in ("issue", "transfer") else None,
            "to_warehouse": finished if kind == "transfer" else stores if kind == "receipt" else None,
            "items": items,
        }
        data.update(overrides)
        return data

    def entry_row(item, qty, kind, serial_no=None, rate=None):
        row = {
            "item_code": item.name, "item_name": item.item_name, "qty": qty, "uom": "Nos",
            "stock_uom": "Nos", "conversion_factor": 1,
            "expense_account": company.default_expense_account if kind == "issue" else company.stock_adjustment_account,
            "cost_center": company.cost_center,
        }
        if kind == "receipt":
            row.update(t_warehouse=stores, basic_rate=rate if rate is not None else 500000)
        elif kind == "issue":
            row.update(s_warehouse=stores)
        else:
            row.update(s_warehouse=stores, t_warehouse=finished)
        if serial_no is not None:
            row.update(use_serial_batch_fields=1, serial_no=serial_no)
        return row

    def reco_payload(item, qty, valuation_rate=None, serial_no=None, warehouse=None):
        row = {
            "item_code": item.name, "item_name": item.item_name, "warehouse": warehouse or stores,
            "qty": qty, "stock_uom": "Nos",
        }
        if valuation_rate is not None:
            row["valuation_rate"] = valuation_rate
        if serial_no is not None:
            row.update(use_serial_batch_fields=1, serial_no=serial_no)
        return {
            "company": company.name, "purpose": "Stock Reconciliation", "posting_date": today,
            "set_warehouse": warehouse or stores,
            "expense_account": company.stock_adjustment_account, "cost_center": company.cost_center,
            "items": [row],
        }

    def invoice_item(item, qty, rate, serial_no=None, warehouse=None, **extra):
        row = {
            "item_code": item.name, "item_name": item.item_name, "qty": qty, "uom": "Nos",
            "stock_uom": "Nos", "conversion_factor": 1,
            "price_list_rate": rate, "rate": rate, "discount_percentage": 0, "discount_amount": 0,
            "margin_type": None, "margin_rate_or_amount": 0,
            "warehouse": warehouse or stores, "description": None,
            "expense_account": company.default_expense_account, "cost_center": company.cost_center,
        }
        if serial_no is not None:
            row.update(use_serial_batch_fields=1, serial_no=serial_no, serial_and_batch_bundle=None)
        else:
            row.update(use_serial_batch_fields=0, serial_no=None)
        row.update(extra)
        return row

    def invoice_payload(supplier, items, **overrides):
        data = {
            "supplier": supplier.name, "company": company.name, "currency": "IRR", "conversion_rate": 1,
            "buying_price_list": price_list, "set_warehouse": stores, "posting_date": today,
            "bill_no": None, "remarks": f"{suffix}-purchase", "update_stock": 1,
            "credit_to": company.default_payable_account, "taxes_and_charges": None, "taxes": [],
            "apply_discount_on": "Grand Total", "additional_discount_percentage": 0,
            "discount_amount": 0, "items": items,
        }
        data.update(overrides)
        return data

    def bin_qty(item_code, warehouse=None):
        return frappe.db.get_value(
            "Bin", {"item_code": item_code, "warehouse": warehouse or stores}, "actual_qty"
        ) or 0

    def bin_value(item_code, warehouse=None):
        return frappe.db.get_value(
            "Bin", {"item_code": item_code, "warehouse": warehouse or stores}, "stock_value"
        ) or 0

    def serial_row(serial_no):
        return frappe.db.get_value(
            "Serial No", serial_no,
            ["name", "status", "warehouse", "purchase_document_no", "company"], as_dict=True,
        )

    def sle_rows(voucher_no, **extra):
        return frappe.get_all(
            "Stock Ledger Entry", filters={"voucher_no": voucher_no, **extra},
            fields=["name", "item_code", "warehouse", "actual_qty", "qty_after_transaction",
                    "valuation_rate", "stock_value_difference", "voucher_type", "voucher_no",
                    "voucher_detail_no", "serial_and_batch_bundle", "is_cancelled"],
            order_by="posting_datetime asc, creation asc, name asc",
        )

    def bundle_rows(voucher_no):
        return frappe.get_all(
            "Serial and Batch Bundle", filters={"voucher_no": voucher_no},
            fields=["name", "docstatus", "is_cancelled", "type_of_transaction", "total_qty",
                    "item_code", "warehouse", "voucher_type", "voucher_no"],
            order_by="creation asc, name asc",
        )

    def bundle_entries(bundle_name):
        return get_list(
            "Serial and Batch Entry",
            fields=["serial_no", "qty", "warehouse", "voucher_type", "voucher_no", "is_outward"],
            filters=[["parent", "=", bundle_name]], limit_start=0, limit_page_length=50,
            parent="Serial and Batch Bundle",
        )

    frappe.db.sql("START TRANSACTION")
    original_commit = frappe.db.commit
    frappe.db.commit = forbid_commit
    try:
        supplier = create(
            "Supplier", supplier_name=suffix, supplier_type="Company", supplier_group=supplier_group
        )
        plain = stock_item("PLAIN")
        mixed = stock_item("MIXED")
        zero = stock_item("ZERO")
        equipment = stock_item("EQUIPMENT", serialized=True)
        return_item = stock_item("RETURN")
        reco_item = stock_item("RECO")
        reco_serial = stock_item("RECO-SN", serialized=True)
        service = service_item("SERVICE")

        # 0) Warehouse management via standard Warehouse API.
        new_wh = create(
            "Warehouse", warehouse_name=f"{suffix}-WH", company=company.name,
            parent_warehouse=group_warehouse, is_group=0, disabled=0,
        )
        assert new_wh.is_group == 0 and new_wh.company == company.name and new_wh.parent_warehouse == group_warehouse
        empty_wh = create(
            "Warehouse", warehouse_name=f"{suffix}-EMPTY", company=company.name,
            parent_warehouse=group_warehouse, is_group=0, disabled=0,
        )
        assert delete_doc("Warehouse", empty_wh.name) == "ok"
        assert not frappe.db.exists("Warehouse", empty_wh.name)
        disabled_wh = create(
            "Warehouse", warehouse_name=f"{suffix}-DISABLED", company=company.name,
            parent_warehouse=group_warehouse, is_group=0, disabled=1,
        )
        assert disabled_wh.disabled == 1
        # Frontend warehouse options for the company only include same-company warehouses.
        company_warehouses = get_list(
            "Warehouse", fields=["name", "company", "is_group", "disabled"],
            filters=[["company", "=", company.name]], limit_start=0, limit_page_length=500,
        )
        assert new_wh.name in [row["name"] for row in company_warehouses]
        assert all(row["company"] == company.name for row in company_warehouses)

        # 1) Real stock display: stock items only, zero-stock included, service excluded.
        stock_items = get_list(
            "Item", fields=["name", "item_code", "item_name", "item_group", "stock_uom", "has_serial_no"],
            filters=[["is_stock_item", "=", 1], ["name", "like", f"{suffix}-%"]],
            limit_start=0, limit_page_length=50, order_by="item_name asc, name asc",
        )
        names = [row["name"] for row in stock_items]
        assert zero.name in names and equipment.name in names and service.name not in names
        assert get_count("Bin", {"item_code": zero.name}) == 0
        assert frappe.db.get_value("Item", equipment.name, "has_serial_no") == 1
        assert get_count("Bin", {"item_code": equipment.name}) == 0

        # 2) Draft purchase with Update Stock never changes stock or creates serials/bundles.
        draft_plain = create("Purchase Invoice", **invoice_payload(
            supplier, [invoice_item(plain, 3, 100000)]
        ))
        assert draft_plain.docstatus == 0 and draft_plain.update_stock == 1
        assert bin_qty(plain.name) == 0
        assert not sle_rows(draft_plain.name)
        assert frappe.db.count("Serial and Batch Bundle", {"voucher_no": draft_plain.name}) == 0

        draft_serial = create("Purchase Invoice", **invoice_payload(
            supplier, [invoice_item(equipment, 2, 150000, "00PI-1\n00PI-2")]
        ))
        assert draft_serial.docstatus == 0
        assert bin_qty(equipment.name) == 0
        assert not frappe.db.exists("Serial No", "00PI-1")
        assert not sle_rows(draft_serial.name)
        assert frappe.db.count("Serial and Batch Bundle", {"voucher_no": draft_serial.name}) == 0

        # 3) Normal stock purchase with Update Stock increases Bin and writes linked SLE.
        submitted_plain = submit_doc(draft_plain.as_dict())
        assert submitted_plain["docstatus"] == 1
        assert bin_qty(plain.name) == 3
        plain_sle = sle_rows(draft_plain.name)
        assert len(plain_sle) == 1 and plain_sle[0]["actual_qty"] == 3
        assert plain_sle[0]["voucher_type"] == "Purchase Invoice"
        assert plain_sle[0]["warehouse"] == stores and plain_sle[0]["qty_after_transaction"] == 3
        assert round(plain_sle[0]["valuation_rate"], 2) == 100000
        assert round(bin_value(plain.name), 2) == 300000

        # 4) Serialized purchase creates standard Serial No docs linked to the Purchase Invoice.
        submitted_serial = submit_doc(draft_serial.as_dict())
        assert submitted_serial["docstatus"] == 1
        assert bin_qty(equipment.name) == 2
        for serial_no in ("00PI-1", "00PI-2"):
            serial = serial_row(serial_no)
            assert serial and serial["name"] == serial_no, "leading zeros must be preserved"
            assert serial["status"] == "Active" and serial["warehouse"] == stores
            assert serial["purchase_document_no"] == draft_serial.name
            assert serial["company"] == company.name
        serial_sle = sle_rows(draft_serial.name)
        assert len(serial_sle) == 1 and serial_sle[0]["actual_qty"] == 2
        assert serial_sle[0]["serial_and_batch_bundle"]
        bundles = bundle_rows(draft_serial.name)
        assert len(bundles) == 1 and bundles[0]["type_of_transaction"] == "Inward"
        assert bundles[0]["voucher_type"] == "Purchase Invoice" and bundles[0]["total_qty"] == 2
        assert bundles[0]["name"] == serial_sle[0]["serial_and_batch_bundle"]
        entries = bundle_entries(bundles[0]["name"])
        assert sorted(row["serial_no"] for row in entries) == ["00PI-1", "00PI-2"]
        assert all(row["qty"] == 1 and row["voucher_no"] == draft_serial.name for row in entries)

        # 5) Mixed product + service purchase: only stocked rows touch stock.
        mixed_pi = create("Purchase Invoice", **invoice_payload(
            supplier, [invoice_item(mixed, 2, 120000), invoice_item(service, 1, 50000)]
        ))
        assert mixed_pi.docstatus == 0
        assert bin_qty(mixed.name) == 0
        mixed_submitted = submit_doc(mixed_pi.as_dict())
        assert mixed_submitted["docstatus"] == 1
        mixed_sle = sle_rows(mixed_pi.name)
        assert len(mixed_sle) == 1 and mixed_sle[0]["item_code"] == mixed.name
        assert mixed_sle[0]["actual_qty"] == 2 and bin_qty(mixed.name) == 2
        assert not frappe.db.exists("Bin", {"item_code": service.name})
        assert get_count("Stock Ledger Entry", {"item_code": service.name}) == 0
        assert frappe.db.count("Serial and Batch Bundle", {"voucher_no": mixed_pi.name}) == 0

        # 6) Duplicate serials and serial-count/qty mismatch are blocked by ERPNext.
        def duplicate_pi():
            draft = create("Purchase Invoice", **invoice_payload(
                supplier, [invoice_item(equipment, 2, 150000, "00PI-1\n00PI-9")]
            ))
            submit_doc(draft.as_dict())

        expect_error(duplicate_pi, "already present")
        assert bin_qty(equipment.name) == 2

        def mismatch_pi():
            draft = create("Purchase Invoice", **invoice_payload(
                supplier, [invoice_item(equipment, 2, 150000, "00PI-M1")]
            ))
            submit_doc(draft.as_dict())

        expect_error(mismatch_pi, "is not equal to Actual Qty")
        assert bin_qty(equipment.name) == 2

        # 7) Standalone Material Receipt with bulk serials; draft first, then submit.
        receipt_draft = create("Stock Entry", **entry_payload(
            "receipt", [entry_row(equipment, 2, "receipt", "00R-1\n00R-2", rate=500000)]
        ))
        assert receipt_draft.docstatus == 0
        assert bin_qty(equipment.name) == 2 and not sle_rows(receipt_draft.name)
        assert not frappe.db.exists("Serial No", "00R-1")
        receipt = submit_doc(receipt_draft.as_dict())
        assert receipt["docstatus"] == 1
        assert bin_qty(equipment.name) == 4
        assert round(bin_value(equipment.name), 2) == round(2 * 150000 + 2 * 500000, 2)
        for serial_no in ("00R-1", "00R-2"):
            serial = serial_row(serial_no)
            assert serial["status"] == "Active" and serial["warehouse"] == stores
            assert serial["purchase_document_no"] == receipt_draft.name
        receipt_sle = sle_rows(receipt_draft.name)
        assert len(receipt_sle) == 1 and receipt_sle[0]["actual_qty"] == 2
        assert receipt_sle[0]["voucher_type"] == "Stock Entry"
        receipt_bundles = bundle_rows(receipt_draft.name)
        assert len(receipt_bundles) == 1 and receipt_bundles[0]["type_of_transaction"] == "Inward"

        # Re-submitting the same document must not duplicate stock or documents.
        expect_error(lambda: submit_doc(receipt_draft.as_dict()))
        assert bin_qty(equipment.name) == 4 and len(sle_rows(receipt_draft.name)) == 1

        # Duplicate serial on a second receipt and mismatch on receipt are blocked.
        def duplicate_receipt():
            draft = create("Stock Entry", **entry_payload(
                "receipt", [entry_row(equipment, 2, "receipt", "00R-1\n00R-9")]
            ))
            submit_doc(draft.as_dict())

        expect_error(duplicate_receipt, "already present")
        assert bin_qty(equipment.name) == 4

        def mismatch_receipt():
            draft = create("Stock Entry", **entry_payload(
                "receipt", [entry_row(equipment, 2, "receipt", "00R-8")]
            ))
            submit_doc(draft.as_dict())

        expect_error(mismatch_receipt, "is not equal to Actual Qty")
        assert bin_qty(equipment.name) == 4

        # Group warehouses cannot be operation targets.
        def group_target():
            row = {**entry_row(equipment, 1, "receipt", "00G-1"), "t_warehouse": group_warehouse}
            draft = create("Stock Entry", **entry_payload(
                "receipt", [row], to_warehouse=group_warehouse
            ))
            submit_doc(draft.as_dict())

        expect_error(group_target, "Group node warehouse is not allowed")

        # 8) Material Issue: serial out is consumed; over-issue and invalid serial are blocked.
        issue_draft = create("Stock Entry", **entry_payload(
            "issue", [entry_row(equipment, 1, "issue", "00R-1")]
        ))
        assert issue_draft.docstatus == 0 and bin_qty(equipment.name) == 4
        issue = submit_doc(issue_draft.as_dict())
        assert issue["docstatus"] == 1
        assert bin_qty(equipment.name) == 3
        issued_serial = serial_row("00R-1")
        assert issued_serial["status"] == "Consumed" and not issued_serial["warehouse"]
        issue_sle = sle_rows(issue_draft.name)
        assert len(issue_sle) == 1 and issue_sle[0]["actual_qty"] == -1
        issue_bundles = bundle_rows(issue_draft.name)
        assert len(issue_bundles) == 1 and issue_bundles[0]["type_of_transaction"] == "Outward"

        def over_issue():
            draft = create("Stock Entry", **entry_payload(
                "issue", [entry_row(plain, 99, "issue")]
            ))
            submit_doc(draft.as_dict())

        expect_error(over_issue, "negative")
        assert bin_qty(plain.name) == 3

        def invalid_serial_issue():
            draft = create("Stock Entry", **entry_payload(
                "issue", [entry_row(equipment, 1, "issue", "NOT-IN-STOCK")]
            ))
            submit_doc(draft.as_dict())

        expect_error(invalid_serial_issue, "NOT-IN-STOCK")
        assert bin_qty(equipment.name) == 3

        def wrong_warehouse_serial_issue():
            row = {**entry_row(equipment, 1, "issue", "00R-2"), "s_warehouse": finished}
            draft = create("Stock Entry", **entry_payload("issue", [row], from_warehouse=finished))
            submit_doc(draft.as_dict())

        expect_error(wrong_warehouse_serial_issue)
        assert serial_row("00R-2")["warehouse"] == stores and bin_qty(equipment.name) == 3

        # 9) Material Transfer between two valid warehouses creates paired SLEs and two bundles.
        transfer = create("Stock Entry", **entry_payload(
            "transfer", [entry_row(equipment, 1, "transfer", "00R-2")]
        ))
        assert transfer.docstatus == 0
        transfer_submitted = submit_doc(transfer.as_dict())
        assert transfer_submitted["docstatus"] == 1
        assert bin_qty(equipment.name, stores) == 2 and bin_qty(equipment.name, finished) == 1
        moved_serial = serial_row("00R-2")
        assert moved_serial["status"] == "Active" and moved_serial["warehouse"] == finished
        transfer_sle = sle_rows(transfer.name)
        assert sorted((row["warehouse"], row["actual_qty"]) for row in transfer_sle) == sorted([
            (stores, -1), (finished, 1),
        ])
        transfer_bundles = bundle_rows(transfer.name)
        assert len(transfer_bundles) == 2
        assert sorted(row["type_of_transaction"] for row in transfer_bundles) == ["Inward", "Outward"]
        for bundle in transfer_bundles:
            entries = bundle_entries(bundle["name"])
            assert len(entries) == 1 and entries[0]["serial_no"] == "00R-2"
            assert entries[0]["voucher_type"] == "Stock Entry" and entries[0]["voucher_no"] == transfer.name

        # 10) Stock Reconciliation (plain): counted quantity and valuation come from ERPNext.
        reco = create("Stock Reconciliation", **reco_payload(reco_item, 10, valuation_rate=2000))
        assert reco.docstatus == 0 and not sle_rows(reco.name)
        reco_submitted = submit_doc(reco.as_dict())
        assert reco_submitted["docstatus"] == 1
        assert bin_qty(reco_item.name) == 10 and round(bin_value(reco_item.name), 2) == 20000
        reco_sle = sle_rows(reco.name)
        assert len(reco_sle) == 1
        assert reco_sle[0]["actual_qty"] == 0 and reco_sle[0]["qty_after_transaction"] == 10
        assert round(reco_sle[0]["stock_value_difference"], 2) == 20000
        assert reco_sle[0]["voucher_type"] == "Stock Reconciliation"
        reco_detail = get_list(
            "Stock Reconciliation Item", fields=["name", "quantity_difference"],
            filters=[["name", "=", reco_sle[0]["voucher_detail_no"]]],
            limit_start=0, limit_page_length=5, parent="Stock Reconciliation",
        )
        assert reco_detail and float(reco_detail[0]["quantity_difference"]) == 10

        reco_down = create("Stock Reconciliation", **reco_payload(reco_item, 4, valuation_rate=2000))
        submit_doc(reco_down.as_dict())
        assert bin_qty(reco_item.name) == 4 and round(bin_value(reco_item.name), 2) == 8000
        reco_down_sle = sle_rows(reco_down.name)
        assert len(reco_down_sle) == 1
        assert reco_down_sle[0]["actual_qty"] == 0 and reco_down_sle[0]["qty_after_transaction"] == 4
        assert round(reco_down_sle[0]["stock_value_difference"], 2) == -12000
        reco_down_detail = get_list(
            "Stock Reconciliation Item", fields=["name", "quantity_difference"],
            filters=[["name", "=", reco_down_sle[0]["voucher_detail_no"]]],
            limit_start=0, limit_page_length=5, parent="Stock Reconciliation",
        )
        assert reco_down_detail and float(reco_down_detail[0]["quantity_difference"]) == -6

        # 11) Stock Reconciliation (serialized): creates/removes Active serials via standard bundle.
        reco_serial_doc = create("Stock Reconciliation", **reco_payload(
            reco_serial, 2, valuation_rate=1000, serial_no="00C-1\n00C-2"
        ))
        submit_doc(reco_serial_doc.as_dict())
        assert bin_qty(reco_serial.name) == 2
        for serial_no in ("00C-1", "00C-2"):
            serial = serial_row(serial_no)
            assert serial["status"] == "Active" and serial["warehouse"] == stores
            assert serial["purchase_document_no"] == reco_serial_doc.name
        reco_serial_down = create("Stock Reconciliation", **reco_payload(
            reco_serial, 1, valuation_rate=1000, serial_no="00C-1"
        ))
        submit_doc(reco_serial_down.as_dict())
        assert bin_qty(reco_serial.name) == 1
        assert serial_row("00C-1")["status"] == "Active" and serial_row("00C-1")["warehouse"] == stores
        assert serial_row("00C-2")["status"] != "Active"

        def reco_serial_missing():
            draft = create("Stock Reconciliation", **reco_payload(reco_serial, 2, valuation_rate=1000))
            submit_doc(draft.as_dict())

        expect_error(reco_serial_missing, "Serial and Batch Bundle")
        assert bin_qty(reco_serial.name) == 1

        # 12) Cancel of a submitted serialized receipt reverses stock and serial status.
        cancel_receipt = create("Stock Entry", **entry_payload(
            "receipt", [entry_row(equipment, 2, "receipt", "00X-1\n00X-2", rate=300000)]
        ))
        submit_doc(cancel_receipt.as_dict())
        before_cancel = bin_qty(equipment.name, stores)
        assert before_cancel == 4
        cancel_doc("Stock Entry", cancel_receipt.name)
        assert frappe.db.get_value("Stock Entry", cancel_receipt.name, "docstatus") == 2
        assert bin_qty(equipment.name) == before_cancel - 2
        for serial_no in ("00X-1", "00X-2"):
            serial = serial_row(serial_no)
            assert serial["status"] == "Inactive" and not serial["warehouse"]
            assert not serial["purchase_document_no"]
        cancelled_sle = sle_rows(cancel_receipt.name)
        assert cancelled_sle and all(row["is_cancelled"] == 1 for row in cancelled_sle)
        assert sorted(row["actual_qty"] for row in cancelled_sle) == [-2, 2]
        assert all(row["is_cancelled"] == 1 for row in bundle_rows(cancel_receipt.name))

        # Cancel of the serialized purchase invoice restores stock and serials.
        cancel_doc("Purchase Invoice", draft_serial.name)
        assert frappe.db.get_value("Purchase Invoice", draft_serial.name, "docstatus") == 2
        assert bin_qty(equipment.name) == before_cancel - 4
        assert serial_row("00PI-1")["status"] == "Inactive" and not serial_row("00PI-1")["warehouse"]

        # Standard purchase return against a submitted invoice reduces stock.
        return_original = create("Purchase Invoice", **invoice_payload(
            supplier, [invoice_item(return_item, 2, 80000)]
        ))
        submit_doc(return_original.as_dict())
        assert bin_qty(return_item.name) == 2
        purchase_return = create("Purchase Invoice", **invoice_payload(
            supplier, [invoice_item(return_item, -1, 80000)],
            is_return=1, return_against=return_original.name,
        ))
        return_submitted = submit_doc(purchase_return.as_dict())
        assert return_submitted["docstatus"] == 1
        assert bin_qty(return_item.name) == 1
        return_sle = sle_rows(purchase_return.name)
        assert len(return_sle) == 1 and return_sle[0]["actual_qty"] == -1

        # 13) Movement history links to source documents and serial bundle entries.
        movement_pi = create("Purchase Invoice", **invoice_payload(
            supplier, [invoice_item(equipment, 1, 150000, "00M-1")]
        ))
        submit_doc(movement_pi.as_dict())
        movement_rows = get_list(
            "Stock Ledger Entry",
            fields=["name", "item_code", "warehouse", "posting_date", "posting_time", "posting_datetime",
                    "voucher_type", "voucher_no", "voucher_detail_no", "actual_qty",
                    "qty_after_transaction", "stock_uom", "has_serial_no", "is_adjustment_entry"],
            filters=[["company", "=", company.name], ["item_code", "=", equipment.name], ["is_cancelled", "=", 0]],
            limit_start=0, limit_page_length=100, order_by="posting_datetime desc, creation desc, name desc",
        )
        vouchers = {(row["voucher_type"], row["voucher_no"]) for row in movement_rows}
        assert ("Purchase Invoice", movement_pi.name) in vouchers
        assert ("Stock Entry", receipt_draft.name) in vouchers
        assert ("Stock Entry", issue_draft.name) in vouchers
        assert ("Stock Entry", transfer.name) in vouchers
        for voucher_type, voucher_no in vouchers:
            assert frappe.db.exists(voucher_type, voucher_no), f"movement links to missing {voucher_type} {voucher_no}"

        serial_history = get_list(
            "Serial and Batch Entry",
            fields=["serial_no", "qty", "warehouse", "voucher_type", "voucher_no", "posting_datetime",
                    "is_outward", "type_of_transaction"],
            filters=[["serial_no", "=", "00R-2"], ["docstatus", "=", 1], ["is_cancelled", "=", 0]],
            limit_start=0, limit_page_length=100, order_by="posting_datetime asc, name asc",
            parent="Serial and Batch Bundle",
        )
        history_vouchers = [(row["voucher_type"], row["voucher_no"]) for row in serial_history]
        assert ("Stock Entry", receipt_draft.name) in history_vouchers
        assert ("Stock Entry", transfer.name) in history_vouchers
        assert any(row["voucher_no"] == transfer.name and row["qty"] == -1 for row in serial_history)
        assert any(row["voucher_no"] == transfer.name and row["qty"] == 1 and row["warehouse"] == finished
                   for row in serial_history)

        # 14) Warehouse with stock cannot be disabled or deleted; deleting an empty one works.
        wh_row = {**entry_row(plain, 1, "receipt", rate=100000), "t_warehouse": new_wh.name}
        wh_receipt = create("Stock Entry", **entry_payload(
            "receipt", [wh_row], to_warehouse=new_wh.name
        ))
        submit_doc(wh_receipt.as_dict())
        assert bin_qty(plain.name, new_wh.name) == 1
        current_wh = frappe.get_doc("Warehouse", new_wh.name)

        def disable_stocked_warehouse():
            save("Warehouse", {
                "warehouse_name": current_wh.warehouse_name, "disabled": 1,
                "modified": current_wh.modified, "parent_warehouse": group_warehouse,
            }, current_wh.name)

        expect_error(disable_stocked_warehouse, "stock")
        expect_error(lambda: delete_doc("Warehouse", new_wh.name))
        assert frappe.db.exists("Warehouse", new_wh.name)

        # 15) Permission errors come from real Frappe permissions (Guest cannot create stock docs).
        frappe.set_user("Guest")
        try:
            assert not frappe.has_permission("Stock Entry", "create")
            expect_error(lambda: save("Stock Entry", entry_payload(
                "receipt", [entry_row(plain, 1, "receipt", rate=1000)]
            )), "permission")
        finally:
            frappe.set_user("Administrator")

        # 16) No duplicate documents for the same operation: one SLE per receipt and unique serials.
        assert get_count("Stock Entry", {"name": receipt_draft.name}) == 1
        assert get_count("Serial No", {"serial_no": "00R-1"}) == 1
        assert frappe.db.count("Stock Ledger Entry", {"voucher_no": receipt_draft.name, "is_cancelled": 0}) == 1
    finally:
        frappe.db.rollback()
        frappe.db.commit = original_commit

    # Rollback leaves no fixtures, documents, serials, bundles or stock ledger entries behind.
    assert all(not frappe.db.exists(doctype, name) for doctype, name in writes)
    assert frappe.db.count("Serial No", {"item_code": ["like", f"{suffix}-%"]}) == 0
    assert frappe.db.count("Serial and Batch Bundle", {"item_code": ["like", f"{suffix}-%"]}) == 0
    assert frappe.db.count("Stock Ledger Entry", {"item_code": ["like", f"{suffix}-%"]}) == 0
    assert frappe.db.count("Bin", {"item_code": ["like", f"{suffix}-%"]}) == 0
    assert frappe.db.count("Warehouse", {"company": company.name, "name": ["like", f"{suffix}%"]}) == 0
    print(
        "PASS ERPNext inventory: stock/zero/service list, draft purchase no stock, stock purchase SLE/Bin, "
        "serialized purchase serials/bundle/purchase_document_no, mixed product+service, duplicate/mismatch "
        "blocked, Material Receipt/Issue/Transfer, over-issue/invalid serial blocked, Stock Reconciliation "
        "plain+serialized, cancel/return reversal, movement+serial history links, warehouse rules, "
        "permission error, no duplicate docs, rollback"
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
