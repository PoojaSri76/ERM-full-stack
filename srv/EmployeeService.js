const cds = require('@sap/cds');
const axios = require('axios')
module.exports = async (srv) => {
    srv.before('*', req => {
        console.log(req.user)
    })

    const { Employee, ExpensePolicies, ExpenseClaim, ExpenseItem } = srv.entities;
    // const currencyConverter = await cds.connect.to('currencyAPI');
    const BASE_CURRENCY = 'INR';

    srv.before("createExpense", async (req) => {

        const {
            tripPurpose,
            travelFromDate,
            travelToDate,
            destination,
            expenseItems
        } = req.data;

        // 1. Trip purpose
        if (!tripPurpose || !tripPurpose.trim()) {
            return req.reject(400, "Trip purpose is required");
        }

        // 2. Travel dates
        if (!travelFromDate || !travelToDate) {
            return req.reject(400, "Travel dates are required");
        }

        // 3. Date validation
        const isValidDate = (value) => {
            if (typeof value !== "string" ||
                !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
                return false;
            }

            const date = new Date(value + "T00:00:00.000Z");

            return !Number.isNaN(date.getTime()) &&
                date.toISOString().slice(0, 10) === value;
        };

        if (!isValidDate(travelFromDate) || !isValidDate(travelToDate)) {
            return req.reject(400, "Invalid travel date");
        }

        if (travelToDate < travelFromDate) {
            return req.reject(400, "Travel to date cannot be earlier than travel from date");
        }

        // 4. Destination
        if (!destination || !destination.trim()) {
            return req.reject(400, "Destination is required");
        }

        // 5. Expense items
        if (!Array.isArray(expenseItems) || expenseItems.length === 0) {
            return req.reject(400, "At least one expense item is required");
        }

        // 6. Validate each expense item
        for (const item of expenseItems) {

            if (!item.category_ID) {
                return req.reject(400, "Expense category is required");
            }

            if (!item.expenseDate || !isValidDate(item.expenseDate)) {
                return req.reject(400, "Valid expense date is required");
            }

            if (
                item.expenseDate < travelFromDate ||
                item.expenseDate > travelToDate
            ) {
                return req.reject(400, "Expense date must be within travel dates");
            }

            if (!item.description || !item.description.trim()) {
                return req.reject(400, "Expense description is required");
            }

            if (!item.amount || !Number.isFinite(Number(item.amount)) ||
                Number(item.amount) <= 0) {
                return req.reject(400, "Expense amount must be greater than zero");
            }

            if (!item.currency || item.currency.length !== 3) {
                return req.reject(400, "Valid currency is required");
            }

            if (
                !item.receiptAttachment ||
                !item.receiptType ||
                !item.receiptFileName
            ) {
                return req.reject(400, "Receipt is mandatory for every expense item");
            }
        }
    });

    srv.on('createExpense', async (req) => {

        const employee = await SELECT.one.from(Employee)
            .where({ email: req.user.id });

        if (!employee) {
            return req.reject(404, "Employee not found");
        }

        const expenseItems = req.data.expenseItems || [];

        if (!Array.isArray(expenseItems) || expenseItems.length === 0) {
            return req.reject(400, "At least one expense item is required");
        }

        const createdItems = [];
        let totalAmount = 0;

        for (const item of expenseItems) {

            if (!item.category_ID) {
                return req.reject(400, "Expense category is required");
            }

            // Correct policy lookup
            const policy = await SELECT.one.from(ExpensePolicies)
                .where({ category_ID: item.category_ID });

            if (!policy) {
                return req.reject(400, "Expense category not found");
            }

            if (!item.currency || item.currency.length !== 3) {
                return req.reject(400, "A three-letter currency code is required");
            }

            const amount = Number(item.amount);

            if (!Number.isFinite(amount) || amount <= 0) {
                return req.reject(400, "Expense amount must be greater than zero");
            }

            let convertedAmount = amount;

            if (item.currency !== BASE_CURRENCY) {
                try {
                    const response = await axios.get(
                        `https://api.frankfurter.dev/v1/${item.expenseDate}`,
                        {
                            params: {
                                base: item.currency,
                                symbols: BASE_CURRENCY
                            }
                        }
                    );

                    const rate = Number(response.data.rates?.[BASE_CURRENCY]);

                    if (!Number.isFinite(rate)) {
                        return req.reject(502, "Unable to convert currency");
                    }

                    convertedAmount = rate * amount;

                } catch (error) {
                    return req.reject(
                        error.response?.status || 502,
                        error.response?.data?.message || error.message
                    );
                }
            }

            totalAmount += convertedAmount;

            createdItems.push({
                ID: cds.utils.uuid(),
                category_ID: item.category_ID,
                expenseDate: item.expenseDate,
                amount,
                currency: item.currency,
                convertedAmount,
                receiptAttachment: item.receiptAttachment,
                receiptType: item.receiptType,
                receiptFileName: item.receiptFileName,
                description: item.description,
                status: "Draft"
            });
        }

        const claim = {
            ID: cds.utils.uuid(),
            employee_email: employee.email,
            tripPurpose: req.data.tripPurpose,
            travelFromDate: req.data.travelFromDate,
            travelToDate: req.data.travelToDate,
            destination: req.data.destination,
            currency: BASE_CURRENCY,
            totalAmount,
            status: "Draft",

            // Deep insert: child records
            expenseItems: createdItems
        };

        // Single INSERT for parent and child records
        await INSERT.into(ExpenseClaim).entries(claim);

        return claim;
    });

    srv.after('READ', ExpenseClaim, async (data) => {
        console.log("After read expense claim data:", data);
    });

    srv.before('READ', ExpenseClaim, async (req) => {
        const employee = await SELECT.one.from(Employee).where({ email: req.user.id });
        if (!employee) {
            return req.reject(404, "Employee not found");
        }
        console.log("employee:", employee);

    });

    // srv.before('UPDATE', ExpenseClaim, async (req) => {
    //     const claim = await SELECT.one
    //         .from(ExpenseClaim)
    //         .where({ ID: req.data.ID });
    //     if (!claim) {
    //         return req.reject(404, 'Expense claim not found');
    //     }
    //     if (claim.status !== 'Draft') {
    //         return req.reject(
    //             400,
    //             'Only Draft claims can be updated'
    //         );
    //     }
    //     if (req.data.expenseItems) {
    //         console.log(req.data.expenseItems);

    //         for (const item of req.data.expenseItems) {
    //             if (item.currency !== 'INR') {
    //                 try {
    //                     const res = await currencyConverter.send({
    //                         method: 'GET',
    //                         path: `/latest?base=${item.currency}&symbols=INR`
    //                     });
    //                     console.log(res);

    //                     const rate = Number(res.rates.INR);
    //                     item.convertedAmount = rate * Number(item.amount);
    //                 } catch (error) {
    //                     req.reject(
    //                         error.response?.status || 500,
    //                         error.response?.message || error.message
    //                     );
    //                 }
    //             } else {
    //                 item.convertedAmount = Number(item.amount);
    //             }
    //         }
    //         req.data.totalAmount = req.data.expenseItems.reduce(
    //             (acc, e) => acc + Number(e.convertedAmount || 0),
    //             0
    //         );
    //     }
    // });

    srv.on("submitClaim", "ExpenseClaim", async (req) => {

        const claimID = req.params[0].ID;
        const overrideReason = req.data.overrideReason?.trim();

        // 1. Fetch the expense claim
        const claim = await SELECT.one
            .from(ExpenseClaim)
            .where({ ID: claimID });

        if (!claim) {
            return req.reject(404, "Expense claim not found");
        }

        if (claim.status !== "Draft") {
            return req.reject(400, "Only draft claims can be submitted");
        }

        // 2. Fetch expense items
        const items = await SELECT.from(ExpenseItem)
            .where({ expenseClaim_ID: claimID });

        if (!items.length) {
            return req.reject(400, "Add at least one expense item");
        }

        // 3. Fetch expense policies
        const policies = await SELECT.from(ExpensePolicies);

        const policyMap = new Map(
            policies.map(policy => [policy.category_ID, policy])
        );

        // 4. Calculate category-wise daily and claim totals
        const dailyTotals = new Map();
        const claimTotals = new Map();

        for (const item of items) {

            const categoryID = item.category_ID;
            const amount = Number(item.convertedAmount);

            if (!Number.isFinite(amount)) {
                return req.reject(
                    400,
                    `Converted amount is missing for category ${categoryID}`
                );
            }

            const dailyKey = `${categoryID}_${item.expenseDate}`;

            dailyTotals.set(
                dailyKey,
                (dailyTotals.get(dailyKey) || 0) + amount
            );

            claimTotals.set(
                categoryID,
                (claimTotals.get(categoryID) || 0) + amount
            );
        }

        // 5. Check policy violations
        const violations = [];

        for (const [categoryID, total] of claimTotals) {

            const policy = policyMap.get(categoryID);

            if (!policy) {
                return req.reject(
                    400,
                    `Expense policy not configured for ${categoryID}`
                );
            }

            // Maximum amount per claim
            if (total > Number(policy.maxAmountPerClaim)) {
                violations.push(
                    `${categoryID}: Claim amount ${total} exceeds maximum claim limit ${policy.maxAmountPerClaim}`
                );
            }
        }

        for (const [dailyKey, total] of dailyTotals) {

            const [categoryID, expenseDate] = dailyKey.split("_");
            const policy = policyMap.get(categoryID);

            // Maximum amount per day
            if (total > Number(policy.maxAmountPerDay)) {
                violations.push(
                    `${categoryID} on ${expenseDate}: Daily amount ${total} exceeds daily limit ${policy.maxAmountPerDay}`
                );
            }
        }

        // 6. Ask for override reason if policy is violated
        if (violations.length > 0 && !overrideReason) {

            return req.reject(
                400,
                "POLICY_OVERRIDE_REQUIRED: " +
                violations.join("; ") +
                ". Please provide an override reason."
            );
        }

        // 7. Submit the claim
        await UPDATE(ExpenseClaim)
            .set({
                status: "Submitted",
                overrideReason: violations.length > 0
                    ? overrideReason
                    : null
            })
            .where({ ID: claimID });

        return {
            message: "Expense claim submitted successfully",
            policyViolations: violations
        };
    });

    srv.on('withdrawClaim', async (req) => {
        const claimID = req.params[0].ID;
        const claimdetail = await SELECT.one.from(ExpenseClaim).where({ ID: claimID });
        if (claimdetail.status !== "Submitted") return req.reject(400, "Claim cannot be withdrawn");
        const updatedClaim = await UPDATE(ExpenseClaim).set({ status: 'Withdrawn' }).where({ ID: claimID });
        const updatedItems = await UPDATE(ExpenseItem).set({ status: 'Withdrawn' }).where({ expenseClaim_ID: claimID })
    })

    srv.after('READ', ExpenseItem, async (data) => {
        data.forEach(e => {
            if (e.policyViolation == false) return e.criticality = 3;
            else if (e.policyViolation == true) return e.criticality = 1;
        })
    })

    srv.on("getCurrentUser", async (req) => {
        const employee = await SELECT.one
            .from(Employee)
            .where({ email: req.user.id });

        if (!employee) {
            return req.reject(404, "Employee not found");
        }

        return {
            userName: `${employee.firstName} ${employee.lastName}`,
            email: employee.email
        };
    });
}