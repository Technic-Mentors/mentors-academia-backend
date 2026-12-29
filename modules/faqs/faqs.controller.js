import asyncHandler from "../../middleware/asyncHandler.js";
import * as faqsQueries from "./faqs.queries.js";

export const listFaqs = asyncHandler(async (req, res) => {
    const faqs = await faqsQueries.listFaqs();
    res.json({ success: true, data: faqs });
});
