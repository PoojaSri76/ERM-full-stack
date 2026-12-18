sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox",
    "sap/m/MessageToast"
], (Controller, JSONModel, MessageBox, MessageToast) => {
    "use strict";

    return Controller.extend("employee.controller.ExpenseDashboard", {

        onInit: async function () {

            const oModel = this.getOwnerComponent().getModel();

            try {
                // 1. First backend call: Load expense claims
                await oModel.bindList("/ExpenseClaim").requestContexts();

                // 2. After successful response, get logged-in user
                const oFunction = oModel.bindContext("/getCurrentUser(...)");

                await oFunction.execute();

                const oUser = await oFunction.getBoundContext().requestObject();

                // 3. Set session model
                this.getView().setModel(
                    new JSONModel(oUser),
                    "session"
                );

            } catch (error) {

                console.error("Dashboard loading error:", error);

                const iStatus = error.status || error.cause?.status;

                if (iStatus === 401) {
                    MessageBox.error("Authentication failed. Please log in again.");
                } else if (iStatus === 403) {
                    MessageBox.error("You are not authorized to access these expenses.");
                } else {
                    MessageBox.error("Unable to load dashboard data.");
                }
            }

            // Attach route matched event
            const oRouter = this.getOwnerComponent().getRouter();

            oRouter.getRoute("RouteExpenseDashboard")
                .attachPatternMatched(this._onDashboardMatched, this);
        },

        // Called whenever dashboard route is matched
        _onDashboardMatched: function () {

            const oTable = this.byId("claimsTable");
            const oBinding = oTable.getBinding("items");

            if (oBinding) {
                oBinding.refresh();
            }
        },

        onCreateExpense: function () {
            this.getOwnerComponent().getRouter().navTo("CreateExpense");
        },

        onClaimPress: function (oEvent) {
            const oContext = oEvent.getSource().getBindingContext();

            const sClaimID = oContext.getProperty("ID");

            this.getOwnerComponent()
                .getRouter()
                .navTo("ExpenseClaimDetails", {
                    claimId: sClaimID
                });
        },

        // Submit Claim
        onSubmitClaim: function (oEvent) {
            const oContext = oEvent.getSource().getBindingContext();
            const oModel = this.getView().getModel();

            MessageBox.confirm(
                "Are you sure you want to submit this expense claim?",
                {
                    title: "Confirm Submission",
                    onClose: async (sAction) => {
                        if (sAction !== MessageBox.Action.OK) {
                            return;
                        }

                        const oAction = oModel.bindContext(
                            "ExpenseService.submitClaim(...)",
                            oContext
                        );

                        try {
                            oAction.setParameter("overrideReason", "");

                            await oAction.execute();

                            MessageToast.show(
                                "Expense claim submitted successfully."
                            );

                            this.byId("claimsTable")
                                .getBinding("items")
                                .refresh();

                        } catch (error) {
                            console.error(error);
                            MessageBox.error(
                                error.message || "Unable to submit the claim."
                            );
                        } finally {
                            oAction.destroy();
                        }
                    }
                }
            );
        },

        // Withdraw Claim
        onWithdrawClaim: function (oEvent) {
            const oContext = oEvent.getSource().getBindingContext();
            const oModel = this.getView().getModel();

            MessageBox.confirm(
                "Are you sure you want to withdraw this expense claim?",
                {
                    title: "Confirm Withdrawal",
                    onClose: async (sAction) => {
                        if (sAction !== MessageBox.Action.OK) {
                            return;
                        }

                        const oAction = oModel.bindContext(
                            "ExpenseService.withdrawClaim(...)",
                            oContext
                        );

                        try {
                            await oAction.execute();

                            MessageToast.show(
                                "Expense claim withdrawn successfully."
                            );

                            this.byId("claimsTable")
                                .getBinding("items")
                                .refresh();

                        } catch (error) {
                            console.error(error);
                            MessageBox.error(
                                error.message || "Unable to withdraw the claim."
                            );
                        } finally {
                            oAction.destroy();
                        }
                    }
                }
            );
        }


    });
});