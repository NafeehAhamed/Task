frappe.ui.form.on("Project Maintenance Contracts", {

    before_save(frm){
        validate_before_submit(frm);
    },

    validate(frm){
        validate_email(frm);
        validate_contact_number(frm);
        clean_billing_address(frm);
    },
    contract_start_date(frm) {
        validate_dates(frm);
        calculate_duration(frm);
    },

    contract_end_date(frm) {
        validate_dates(frm);
        calculate_duration(frm);
    },
    customer_name(frm) {
    setTimeout(() => {
        clean_billing_address(frm);
    }, 100);
    },

    billing_address(frm) {
        setTimeout(() => {
            clean_billing_address(frm);
        }, 200);
    },
    customer_contact_number(frm){
        let value = frm.doc.customer_contact_number || "";
        value = value.replace(/\D/g, "");
        frm.set_value("customer_contact_number", value);
    },


    workflow_state(frm) {
        if (frm.doc.docstatus === 0 && frm.doc.workflow_state === "Under Review") {

            frm.set_value("status", "Active");
        }
    },
    before_workflow_action: async function(frm){
        if(frm.doc.contract_start_date && frm.doc.contract_end_date && frm.doc.contract_start_date >= frm.doc.contract_end_date){
            frappe.validated = false;
            frappe.dom.unfreeze();
            frappe.throw("Enter Valid Start and End date");
        }
        if(frm.selected_workflow_action !== "submit"){
                return;
        }
        let choice = await show_submit_confirmation(frm);
        if (choice === "Back"){
        frappe.validated = false;
        frappe.dom.unfreeze();
        frappe.throw("Document Remains in Draft");
        return false;
        }
},
    refresh(frm) {

        let pending = frm.doc.pending_balance || 0;
        if(frm.doc.docstatus === 1 && frm.doc.workflow_state === "Approved" && pending > 0){
            frm.set_df_property("billing_schedule", "read_only", 0);
            frm.set_df_property("total_estimated_hours", "read_only", 0);
            frm.set_df_property("total_contract_value", "read_only", 0);
            frm.set_df_property("total_invoiced_amount", "read_only", 0);
            frm.set_df_property("pending_balance", "read_only", 0);
        }else{
            frm.set_df_property("total_estimated_hours", "read_only", 1);
            frm.set_df_property("total_contract_value", "read_only", 1);
            frm.set_df_property("total_invoiced_amount", "read_only", 1);
            frm.set_df_property("pending_balance", "read_only", 1);
        }
        if(!frm.is_new() && frm.doc.name){
            frm.set_value("contract_id", frm.doc.name);
        }
        if(frm.doc.billing_address){
            clean_billing_address(frm);
        }
        frm.set_query("service_item", "service_items",  function(){
            return{
                filters: {
                    is_stock_item: 1
                }
            };
        });
        frm.set_query("uom", "service_items", function(){
            return{
                filters:{ name: ["in", ["hrs", "visit", "session"]]}
            };
        });
        frm.page.clear_primary_action();

        if (
            frm.doc.docstatus === 1 &&
            frm.doc.status !== "Completed" &&
            frm.doc.status !== "Terminated"
        ) {

            frm.page.set_primary_action("Update Contract Status", () => {

                let dialog = new frappe.ui.Dialog({
                    title: "Update Contract Status",
                    fields: [
                        {
                            label: "Status",
                            fieldname: "status",
                            fieldtype: "Select",
                            options: "\nCompleted\nTerminated",
                            reqd: 1
                        }
                    ],
                    primary_action_label: "Update",
                    primary_action(values) {

                        frappe.call({
                            method: "maintenance_nafeeh.maintenance_nafeeh.doctype.project_maintenance_contracts.project_maintenance_contracts.update_contract_status",
                            args: {
                                docname: frm.doc.name,
                                status: values.status
                            },
                            callback(r) {

                                dialog.hide();

                                frm.reload_doc(); 
                            }
                        });
                    }
                });

                dialog.show();
            });
        }
        let total_invoiced = 0;

        (frm.doc.billing_schedule || []).forEach(r => {

            if (r.invoice_status === "Paid" || r.invoice_status === "Overdue") {
                total_invoiced += r.invoice_amount || 0;
            }
        });

        let pending_balance = (frm.doc.total_contract_value || 0) - total_invoiced;

        frm.set_value("pending_balance", pending_balance);

        frm.page.clear_inner_toolbar();

        if (frm.doc.docstatus === 1 && frm.doc.workflow_state === "Approved" && pending_balance > 0) {

            frm.page.add_inner_button("Generate Next Invoice", () => {

                let dialog = new frappe.ui.Dialog({
                    title: "Generate Next Invoice",
                    fields: [
                        {
                            fieldname: "invoice_date",
                            fieldtype: "Date",
                            label: "Invoice Date",
                            default: frappe.datetime.get_today(),
                            reqd: 1
                        },
                        {
                            fieldname: "invoice_amount",
                            fieldtype: "Currency",
                            label: "Invoice Amount",
                            default: pending_balance,
                            reqd: 1
                        }
                    ],

                    primary_action_label: "Create Invoice",

                    primary_action: async (values) => {
                        if(values.invoice_amount > (frm.doc.pending_balance || 0)){
                            frappe.throw("Invoice Amount cannot exceed Pending Balance.");
                        }
                        let today = frappe.datetime.get_today();

                        let status = "Paid";

                        if (values.invoice_date < today) {
                            status = "Overdue";
                        } else {
                            status = "Paid";
                        }

                        let row = frm.add_child("billing_schedule");

                        row.invoice_date = values.invoice_date;
                        row.invoice_amount = values.invoice_amount;
                        row.invoice_status = status;

                        frm.refresh_field("billing_schedule");
                        update_summary(frm);

                        dialog.hide();
                        await frm.save("Update");
                        await frm.reload_doc();
                    }
                });

                dialog.show();
            });
        }
    }
});
frappe.ui.form.on("Maintenance Task", {

    estimated_hours(frm, cdt, cdn) {
        calculate_service_totals(frm, cdt, cdn);
    },

    rate_per_hour(frm, cdt, cdn) {
        calculate_service_totals(frm, cdt, cdn);
    },

    service_items_remove(frm) {
        update_summary(frm);
    }

});

frappe.ui.form.on("Billing Schedule", {

    invoice_amount(frm, cdt, cdn) {
        let row = locals[cdt][cdn];
        if((row.invoice_amount || 0)> (frm.doc.pending_balance || 0)){
            frappe.msgprint("Invoice Amount Cannot Exceed Pending");
            frappe.model.set_value(cdt, cdn, "invoice_amount", 0);
            return;
        }
        update_invoice_status(frm, cdt, cdn);
        update_summary(frm);
    },

    invoice_date(frm, cdt, cdn) {
        update_invoice_status(frm, cdt, cdn);
        update_summary(frm);
    },

    invoice_status(frm) {
        update_summary(frm);
    },

    billing_schedule_remove(frm) {
        update_summary(frm);
    }

});
function show_submit_confirmation(frm) {

    return new Promise((resolve) => {

        let dialog = new frappe.ui.Dialog({
            title: "Confirm Approval",
            fields: [
                {
                    fieldtype: "HTML",
                    fieldname: "contract_details",
                    options: `
                        <b>Contract Title:</b> ${frm.doc.contract_title || ""}<br><br>
                        <b>Contract Type:</b> ${frm.doc.contract_type || ""}<br><br>
                        <b>Total Estimated Hours:</b> ${frm.doc.total_estimated_hours || 0}<br><br>
                        <b>Total Contract Value:</b> ${format_currency(frm.doc.total_contract_value || 0)}
                    `
                }
            ],
            primary_action_label: "Confirm",
            primary_action() {
                dialog.hide();
                resolve("Confirm");
            }
        });

        dialog.set_secondary_action_label("Back");
        dialog.set_secondary_action(() => {
            dialog.hide();
            resolve("Back");
        });

        dialog.show();
        frappe.dom.unfreeze();
    });
}

function calculate_service_totals(frm, cdt, cdn) {

    let row = locals[cdt][cdn];

    let total = (row.estimated_hours || 0) * (row.rate_per_hour || 0);

    frappe.model.set_value( cdt,cdn,"total_cost", total);
    update_summary(frm);
}

function update_invoice_status(frm, cdt, cdn) {

    let row = locals[cdt][cdn];

    if (!row.invoice_date) {
        return;
    }

    if (row.invoice_status === "Paid") {
        return;
    }

    let today = frappe.datetime.get_today();

    if (row.invoice_date < today) {

        frappe.model.set_value( cdt,cdn, "invoice_status", "Overdue");

    } else {

        frappe.model.set_value( cdt, cdn, "invoice_status", "Pending" );
    }
}

function update_summary(frm) {

    let total_hours = 0;
    let contract_value = 0;
    let invoiced = 0;

    (frm.doc.service_items|| []).forEach(row => {

        total_hours += row.estimated_hours || 0;

        contract_value += row.total_cost || 0;

    });

    (frm.doc.billing_schedule || []).forEach(row => {

        if (
            row.invoice_status === "Paid" || row.invoice_status === "Overdue"
            && row.invoice_amount
        ) {

            invoiced += row.invoice_amount;
        }

    });

    frm.set_value( "total_estimated_hours", total_hours );
    frm.set_value( "total_contract_value", contract_value );
    frm.set_value( "total_invoiced_amount", invoiced );
    frm.set_value( "pending_balance", contract_value - invoiced );

}
function validate_email(frm) {
    let email = frm.doc.customer_email;

    if (!email) return;

    if (!(email.includes("@") && email.includes("."))) {
        frappe.throw("Please enter a valid Email ID");
    }
}

function validate_contact_number(frm) {
    let contact = frm.doc.customer_contact_number;

    if (!contact) return;

    if (!/^[0-9]+$/.test(contact)) {
        frappe.throw("Enter Valid Contact Number");
    }
}

function validate_dates(frm) {
    if (
        frm.doc.contract_start_date &&
        frm.doc.contract_end_date &&
        frm.doc.contract_start_date >= frm.doc.contract_end_date
    ) {
        frappe.throw("Contract Start Date should be less than Contract End Date.");
    }
}

function calculate_duration(frm) {
    if (frm.doc.contract_start_date && frm.doc.contract_end_date) {
        let days = frappe.datetime.get_day_diff(
            frm.doc.contract_end_date,
            frm.doc.contract_start_date
        );

        frm.set_value("durationin_days", days);
    }
}
function clean_billing_address(frm) {
    if (!frm.doc.billing_address) return;

    let address = frm.doc.billing_address;
    address = address.replace(/<br\s*\/?>/gi, "\n");
    address = address.replace(/<\/?[^>]+>/g,"");
    address = address.replace(/([A-Za-z])(\d{6})/g, "$1\n$2");
    address = address.replace(/(\d{6})(India)/g, "$1\n$2");
    frm.set_value("billing_address", address);
}
function validate_before_submit(frm) {

    (frm.doc.service_items || []).forEach(row => {

        if (!row.description || !row.description.trim()) {
            frappe.throw(`Description is missing in Service Item row ${row.idx}` );
        }

    });

    if (!frm.doc.total_estimated_hours || frm.doc.total_estimated_hours <= 0) {
        frappe.throw("Total Estimated Hours cannot be zero.");
    }

    if (!frm.doc.total_contract_value || frm.doc.total_contract_value <= 0) {
        frappe.throw("Total Contract Value cannot be zero.");
    }

    if (
        (frm.doc.total_invoiced_amount || 0) >
        (frm.doc.total_contract_value || 0)
    ) {
        frappe.throw("Invoiced Amount cannot exceed Total Contract Value." );
    }
}