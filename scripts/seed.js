import bcrypt from "bcrypt";
import dotenv from "dotenv";
import pool from "../db/pool.js";

dotenv.config();

/**
 * One-time, explicitly-run seed script - replaces the old project's habit of
 * re-seeding demo users on every server boot (PROJECT_PLAN.md §20 Phase 3).
 * Run with: npm run seed
 *
 * Super admin credentials come from env vars so nothing real is hard-coded here.
 * Falls back to a clearly-marked local dev default if they're not set.
 */
async function seedSuperAdmin() {
    const email = process.env.SUPER_ADMIN_EMAIL || "superadmin@mentorsacademia.local";
    const password = process.env.SUPER_ADMIN_PASSWORD || "ChangeMe123!";
    const name = "Super Admin";

    const [existing] = await pool.execute("SELECT id FROM users WHERE email = ?", [email]);
    if (existing.length > 0) {
        console.log(`Super admin already exists (${email}), skipping.`);
        return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await pool.execute(
        `INSERT INTO users (name, email, password_hash, role, status, email_verified_at)
         VALUES (?, ?, ?, 'super_admin', 'active', NOW())`,
        [name, email, passwordHash]
    );

    console.log(`Super admin created: ${email}`);
    if (!process.env.SUPER_ADMIN_PASSWORD) {
        console.warn(
            "SUPER_ADMIN_PASSWORD was not set - used the default dev password. " +
            "Set SUPER_ADMIN_EMAIL/SUPER_ADMIN_PASSWORD env vars and change it before any shared/staging use."
        );
    }
}

/**
 * One quick-login demo account per role (student/instructor/admin), all with
 * password "12345678" - mirrors the old project's demo-user convention.
 * Unlike the super admin, these actively (re)set the password each run,
 * since they're meant purely for local testing, not a real account.
 */
async function seedDemoRoleAccounts() {
    const demoPassword = await bcrypt.hash("12345678", 10);

    const accounts = [
        { name: "Demo Student", email: "student@mentorsacademia.local", role: "student" },
        { name: "Demo Instructor", email: "instructor@mentorsacademia.local", role: "instructor" },
        { name: "Demo Admin", email: "admin@mentorsacademia.local", role: "admin" },
        { name: "Demo Student", email: "student@gmail.com", role: "student" },
        { name: "Demo Instructor", email: "instructor@gmail.com", role: "instructor" },
        { name: "Demo Admin", email: "admin@gmail.com", role: "admin" }
    ];

    for (const account of accounts) {
        const [existing] = await pool.execute("SELECT id FROM users WHERE email = ?", [account.email]);

        let userId;
        if (existing.length > 0) {
            userId = existing[0].id;
            await pool.execute(
                "UPDATE users SET password_hash = ?, role = ?, status = 'active', email_verified_at = NOW() WHERE id = ?",
                [demoPassword, account.role, userId]
            );
        } else {
            const [result] = await pool.execute(
                `INSERT INTO users (name, email, password_hash, role, status, email_verified_at)
                 VALUES (?, ?, ?, ?, 'active', NOW())`,
                [account.name, account.email, demoPassword, account.role]
            );
            userId = result.insertId;
        }

        // The instructor demo account also needs an approved profile, or it
        // can't actually create courses - matching what a real approval does.
        if (account.role === "instructor") {
            const [profile] = await pool.execute("SELECT id FROM instructor_profiles WHERE user_id = ?", [userId]);
            if (profile.length === 0) {
                await pool.execute(
                    `INSERT INTO instructor_profiles (user_id, qualification, experience, expertise, bio, status, reviewed_at)
                     VALUES (?, 'Demo account', 'Demo account', 'Demo account', 'Seeded demo instructor for local testing.', 'approved', NOW())`,
                    [userId]
                );
            } else {
                await pool.execute("UPDATE instructor_profiles SET status = 'approved' WHERE user_id = ?", [userId]);
            }
        }

        console.log(`Demo ${account.role} ready: ${account.email} (password: 12345678)`);
    }
}

async function seedCategories() {
    const categories = [
        ["Web Development", "web-development"],
        ["Data Science", "data-science"],
        ["Business", "business"],
        ["Design", "design"],
        ["Personal Development", "personal-development"]
    ];

    for (const [name, slug] of categories) {
        await pool.execute(
            `INSERT INTO categories (name, slug)
             VALUES (?, ?)
             ON DUPLICATE KEY UPDATE name = name`,
            [name, slug]
        );
    }
    console.log(`Seeded ${categories.length} categories (existing ones left untouched).`);
}

async function run() {
    await seedSuperAdmin();
    await seedDemoRoleAccounts();
    await seedCategories();
    await pool.end();
}

run().catch((error) => {
    console.error("Seed failed:", error.message);
    process.exit(1);
});
