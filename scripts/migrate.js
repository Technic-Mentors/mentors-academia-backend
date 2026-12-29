import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mysql from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(__dirname, "..", "migrations");

const {
    DB_HOST,
    DB_PORT = 3306,
    DB_NAME,
    DB_USER,
    DB_PASSWORD
} = process.env;

/**
 * Small custom migration runner - no ORM, no migration framework.
 * Applies versioned, numbered .sql files in order and records each one
 * in `schema_migrations` so it only ever runs new files.
 */
async function run() {
    // 1. Connect without selecting a database yet, so we can create it if missing.
    const bootstrapConnection = await mysql.createConnection({
        host: DB_HOST,
        port: Number(DB_PORT),
        user: DB_USER,
        password: DB_PASSWORD,
        multipleStatements: true,
        allowPublicKeyRetrieval: true
    });

    await bootstrapConnection.query(
        `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci`
    );
    await bootstrapConnection.end();
    console.log(`Database "${DB_NAME}" is ready.`);

    // 2. Reconnect with the database selected.
    const connection = await mysql.createConnection({
        host: DB_HOST,
        port: Number(DB_PORT),
        user: DB_USER,
        password: DB_PASSWORD,
        database: DB_NAME,
        multipleStatements: true,
        allowPublicKeyRetrieval: true
    });

    await connection.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            filename VARCHAR(255) NOT NULL,
            applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_schema_migrations_filename (filename)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    const [appliedRows] = await connection.query("SELECT filename FROM schema_migrations");
    const applied = new Set(appliedRows.map((row) => row.filename));

    const files = fs
        .readdirSync(migrationsDir)
        .filter((file) => file.endsWith(".sql"))
        .sort();

    let appliedCount = 0;

    for (const file of files) {
        if (applied.has(file)) {
            continue;
        }

        const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
        console.log(`Applying migration: ${file}`);

        await connection.query(sql);
        await connection.execute(
            "INSERT INTO schema_migrations (filename) VALUES (?)",
            [file]
        );
        appliedCount += 1;
    }

    if (appliedCount === 0) {
        console.log("No new migrations to apply. Database is up to date.");
    } else {
        console.log(`Applied ${appliedCount} migration(s).`);
    }

    await connection.end();
}

run().catch((error) => {
    console.error("Migration failed:", error.message);
    process.exit(1);
});
