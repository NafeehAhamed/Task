import frappe

def validate(doc, method):
    item_rows(doc)

def item_rows(doc):
    if len(doc.items) > 10:
        frappe.throw("Cannot Allow More Than 10 Items In Sales Order")