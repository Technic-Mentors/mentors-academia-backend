import asyncHandler from "../../middleware/asyncHandler.js";
import * as calendarQueries from "./calendar.queries.js";

export const getMyDeadlines = asyncHandler(async (req, res) => {
    const rows = await calendarQueries.listDeadlinesForStudent(req.user.id);
    const now = Date.now();
    const data = rows.map((row) => ({
        ...row,
        overdue: !row.submitted && new Date(row.due_date).getTime() < now
    }));
    res.json({ success: true, data });
});
