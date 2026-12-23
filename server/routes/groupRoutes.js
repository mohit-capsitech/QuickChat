import express from "express";
import { protectRoute } from "../middleware/auth.js";
import {
  createGroup,
  getGroupMessages,
  getGroups,
  sendGroupMessage,
} from "../controllers/groupController.js";

const groupRouter = express.Router();

groupRouter.post("/", protectRoute, createGroup);
groupRouter.get("/", protectRoute, getGroups);
groupRouter.get("/:id/messages", protectRoute, getGroupMessages);
groupRouter.post("/:id/messages", protectRoute, sendGroupMessage);

export default groupRouter;
