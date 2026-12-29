import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import * as wishlistController from "./wishlist.controller.js";

const router = express.Router();
const studentOnly = requireRole("student");

router.get("/wishlist/me", requireAuth, studentOnly, wishlistController.listMyWishlist);
router.get("/courses/:id/wishlist", requireAuth, studentOnly, wishlistController.getWishlistStatus);
router.post("/courses/:id/wishlist", requireAuth, studentOnly, wishlistController.addToWishlist);
router.delete("/courses/:id/wishlist", requireAuth, studentOnly, wishlistController.removeFromWishlist);

export default router;
