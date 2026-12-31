import express from "express";
import { protectRoute } from "../middleware/auth.js";
import {
  createGroup,
  getGroupMessages,
  getGroups,
  sendGroupMessage,
  clearGroupConversation,
  leaveGroup,
  deleteGroup,
} from "../controllers/groupController.js";

const groupRouter = express.Router();

groupRouter.post("/", protectRoute, createGroup);
groupRouter.get("/", protectRoute, getGroups);
groupRouter.get("/:id/messages", protectRoute, getGroupMessages);
groupRouter.post("/:id/messages", protectRoute, sendGroupMessage);
groupRouter.delete("/:id/clear", protectRoute, clearGroupConversation);
groupRouter.delete("/:id/leave", protectRoute, leaveGroup);
groupRouter.delete("/:id", protectRoute, deleteGroup);

export default groupRouter;
