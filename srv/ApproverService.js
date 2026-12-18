const cds = require('@sap/cds');

module.exports = (srv) => {

    const {
        Employee,
        ExpenseClaim,
        ExpenseItem
    } = srv.entities;

    const { Reimbursement } = cds.entities('my.erm');


    // APPROVE CLAIM
    srv.on('approveClaim', ExpenseClaim, async (req) => {

        const claimID = req.params[0].ID;
        const { overrideReason } = req.data;

        // 1. Get logged-in manager
        const manager = await SELECT.one
            .from(Employee)
            .where({ email: req.user.id });

        if (!manager) {
            return req.reject(404, "Manager not found");
        }

        // 2. Get claim
        const claim = await SELECT.one
            .from(ExpenseClaim)
            .where({ ID: claimID });

        if (!claim) {
            return req.reject(404, "Expense claim not found");
        }

        // 3. Check whether this manager manages the employee
        const employee = await SELECT.one
            .from(Employee)
            .where({
                email: claim.employee_email,
                manager_email: manager.email
            });

        if (!employee) {
            return req.reject(403, "You are not authorized to review this claim");
        }

        // 4. Check claim status
        if (claim.status !== "Submitted") {
            return req.reject(400, "Only submitted claims can be approved");
        }

        // 5. Get all expense items belonging to this claim
        const items = await SELECT.from(ExpenseItem)
            .where({ expenseClaim_ID: claimID });

        if (items.length === 0) {
            return req.reject(400, "No expense items found");
        }

        // 6. Identify policy-violating items
        const violatingItems = items.filter(
            item => item.policyViolation === true
        );

        // 7. If violations exist, override reason is mandatory
        if (violatingItems.length > 0 && !overrideReason?.trim()) {

            return req.reject(
                400,
                "POLICY_OVERRIDE_REQUIRED: Policy violations found. Please provide an override reason."
            );
        }

        // 8. Approve all expense items
        await UPDATE(ExpenseItem)
            .set({
                status: "ManagerApproved",
                reviewComments: null
            })
            .where({ expenseClaim_ID: claimID });

        // 9. Save override reason only for violating items
        if (violatingItems.length > 0) {

            const violatingIDs = violatingItems.map(item => item.ID);

            await UPDATE(ExpenseItem)
                .set({
                    reviewComments: overrideReason.trim()
                })
                .where({
                    ID: { in: violatingIDs }
                });
        }

        // 10. Calculate approved amount
        const approvedAmount = items.reduce(
            (total, item) => total + Number(item.convertedAmount || 0),
            0
        );

        // 11. Update claim status
        await UPDATE(ExpenseClaim)
            .set({
                status: "ManagerReviewed",
                approvedBy_email: manager.email
            })
            .where({ ID: claimID });

        // 12. Create reimbursement record
        await INSERT.into(Reimbursement).entries({
            expenseClaim_ID: claimID,
            status: "Pending",
            amount: approvedAmount
        });

        return true;
    });


    // REJECT CLAIM
    srv.on('rejectClaim', ExpenseClaim, async (req) => {

        const claimID = req.params[0].ID;
        const { reason } = req.data;

        // 1. Validate rejection reason
        if (!reason?.trim()) {
            return req.reject(400, "Rejection reason is mandatory");
        }

        // 2. Get logged-in manager
        const manager = await SELECT.one
            .from(Employee)
            .where({ email: req.user.id });

        if (!manager) {
            return req.reject(404, "Manager not found");
        }

        // 3. Get claim
        const claim = await SELECT.one
            .from(ExpenseClaim)
            .where({ ID: claimID });

        if (!claim) {
            return req.reject(404, "Expense claim not found");
        }

        // 4. Verify manager ownership
        const employee = await SELECT.one
            .from(Employee)
            .where({
                email: claim.employee_email,
                manager_email: manager.email
            });

        if (!employee) {
            return req.reject(403, "You are not authorized to reject this claim");
        }

        // 5. Validate status
        if (claim.status !== "Submitted") {
            return req.reject(400, "Only submitted claims can be rejected");
        }

        // 6. Reject all expense items and save comments
        await UPDATE(ExpenseItem)
            .set({
                status: "Rejected",
                reviewComments: reason.trim()
            })
            .where({ expenseClaim_ID: claimID });

        // 7. Update claim status
        await UPDATE(ExpenseClaim)
            .set({
                status: "Rejected",
                approvedBy_email: manager.email
            })
            .where({ ID: claimID });

        return true;
    });

};