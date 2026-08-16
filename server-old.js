// ============================================================
// شركة الشهم لتجارة السيارات
// نظام الخزينة
// Node.js + Express + SQLite
// ============================================================

const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const session = require("express-session");
const path = require("path");
const crypto = require("crypto");


// ============================================================
// إعداد التطبيق
// ============================================================

const app = express();

const PORT = 3000;

const DB_FILE =
    path.join(__dirname, "database-production.sqlite");


// ============================================================
// Middleware
// ============================================================

app.use(express.json());

app.use(
    express.urlencoded({
        extended: true
    })
);


// ============================================================
// Sessions
// ============================================================

app.use(
    session({

        secret:
            "SHAHM_TREASURY_SECRET_2026_CHANGE_THIS",

        resave: false,

        saveUninitialized: false,

        cookie: {

            httpOnly: true,

            maxAge:
                24 * 60 * 60 * 1000

        }

    })
);


// ============================================================
// الملفات العامة
// ============================================================

app.use(
    express.static(
        path.join(__dirname, "public")
    )
);


// ============================================================
// SQLite
// ============================================================

const db =
    new sqlite3.Database(
        DB_FILE,
        (err) => {

            if (err) {

                console.error(
                    "SQLite Error:",
                    err
                );

            } else {

                console.log(
                    "✓ SQLite connected"
                );

            }

        }
    );


// ============================================================
// تفعيل Foreign Keys
// ============================================================

db.run(
    "PRAGMA foreign_keys = ON"
);


// ============================================================
// دوال مساعدة لـ SQLite
// ============================================================

function dbRun(
    sql,
    params = []
) {

    return new Promise(
        (resolve, reject) => {

            db.run(
                sql,
                params,
                function (err) {

                    if (err) {

                        reject(err);

                    } else {

                        resolve({
                            lastID:
                                this.lastID,

                            changes:
                                this.changes

                        });

                    }

                }
            );

        }
    );

}


function dbGet(
    sql,
    params = []
) {

    return new Promise(
        (resolve, reject) => {

            db.get(
                sql,
                params,
                (err, row) => {

                    if (err) {

                        reject(err);

                    } else {

                        resolve(row);

                    }

                }
            );

        }
    );

}


function dbAll(
    sql,
    params = []
) {

    return new Promise(
        (resolve, reject) => {

            db.all(
                sql,
                params,
                (err, rows) => {

                    if (err) {

                        reject(err);

                    } else {

                        resolve(rows);

                    }

                }
            );

        }
    );

}


// ============================================================
// تشفير كلمات المرور
// بدون bcrypt
// ============================================================

function hashPassword(password) {

    return crypto
        .createHash("sha256")
        .update(String(password))
        .digest("hex");

}


function checkPassword(
    password,
    hash
) {

    return (
        hashPassword(password) ===
        hash
    );

}


// ============================================================
// إنشاء الجداول
// ============================================================

async function createTables() {

    // --------------------------------------------------------
    // المستخدمون
    // --------------------------------------------------------

    await dbRun(`

        CREATE TABLE IF NOT EXISTS users (

            id INTEGER PRIMARY KEY AUTOINCREMENT,

            full_name TEXT NOT NULL,

            email TEXT NOT NULL UNIQUE,

            password TEXT NOT NULL,

            role TEXT NOT NULL DEFAULT 'user',

            status TEXT NOT NULL DEFAULT 'pending',

            created_at DATETIME
                DEFAULT CURRENT_TIMESTAMP

        )

    `);


    // --------------------------------------------------------
    // سندات القبض
    // --------------------------------------------------------

    await dbRun(`

        CREATE TABLE IF NOT EXISTS receipts (

            id INTEGER PRIMARY KEY AUTOINCREMENT,

            number TEXT NOT NULL UNIQUE,

            date TEXT NOT NULL,

            received_from TEXT NOT NULL,

            amount REAL NOT NULL,

            reason TEXT NOT NULL,

            notes TEXT,

            status TEXT NOT NULL DEFAULT 'pending',

            created_by INTEGER NOT NULL,

            approved_by INTEGER,

            approved_at DATETIME,

            created_at DATETIME
                DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY (
                created_by
            )
            REFERENCES users(id),

            FOREIGN KEY (
                approved_by
            )
            REFERENCES users(id)

        )

    `);


    // --------------------------------------------------------
    // سندات الصرف
    // --------------------------------------------------------

    await dbRun(`

        CREATE TABLE IF NOT EXISTS payments (

            id INTEGER PRIMARY KEY AUTOINCREMENT,

            number TEXT NOT NULL UNIQUE,

            date TEXT NOT NULL,

            paid_to TEXT NOT NULL,

            amount REAL NOT NULL,

            reason TEXT NOT NULL,

            notes TEXT,

            status TEXT NOT NULL DEFAULT 'pending',

            created_by INTEGER NOT NULL,

            approved_by INTEGER,

            approved_at DATETIME,

            created_at DATETIME
                DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY (
                created_by
            )
            REFERENCES users(id),

            FOREIGN KEY (
                approved_by
            )
            REFERENCES users(id)

        )

    `);


    // --------------------------------------------------------
    // عدادات السندات
    // --------------------------------------------------------

    await dbRun(`

        CREATE TABLE IF NOT EXISTS counters (

            name TEXT PRIMARY KEY,

            value INTEGER NOT NULL DEFAULT 0

        )

    `);


    await dbRun(`

        INSERT OR IGNORE INTO counters
        (name, value)

        VALUES
        ('receipt', 0)

    `);


    await dbRun(`

        INSERT OR IGNORE INTO counters
        (name, value)

        VALUES
        ('payment', 0)

    `);


    console.log(
        "✓ Database tables ready"
    );

}


// ============================================================
// إنشاء الأدمن الافتراضي
// ============================================================

async function createDefaultAdmin() {

    const admin =
        await dbGet(
            `
            SELECT id
            FROM users
            WHERE role = 'admin'
            LIMIT 1
            `
        );


    if (admin) {

        return;

    }


    const password =
        hashPassword("123456");


    await dbRun(
        `
        INSERT INTO users
        (
            full_name,
            email,
            password,
            role,
            status
        )

        VALUES
        (
            ?,
            ?,
            ?,
            'admin',
            'approved'
        )
        `,
        [
            "مدير النظام",

            "admin@shahm.local",

            password
        ]
    );


    console.log("");
    console.log(
        "======================================"
    );

    console.log(
        "تم إنشاء حساب الأدمن الافتراضي"
    );

    console.log(
        "Email: admin@shahm.local"
    );

    console.log(
        "Password: 123456"
    );

    console.log(
        "======================================"
    );

    console.log("");

}


// ============================================================
// توليد رقم سند
// ============================================================

async function generateDocumentNumber(
    type
) {

    const counterName =
        type === "receipt"
            ? "receipt"
            : "payment";


    const prefix =
        type === "receipt"
            ? "CB"
            : "PV";


    await dbRun(
        `
        UPDATE counters

        SET value = value + 1

        WHERE name = ?
        `,
        [
            counterName
        ]
    );


    const row =
        await dbGet(
            `
            SELECT value
            FROM counters
            WHERE name = ?
            `,
            [
                counterName
            ]
        );


    return (
        prefix +
        "-" +
        String(
            row.value
        ).padStart(
            6,
            "0"
        )
    );

}


// ============================================================
// Middleware تسجيل الدخول
// ============================================================

function requireLogin(
    req,
    res,
    next
) {

    if (
        !req.session.user
    ) {

        return res
            .status(401)
            .json({

                success: false,

                message:
                    "يجب تسجيل الدخول"

            });

    }


    next();

}


// ============================================================
// Middleware الأدمن
// ============================================================

function requireAdmin(
    req,
    res,
    next
) {

    if (
        !req.session.user
    ) {

        return res
            .status(401)
            .json({

                success: false,

                message:
                    "يجب تسجيل الدخول"

            });

    }


    if (
        req.session.user.role !==
        "admin"
    ) {

        return res
            .status(403)
            .json({

                success: false,

                message:
                    "غير مسموح لك"

            });

    }


    next();

}


// ============================================================
// الصفحة الرئيسية
// ============================================================

app.get(
    "/",
    (req, res) => {

        res.sendFile(
            path.join(
                __dirname,
                "public",
                "index.html"
            )
        );

    }
);


// ============================================================
// تسجيل المستخدم
// ============================================================

app.post(
    "/api/auth/register",
    async (req, res) => {

        try {

            const {
                fullName,
                email,
                password
            } = req.body;


            if (
                !fullName ||
                !email ||
                !password
            ) {

                return res
                    .status(400)
                    .json({

                        success: false,

                        message:
                            "يرجى ملء جميع الحقول"

                    });

            }


            if (
                password.length < 6
            ) {

                return res
                    .status(400)
                    .json({

                        success: false,

                        message:
                            "كلمة المرور يجب أن تكون 6 أحرف على الأقل"

                    });

            }


            const normalizedEmail =
                String(email)
                    .trim()
                    .toLowerCase();


            const exists =
                await dbGet(
                    `
                    SELECT id
                    FROM users
                    WHERE email = ?
                    `,
                    [
                        normalizedEmail
                    ]
                );


            if (exists) {

                return res
                    .status(400)
                    .json({

                        success: false,

                        message:
                            "البريد الإلكتروني مستخدم مسبقاً"

                    });

            }


            const passwordHash =
                hashPassword(
                    password
                );


            await dbRun(
                `
                INSERT INTO users
                (
                    full_name,
                    email,
                    password,
                    role,
                    status
                )

                VALUES
                (
                    ?,
                    ?,
                    ?,
                    'user',
                    'pending'
                )
                `,
                [
                    String(
                        fullName
                    ).trim(),

                    normalizedEmail,

                    passwordHash
                ]
            );


            res.json({

                success: true,

                message:
                    "تم إنشاء الحساب. بانتظار موافقة الأدمن."

            });

        }

        catch (error) {

            console.error(
                "Register Error:",
                error
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "حدث خطأ أثناء إنشاء الحساب"

                });

        }

    }
);


// ============================================================
// تسجيل الدخول
// ============================================================

app.post(
    "/api/auth/login",
    async (req, res) => {

        try {

            const {
                email,
                password
            } = req.body;


            if (
                !email ||
                !password
            ) {

                return res
                    .status(400)
                    .json({

                        success: false,

                        message:
                            "أدخل البريد وكلمة المرور"

                    });

            }


            const user =
                await dbGet(
                    `
                    SELECT *
                    FROM users
                    WHERE email = ?
                    `,
                    [
                        String(email)
                            .trim()
                            .toLowerCase()
                    ]
                );


            if (!user) {

                return res
                    .status(401)
                    .json({

                        success: false,

                        message:
                            "بيانات الدخول غير صحيحة"

                    });

            }


            if (
                !checkPassword(
                    password,
                    user.password
                )
            ) {

                return res
                    .status(401)
                    .json({

                        success: false,

                        message:
                            "بيانات الدخول غير صحيحة"

                    });

            }


            if (
                user.status !==
                "approved"
            ) {

                if (
                    user.status ===
                    "pending"
                ) {

                    return res
                        .status(403)
                        .json({

                            success: false,

                            message:
                                "حسابك بانتظار موافقة الأدمن"

                        });

                }


                return res
                    .status(403)
                    .json({

                        success: false,

                        message:
                            "تم رفض أو تعطيل حسابك"

                    });

            }


            req.session.user = {

                id:
                    user.id,

                fullName:
                    user.full_name,

                email:
                    user.email,

                role:
                    user.role

            };


            res.json({

                success: true,

                message:
                    "تم تسجيل الدخول",

                user:
                    req.session.user

            });

        }

        catch (error) {

            console.error(
                "Login Error:",
                error
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "حدث خطأ أثناء تسجيل الدخول"

                });

        }

    }
);


// ============================================================
// معلومات المستخدم الحالي
// ============================================================

app.get(
    "/api/auth/me",
    requireLogin,
    (req, res) => {

        res.json({

            success: true,

            user:
                req.session.user

        });

    }
);


// ============================================================
// تسجيل الخروج
// ============================================================

app.post(
    "/api/auth/logout",
    (req, res) => {

        req.session.destroy(
            () => {

                res.json({

                    success: true,

                    message:
                        "تم تسجيل الخروج"

                });

            }
        );

    }
);


// ============================================================
// ملخص الخزينة
// ============================================================

app.get(
    "/api/treasury/summary",
    requireLogin,
    async (req, res) => {

        try {

            const totals =
                await dbGet(
                    `
                    SELECT

                        COALESCE(
                            (
                                SELECT SUM(amount)
                                FROM receipts
                                WHERE status = 'approved'
                            ),
                            0
                        ) AS income,

                        COALESCE(
                            (
                                SELECT SUM(amount)
                                FROM payments
                                WHERE status = 'approved'
                            ),
                            0
                        ) AS expenses
                    `
                );


            const income =
                Number(
                    totals.income || 0
                );


            const expenses =
                Number(
                    totals.expenses || 0
                );


            const balance =
                income - expenses;


            res.json({

                success: true,

                income,

                expenses,

                balance

            });

        }

        catch (error) {

            console.error(
                "Treasury Error:",
                error
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "تعذر حساب الخزينة"

                });

        }

    }
);


// ============================================================
// إنشاء سند قبض
// ============================================================

app.post(
    "/api/receipts",
    requireLogin,
    async (req, res) => {

        try {

            const {
                date,
                receivedFrom,
                amount,
                reason,
                notes
            } = req.body;


            const numericAmount =
                Number(amount);


            if (
                !date ||
                !receivedFrom ||
                !reason ||
                !Number.isFinite(
                    numericAmount
                ) ||
                numericAmount <= 0
            ) {

                return res
                    .status(400)
                    .json({

                        success: false,

                        message:
                            "بيانات سند القبض غير صحيحة"

                    });

            }


            const number =
                await generateDocumentNumber(
                    "receipt"
                );


            const result =
                await dbRun(
                    `
                    INSERT INTO receipts
                    (
                        number,
                        date,
                        received_from,
                        amount,
                        reason,
                        notes,
                        status,
                        created_by
                    )

                    VALUES
                    (
                        ?,
                        ?,
                        ?,
                        ?,
                        ?,
                        ?,
                        'pending',
                        ?
                    )
                    `,
                    [

                        number,

                        date,

                        String(
                            receivedFrom
                        ).trim(),

                        numericAmount,

                        String(
                            reason
                        ).trim(),

                        notes || "",

                        req.session.user.id

                    ]
                );


            res.json({

                success: true,

                message:
                    `تم إنشاء سند القبض ${number} وإرساله للموافقة`,

                number,

                id:
                    result.lastID

            });

        }

        catch (error) {

            console.error(
                "Receipt Error:",
                error
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "تعذر إنشاء سند القبض"

                });

        }

    }
);


// ============================================================
// إنشاء سند صرف
// ============================================================

app.post(
    "/api/payments",
    requireLogin,
    async (req, res) => {

        try {

            const {
                date,
                paidTo,
                amount,
                reason,
                notes
            } = req.body;


            const numericAmount =
                Number(amount);


            if (
                !date ||
                !paidTo ||
                !reason ||
                !Number.isFinite(
                    numericAmount
                ) ||
                numericAmount <= 0
            ) {

                return res
                    .status(400)
                    .json({

                        success: false,

                        message:
                            "بيانات سند الصرف غير صحيحة"

                    });

            }


            // لا نخصم من الخزينة هنا.
            // الخصم يحصل فقط بعد موافقة الأدمن.


            const number =
                await generateDocumentNumber(
                    "payment"
                );


            const result =
                await dbRun(
                    `
                    INSERT INTO payments
                    (
                        number,
                        date,
                        paid_to,
                        amount,
                        reason,
                        notes,
                        status,
                        created_by
                    )

                    VALUES
                    (
                        ?,
                        ?,
                        ?,
                        ?,
                        ?,
                        ?,
                        'pending',
                        ?
                    )
                    `,
                    [

                        number,

                        date,

                        String(
                            paidTo
                        ).trim(),

                        numericAmount,

                        String(
                            reason
                        ).trim(),

                        notes || "",

                        req.session.user.id

                    ]
                );


            res.json({

                success: true,

                message:
                    `تم إنشاء سند الصرف ${number} وإرساله للموافقة`,

                number,

                id:
                    result.lastID

            });

        }

        catch (error) {

            console.error(
                "Payment Error:",
                error
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "تعذر إنشاء سند الصرف"

                });

        }

    }
);


// ============================================================
// سندات المستخدم
// ============================================================

app.get(
    "/api/my/transactions",
    requireLogin,
    async (req, res) => {

        try {

            const receipts =
                await dbAll(
                    `
                    SELECT

                        id,

                        number,

                        'receipt' AS type,

                        date,

                        received_from AS person,

                        amount,

                        reason,

                        notes,

                        status,

                        created_at

                    FROM receipts

                    WHERE created_by = ?

                    ORDER BY
                        id DESC
                    `,
                    [
                        req.session.user.id
                    ]
                );


            const payments =
                await dbAll(
                    `
                    SELECT

                        id,

                        number,

                        'payment' AS type,

                        date,

                        paid_to AS person,

                        amount,

                        reason,

                        notes,

                        status,

                        created_at

                    FROM payments

                    WHERE created_by = ?

                    ORDER BY
                        id DESC
                    `,
                    [
                        req.session.user.id
                    ]
                );


            const transactions =
                [
                    ...receipts,
                    ...payments
                ]
                .sort(
                    (
                        a,
                        b
                    ) =>
                        b.id -
                        a.id
                );


            res.json({

                success: true,

                transactions

            });

        }

        catch (error) {

            console.error(
                "My Transactions Error:",
                error
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "تعذر تحميل السندات"

                });

        }

    }
);


// ============================================================
// ADMIN
// ============================================================


// ============================================================
// جميع المستخدمين
// ============================================================

app.get(
    "/api/admin/users",
    requireAdmin,
    async (req, res) => {

        try {

            const users =
                await dbAll(
                    `
                    SELECT

                        id,

                        full_name,

                        email,

                        role,

                        status,

                        created_at

                    FROM users

                    ORDER BY
                        id DESC
                    `
                );


            res.json({

                success: true,

                users

            });

        }

        catch (error) {

            console.error(
                "Users Error:",
                error
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "تعذر تحميل المستخدمين"

                });

        }

    }
);


// ============================================================
// موافقة مستخدم
// ============================================================

app.post(
    "/api/admin/users/:id/approve",
    requireAdmin,
    async (req, res) => {

        try {

            const id =
                Number(
                    req.params.id
                );


            const result =
                await dbRun(
                    `
                    UPDATE users

                    SET status = 'approved'

                    WHERE id = ?

                    AND role != 'admin'
                    `,
                    [
                        id
                    ]
                );


            if (
                result.changes === 0
            ) {

                return res
                    .status(404)
                    .json({

                        success: false,

                        message:
                            "المستخدم غير موجود"

                    });

            }


            res.json({

                success: true,

                message:
                    "تمت الموافقة على المستخدم"

            });

        }

        catch (error) {

            console.error(
                error
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "تعذر تنفيذ العملية"

                });

        }

    }
);


// ============================================================
// رفض مستخدم
// ============================================================

app.post(
    "/api/admin/users/:id/reject",
    requireAdmin,
    async (req, res) => {

        try {

            const id =
                Number(
                    req.params.id
                );


            const result =
                await dbRun(
                    `
                    UPDATE users

                    SET status = 'rejected'

                    WHERE id = ?

                    AND role != 'admin'
                    `,
                    [
                        id
                    ]
                );


            if (
                result.changes === 0
            ) {

                return res
                    .status(404)
                    .json({

                        success: false,

                        message:
                            "المستخدم غير موجود"

                    });

            }


            res.json({

                success: true,

                message:
                    "تم رفض المستخدم"

            });

        }

        catch (error) {

            console.error(
                error
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "تعذر تنفيذ العملية"

                });

        }

    }
);


// ============================================================
// جميع السندات للأدمن
// ============================================================

app.get(
    "/api/admin/transactions",
    requireAdmin,
    async (req, res) => {

        try {

            const receipts =
                await dbAll(
                    `
                    SELECT

                        r.id,

                        r.number,

                        'receipt' AS type,

                        r.date,

                        r.received_from AS person,

                        r.amount,

                        r.reason,

                        r.notes,

                        r.status,

                        r.created_at,

                        u.full_name
                            AS created_by_name

                    FROM receipts r

                    LEFT JOIN users u
                        ON u.id =
                           r.created_by

                    ORDER BY
                        r.id DESC
                    `
                );


            const payments =
                await dbAll(
                    `
                    SELECT

                        p.id,

                        p.number,

                        'payment' AS type,

                        p.date,

                        p.paid_to AS person,

                        p.amount,

                        p.reason,

                        p.notes,

                        p.status,

                        p.created_at,

                        u.full_name
                            AS created_by_name

                    FROM payments p

                    LEFT JOIN users u
                        ON u.id =
                           p.created_by

                    ORDER BY
                        p.id DESC
                    `
                );


            const transactions =
                [
                    ...receipts,
                    ...payments
                ]
                .sort(
                    (
                        a,
                        b
                    ) =>
                        b.id -
                        a.id
                );


            res.json({

                success: true,

                transactions

            });

        }

        catch (error) {

            console.error(
                "Admin Transactions Error:",
                error
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "تعذر تحميل السندات"

                });

        }

    }
);


// ============================================================
// موافقة سند قبض
// ============================================================

app.post(
    "/api/admin/receipts/:id/approve",
    requireAdmin,
    async (req, res) => {

        try {

            const id =
                Number(
                    req.params.id
                );


            const result =
                await dbRun(
                    `
                    UPDATE receipts

                    SET

                        status = 'approved',

                        approved_by = ?,

                        approved_at =
                            CURRENT_TIMESTAMP

                    WHERE

                        id = ?

                    AND status = 'pending'
                    `,
                    [

                        req.session.user.id,

                        id

                    ]
                );


            if (
                result.changes === 0
            ) {

                return res
                    .status(400)
                    .json({

                        success: false,

                        message:
                            "السند غير موجود أو تمت معالجته مسبقاً"

                    });

            }


            res.json({

                success: true,

                message:
                    "تمت الموافقة على سند القبض"

            });

        }

        catch (error) {

            console.error(
                "Approve Receipt Error:",
                error
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "تعذر الموافقة على سند القبض"

                });

        }

    }
);


// ============================================================
// رفض سند قبض
// ============================================================

app.post(
    "/api/admin/receipts/:id/reject",
    requireAdmin,
    async (req, res) => {

        try {

            const id =
                Number(
                    req.params.id
                );


            const result =
                await dbRun(
                    `
                    UPDATE receipts

                    SET

                        status = 'rejected',

                        approved_by = ?,

                        approved_at =
                            CURRENT_TIMESTAMP

                    WHERE

                        id = ?

                    AND status = 'pending'
                    `,
                    [

                        req.session.user.id,

                        id

                    ]
                );


            if (
                result.changes === 0
            ) {

                return res
                    .status(400)
                    .json({

                        success: false,

                        message:
                            "السند غير موجود أو تمت معالجته مسبقاً"

                    });

            }


            res.json({

                success: true,

                message:
                    "تم رفض سند القبض"

            });

        }

        catch (error) {

            console.error(
                error
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "تعذر رفض السند"

                });

        }

    }
);


// ============================================================
// موافقة سند صرف
// ============================================================

app.post(
    "/api/admin/payments/:id/approve",
    requireAdmin,
    async (req, res) => {

        try {

            const id =
                Number(
                    req.params.id
                );


            // ----------------------------------------------
            // جلب السند
            // ----------------------------------------------

            const payment =
                await dbGet(
                    `
                    SELECT

                        id,

                        amount,

                        status

                    FROM payments

                    WHERE id = ?
                    `,
                    [
                        id
                    ]
                );


            if (!payment) {

                return res
                    .status(404)
                    .json({

                        success: false,

                        message:
                            "سند الصرف غير موجود"

                    });

            }


            if (
                payment.status !==
                "pending"
            ) {

                return res
                    .status(400)
                    .json({

                        success: false,

                        message:
                            "السند تمت معالجته مسبقاً"

                    });

            }


            const amount =
                Number(
                    payment.amount
                );


            // ----------------------------------------------
            // حساب الخزينة
            // ----------------------------------------------

            const totals =
                await dbGet(
                    `
                    SELECT

                        COALESCE(
                            (
                                SELECT SUM(amount)
                                FROM receipts
                                WHERE status =
                                    'approved'
                            ),
                            0
                        ) AS income,

                        COALESCE(
                            (
                                SELECT SUM(amount)
                                FROM payments
                                WHERE status =
                                    'approved'
                            ),
                            0
                        ) AS expenses
                    `
                );


            const income =
                Number(
                    totals.income || 0
                );


            const expenses =
                Number(
                    totals.expenses || 0
                );


            const balance =
                income -
                expenses;


            // ----------------------------------------------
            // منع الرصيد السالب
            // ----------------------------------------------

            if (
                amount >
                balance
            ) {

                return res
                    .status(400)
                    .json({

                        success: false,

                        message:
                            `لا يمكن الموافقة. رصيد الخزينة الحالي ${balance.toLocaleString("ar-IQ")} د.ع فقط`

                    });

            }


            // ----------------------------------------------
            // الموافقة
            // ----------------------------------------------

            const result =
                await dbRun(
                    `
                    UPDATE payments

                    SET

                        status = 'approved',

                        approved_by = ?,

                        approved_at =
                            CURRENT_TIMESTAMP

                    WHERE

                        id = ?

                    AND status = 'pending'
                    `,
                    [

                        req.session.user.id,

                        id

                    ]
                );


            if (
                result.changes === 0
            ) {

                return res
                    .status(400)
                    .json({

                        success: false,

                        message:
                            "السند تمت معالجته مسبقاً"

                    });

            }


            const newBalance =
                balance -
                amount;


            res.json({

                success: true,

                message:
                    "تمت الموافقة على سند الصرف",

                oldBalance:
                    balance,

                amount,

                newBalance

            });

        }

        catch (error) {

            console.error(
                "Approve Payment Error:",
                error
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "تعذر الموافقة على سند الصرف"

                });

        }

    }
);


// ============================================================
// رفض سند صرف
// ============================================================
app.get(
    "/api/admin/transactions",
    requireAdmin,
    async (req, res) => {

        try {

            console.log("ADMIN: بدأ تحميل السندات");

            // فحص جدول receipts
            const receiptsTable = await dbGet(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'table'
                AND name = 'receipts'
            `);

            console.log(
                "receipts table:",
                receiptsTable
            );


            // فحص جدول payments
            const paymentsTable = await dbGet(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'table'
                AND name = 'payments'
            `);

            console.log(
                "payments table:",
                paymentsTable
            );


            if (!receiptsTable) {

                return res.status(500).json({

                    success: false,

                    message:
                        "جدول receipts غير موجود في قاعدة البيانات"

                });

            }


            if (!paymentsTable) {

                return res.status(500).json({

                    success: false,

                    message:
                        "جدول payments غير موجود في قاعدة البيانات"

                });

            }


            // قراءة سندات القبض
            const receipts =
                await dbAll(`
                    SELECT *
                    FROM receipts
                    ORDER BY id DESC
                `);


            console.log(
                "Receipts:",
                receipts
            );


            // قراءة سندات الصرف
            const payments =
                await dbAll(`
                    SELECT *
                    FROM payments
                    ORDER BY id DESC
                `);


            console.log(
                "Payments:",
                payments
            );


            res.json({

                success: true,

                receipts,

                payments,

                transactions: [
                    ...receipts,
                    ...payments
                ]

            });

        }

        catch (error) {

            console.error(
                "================================"
            );

            console.error(
                "ADMIN TRANSACTIONS ERROR"
            );

            console.error(
                error
            );

            console.error(
                "MESSAGE:",
                error.message
            );

            console.error(
                "================================"
            );


            res.status(500).json({

                success: false,

                message:
                    "تعذر تحميل السندات",

                error:
                    error.message

            });

        }

    }
);
// ============================================================
// تشغيل قاعدة البيانات والسيرفر
// ============================================================

async function startServer() {

    try {

        await createTables();

        await createDefaultAdmin();

// ============================================================
// التقارير المحاسبية
// ============================================================

app.get(
    "/api/admin/reports",
    requireAdmin,
    (req, res) => {

        const from =
            req.query.from || null;

        const to =
            req.query.to || null;


        const receiptParams = [];
        const paymentParams = [];


        let receiptWhere = `
            WHERE status = 'approved'
        `;

        let paymentWhere = `
            WHERE status = 'approved'
        `;


        if (from) {

            receiptWhere += `
                AND date >= ?
            `;

            receiptParams.push(from);


            paymentWhere += `
                AND date >= ?
            `;

            paymentParams.push(from);

        }


        if (to) {

            receiptWhere += `
                AND date <= ?
            `;

            receiptParams.push(to);


            paymentWhere += `
                AND date <= ?
            `;

            paymentParams.push(to);

        }


        const receiptsSQL = `
            SELECT

                id,

                number,

                date,

                received_from AS person,

                amount,

                reason,

                notes,

                created_by,

                approved_by,

                approved_at,

                created_at

            FROM receipts

            ${receiptWhere}

            ORDER BY
                date DESC,
                id DESC
        `;


        const paymentsSQL = `
            SELECT

                id,

                number,

                date,

                paid_to AS person,

                amount,

                reason,

                notes,

                created_by,

                approved_by,

                approved_at,

                created_at

            FROM payments

            ${paymentWhere}

            ORDER BY
                date DESC,
                id DESC
        `;


        db.all(
            receiptsSQL,
            receiptParams,
            (receiptError, receipts) => {

                if (receiptError) {

                    console.error(
                        "REPORT RECEIPTS ERROR:",
                        receiptError
                    );


                    return res.status(500).json({

                        success: false,

                        message:
                            "تعذر تحميل سندات القبض",

                        error:
                            receiptError.message

                    });

                }


                db.all(
                    paymentsSQL,
                    paymentParams,
                    (paymentError, payments) => {

                        if (paymentError) {

                            console.error(
                                "REPORT PAYMENTS ERROR:",
                                paymentError
                            );


                            return res.status(500).json({

                                success: false,

                                message:
                                    "تعذر تحميل سندات الصرف",

                                error:
                                    paymentError.message

                            });

                        }


                        const totalIncome =
                            receipts.reduce(
                                (
                                    total,
                                    item
                                ) =>
                                    total +
                                    Number(
                                        item.amount || 0
                                    ),
                                0
                            );


                        const totalExpenses =
                            payments.reduce(
                                (
                                    total,
                                    item
                                ) =>
                                    total +
                                    Number(
                                        item.amount || 0
                                    ),
                                0
                            );


                        const balance =
                            totalIncome -
                            totalExpenses;


                        const transactions = [

                            ...receipts.map(
                                item => ({

                                    ...item,

                                    type:
                                        "receipt",

                                    type_name:
                                        "سند قبض",

                                    income:
                                        Number(
                                            item.amount
                                        ),

                                    expense:
                                        0

                                })
                            ),


                            ...payments.map(
                                item => ({

                                    ...item,

                                    type:
                                        "payment",

                                    type_name:
                                        "سند صرف",

                                    income:
                                        0,

                                    expense:
                                        Number(
                                            item.amount
                                        )

                                })
                            )

                        ];


                        transactions.sort(
                            (
                                a,
                                b
                            ) => {

                                const dateA =
                                    new Date(
                                        a.date
                                    );

                                const dateB =
                                    new Date(
                                        b.date
                                    );


                                if (
                                    dateB -
                                    dateA
                                ) {

                                    return (
                                        dateB -
                                        dateA
                                    );

                                }


                                return (
                                    b.id -
                                    a.id
                                );

                            }
                        );


                        let runningBalance =
                            balance;


                        const reversed =
                            [
                                ...transactions
                            ].reverse();


                        reversed.forEach(
                            item => {

                                item.balance =
                                    runningBalance;


                                runningBalance -=
                                    item.income;

                                runningBalance +=
                                    item.expense;

                            }
                        );


                        transactions.sort(
                            (
                                a,
                                b
                            ) => {

                                const dateA =
                                    new Date(
                                        a.date
                                    );

                                const dateB =
                                    new Date(
                                        b.date
                                    );


                                if (
                                    dateB -
                                    dateA
                                ) {

                                    return (
                                        dateB -
                                        dateA
                                    );

                                }


                                return (
                                    b.id -
                                    a.id
                                );

                            }
                        );


                        res.json({

                            success: true,

                            from,

                            to,

                            totalIncome,

                            totalExpenses,

                            balance,

                            receiptCount:
                                receipts.length,

                            paymentCount:
                                payments.length,

                            transactions

                        });

                    }
                );

            }
        );

    }
);



// ============================================================
// جلب سند واحد للطباعة
// ============================================================

app.get(
    "/api/admin/voucher/:type/:id",
    requireAdmin,
    (req, res) => {

        const type = req.params.type;
        const id = Number(req.params.id);

        if (
            !["receipt", "payment"].includes(type) ||
            !Number.isInteger(id)
        ) {
            return res.status(400).json({
                success: false,
                message: "بيانات السند غير صحيحة"
            });
        }

        const table =
            type === "receipt"
                ? "receipts"
                : "payments";

        const sql = `
            SELECT
                t.*,

                creator.full_name AS created_by_name,

                approver.full_name AS approved_by_name

            FROM ${table} t

            LEFT JOIN users creator
                ON creator.id = t.created_by

            LEFT JOIN users approver
                ON approver.id = t.approved_by

            WHERE
                t.id = ?

                AND t.status = 'approved'

            LIMIT 1
        `;

        db.get(
            sql,
            [id],
            (error, voucher) => {

                if (error) {

                    console.error(
                        "PRINT VOUCHER ERROR:",
                        error
                    );

                    return res.status(500).json({
                        success: false,
                        message:
                            "تعذر تحميل السند",
                        error:
                            error.message
                    });
                }

                if (!voucher) {

                    return res.status(404).json({
                        success: false,
                        message:
                            "السند غير موجود أو لم تتم الموافقة عليه"
                    });
                }

                res.json({

                    success: true,

                    type,

                    voucher

                });

            }
        );

    }
);


        app.listen(
            PORT,
            () => {

                console.log("");
                console.log(
                    "=========================================="
                );

                console.log(
                    "   شركة الشهم - نظام الخزينة"
                );

                console.log(
                    "=========================================="
                );

                console.log(
                    `Server: http://localhost:${PORT}`
                );

                console.log(
                    `Admin:  http://localhost:${PORT}/admin.html`
                );

                console.log(
                    "=========================================="
                );

            }
        );

    }

    catch (error) {

        console.error("");

        console.error(
            "=========================================="
        );

        console.error(
            "فشل تشغيل السيرفر"
        );

        console.error(
            "=========================================="
        );

        console.error(error);

        process.exit(1);

    }

}


startServer();