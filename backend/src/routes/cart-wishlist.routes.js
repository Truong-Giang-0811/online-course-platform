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

// Cart và Wishlist là không gian cá nhân của học viên.
router.use(authenticate, authorize("student"));

router.get("/cart", getCart);
router.post("/cart/items/:courseId", addToCart);
router.delete("/cart/items/:courseId", removeFromCart);
router.delete("/cart", clearCart);

router.get("/wishlist", getWishlist);
router.post("/wishlist/:courseId", addToWishlist);
router.delete("/wishlist/:courseId", removeFromWishlist);

export default router;
