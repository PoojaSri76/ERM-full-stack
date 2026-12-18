
sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/base/security/URLListValidator"

], function (Controller, JSONModel, MessageBox, MessageToast, URLListValidator) {
    "use strict";

    return Controller.extend("employee.controller.CreateExpense", {

        // -----------------------------------------
        // INITIALIZATION
        // -----------------------------------------

        onInit: function () {

            URLListValidator.add("data");

            const oWizardModel = new JSONModel(
                this._getInitialWizardData()
            );

            this.getView().setModel(oWizardModel, "wizard");

            const oWizardUI = new JSONModel({
                showPrevious: false,
                showNext: true,
                showFinalActions: false
            });

            this.getView().setModel(oWizardUI, "wizardUI");

            this._pendingClaimId = null;

            this._syncWizardButtons();
        },


        // -----------------------------------------
        // INITIAL WIZARD DATA
        // -----------------------------------------

        _getInitialWizardData: function () {

            return {
                tripPurpose: "",
                travelFromDate: "",
                travelToDate: "",
                destination: "",

                // DatePicker restriction properties
                minTravelToDate: null,
                expenseMinDate: null,
                expenseMaxDate: null,

                expenseItems: [
                    this._createEmptyExpense()
                ]
            };
        },


        // -----------------------------------------
        // CREATE EMPTY EXPENSE ITEM
        // -----------------------------------------

        _createEmptyExpense: function () {

            return {
                itemNumber: 1,
                category_ID: "",
                expenseDate: "",
                amount: "",
                currency: "INR",
                receiptAttachment: "",
                receiptType: "",
                receiptFileName: "",
                description: ""
            };
        },


        // -----------------------------------------
        // DATE CONVERSION HELPERS
        // -----------------------------------------

        _toDateObject: function (sDate) {

            if (!sDate) {
                return null;
            }

            const aParts = sDate.split("-");

            if (aParts.length !== 3) {
                return null;
            }

            const iYear = Number(aParts[0]);
            const iMonth = Number(aParts[1]) - 1;
            const iDay = Number(aParts[2]);

            const oDate = new Date(iYear, iMonth, iDay);

            // Prevent invalid dates such as 2026-02-30
            if (
                oDate.getFullYear() !== iYear ||
                oDate.getMonth() !== iMonth ||
                oDate.getDate() !== iDay
            ) {
                return null;
            }

            return oDate;
        },


        _addOneDay: function (oDate) {

            if (!oDate) {
                return null;
            }

            const oNextDate = new Date(oDate);

            oNextDate.setDate(oNextDate.getDate() + 1);

            return oNextDate;
        },


        // -----------------------------------------
        // ADD ANOTHER EXPENSE ITEM
        // -----------------------------------------

        onAddExpenseItem: function () {

            const oModel = this.getView().getModel("wizard");

            const aItems = oModel.getProperty("/expenseItems");

            const oNewItem = this._createEmptyExpense();

            oNewItem.itemNumber = aItems.length + 1;

            aItems.push(oNewItem);

            oModel.setProperty("/expenseItems", aItems);
        },


        // -----------------------------------------
        // REMOVE AN EXPENSE ITEM
        // -----------------------------------------

        onRemoveExpenseItem: function (oEvent) {

            const oModel = this.getView().getModel("wizard");

            const oContext = oEvent.getSource()
                .getBindingContext("wizard");

            const iIndex = Number(
                oContext.getPath().split("/").pop()
            );

            const aItems = oModel.getProperty("/expenseItems");

            if (aItems.length === 1) {

                MessageToast.show(
                    "At least one expense item is required"
                );

                return;
            }

            aItems.splice(iIndex, 1);

            aItems.forEach(function (item, index) {
                item.itemNumber = index + 1;
            });

            oModel.setProperty("/expenseItems", aItems);
        },


        // -----------------------------------------
        // TRAVEL FROM DATE CHANGE
        // -----------------------------------------

        onTravelFromDateChange: function (oEvent) {
            const oModel = this.getView().getModel("wizard");
            const sFromDate = oEvent.getParameter("value");
            const bValid = oEvent.getParameter("valid");

            if (!bValid || !this._toDateObject(sFromDate)) {
                oModel.setProperty("/travelFromDate", "");
                oModel.setProperty("/travelToDate", "");
                oModel.setProperty("/minTravelToDate", null);
                this._updateExpenseDateLimits();
                return;
            }

            oModel.setProperty("/travelFromDate", sFromDate);

            // To Date cannot be earlier than From Date
            oModel.setProperty(
                "/minTravelToDate",
                this._toDateObject(sFromDate)
            );

            this._updateExpenseDateLimits();
        },


        // -----------------------------------------
        // TRAVEL TO DATE CHANGE
        // -----------------------------------------

        onTravelToDateChange: function (oEvent) {
            const oModel = this.getView().getModel("wizard");
            const sToDate = oEvent.getParameter("value");
            const sFromDate = oModel.getProperty("/travelFromDate");

            if (!oEvent.getParameter("valid") || !this._toDateObject(sToDate)) {
                oModel.setProperty("/travelToDate", "");
                this._updateExpenseDateLimits();
                return;
            }

            if (sFromDate && sToDate < sFromDate) {
                sap.m.MessageToast.show(
                    "Travel To Date cannot be earlier than Travel From Date"
                );
                oModel.setProperty("/travelToDate", sFromDate);
                this._updateExpenseDateLimits();
                return;
            }

            oModel.setProperty("/travelToDate", sToDate);
            this._updateExpenseDateLimits();
        },


        // -----------------------------------------
        // UPDATE EXPENSE DATE MINIMUM AND MAXIMUM
        // -----------------------------------------

        _updateExpenseDateLimits: function () {

            const oModel = this.getView().getModel("wizard");

            const sFromDate = oModel.getProperty("/travelFromDate");
            const sToDate = oModel.getProperty("/travelToDate");

            const oMinDate = this._toDateObject(sFromDate);
            const oMaxDate = this._toDateObject(sToDate);

            // Update restrictions for all Expense Date pickers
            oModel.setProperty("/expenseMinDate", oMinDate);
            oModel.setProperty("/expenseMaxDate", oMaxDate);

            const aItems = oModel.getProperty("/expenseItems");

            aItems.forEach(function (oItem, index) {

                const sExpenseDate = oItem.expenseDate;

                if (
                    sExpenseDate &&
                    (
                        (sFromDate && sExpenseDate < sFromDate) ||
                        (sToDate && sExpenseDate > sToDate)
                    )
                ) {
                    oModel.setProperty(
                        "/expenseItems/" + index + "/expenseDate",
                        ""
                    );
                }
            });
        },


        // -----------------------------------------
        // EXPENSE DATE CHANGE
        // -----------------------------------------

        onExpenseDateChange: function (oEvent) {

            const oDatePicker = oEvent.getSource();

            const sExpenseDate = oEvent.getParameter("value");

            const oContext = oDatePicker.getBindingContext("wizard");

            const oModel = this.getView().getModel("wizard");

            const sPath = oContext.getPath() + "/expenseDate";

            const sFromDate = oModel.getProperty("/travelFromDate");
            const sToDate = oModel.getProperty("/travelToDate");

            if (
                !oEvent.getParameter("valid") ||
                (sExpenseDate && !this._toDateObject(sExpenseDate))
            ) {
                oModel.setProperty(sPath, "");

                MessageToast.show(
                    "Please select a valid Expense Date"
                );

                return;
            }

            if (
                sExpenseDate &&
                (
                    (sFromDate && sExpenseDate < sFromDate) ||
                    (sToDate && sExpenseDate > sToDate)
                )
            ) {
                oModel.setProperty(sPath, "");

                MessageToast.show(
                    "Expense Date must be within the selected travel dates"
                );
            }
        },


        // -----------------------------------------
        // WIZARD FOOTER BUTTON VISIBILITY
        // -----------------------------------------

        _syncWizardButtons: function () {

            const oWizard = this.byId("expenseWizard");

            const aSteps = oWizard.getSteps();

            const oCurrentStep = oWizard.getProgressStep();

            let iCurrentIndex = aSteps.indexOf(oCurrentStep);

            if (iCurrentIndex < 0) {
                iCurrentIndex = 0;
            }

            const oUIModel = this.getView().getModel("wizardUI");

            oUIModel.setProperty(
                "/showPrevious",
                iCurrentIndex > 0
            );

            oUIModel.setProperty(
                "/showNext",
                iCurrentIndex < aSteps.length - 1
            );

            oUIModel.setProperty(
                "/showFinalActions",
                iCurrentIndex === aSteps.length - 1
            );
        },


        // -----------------------------------------
        // NEXT STEP
        // -----------------------------------------

        onNextStep: function () {

            const oWizard = this.byId("expenseWizard");

            const aSteps = oWizard.getSteps();

            const oCurrentStep = oWizard.getProgressStep();

            const iCurrentIndex = aSteps.indexOf(oCurrentStep);

            // STEP 1: Validate Trip Details
            if (iCurrentIndex === 0) {

                if (!this._validateTripDetails()) {
                    return;
                }
            }

            // STEP 2: Validate Expense Items
            if (iCurrentIndex === 1) {

                if (!this._validateExpenseItems()) {
                    return;
                }
            }

            oWizard.validateStep(oCurrentStep);

            oWizard.nextStep();

            this._syncWizardButtons();
        },


        // -----------------------------------------
        // PREVIOUS STEP
        // -----------------------------------------

        onPreviousStep: function () {

            const oWizard = this.byId("expenseWizard");

            oWizard.previousStep();

            this._syncWizardButtons();
        },


        // -----------------------------------------
        // VALIDATE TRIP DETAILS
        // -----------------------------------------

        _validateTripDetails: function () {

            const oData = this.getView()
                .getModel("wizard")
                .getData();

            if (!oData.tripPurpose || !oData.tripPurpose.trim()) {

                MessageToast.show(
                    "Please enter the trip purpose"
                );

                return false;
            }

            if (!oData.destination || !oData.destination.trim()) {

                MessageToast.show(
                    "Please enter the destination"
                );

                return false;
            }

            if (!oData.travelFromDate || !oData.travelToDate) {

                MessageToast.show(
                    "Please select both travel dates"
                );

                return false;
            }

            if (
                !this._toDateObject(oData.travelFromDate) ||
                !this._toDateObject(oData.travelToDate)
            ) {
                MessageToast.show(
                    "Please select valid travel dates"
                );

                return false;
            }

            if (oData.travelToDate < oData.travelFromDate) {

                MessageToast.show(
                    "Travel To Date cannot be earlier than Travel From Date"
                );

                return false;
            }

            return true;
        },


        // -----------------------------------------
        // VALIDATE EXPENSE ITEMS
        // -----------------------------------------

        _validateExpenseItems: function () {

            const oModel = this.getView().getModel("wizard");

            const oData = oModel.getData();

            const aItems = oData.expenseItems;

            if (!aItems || aItems.length === 0) {

                MessageToast.show(
                    "Please add at least one expense item"
                );

                return false;
            }

            for (let i = 0; i < aItems.length; i++) {

                const item = aItems[i];

                if (!item.category_ID) {

                    MessageToast.show(
                        "Please select a category for Item " + (i + 1)
                    );

                    return false;
                }

                if (!item.expenseDate) {

                    MessageToast.show(
                        "Please select an expense date for Item " + (i + 1)
                    );

                    return false;
                }

                if (!this._toDateObject(item.expenseDate)) {

                    MessageToast.show(
                        "Please select a valid expense date for Item " + (i + 1)
                    );

                    return false;
                }

                if (
                    item.expenseDate < oData.travelFromDate ||
                    item.expenseDate > oData.travelToDate
                ) {

                    MessageToast.show(
                        "Expense Date for Item " + (i + 1) +
                        " must be within the travel dates"
                    );

                    return false;
                }

                if (!item.description || !item.description.trim()) {

                    MessageToast.show(
                        "Please enter a description for Item " + (i + 1)
                    );

                    return false;
                }

                if (
                    !Number.isFinite(Number(item.amount)) ||
                    Number(item.amount) <= 0
                ) {

                    MessageToast.show(
                        "Please enter a valid amount for Item " + (i + 1)
                    );

                    return false;
                }

                if (!item.currency) {

                    MessageToast.show(
                        "Please select a currency for Item " + (i + 1)
                    );

                    return false;
                }

                if (!item.receiptAttachment) {

                    MessageToast.show(
                        "Please upload a receipt for Item " + (i + 1)
                    );

                    return false;
                }
            }

            return true;
        },


        // -----------------------------------------
        // RECEIPT UPLOAD
        // -----------------------------------------

        onReceiptChange: function (oEvent) {

            const oFile = oEvent.getParameter("files")[0];

            if (!oFile) {
                return;
            }

            const oUploader = oEvent.getSource();

            const oContext = oUploader.getBindingContext("wizard");

            const sPath = oContext.getPath();

            const oModel = this.getView().getModel("wizard");

            const oReader = new FileReader();

            oReader.onload = function (oLoadEvent) {

                const sBase64 = oLoadEvent.target.result.split(",")[1];

                oModel.setProperty(
                    sPath + "/receiptAttachment",
                    sBase64
                );

                oModel.setProperty(
                    sPath + "/receiptType",
                    oFile.type
                );

                oModel.setProperty(
                    sPath + "/receiptFileName",
                    oFile.name
                );
            };

            oReader.onerror = function () {

                MessageBox.error(
                    "Unable to read the selected receipt file."
                );
            };

            oReader.readAsDataURL(oFile);
        },


        // -----------------------------------------
        // CREATE EXPENSE CLAIM USING CAP ACTION
        // -----------------------------------------

        _createExpenseClaim: async function () {

            const oModel = this.getOwnerComponent().getModel();

            const oData = this.getView()
                .getModel("wizard")
                .getData();

            const oAction = oModel.bindContext(
                "/createExpense(...)"
            );

            oAction.setParameter(
                "tripPurpose",
                oData.tripPurpose
            );

            oAction.setParameter(
                "travelFromDate",
                oData.travelFromDate
            );

            oAction.setParameter(
                "travelToDate",
                oData.travelToDate
            );

            oAction.setParameter(
                "destination",
                oData.destination
            );

            const aExpenseItems = oData.expenseItems.map(
                function (item) {

                    return {
                        category_ID: item.category_ID,
                        expenseDate: item.expenseDate,
                        amount: Number(item.amount),
                        currency: item.currency,
                        receiptAttachment: item.receiptAttachment,
                        receiptType: item.receiptType,
                        receiptFileName: item.receiptFileName,
                        description: item.description
                    };
                }
            );

            oAction.setParameter(
                "expenseItems",
                aExpenseItems
            );

            await oAction.execute();

            const oResultContext = oAction.getBoundContext();

            if (!oResultContext) {
                throw new Error(
                    "The server did not return the created expense claim."
                );
            }

            const oClaim = await oResultContext.requestObject();

            this._pendingClaimId = oClaim.ID;

            return oClaim;
        },


        // -----------------------------------------
        // SAVE FOR LATER
        // -----------------------------------------

        onSaveForLater: async function () {

            if (!this._validateTripDetails()) {
                return;
            }

            if (!this._validateExpenseItems()) {
                return;
            }

            try {

                await this._createExpenseClaim();

                MessageBox.success(
                    "Your expense claim has been saved as a draft. It cannot be modified after saving.",
                    {
                        title: "Draft Saved",
                        onClose: function () {
                            this.clearExpenseModel();

                            const oRouter = sap.ui.core.UIComponent.getRouterFor(this);
                            oRouter.navTo("RouteExpenseDashboard");
                        }.bind(this)
                    }
                );

            } catch (error) {

                MessageBox.error(
                    error.message ||
                    "Unable to save the expense claim."
                );
            }
        },


        // -----------------------------------------
        // SUBMIT EXPENSE CLAIM
        // -----------------------------------------

        onSubmitClaim: async function () {

            if (!this._validateTripDetails()) {
                return;
            }

            if (!this._validateExpenseItems()) {
                return;
            }

            try {

                const oModel = this.getOwnerComponent().getModel();

                let sClaimId = this._pendingClaimId;

                // Create the claim if it does not exist yet
                if (!sClaimId) {

                    const oClaim = await this._createExpenseClaim();

                    sClaimId = oClaim.ID;
                }

                // Get the created ExpenseClaim context
                const oClaimContext = oModel.bindContext(
                    "/ExpenseClaim(" + sClaimId + ")"
                );

                // Invoke the bound submitClaim action
                const oSubmitAction = oModel.bindContext(
                    "ExpenseService.submitClaim(...)",
                    oClaimContext
                );

                oSubmitAction.setParameter("overrideReason", "");

                await oSubmitAction.execute();

                MessageBox.success(
                    "Your expense claim has been submitted successfully.",
                    {
                        title: "Submission Successful",
                        onClose: function () {
                            this.clearExpenseModel();

                            const oRouter = sap.ui.core.UIComponent.getRouterFor(this);
                            oRouter.navTo("RouteExpenseDashboard");
                        }.bind(this)
                    }
                );

            } catch (error) {

                MessageBox.error(
                    error.message ||
                    "Unable to submit the expense claim."
                );
            }
        },


        // -----------------------------------------
        // CLEAR THE FORM
        // -----------------------------------------

        clearExpenseModel: function () {

            const oModel = this.getView().getModel("wizard");

            // Clear FileUploader controls
            const oList = this.byId("expenseItemsList");

            if (oList) {

                const aUploaders = oList.findAggregatedObjects(
                    true,
                    function (oControl) {

                        return oControl.isA(
                            "sap.ui.unified.FileUploader"
                        );
                    }
                );

                aUploaders.forEach(function (oUploader) {
                    oUploader.clear();
                });
            }

            // Reset form data and date restrictions
            oModel.setData(
                this._getInitialWizardData()
            );

            this._pendingClaimId = null;

            // Reset Wizard progress
            const oWizard = this.byId("expenseWizard");

            const oFirstStep = this.byId("tripStep");

            oWizard.discardProgress(oFirstStep);

            oWizard.goToStep(oFirstStep);

            this._syncWizardButtons();
        },


        // -----------------------------------------
        // DISCARD EXPENSE CLAIM
        // -----------------------------------------

        onDiscard: function () {

            MessageBox.confirm(
                "Are you sure you want to discard this expense claim? All entered information will be permanently cleared.",
                {
                    title: "Discard Expense Claim",

                    actions: [
                        MessageBox.Action.YES,
                        MessageBox.Action.NO
                    ],

                    emphasizedAction: MessageBox.Action.YES,

                    onClose: function (sAction) {

                        if (sAction === MessageBox.Action.YES) {

                            this.clearExpenseModel();

                            const oRouter = sap.ui.core.UIComponent.getRouterFor(this);
                            oRouter.navTo("RouteExpenseDashboard");

                            MessageToast.show(
                                "Expense claim discarded"
                            );
                        }

                    }.bind(this)
                }
            );
        },


        // -----------------------------------------
        // NAVIGATE BACK TO DASHBOARD
        // -----------------------------------------

        onNavBack: function () {

            const oRouter = sap.ui.core.UIComponent.getRouterFor(this);

            oRouter.navTo("RouteExpenseDashboard");
        },


        // -----------------------------------------
        // VIEW RECEIPT
        // -----------------------------------------

        onViewReceipt: async function (oEvent) {

            const oContext = oEvent.getSource().getBindingContext("wizard");
            const oItem = oContext.getObject();

            if (!oItem.receiptAttachment) {
                MessageToast.show("No receipt available");
                return;
            }

            try {

                this._oReceiptDialog ??= await this.loadFragment({
                    name: "employee.view.ReceiptViewer"
                });

                console.log("Receipt Type:", oItem.receiptType);
                console.log("Base64 Length:", oItem.receiptAttachment.length);

                const sDecoded = atob(oItem.receiptAttachment);

                console.log("PDF Header:", sDecoded.substring(0, 5));


                const sDataUrl =
                    "data:" + oItem.receiptType +
                    ";base64," + oItem.receiptAttachment;

                const oImage = this.byId("receiptImage");
                const oPdfViewer = this.byId("receiptPdfViewer");

                if (oItem.receiptType.startsWith("image/")) {

                    oImage.setSrc(sDataUrl);
                    oImage.setVisible(true);
                    oPdfViewer.setVisible(false);

                } else if (oItem.receiptType === "application/pdf") {

                    const oPreviewModel = new JSONModel({
                        Source: sDataUrl,
                        Title: oItem.receiptFileName || "Expense Receipt"
                    });

                    this.getView().setModel(oPreviewModel, "receiptPreview");

                    oPdfViewer.setVisible(true);
                    oImage.setVisible(false);

                } else {

                    MessageToast.show("Unsupported receipt format");
                    return;
                }

                this._oReceiptDialog.open();

            } catch (error) {

                console.error("Receipt preview error:", error);
                MessageBox.error("Unable to display the receipt.");

            }
        },

        onPDFViewerLoaded: function (oEvent) {
            console.log("PDF successfully loaded");
        },

        // onPDFViewerError: function (oEvent) {
        //     console.error(
        //         "PDF loading error:",
        //         oEvent.getParameters()
        //     );
        // },
        onPDFViewerError: function (oEvent) {

            const sErrorType = oEvent.getParameter("errorType");

            if (sErrorType === "PLUGIN_NOT_ENABLED") {

                MessageToast.show(
                    "Your browser does not support PDF preview. Please use Download."
                );

            } else {

                console.error("PDF Viewer error:", sErrorType);

            }
        },


        // -----------------------------------------
        // CLOSE RECEIPT
        // -----------------------------------------

        onCloseReceipt: function () {

            this._oReceiptDialog.close();
        }


    });
});
