import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";
import {
  getCart,
  addToCart,
  removeFromCart,
  clearCart,
  getWishlist,
  addToWishlist,
  removeFromWishlist,
} from "../controllers/cart-wishlist.controller.js";

const router = Router();

// Chỉ bảo vệ các endpoint Cart/Wishlist, không áp dụng middleware
// cho mọi request khác được mount dưới prefix /api trong server.js.
const studentOnly = [authenticate, authorize("student")];

router.get("/cart", ...studentOnly, getCart);
router.post("/cart/items/:courseId", ...studentOnly, addToCart);
router.delete("/cart/items/:courseId", ...studentOnly, removeFromCart);
router.delete("/cart", ...studentOnly, clearCart);

router.get("/wishlist", ...studentOnly, getWishlist);
router.post("/wishlist/:courseId", ...studentOnly, addToWishlist);
router.delete("/wishlist/:courseId", ...studentOnly, removeFromWishlist);

export default router;
