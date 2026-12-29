import mysql from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

// Single shared connection pool. No ORM - every module imports this
// and runs hand-written, parameterized SQL against it.
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    maxIdle: 10,
    idleTimeout: 60000,
    queueLimit: 0,
    dateStrings: false
});

export default pool;
