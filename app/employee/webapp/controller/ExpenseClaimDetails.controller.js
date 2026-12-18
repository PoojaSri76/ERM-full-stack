
sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox",
    "sap/ui/core/format/DateFormat"
], (Controller, JSONModel, MessageBox, DateFormat) => {
    "use strict";

    return Controller.extend("employee.controller.ExpenseClaimDetails", {

        onInit: function () {
            const oRouter = this.getOwnerComponent().getRouter();

            oRouter.getRoute("ExpenseClaimDetails")
                .attachPatternMatched(this._onClaimMatched, this);
        },

        _onClaimMatched: async function (oEvent) {
            const sClaimID = oEvent.getParameter("arguments").claimId;
            const oModel = this.getView().getModel();

            const oBinding = oModel.bindContext(
                `/ExpenseClaim(${sClaimID})`,
                undefined,
                {
                    $expand: {
                        expenseItems: {
                            $expand: {
                                category: {}
                            }
                        },
                        employee: {},
                        approvedBy: {},
                        reimbursement: {
                            $expand: {
                                processedBy: {}
                            }
                        }
                    }
                }
            );

            try {
                const oClaim = await oBinding.requestObject();

                this.getView().setBindingContext(
                    oBinding.getBoundContext()
                );

                this._prepareTimeline(oClaim);

            } catch (error) {
                console.error("Error loading claim:", error);
                MessageBox.error("Unable to load expense claim details.");
            }
        },

        _prepareTimeline: function (oClaim) {
            const oReimbursement = oClaim.reimbursement || {};

            const oDateFormat = DateFormat.getDateTimeInstance({
                style: "medium"
            });

            const formatDate = (sDate) => {
                return sDate
                    ? oDateFormat.format(new Date(sDate))
                    : "Not available";
            };

            const sEmployeeName = oClaim.employee
                ? `${oClaim.employee.firstName} ${oClaim.employee.lastName}`
                : "Employee";

            const sManagerName = oClaim.approvedBy
                ? `${oClaim.approvedBy.firstName} ${oClaim.approvedBy.lastName}`
                : "Pending approval";

            const sFinanceName = oReimbursement.processedBy
                ? `${oReimbursement.processedBy.firstName} ${oReimbursement.processedBy.lastName}`
                : "Finance team";

            const bApproved = ["ManagerReviewed", "Paid"]
                .includes(oClaim.status);

            const bRejected = oClaim.status === "Rejected";
            const bPaid = oReimbursement.status === "Paid";

            const aTimeline = [
                {
                    sequence: 1,
                    title: "",
                    person: sEmployeeName,
                    date: formatDate(oClaim.createdAt),
                    description: "Expense claim created by you.",
                    icon: "sap-icon://add-document",
                    state: "Success"
                },
                {
                    sequence: 2,
                    title: bRejected ? "Manager Rejected" : "Manager Approved",
                    person: sManagerName,
                    date: bApproved ? formatDate(oClaim.modifiedAt) : "Awaiting approval",
                    description: bRejected
                        ? (oClaim.overrideReason || "Claim rejected by manager.")
                        : bApproved
                            ? "Claim approved by manager."
                            : "Waiting for manager review.",
                    icon: bRejected ? "sap-icon://decline" : "sap-icon://approvals",
                    state: bRejected ? "Error" :
                        bApproved ? "Success" : "Warning"
                },
                {
                    sequence: 3,
                    title: bPaid ? "Processed reimbursement" : "Waiting for reimbursement",
                    person: bPaid ? sFinanceName : "Finance team",
                    date: bPaid
                        ? formatDate(oReimbursement.processedDate)
                        : (oReimbursement.status || "Not initiated"),
                    description: bPaid
                        ? `Payment Reference: ${oReimbursement.paymentRef || "N/A"}`
                        : "Waiting for reimbursement processing.",
                    icon: "sap-icon://money-bills",
                    state: bPaid ? "Success" : "None"
                }
            ];
            aTimeline.sort((a, b) => a.sequence - b.sequence);
            console.log(aTimeline);


            this.getView().setModel(
                new JSONModel({ events: aTimeline }),
                "timeline"
            );
        },

        onNavBack: function () {
            this.getOwnerComponent()
                .getRouter()
                .navTo("RouteExpenseDashboard");
        },

        formatTravelPeriod: function (fromDate, toDate) {
            if (!fromDate || !toDate) {
                return "";
            }

            const oDateFormat = DateFormat.getDateInstance({
                style: "medium"
            });

            return oDateFormat.format(new Date(fromDate)) +
                " - " +
                oDateFormat.format(new Date(toDate));
        }

    });
});
