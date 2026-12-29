import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import validate from "../../middleware/validate.js";
import { uploadTaskAttachment } from "../../middleware/upload.js";
import * as tasksController from "./tasks.controller.js";
import {
    createTaskSchema,
    updateTaskSchema,
    submitTaskSchema,
    gradeSubmissionSchema,
    saveRubricSchema
} from "./tasks.validation.js";

const router = express.Router();
const canAuthorCourses = requireRole("instructor", "admin", "super_admin");

router.post(
    "/courses/:id/tasks",
    requireAuth,
    canAuthorCourses,
    uploadTaskAttachment.single("attachment"),
    validate(createTaskSchema),
    tasksController.createTask
);
router.get("/courses/:id/tasks", requireAuth, tasksController.listCourseTasks);
router.patch(
    "/tasks/:id",
    requireAuth,
    canAuthorCourses,
    uploadTaskAttachment.single("attachment"),
    validate(updateTaskSchema),
    tasksController.updateTask
);

router.delete("/tasks/:id", requireAuth, canAuthorCourses, tasksController.deleteTask);

router.post(
    "/tasks/:id/submit",
    requireAuth,
    uploadTaskAttachment.single("attachment"),
    validate(submitTaskSchema),
    tasksController.submitTask
);
router.get("/tasks/:id/submissions", requireAuth, tasksController.listSubmissions);
router.post(
    "/tasks/:id/submissions/:subId/grade",
    requireAuth,
    canAuthorCourses,
    validate(gradeSubmissionSchema),
    tasksController.gradeSubmission
);

router.get("/tasks/:id/rubric", requireAuth, tasksController.getRubric);
router.put("/tasks/:id/rubric", requireAuth, canAuthorCourses, validate(saveRubricSchema), tasksController.saveRubric);
router.get("/tasks/:id/criterion-scores", requireAuth, tasksController.getCriterionScores);
router.get("/tasks/:id/criterion-scores/:studentId", requireAuth, canAuthorCourses, tasksController.getCriterionScores);

export default router;
