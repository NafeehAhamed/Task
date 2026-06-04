import frappe

def execute(filters=None):
    columns = get_columns()
    data = get_data(filters)
    return columns, data


def get_columns():
    return [
        {"label": "Contract Title", "fieldname": "contract_title", "fieldtype": "Data", "width": 180},
        {"label": "Customer Name", "fieldname": "customer_name", "fieldtype": "Link", "options": "Customer", "width": 180},
        {"label": "Contract Type", "fieldname": "contract_type", "fieldtype": "Data", "width": 120},
        {"label": "Supervisor", "fieldname": "supervisor", "fieldtype": "Link", "options": "User", "width": 160},
        {"label": "Start Date", "fieldname": "contract_start_date", "fieldtype": "Date", "width": 120},
        {"label": "End Date", "fieldname": "contract_end_date", "fieldtype": "Date", "width": 120},
        {"label": "Total Contract Value", "fieldname": "total_contract_value", "fieldtype": "Currency", "width": 160},
        {"label": "Invoiced Amount", "fieldname": "total_invoiced_amount", "fieldtype": "Currency", "width": 160},
        {"label": "Status", "fieldname": "status", "fieldtype": "Data", "width": 120},
    ]


def get_data(filters):
    conditions = "docstatus = 1"
    values = {}

    if filters.get("contract_type"):
        conditions += " AND contract_type = %(contract_type)s"
        values["contract_type"] = filters.get("contract_type")

    if filters.get("from_date"):
        conditions += " AND contract_start_date >= %(from_date)s"
        values["from_date"] = filters.get("from_date")

    if filters.get("to_date"):
        conditions += " AND contract_end_date <= %(to_date)s"
        values["to_date"] = filters.get("to_date")

    if filters.get("status"):
        conditions += " AND status IN %(status)s"
        values["status"] = tuple(filters.get("status"))

    query = f"""
        SELECT
            contract_title,
            customer_name,
            contract_type,
            supervisor,
            contract_start_date,
            contract_end_date,
            total_contract_value,
            total_invoiced_amount,
            status
        FROM
            `tabProject Maintenance Contracts`
        WHERE
            {conditions}
        ORDER BY
            contract_start_date DESC
    """

    return frappe.db.sql(query, values, as_dict=True)
