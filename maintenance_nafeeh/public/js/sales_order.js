frappe.ui.form.on("Sales Order", {
    refresh(frm) {
        remove_rows(frm);

        frm.fields_dict.items.grid.on_grid_refresh = function () {
            remove_rows(frm);
        };
    },

    before_save(frm) {
        remove_rows(frm);
    },

    after_save(frm) {
        remove_rows(frm);
    },
});

frappe.ui.form.on("Sales Order Item", {
    items_add(frm) {

        if (frm.doc.items.length >= 10) {

            frm.doc.items = frm.doc.items.slice(0, 10);

            frm.refresh_field("items");

            frappe.msgprint("Cannot Allow More Than 10 Items In Sales Order");
            cur_dialog && cur_dialog.hide();
        }

        remove_rows(frm);
    },

    items_remove(frm) {
        remove_rows(frm);
    }
});

function remove_rows(frm) {

    let row_count = frm.doc.items.length;
    frm.fields_dict.items.grid.cannot_add_rows = row_count >= 10;
    if (row_count >= 10) {

        frm.fields_dict.items.grid.wrapper
            .find(".grid-add-row")
            .hide();

        frm.fields_dict.items.grid.wrapper
            .find(".grid-add-multiple-rows")
            .hide();

    } else {

        frm.fields_dict.items.grid.wrapper
            .find(".grid-add-row")
            .show();

        frm.fields_dict.items.grid.wrapper
            .find(".grid-add-multiple-rows")
            .show();
    }

    frm.refresh_field("items");
}