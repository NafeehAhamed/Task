frappe.query_reports["Active Maintenance Contracts"] = {
    filters: [
        {
            fieldname: "contract_type",
            label: __("Contract Type"),
            fieldtype: "Select",
            options: "\nAnnual\nBi-Annual\nQuarterly\nMonthly",
        },
        {
            fieldname: "status",
            label: __("Status"),
            fieldtype: "MultiSelectList",
            options: [
                  { "value": "Draft", "description": "Saved Document"},
                  { "value": "Active", "description": "Active Document" },
                  { "value": "Completed", "description": "Completed Document"},
                  { "value": "Terminated", "description": "Terminated Document"}
            ],
        },
        {
            fieldname: "from_date",
            label: __("From Date"),
            fieldtype: "Date",
        },
        {
            fieldname: "to_date",
            label: __("To Date"),
            fieldtype: "Date",
        }
    ]
};
