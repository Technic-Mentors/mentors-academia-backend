import express from "express";
import * as faqsController from "./faqs.controller.js";

const router = express.Router();

router.get("/", faqsController.listFaqs);

export default router;
