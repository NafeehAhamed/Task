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
        update_contract_status(frm);
    },
    before_workflow_action: async function(frm){
        if(frm.doc.contract_start_date && frm.doc.contract_end_date && frm.doc.contract_start_date >= frm.doc.contract_end_date){
            frappe.validated = false;
            frappe.msgprint("Enter Valid Start and End date");
            frappe.validated = false;
            return false;
        }
        let current_action = frm.selected_workflow_action;
        if (current_action === "submit") {
           
            frappe.dom.unfreeze();
            await new Promise((resolve, reject) => {
                let dialog = new frappe.ui.Dialog({
                    title: 'Confirm Submission',
                    fields: [
                        {
                            fieldtype: 'Data',
                            label:'Contract Title',
                            fieldname: 'contract_title',
                            default: frm.doc.contract_title,
                            read_only: 1
                        },
                        {
                            fieldtype: 'Data',
                            label: 'Contract Type',
                            fieldname: 'contract_type',
                            default: frm.doc.contract_type,
                            read_only: 1
                        },
                        {
                            fieldtype: 'Float',
                            label: 'Total Estimated Hours',
                            fieldname: 'total_estimated_hours',
                            default: frm.doc.total_estimated_hours || 0,
                            read_only: 1
                        },
                        {
                            fieldtype: 'Currency',
                            label: 'Total Contract Value',
                            fieldname: 'total_contract_value',
                            default: frm.doc.total_contract_value || 0,
                            read_only: 1
                        }
                    ],
                    primary_action_label: 'Confirm',
                    primary_action: function() {
                        dialog.hide();
                        resolve();
                    },
                    secondary_action_label: 'Back',
                    secondary_action: function() {
                        dialog.hide();
                        frappe.call({
                            method: "frappe.client.set_value",
                            args: {
                                doctype: frm.doc.doctype,
                                name: frm.doc.name,
                                fieldname: "workflow_state",
                                value: "Draft"
                            },
                            callback: function() {
                                frm.reload_doc();
                                frappe.show_alert({
                                    message: __('Returned to Draft'),
                                    indicator: 'orange'
                                });
                            }
                        });
                        reject();
                    }
                });
                dialog.show();
            }).catch((e) => {
                throw e;
            });

            frappe.validated = false;
        }
    },
    refresh(frm) {
        update_contract_status(frm);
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
        if(!frm.is_new() && frm.doc.name && !frm.doc.contract_id){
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
    if(!contact){
            frappe.throw("Enter Customer Number");
        }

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
function update_contract_status(frm){
    if(frm.doc.status === "Completed" || frm.doc.status ==="Terminated"){
        return;
    }
    if(frm.doc.workflow_state === "Draft"){
        frm.set_value("status", "Draft");
    }
    if(
        frm.doc.workflow_state ==="submitted" || frm.doc.workflow_state ==="Under Review" || frm.doc.workflow_state === "Approved" || frm.doc.workflow_state ==="Rejected"
    ){
        frm.set_value("status", "Active");
        frm.save();
    }
}