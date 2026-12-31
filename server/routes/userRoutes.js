import express from "express";
import { rateLimit } from "express-rate-limit";
import {
  checkAuth,
  getOnlineUsers,
  login,
  signup,
  updateProfile,
  toggleBlockedUser,
  deleteAccount,
} from "../controllers/userController.js";
import { protectRoute } from "../middleware/auth.js";

const userRouter = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login or signup attempts. Please try again later.",
  },
});

userRouter.post("/signup", authLimiter, signup);
userRouter.post("/login", authLimiter, login);
userRouter.put("/update-profile", protectRoute, updateProfile);
userRouter.delete("/account", protectRoute, deleteAccount);
userRouter.get("/check", protectRoute, checkAuth);
userRouter.get("/online-users", protectRoute, getOnlineUsers);
userRouter.put("/block/:id", protectRoute, toggleBlockedUser);

export default userRouter;
