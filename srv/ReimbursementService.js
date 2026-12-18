const cds = require("@sap/cds");
const { sendEmail } = require("./emailService");

module.exports = (srv) => {

    console.log("ReimbursementService");

    const { Reimbursement, ExpenseClaim: ServiceExpenseClaim, Employee } = srv.entities;

    // Database entities
    const { ExpenseClaim, ExpenseItem } = cds.entities("my.erm");


    // PROCESS REIMBURSEMENT
    srv.on("processReimbursement", ServiceExpenseClaim, async (req) => {

        const { ID: claimID } = req.params[0];

        // 1. Get logged-in Finance employee
        const employee = await SELECT.one
            .from(Employee)
            .where({ email: req.user.id });

        if (!employee) {
            return req.reject(404, "Employee not found");
        }

        // 2. Get expense claim
        const claim = await SELECT.one
            .from(ExpenseClaim)
            .columns(c => {
                c`*`;
                c.employee(e => {
                    e.email;
                    e.firstName;
                    e.lastName;
                });
            })
            .where({ ID: claimID });

        if (!claim) {
            return req.reject(404, "Expense claim not found");
        }

        // 3. Check whether manager has approved the claim
        if (claim.status !== "ManagerReviewed") {
            return req.reject(400, "Claim has not been approved by the manager");
        }

        // 4. Get the claim's reimbursement
        const reimbursement = await SELECT.one
            .from(Reimbursement)
            .where({ expenseClaim_ID: claim.ID });

        if (!reimbursement) {
            return req.reject(404, "Reimbursement not found for this expense claim");
        }

        // 5. Check reimbursement status
        if (reimbursement.status !== "Pending") {
            return req.reject(400, "Reimbursement is not in Pending status");
        }

        // 6. Check whether approved expense items exist
        const approvedItems = await SELECT.from(ExpenseItem)
            .where({
                expenseClaim_ID: claim.ID,
                status: "ManagerApproved"
            });

        if (approvedItems.length === 0) {
            return req.reject(400, "No approved expense items found");
        }

        // 7. Generate payment reference
        const paymentRef = `PAY-${Math.floor(Math.random() * 1000000)}`;

        // 8. Update reimbursement
        const updated = await UPDATE(Reimbursement)
            .set({
                processedBy_email: employee.email,
                processedDate: new Date(),
                status: "Paid",
                paymentRef
            })
            .where({
                ID: reimbursement.ID,
                status: "Pending"
            });

        if (updated !== 1) {
            return req.reject(409, "Reimbursement could not be processed");
        }

        // 9. Update expense claim status
        await UPDATE(ExpenseClaim)
            .set({
                status: "Paid"
            })
            .where({ ID: claim.ID });

        // 10. Update approved expense items
        await UPDATE(ExpenseItem)
            .set({
                status: "Paid"
            })
            .where({
                expenseClaim_ID: claim.ID,
                status: "ManagerApproved"
            });
        // 11. Send email after successful processing

        const recipient = claim.employee.email;

        const subject = "Expense Reimbursement Processed Successfully";

        const text = `
Dear ${claim.employee.firstName},

Your expense reimbursement has been processed successfully.

Reimbursement Details:

Claim ID: ${claimID}
Payment Reference: ${paymentRef}
Reimbursement Amount: ${reimbursement.amount} ${claim.currency}

Please retain the payment reference for future reference.

Thank you.

Regards,
Finance Team
Expense Management System
`;

        const html = `
<div style="font-family: Arial, sans-serif; color: #333; line-height: 1.6;">

    <h2>Reimbursement Processed Successfully</h2>

    <p>Dear ${claim.employee.firstName},</p>

    <p>
        We are pleased to inform you that your expense reimbursement
        has been successfully processed.
    </p>

    <h3>Reimbursement Details</h3>

    <table style="border-collapse: collapse; width: 100%;">

        <tr>
            <td style="padding: 10px; border: 1px solid #ddd;">
                <b>Claim ID</b>
            </td>
            <td style="padding: 10px; border: 1px solid #ddd;">
                ${claimID}
            </td>
        </tr>

        <tr>
            <td style="padding: 10px; border: 1px solid #ddd;">
                <b>Payment Reference</b>
            </td>
            <td style="padding: 10px; border: 1px solid #ddd;">
                ${paymentRef}
            </td>
        </tr>

        <tr>
            <td style="padding: 10px; border: 1px solid #ddd;">
                <b>Reimbursement Amount</b>
            </td>
            <td style="padding: 10px; border: 1px solid #ddd;">
                ${reimbursement.amount} ${claim.currency}
            </td>
        </tr>

    </table>

    <p>
        Please retain the payment reference for future communication.
    </p>

    <p>
        Regards,<br/>
        <b>Finance Team</b><br/>
        Travel and Expense Management System
    </p>

</div>
`;

        await sendEmail(recipient, subject, text, html);

        console.log("Reimbursement confirmation email sent to:", recipient);

        return;
    });


    // GET PENDING REIMBURSEMENTS
    srv.on("getPendingReimbursements", async (req) => {

        const pendingData = await SELECT.from(Reimbursement)
            .where({ status: "Pending" });

        return pendingData;
    });


    // STATUS CRITICALITY
    srv.after("READ", Reimbursement, async (data) => {

        const records = Array.isArray(data) ? data : data ? [data] : [];

        records.forEach((item) => {

            if (item.status === "Pending") {
                item.statusCriticality = 2;
            }
            else if (item.status === "Failed") {
                item.statusCriticality = 1;
            }
            else if (item.status === "Paid") {
                item.statusCriticality = 3;
            }

        });

    });

};