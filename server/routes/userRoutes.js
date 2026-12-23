import express from "express";
import {
  checkAuth,
  getOnlineUsers,
  login,
  signup,
  updateProfile,
  toggleBlockedUser,
} from "../controllers/userController.js";
import { protectRoute } from "../middleware/auth.js";

const userRouter = express.Router();

userRouter.post("/signup", signup);
userRouter.post("/login", login);
userRouter.put("/update-profile", protectRoute, updateProfile);
userRouter.get("/check", protectRoute, checkAuth);
userRouter.get("/online-users", protectRoute, getOnlineUsers);
userRouter.put("/block/:id", protectRoute, toggleBlockedUser);

export default userRouter;
