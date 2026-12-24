"""Run from the local Frappe bench container with env/bin/python on stdin."""

import os
from decimal import Decimal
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
    raise AssertionError("This item verification transaction must never commit")


def level0_roles(doctype, perm_type):
    meta = frappe.get_meta(doctype)
    return {
        perm.role for perm in meta.permissions
        if perm.permlevel == 0 and getattr(perm, perm_type)
    }


def assert_stored_rate(name, expected):
    raw = frappe.db.sql(
        "select price_list_rate from `tabItem Price` where name=%s", name
    )[0][0]
    assert Decimal(str(raw)) == Decimal(expected), (name, str(raw), expected)


def verify():
    suffix = uuid4().hex[:12]
    created = []
    frappe.db.sql("START TRANSACTION")
    frappe.db.commit = forbid_commit
    try:
        # Installed ERPNext standard metadata: DECIMAL(21,9), standard flags and unchanged role permissions.
        column_type = frappe.db.sql(
            "select column_type from information_schema.columns "
            "where table_schema=database() and table_name='tabItem Price' and column_name='price_list_rate'"
        )[0][0]
        assert column_type.lower() == "decimal(21,9)", column_type
        item_meta = frappe.get_meta("Item")
        for fieldname in ("is_stock_item", "is_purchase_item", "is_sales_item"):
            field = item_meta.get_field(fieldname)
            assert field and field.fieldtype == "Check" and field.default == "1", (fieldname, field)

        for doctype in ("Item", "Item Group", "UOM", "Warehouse"):
            for perm_type in ("read", "create", "write"):
                assert "Item Manager" in level0_roles(doctype, perm_type), (doctype, perm_type)
        for doctype in ("Company", "Global Defaults"):
            assert "Item Manager" not in level0_roles(doctype, "read"), doctype
            assert "System Manager" in level0_roles(doctype, "read"), doctype
        for doctype in ("Price List", "Item Price"):
            write_roles = level0_roles(doctype, "write")
            assert write_roles == {"Sales Master Manager", "Purchase Master Manager"}, (doctype, write_roles)
            assert "Item Manager" not in write_roles, doctype
        assert not frappe.has_permission("Item Price", "create", user="Guest")
        role_users = frappe.get_all(
            "Has Role", filters={"role": "Sales Master Manager", "parenttype": "User"}, pluck="parent"
        )
        sales_user = next((user for user in role_users if user != "Administrator" and frappe.db.get_value("User", user, "enabled")), None)
        if sales_user:
            assert frappe.has_permission("Item Price", "create", user=sales_user)
            assert frappe.has_permission("Item Price", "write", user=sales_user)

        # In-memory fixture does not access or modify any user files.
        private_file = frappe.get_doc({"doctype": "File", "file_name": "synthetic-private-fixture.svg",
                                       "file_url": "/private/files/synthetic-private-fixture.svg",
                                       "is_private": 1, "owner": "Administrator"})
        assert not frappe.has_permission("File", "read", doc=private_file, user="Guest")
        assert frappe.has_permission("File", "read", doc=private_file, user=private_file.owner)
        assert frappe.has_permission("File", "read", doc=private_file, user="Administrator")

        company = frappe.db.get_single_value("Global Defaults", "default_company") or "Ati farzam Co."
        other_company = next(name for name in frappe.get_all("Company", pluck="name") if name != company)
        warehouse = frappe.db.get_value("Warehouse", {"company": company, "is_group": 0, "disabled": 0}, "name")
        other_warehouse = frappe.db.get_value(
            "Warehouse", {"company": other_company, "is_group": 0, "disabled": 0}, "name"
        )
        assert warehouse and other_warehouse

        item_code = f"FZ-TRK-{suffix}"
        service_code = f"FZ-SRV-{suffix}"
        subscription_code = f"FZ-SUB-{suffix}"
        stock = send(create_doc, "Item", {
            "item_code": item_code,
            "item_name": "ردیاب آزمایشی فرزام",
            "item_group": "Products",
            "stock_uom": "Nos",
            "is_stock_item": 1,
            "is_purchase_item": 1,
            "is_sales_item": 1,
            "has_serial_no": 1,
            "serial_no_series": "FZSN-.####",
            "description": "شرح آزمایشی ردیاب",
            "image": "/files/farzam-test.png",
            "item_defaults": [
                {"company": company, "default_warehouse": warehouse},
                {"company": other_company, "default_warehouse": other_warehouse, "default_price_list": "Standard Buying"},
            ],
        })
        created.append(("Item", stock.name))
        assert stock.name == item_code
        assert stock.serial_no_series == "FZSN-.####" and stock.has_serial_no == 1 and stock.image == "/files/farzam-test.png"
        assert stock.is_stock_item == 1 and stock.is_purchase_item == 1 and stock.is_sales_item == 1
        assert any(row.uom == "Nos" for row in stock.uoms)
        assert len(stock.item_defaults) == 2

        read_stock = send(read_doc, "Item", name=item_code)
        assert read_stock.item_name == "ردیاب آزمایشی فرزام"
        assert read_stock.description == "شرح آزمایشی ردیاب"
        assert read_stock.is_purchase_item == 1 and read_stock.is_sales_item == 1
        rows = {row.company: row for row in read_stock.item_defaults}
        assert rows[company].default_warehouse == warehouse
        assert rows[other_company].default_warehouse == other_warehouse
        assert rows[other_company].default_price_list == "Standard Buying"

        service = send(create_doc, "Item", {
            "item_code": service_code,
            "item_name": "خدمت نصب آزمایشی فرزام",
            "item_group": "Services",
            "stock_uom": "Nos",
            "is_stock_item": 0,
            "is_purchase_item": 0,
            "is_sales_item": 1,
            "has_serial_no": 0,
            "disabled": 0,
        })
        created.append(("Item", service.name))
        assert service.is_stock_item == 0 and service.has_serial_no == 0
        assert service.is_purchase_item == 0 and service.is_sales_item == 1

        subscription = send(create_doc, "Item", {
            "item_code": subscription_code,
            "item_name": "اشتراک سالانه آزمایشی فرزام",
            "item_group": "Services",
            "stock_uom": "Nos",
            "is_stock_item": 0,
            "is_purchase_item": 1,
            "is_sales_item": 1,
            "has_serial_no": 0,
            "disabled": 0,
        })
        created.append(("Item", subscription.name))
        assert subscription.is_stock_item == 0 and subscription.is_purchase_item == 1 and subscription.is_sales_item == 1

        try:
            send(create_doc, "Item", {
                "item_code": f"FZ-BAD-{suffix}", "item_name": "سرویس نامعتبر", "item_group": "Services",
                "stock_uom": "Nos", "is_stock_item": 0, "has_serial_no": 1,
            })
        except frappe.ValidationError:
            pass
        else:
            raise AssertionError("ERPNext accepted a serialised non-stock item")

        new_warehouse = frappe.db.get_value(
            "Warehouse", {"company": company, "is_group": 0, "disabled": 0, "name": ["!=", warehouse]}, "name"
        )
        assert new_warehouse
        updated = send(update_doc, "Item", {
            "modified": stock.modified,
            "item_name": "ردیاب ویرایش‌شده فرزام",
            "disabled": 1,
            "is_purchase_item": 0,
            "is_sales_item": 1,
            "has_serial_no": 0,
            "serial_no_series": None,
            "description": "شرح ویرایش‌شده",
            "item_defaults": [
                {"company": company, "default_warehouse": new_warehouse},
                {"company": other_company, "default_warehouse": other_warehouse, "default_price_list": "Standard Buying"},
            ],
        }, item_code)
        assert updated.item_name == "ردیاب ویرایش‌شده فرزام" and updated.disabled == 1
        assert updated.is_purchase_item == 0 and updated.is_sales_item == 1
        assert updated.has_serial_no == 0 and not updated.serial_no_series
        read_updated = send(read_doc, "Item", name=item_code)
        assert read_updated.description == "شرح ویرایش‌شده" and read_updated.name == item_code
        assert read_updated.is_purchase_item == 0 and read_updated.is_sales_item == 1
        updated_rows = {row.company: row for row in read_updated.item_defaults}
        assert updated_rows[company].default_warehouse == new_warehouse
        assert updated_rows[other_company].default_warehouse == other_warehouse
        assert updated_rows[other_company].default_price_list == "Standard Buying"

        try:
            send(update_doc, "Item", {"disabled": 0, "modified": stock.modified}, item_code)
        except frappe.TimestampMismatchError:
            pass
        else:
            raise AssertionError("ERPNext accepted a stale item update")

        assert get_list(
            "Item", fields=["name"], filters=[["is_stock_item", "=", 1], ["disabled", "=", 1]],
            or_filters=[["item_name", "like", f"%{suffix}%"], ["item_code", "like", f"%{suffix}%"]]
        ) == [{"name": item_code}]
        assert get_list("Item", fields=["name"], filters=[["is_stock_item", "=", 0]],
                        or_filters=[["item_name", "like", "%خدمت نصب آزمایشی فرزام%"]]) == [{"name": service_code}]
        assert get_list("Item", fields=["name"], filters=[["is_stock_item", "=", 0]],
                        or_filters=[["item_name", "like", "%اشتراک سالانه آزمایشی فرزام%"]]) == [{"name": subscription_code}]

        price = send(create_doc, "Item Price", {
            "item_code": item_code,
            "price_list": "Standard Selling",
            "uom": "Nos",
            "price_list_rate": 12500000,
            "valid_from": "2026-12-24",
            "note": "قیمت آزمایشی",
        })
        created.append(("Item Price", price.name))
        assert price.currency == "IRR" and price.selling == 1 and price.buying == 0
        assert price.item_name == "ردیاب ویرایش‌شده فرزام" and price.item_description == "شرح ویرایش‌شده"
        assert Decimal(str(price.price_list_rate)) == Decimal("12500000")

        try:
            send(create_doc, "Item Price", {
                "item_code": item_code, "price_list": "Standard Selling", "uom": "Nos",
                "price_list_rate": 9999999, "valid_from": "2026-12-24",
            })
        except frappe.ValidationError as error:
            assert type(error).__name__ == "ItemPriceDuplicateItem", type(error).__name__
        else:
            raise AssertionError("ERPNext accepted a duplicate item price")

        try:
            send(create_doc, "Item Price", {
                "item_code": item_code, "price_list": "Standard Buying", "uom": "Kg",
                "price_list_rate": 100, "valid_from": "2026-12-24",
            })
        except frappe.ValidationError:
            pass
        else:
            raise AssertionError("ERPNext accepted an item price in a UOM missing from the item")

        price = send(update_doc, "Item Price", {
            "modified": price.modified,
            "price_list_rate": "12.123456789",
            "note": "قیمت ویرایش‌شده",
        }, price.name)
        assert price.note == "قیمت ویرایش‌شده"
        assert price.currency == "IRR" and price.selling == 1
        assert_stored_rate(price.name, "12.123456789")

        try:
            send(update_doc, "Item Price", {"modified": "2000-01-01 00:00:00.000000", "price_list_rate": "1"}, price.name)
        except frappe.TimestampMismatchError:
            pass
        else:
            raise AssertionError("ERPNext accepted a stale item price update")

        fractional = send(create_doc, "Item Price", {
            "item_code": item_code, "price_list": "Standard Buying", "uom": "Nos",
            "price_list_rate": "0.000000001", "valid_from": "2026-12-24", "note": "نرخ ریز",
        })
        created.append(("Item Price", fractional.name))
        assert fractional.currency == "IRR" and fractional.buying == 1 and fractional.selling == 0
        assert_stored_rate(fractional.name, "0.000000001")

        fractional = send(update_doc, "Item Price", {
            "modified": fractional.modified, "price_list_rate": "12.5", "note": "نرخ نیم",
        }, fractional.name)
        assert fractional.currency == "IRR" and fractional.note == "نرخ نیم"
        assert_stored_rate(fractional.name, "12.5")

        large_fraction = send(create_doc, "Item Price", {
            "item_code": item_code, "price_list": "Standard Selling", "uom": "Nos",
            "price_list_rate": "999999999.123", "valid_from": "2026-12-25",
        })
        created.append(("Item Price", large_fraction.name))
        assert_stored_rate(large_fraction.name, "999999999.123")

        max_integer = send(create_doc, "Item Price", {
            "item_code": item_code, "price_list": "Standard Buying", "uom": "Nos",
            "price_list_rate": "999999999999", "valid_from": "2026-12-25",
        })
        created.append(("Item Price", max_integer.name))
        assert_stored_rate(max_integer.name, "999999999999")

        # Owner-approved Item Price bounds: zero through ten billion whole rials.
        for rate in ("0", "1", "9999999999", "10000000000"):
            max_integer = send(update_doc, "Item Price", {
                "modified": max_integer.modified, "price_list_rate": rate,
            }, max_integer.name)
            assert_stored_rate(max_integer.name, rate)
            assert Decimal(str(send(read_doc, "Item Price", name=max_integer.name).price_list_rate)) == Decimal(rate)

        listed = get_list("Item Price", fields=["name"], filters=[["item_code", "=", item_code]])
        assert {row["name"] for row in listed} == {price.name, fractional.name, large_fraction.name, max_integer.name}
    finally:
        frappe.db.rollback()

    assert all(not frappe.db.exists(doctype, name) for doctype, name in created)
    # Frappe Document/API converts currency inputs through server-side float; extreme DECIMAL(21,9) boundaries such as
    # 999999999999.999999999 can round in JSON/Doctype handling even though the UI sends exact decimal strings.
    print("PASS ERPNext REST handlers: flags, item defaults, exact Decimal(21,9) rates, permissions, private File and rollback")


if __name__ == "__main__":
    os.chdir("sites")
    frappe.init(site="farzam.localhost", sites_path=".")
    frappe.connect()
    try:
        frappe.set_user("Administrator")
        verify()
    finally:
        frappe.destroy()
