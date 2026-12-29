import dotenv from "dotenv";
import app from "./app.js";
import pool from "../db/pool.js";
import { startRemindersJob } from "../jobs/reminders.js";

dotenv.config();

const PORT = process.env.PORT || 8000;

async function start() {
    // Fail fast if MySQL isn't reachable, instead of starting an API that can't do anything.
    const connection = await pool.getConnection();
    connection.release();

    app.listen(PORT, () => {
        console.log(`Mentors Academia API listening on http://localhost:${PORT}`);
    });

    startRemindersJob();
}

start().catch((error) => {
    console.error("Failed to start server:", error.message);
    process.exit(1);
});
