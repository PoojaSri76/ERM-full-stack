using {cuid, managed} from '@sap/cds/common';

namespace my.erm;

entity Department {
    key departmentCode : String(10);
        name           : String(100)
}

entity Currency {
    key code : String(3);
        name : String(100)
}

entity Employee {
    key email       : String;
        empNo       : String(100);
        firstName   : String(100);
        lastName    : String(100);
        bankAccount : String;
        department  : Association to one Department;
        manager     : Association to one Employee;
}

entity category {
    key ID : String(100);
        description : String(100);
}

entity ExpensePolicies : cuid {
    category          : Association to one category;
    maxAmountPerDay   : Decimal(15, 2);
    maxAmountPerClaim : Decimal(15, 2);
}

entity ExpenseClaim : cuid, managed {
    employee      : Association to one Employee;
    travelFromDate : Date;
    travelToDate   : Date;
    destination    : String(100);
    tripPurpose   : String(200);
    totalAmount   : Decimal(15, 2)              @Core.Computed;
    currency      : String(3) default 'INR';

    @readonly
    status        : String enum {
        Draft;
        Submitted;
        ManagerReviewed;
        Rejected;
        Paid;
        Withdrawn;
    };
    overrideReason: String(250);
    approvedBy    : Association to one Employee @readonly;
    expenseItems  : Composition of many ExpenseItem
                        on expenseItems.expenseClaim = $self;
    reimbursement : Association to one Reimbursement on reimbursement.expenseClaim = $self;
}

entity ExpenseItem : cuid {
    expenseClaim        : Association to ExpenseClaim;
    category            : Association to one category;
    expenseDate         : Date;
    amount              : Decimal(15, 2);
    currency            : String(3);
    convertedAmount     : Decimal(15, 2) @Core.Computed;
    receiptAttachment   : LargeBinary    @Core.MediaType: receiptType  @assert.unique: true;
    receiptType         : String(100)    @Core.IsMediaType;
    receiptFileName     : String(100);
    description         : String(200);
    policyViolation     : Boolean        @Core.Computed;

    @readonly
    status              : String enum {
        Draft;
        Submitted;
        ManagerApproved;
        Rejected;
        Paid;
        Withdrawn;
    };
    reviewComments      : String(200)    @readonly;
    virtual criticality : Integer;
}

entity Reimbursement : cuid {
    expenseClaim              : Association to one ExpenseClaim;
    processedBy               : Association to one Employee;
    processedDate             : Timestamp;
    paymentRef                : String(100);
    status                    : String enum {
        Pending;
        Processing;
        Paid;
        Failed;
    };
    amount                    : Decimal(15, 2);
    virtual statusCriticality : Integer;
}
