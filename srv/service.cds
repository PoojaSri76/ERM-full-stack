using {my.erm as db} from '../db/schema';

@impl: 'srv/EmployeeService.js'
service ExpenseService {
    type ExpenseItemInput {
        category_ID       : String(100);
        expenseDate       : Date;
        amount            : Decimal(15, 2);
        currency          : String(3);
        receiptAttachment : LargeBinary;
        receiptType       : String(100);
        receiptFileName   : String(100);
        description       : String(200);
    }

    @requires: 'Employee'
    action   createExpense(tripPurpose: String(200),
                           travelFromDate: Date,
                           travelToDate: Date,
                           destination: String(100),
                           expenseItems: many ExpenseItemInput) returns ExpenseClaim;

    entity Employee        as projection on db.Employee;
    entity Department      as projection on db.Department;
    entity ExpensePolicies as projection on db.ExpensePolicies;
    entity Category        as projection on db.category;

    entity ExpenseClaim    as projection on db.ExpenseClaim
        actions {
            action submitClaim(overrideReason: String(250));
            action withdrawClaim();
        };

    entity ExpenseItem     as projection on db.ExpenseItem;
    entity Currency        as projection on db.Currency;
    entity Reimbursement as projection on db.Reimbursement;

    type CurrentUser {
        userName : String(200);
        email    : String;
    }

    function getCurrentUser()                                   returns CurrentUser;

}

@impl: 'srv/ReimbursementService.js'
service ReimbursementService {
    entity Reimbursement   as projection on db.Reimbursement;

    entity ExpensePolicies as projection on db.ExpensePolicies;

    entity ExpenseClaim    as projection on db.ExpenseClaim
        actions {
            action processReimbursement();
        };

    entity ExpenseItem     as projection on db.ExpenseItem;
    function getPendingReimbursements()                         returns array of Reimbursement;
    entity Employee        as projection on db.Employee;
}

@impl: 'srv/ApproverService.js'
service ApproverService {
    entity Employee        as projection on db.Employee;
    entity ExpensePolicies as projection on db.ExpensePolicies;

    entity ExpenseClaim    as projection on db.ExpenseClaim
        actions {
            action rejectClaim(reason: String(200));
            action approveClaim(reason: String(200));
        };

    entity ExpenseItem     as projection on db.ExpenseItem;

}

annotate ReimbursementService.Reimbursement with @restrict: [
    {
        grant: ['READ'],
        to   : 'Finance'
    },

    {
        grant: '*',
        to   : 'Administrator'
    }
];

annotate ReimbursementService.ExpenseClaim with @restrict: [
    {
        grant: [
            'READ',
            'processReimbursement'
        ],
        to   : 'Finance',
        where: (status = 'ManagerReviewed'
        or      status = 'Paid')
    },
    {
        grant: '*',
        to   : 'Administrator'
    }
];


annotate ExpenseService.ExpenseClaim with @restrict: [
    {
        grant: [
            'WRITE',
            'READ'
        ],
        to   : 'Employee',
        where: (employee.email = $user.id)
    },
    {
        grant: [
            'submitClaim',
            'withdrawClaim'
        ],
        to   : 'Employee'
    },
    {
        grant: '*',
        to   : 'Administrator'
    },

];

annotate ApproverService.ExpenseClaim with @restrict: [
    {
        grant: [
            'WRITE',
            'READ'
        ],
        to   : 'Manager',
        where: (employee.manager.email = $user.id
        and     status                 = 'Submitted')
    },
    {
        grant: [
            'approveClaim',
            'rejectClaim'
        ],
        to   : 'Manager'
    },
    {
        grant: '*',
        to   : 'Administrator'
    },
];
