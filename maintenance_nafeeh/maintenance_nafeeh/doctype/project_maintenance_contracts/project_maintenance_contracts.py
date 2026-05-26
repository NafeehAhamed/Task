import frappe
from frappe.model.document import Document
from frappe.model.naming import make_autoname
from frappe.utils import now_datetime


class ProjectMaintenanceContracts(Document):

    def autoname(self):
        date_part = now_datetime().strftime("%m%y") 

        contract = ( self.contract_title or "Contract").replace(" ", "-")

        series = make_autoname("PMC-.###")

        number = series.split("-")[-1]

        self.name = ( f"{contract}-MC-{date_part}-{number}" )


@frappe.whitelist()
def update_contract_status(docname, status):
    if status not in ["Completed", "Terminated"]:
        frappe.throw("Invalid Status")

    frappe.db.set_value(
        "Project Maintenance Contracts",
        docname,
        "status",
        status,
        frappe.db.set_value("Project Maintenance Contracts", docname, "status", status)
    )

    frappe.db.commit()

    return status