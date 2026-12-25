"""Verify Mission 05.02 simplified purchasing against ERPNext in a rollback-only transaction."""

import os
import re
from uuid import uuid4

import frappe
from erpnext.controllers.accounts_controller import get_taxes_and_charges
from erpnext.stock.get_item_details import get_item_details
from erpnext.stock.utils import get_stock_balance
from frappe.api.v1 import create_doc, delete_doc, update_doc
from frappe.client import get_list, submit as submit_doc

VAT_PATTERN = re.compile(r"(ارزش[\s\u200c]*افزوده|\bvat\b)", re.IGNORECASE)


def save(doctype, data, name=None):
    frappe.local.form_dict = frappe._dict(data=data)
    return update_doc(doctype, name) if name else create_doc(doctype)


def forbid_commit():
    raise AssertionError("This verification transaction must never commit")


def approved_vat_row(row):
    if row.get("charge_type") == "Actual" or not row.get("account_head"):
        return False
    if not VAT_PATTERN.search(f"{row.get('description') or ''} {row.get('account_head') or ''}"):
        return False
    return (
        row.get("charge_type") == "On Net Total"
        and float(row.get("rate") or 0) == 10
        and row.get("add_deduct_tax") == "Add"
        and row.get("category") != "Valuation"
    )


def find_approved_vat(company):
    matches = []
    for template in frappe.get_all(
        "Purchase Taxes and Charges Template",
        filters={"company": company, "disabled": 0},
        pluck="name",
    ):
        rows = get_taxes_and_charges("Purchase Taxes and Charges Template", template)
        if len(rows) == 1 and approved_vat_row(rows[0]):
            matches.append((template, rows))
    assert matches, "No approved 10% VAT template is active for the company"
    return matches[0]


def item_row(item, qty, uom, conversion_factor, rate, warehouse, expense_account, **extra):
    return {
        "item_code": item.name, "item_name": item.item_name, "qty": qty, "uom": uom,
        "stock_uom": "Nos", "conversion_factor": conversion_factor,
        "price_list_rate": rate, "rate": rate,
        "discount_percentage": 0, "discount_amount": 0,
        "margin_type": None, "margin_rate_or_amount": 0,
        "warehouse": warehouse, "description": None,
        "expense_account": expense_account, **extra,
    }


def invoice_payload(supplier, company, price_list, warehouse, template, taxes, items, **overrides):
    data = {
        "supplier": supplier.name, "company": company.name, "currency": "IRR",
        "conversion_rate": 1, "buying_price_list": price_list,
        "set_warehouse": warehouse, "posting_date": frappe.utils.today(),
        "bill_no": None, "remarks": None, "update_stock": 0,
        "credit_to": company.default_payable_account,
        "taxes_and_charges": template, "taxes": taxes,
        "apply_discount_on": "Grand Total", "additional_discount_percentage": 0,
        "discount_amount": 0, "items": items,
    }
    data.update(overrides)
    return data


def verify():
    today = frappe.utils.today()
    company = frappe.get_doc("Company", frappe.db.get_single_value("Global Defaults", "default_company"))
    assert company.default_currency == "IRR"
    assert company.default_payable_account and company.default_expense_account
    warehouse = frappe.db.get_single_value("Stock Settings", "default_warehouse")
    assert warehouse and frappe.db.get_value("Warehouse", {
        "name": warehouse, "company": company.name, "is_group": 0, "disabled": 0,
    }), "Default warehouse must be an active leaf warehouse"
    price_list = frappe.db.get_single_value("Buying Settings", "buying_price_list")
    supplier_group = frappe.db.get_value("Supplier Group", {"is_group": 0}, "name")
    item_group = frappe.db.get_value("Item Group", {"is_group": 0}, "name")
    assert price_list and supplier_group and item_group
    vat_template, vat_taxes = find_approved_vat(company.name)
    assert vat_taxes[0]["account_head"] and float(vat_taxes[0]["rate"]) == 10

    suffix = "FZ-PURCHASE-" + uuid4().hex[:10]
    writes = []

    def create(doctype, **data):
        doc = save(doctype, data)
        writes.append((doctype, doc.name))
        return doc

    def make_item(code, stock):
        return create(
            "Item", item_code=f"{suffix}-{code}", item_name=f"{suffix}-{code}",
            item_group=item_group, stock_uom="Nos", is_stock_item=stock,
            is_sales_item=0, is_purchase_item=1,
        )

    frappe.db.sql("START TRANSACTION")
    original_commit = frappe.db.commit
    frappe.db.commit = forbid_commit
    try:
        supplier = create(
            "Supplier", supplier_name=suffix, supplier_type="Company", supplier_group=supplier_group
        )
        equipment = create(
            "Item", item_code=f"{suffix}-EQUIPMENT", item_name=f"{suffix}-EQUIPMENT",
            item_group=item_group, stock_uom="Nos", is_stock_item=1,
            is_sales_item=0, is_purchase_item=1, uoms=[{"uom": "Box", "conversion_factor": 10}],
        )
        service = make_item("SERVICE", 0)
        license_item = make_item("LICENSE", 0)
        price = create(
            "Item Price", item_code=equipment.name, price_list=price_list,
            uom="Nos", price_list_rate=150000,
        )
        assert price.name

        details = get_item_details({
            "doctype": "Purchase Invoice", "item_code": equipment.name, "supplier": supplier.name,
            "company": company.name, "currency": "IRR", "conversion_rate": 1,
            "price_list": price_list, "price_list_currency": "IRR", "plc_conversion_rate": 1,
            "qty": 2, "uom": "Box", "posting_date": today, "set_warehouse": warehouse,
        })
        assert details.item_code == equipment.name and details.stock_uom == "Nos"
        assert details.uom == "Box" and details.conversion_factor == 10
        assert details.price_list_rate == 1500000 and details.warehouse == warehouse
        service_details = get_item_details({
            "doctype": "Purchase Invoice", "item_code": service.name, "supplier": supplier.name,
            "company": company.name, "currency": "IRR", "conversion_rate": 1,
            "price_list": price_list, "price_list_currency": "IRR", "plc_conversion_rate": 1,
            "qty": 1, "uom": "Nos", "posting_date": today, "set_warehouse": warehouse,
        })
        assert service_details.item_code == service.name and service_details.uom == "Nos"

        # 1) Mixed stock + service + license draft with the approved VAT template.
        items = [
            item_row(equipment, 2, "Box", 10, 125000, warehouse, company.default_expense_account),
            item_row(service, 1, "Nos", 1, 95000, warehouse, company.default_expense_account),
            item_row(license_item, 1, "Nos", 1, 190000, warehouse, company.default_expense_account),
        ]
        invoice = create("Purchase Invoice", **invoice_payload(
            supplier, company, price_list, warehouse, vat_template,
            [dict(row) for row in vat_taxes], items,
            update_stock=1, bill_no=suffix, remarks="خرید آزمایشی 05.02",
        ))
        assert invoice.docstatus == 0 and invoice.status == "Draft"
        assert invoice.update_stock == 1 and invoice.set_warehouse == warehouse
        assert invoice.net_total == 535000 and invoice.grand_total == 588500
        assert len(invoice.taxes) == 1 and invoice.taxes[0].tax_amount == 53500
        assert invoice.outstanding_amount == 588500
        assert invoice.credit_to == company.default_payable_account
        assert invoice.buying_price_list == price_list
        assert [row.amount for row in invoice.items] == [250000, 95000, 190000]
        assert [row.warehouse for row in invoice.items] == [warehouse, warehouse, warehouse]
        assert not any(row.purchase_order or row.purchase_receipt for row in invoice.items)
        row_names = [row.name for row in invoice.items]

        # 2) Edit via the standard API with named rows; ERPNext recalculates totals and keeps hidden fields.
        updated_items = [
            item_row(equipment, 3, "Box", 10, 125000, warehouse, company.default_expense_account,
                     name=row_names[0]),
            item_row(service, 1, "Nos", 1, 95000, warehouse, company.default_expense_account,
                     name=row_names[1]),
            item_row(license_item, 1, "Nos", 1, 190000, warehouse, company.default_expense_account,
                     name=row_names[2]),
        ]
        updated = save("Purchase Invoice", {
            "modified": invoice.modified, "supplier": supplier.name, "company": company.name,
            "currency": "IRR", "conversion_rate": 1, "buying_price_list": price_list,
            "set_warehouse": warehouse, "posting_date": invoice.posting_date,
            "bill_no": suffix + "-B", "remarks": "خرید آزمایشی ویرایش‌شده",
            "update_stock": 1, "credit_to": company.default_payable_account,
            "taxes_and_charges": vat_template,
            "taxes": [
                {key: row.get(key) for key in (
                    "name", "charge_type", "account_head", "description", "rate", "tax_amount",
                    "total", "add_deduct_tax", "category", "included_in_print_rate", "cost_center",
                )}
                for row in invoice.taxes
            ],
            "apply_discount_on": "Grand Total", "additional_discount_percentage": 0,
            "discount_amount": 0, "items": updated_items,
        }, invoice.name)
        assert [row.name for row in updated.items] == row_names
        assert updated.set_warehouse == warehouse and updated.update_stock == 1
        assert updated.credit_to == company.default_payable_account and updated.buying_price_list == price_list
        assert updated.bill_no == suffix + "-B" and updated.remarks == "خرید آزمایشی ویرایش‌شده"
        assert updated.net_total == 660000 and updated.grand_total == 726000
        assert len(updated.taxes) == 1 and updated.taxes[0].tax_amount == 66000

        # 3) Server-side list search covers name, supplier, supplier_name and bill_no.
        for field, value in (
            ("bill_no", suffix),
            ("name", updated.name),
            ("supplier", supplier.name),
            ("supplier_name", supplier.supplier_name),
        ):
            searched = get_list(
                "Purchase Invoice", fields=["name", "bill_no"],
                filters=[["docstatus", "=", 0]], or_filters=[[field, "like", f"%{value}%"]],
                limit_start=0, limit_page_length=25, order_by="modified desc, name asc",
            )
            assert updated.name in [row["name"] for row in searched], f"search by {field} did not find draft"

        # 4) Submit the mixed invoice; only the stocked row produces a Stock Ledger Entry.
        submitted = submit_doc(updated.as_dict())
        assert submitted["docstatus"] == 1
        final = frappe.get_doc("Purchase Invoice", invoice.name)
        assert final.docstatus == 1 and final.grand_total == 726000
        assert final.outstanding_amount == 726000
        stock_rows = frappe.get_all(
            "Stock Ledger Entry", filters={"voucher_no": final.name, "is_cancelled": 0},
            fields=["item_code", "warehouse", "actual_qty", "voucher_detail_no", "voucher_type"],
        )
        assert len(stock_rows) == 1
        assert stock_rows[0]["item_code"] == equipment.name
        assert stock_rows[0]["warehouse"] == warehouse and stock_rows[0]["actual_qty"] == 30
        assert stock_rows[0]["voucher_detail_no"] == row_names[0]
        assert stock_rows[0]["voucher_type"] == "Purchase Invoice"
        gl_rows = frappe.get_all(
            "GL Entry", filters={"voucher_no": final.name, "is_cancelled": 0},
            fields=["account", "debit", "credit", "party", "party_type"],
        )
        assert gl_rows
        assert round(sum(row["debit"] for row in gl_rows), 2) == round(sum(row["credit"] for row in gl_rows), 2)
        assert any(
            row["account"] == company.default_payable_account and row["party"] == supplier.name
            and row["party_type"] == "Supplier" and row["credit"] == 726000
            for row in gl_rows
        )

        # 5) A non-stock-only purchase disables Update Stock and creates payables/GL without stock entries.
        nonstock_items = [
            item_row(service, 1, "Nos", 1, 95000, None, company.default_expense_account),
            item_row(license_item, 1, "Nos", 1, 190000, None, company.default_expense_account),
        ]
        nonstock = create("Purchase Invoice", **invoice_payload(
            supplier, company, price_list, None, vat_template,
            [dict(row) for row in vat_taxes], nonstock_items,
            update_stock=0, bill_no=suffix + "-SERVICE", remarks="خدمات و لایسنس",
        ))
        assert nonstock.docstatus == 0 and nonstock.update_stock == 0
        assert not nonstock.set_warehouse
        assert nonstock.net_total == 285000 and nonstock.grand_total == 313500
        assert nonstock.taxes[0].tax_amount == 28500
        # ERPNext may default the row warehouse even for non-stock rows, but Update Stock stays off
        # and no stock ledger entry may be produced for services/licenses.
        assert all(row.warehouse in (None, warehouse) for row in nonstock.items)
        assert not any(row.purchase_order or row.purchase_receipt for row in nonstock.items)
        nonstock_submitted = submit_doc(nonstock.as_dict())
        assert nonstock_submitted["docstatus"] == 1
        nonstock_gl = frappe.get_all(
            "GL Entry", filters={"voucher_no": nonstock.name, "is_cancelled": 0},
            fields=["account", "debit", "credit", "party"],
        )
        assert nonstock_gl
        assert round(sum(row["debit"] for row in nonstock_gl), 2) == round(
            sum(row["credit"] for row in nonstock_gl), 2
        )
        assert any(
            row["account"] == company.default_payable_account and row["credit"] == 313500
            for row in nonstock_gl
        )
        assert frappe.db.count("Stock Ledger Entry", {"voucher_no": nonstock.name, "is_cancelled": 0}) == 0
        assert frappe.db.count("Stock Ledger Entry", {
            "voucher_no": nonstock.name, "item_code": ["in", [service.name, license_item.name]],
        }) == 0

        # 6) Deleting a draft through the standard v1 endpoint returns 'ok'.
        draft = create("Purchase Invoice", **invoice_payload(
            supplier, company, price_list, None, vat_template,
            [dict(row) for row in vat_taxes], [item_row(license_item, 1, "Nos", 1, 50000, None,
                                                           company.default_expense_account)],
            update_stock=0, bill_no=suffix + "-DELETE",
        ))
        assert draft.net_total == 50000 and draft.grand_total == 55000
        assert delete_doc("Purchase Invoice", draft.name) == "ok"
        assert not frappe.db.exists("Purchase Invoice", draft.name)
    finally:
        frappe.db.rollback()
        frappe.db.commit = original_commit

    # Rollback leaves no fixtures, documents, stock ledger or GL entries behind.
    assert all(not frappe.db.exists(doctype, name) for doctype, name in writes)
    for name in (invoice.name, nonstock.name):
        assert frappe.db.count("Stock Ledger Entry", {"voucher_no": name}) == 0
        assert frappe.db.count("GL Entry", {"voucher_no": name}) == 0
    print(
        "PASS ERPNext purchasing: approved VAT detection, item details/UOM, mixed stock+service draft, "
        "named-row update, totals/tax, server search, submit with stock SLE only for stocked rows, "
        "GL/payables for stock and non-stock purchases, non-stock no SLE, draft delete, rollback"
    )
    print(f"INFO approved VAT template: {vat_template}")


if __name__ == "__main__":
    os.chdir("sites")
    frappe.init(site="farzam.localhost", sites_path=".")
    frappe.connect()
    try:
        frappe.set_user("Administrator")
        verify()
    finally:
        frappe.destroy()
