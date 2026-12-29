import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import * as missionsQueries from "./missions.queries.js";

const BUILT_IN_MISSIONS = [
    { title: "Keep Learning", description: "Complete at least 1 lesson today", metric: "lessons_completed", period: "daily", goal: 1, points: 10 },
    { title: "Prove It", description: "Pass at least 1 quiz this week", metric: "quizzes_passed", period: "weekly", goal: 1, points: 25 },
    { title: "Hand It In", description: "Submit at least 1 task this week", metric: "tasks_submitted", period: "weekly", goal: 1, points: 25 }
];

// Shown read-only alongside the custom list, purely so an admin can see what
// already exists before creating an overlapping mission - these are fixed in
// code (gamification/missions.js MISSIONS) and not editable here.
export const listBuiltInMissions = asyncHandler(async (req, res) => {
    res.json({ success: true, data: BUILT_IN_MISSIONS });
});

export const listMissions = asyncHandler(async (req, res) => {
    const rows = await missionsQueries.listCustomMissions();
    res.json({ success: true, data: rows });
});

export const createMission = asyncHandler(async (req, res) => {
    const { title, description, metric, period, goal, points } = req.body;
    const mission = await missionsQueries.createCustomMission({
        title,
        description,
        metric,
        period,
        goal,
        points,
        createdBy: req.user.id
    });
    res.status(201).json({ success: true, data: mission });
});

export const updateMission = asyncHandler(async (req, res) => {
    const mission = await missionsQueries.findCustomMissionById(req.params.id);
    if (!mission) {
        throw new AppError(404, "Mission not found");
    }

    const fieldMap = ["title", "description", "metric", "period", "goal", "points", "isActive"];
    const fields = {};
    for (const bodyKey of fieldMap) {
        if (req.body[bodyKey] === undefined) continue;
        const column = bodyKey === "isActive" ? "is_active" : bodyKey;
        fields[column] = bodyKey === "isActive" ? (req.body[bodyKey] ? 1 : 0) : req.body[bodyKey];
    }

    const updated = await missionsQueries.updateCustomMission(mission.id, fields);
    res.json({ success: true, data: updated });
});

export const deleteMission = asyncHandler(async (req, res) => {
    const mission = await missionsQueries.findCustomMissionById(req.params.id);
    if (!mission) {
        throw new AppError(404, "Mission not found");
    }
    await missionsQueries.deleteCustomMission(mission.id);
    res.json({ success: true, data: null });
});
