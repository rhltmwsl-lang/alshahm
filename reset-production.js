const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcrypt");


// =====================================================
// الإعدادات
// =====================================================

const OLD_DATABASE = path.join(
    __dirname,
    "database.sqlite"
);

const NEW_DATABASE = path.join(
    __dirname,
    "database-production.sqlite"
);


// =====================================================
// بيانات الأدمن
// غيّرها قبل تشغيل السكربت
// =====================================================

const ADMIN_NAME = "شعلان الرشيد";

const ADMIN_EMAIL = "admin@shaalan.com";

const ADMIN_PASSWORD = "Shaalan@#2026";


// =====================================================
// التحقق من وجود قاعدة البيانات القديمة
// =====================================================

if (!fs.existsSync(OLD_DATABASE)) {

    console.log("");
    console.log("❌ لم يتم العثور على database.sqlite");
    console.log("");
    console.log(
        "تأكد أن السكربت موجود داخل مجلد المشروع:"
    );
    console.log("");

    console.log(
        "C:\\Users\\User\\Desktop\\shahm-treasury"
    );

    process.exit(1);
}


// =====================================================
// إذا كانت قاعدة الإنتاج موجودة
// =====================================================

if (fs.existsSync(NEW_DATABASE)) {

    console.log("");
    console.log(
        "⚠️ قاعدة database-production.sqlite موجودة مسبقاً."
    );

    console.log("");

    console.log(
        "سيتم حذفها وإنشاء نسخة نظيفة جديدة."
    );

    console.log("");

    fs.unlinkSync(
        NEW_DATABASE
    );
}


// =====================================================
// فتح قاعدة البيانات الجديدة
// =====================================================

const db =
    new sqlite3.Database(
        NEW_DATABASE,
        async (error) => {

            if (error) {

                console.error(
                    "❌ تعذر إنشاء قاعدة البيانات:"
                );

                console.error(
                    error
                );

                process.exit(1);
            }

            console.log("");
            console.log(
                "✓ تم إنشاء database-production.sqlite"
            );

            await createDatabase();
        }
    );


// =====================================================
// تنفيذ SQL
// =====================================================

function run(sql, params = []) {

    return new Promise(
        (resolve, reject) => {

            db.run(
                sql,
                params,
                function (error) {

                    if (error) {

                        reject(
                            error
                        );

                        return;
                    }

                    resolve(
                        this
                    );
                }
            );

        }
    );
}


// =====================================================
// إنشاء الجداول
// =====================================================

async function createDatabase() {

    try {

        await run("PRAGMA foreign_keys = ON");


        // =================================================
        // جدول المستخدمين
        // =================================================

        await run(`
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


        // =================================================
        // سندات القبض
        // =================================================

        await run(`
            CREATE TABLE IF NOT EXISTS receipts (

                id INTEGER PRIMARY KEY AUTOINCREMENT,

                number TEXT NOT NULL UNIQUE,

                date TEXT NOT NULL,

                received_from TEXT NOT NULL,

                amount REAL NOT NULL,

                reason TEXT NOT NULL,

                notes TEXT,

                status TEXT NOT NULL
                    DEFAULT 'pending',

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


        // =================================================
        // سندات الصرف
        // =================================================

        await run(`
            CREATE TABLE IF NOT EXISTS payments (

                id INTEGER PRIMARY KEY AUTOINCREMENT,

                number TEXT NOT NULL UNIQUE,

                date TEXT NOT NULL,

                paid_to TEXT NOT NULL,

                amount REAL NOT NULL,

                reason TEXT NOT NULL,

                notes TEXT,

                status TEXT NOT NULL
                    DEFAULT 'pending',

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


        // =================================================
        // عدادات السندات
        // =================================================

        await run(`
            CREATE TABLE IF NOT EXISTS counters (

                name TEXT PRIMARY KEY,

                value INTEGER NOT NULL
                    DEFAULT 0

            )
        `);


        // =================================================
        // إنشاء عدادات نظيفة
        // =================================================

        await run(`
            INSERT OR IGNORE INTO counters
                (name, value)
            VALUES
                ('receipt', 0)
        `);


        await run(`
            INSERT OR IGNORE INTO counters
                (name, value)
            VALUES
                ('payment', 0)
        `);


        // =================================================
        // تشفير كلمة مرور الأدمن
        // =================================================

        const hashedPassword =
            await bcrypt.hash(
                ADMIN_PASSWORD,
                12
            );


        // =================================================
        // إنشاء الأدمن فقط
        // =================================================

        await run(`
            INSERT INTO users
            (
                full_name,
                email,
                password,
                role,
                status
            )

            VALUES
            (?, ?, ?, 'admin', 'approved')
        `, [

            ADMIN_NAME,

            ADMIN_EMAIL,

            hashedPassword

        ]);


        // =================================================
        // التأكد من البيانات
        // =================================================

        const users =
            await getUsers();


        const receipts =
            await getCount(
                "receipts"
            );


        const payments =
            await getCount(
                "payments"
            );


        console.log("");
        console.log(
            "========================================"
        );

        console.log(
            "✅ تم إنشاء قاعدة الإنتاج بنجاح"
        );

        console.log(
            "========================================"
        );

        console.log("");

        console.log(
            "قاعدة البيانات:"
        );

        console.log(
            "database-production.sqlite"
        );

        console.log("");

        console.log(
            "عدد المستخدمين:",
            users.length
        );

        console.log(
            "عدد سندات القبض:",
            receipts
        );

        console.log(
            "عدد سندات الصرف:",
            payments
        );

        console.log("");

        console.log(
            "بيانات الأدمن:"
        );

        console.log(
            "الاسم:",
            ADMIN_NAME
        );

        console.log(
            "البريد:",
            ADMIN_EMAIL
        );

        console.log(
            "كلمة المرور:",
            ADMIN_PASSWORD
        );

        console.log("");

        console.log(
            "⚠️ غيّر كلمة المرور بعد أول تسجيل دخول."
        );

        console.log("");

        console.log(
            "========================================"
        );

        console.log(
            "يمكنك الآن استخدام database-production.sqlite"
        );

        console.log(
            "========================================"
        );

        console.log("");


        db.close();

    }

    catch (error) {

        console.error("");

        console.error(
            "❌ حدث خطأ أثناء إنشاء قاعدة البيانات:"
        );

        console.error("");

        console.error(
            error
        );

        console.error("");

        db.close();

        process.exit(1);
    }

}


// =====================================================
// قراءة المستخدمين
// =====================================================

function getUsers() {

    return new Promise(
        (resolve, reject) => {

            db.all(
                `
                SELECT
                    id,
                    full_name,
                    email,
                    role,
                    status
                FROM users
                `,
                [],
                (error, rows) => {

                    if (error) {

                        reject(
                            error
                        );

                        return;
                    }

                    resolve(
                        rows || []
                    );

                }
            );

        }
    );

}


// =====================================================
// عدد السجلات
// =====================================================

function getCount(table) {

    return new Promise(
        (resolve, reject) => {

            db.get(
                `
                SELECT COUNT(*) AS count
                FROM ${table}
                `,
                [],
                (error, row) => {

                    if (error) {

                        reject(
                            error
                        );

                        return;
                    }

                    resolve(
                        row.count
                    );

                }
            );

        }
    );

}