import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import * as portfolioController from "./portfolio.controller.js";

const router = express.Router();
const studentOnly = requireRole("student");

router.get("/portfolio/mine", requireAuth, studentOnly, portfolioController.listMyPortfolio);
router.get("/portfolio/my-submissions", requireAuth, studentOnly, portfolioController.listMySubmissions);
router.get("/portfolio/public/:studentId", portfolioController.getPublicPortfolio);
router.post("/portfolio", requireAuth, studentOnly, portfolioController.addToPortfolio);
router.patch("/portfolio/:id", requireAuth, studentOnly, portfolioController.updatePortfolioItem);
router.delete("/portfolio/:id", requireAuth, studentOnly, portfolioController.removeFromPortfolio);

export default router;
