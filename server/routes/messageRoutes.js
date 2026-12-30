import express from "express";
import { protectRoute } from "../middleware/auth.js";
import {
  getMessages,
  getUsersForSidebar,
  markMessageAsSeen,
  sendMessage,
  editMessage,
  deleteMessage,
  reactToMessage,
  markMessageAsDelivered,
  clearConversation,
  deleteConversation,
  getAllUsers,
} from "../controllers/messageController.js";

const messageRouter = express.Router();

messageRouter.get("/users", protectRoute, getUsersForSidebar);
messageRouter.get("/all-users", protectRoute, getAllUsers);
messageRouter.get("/:id", protectRoute, getMessages);
messageRouter.put("/mark/:id", protectRoute, markMessageAsSeen);
messageRouter.put("/delivered/:id", protectRoute, markMessageAsDelivered);
messageRouter.put("/edit/:id", protectRoute, editMessage);
messageRouter.put("/react/:id", protectRoute, reactToMessage);
messageRouter.delete("/delete/:id", protectRoute, deleteMessage);
messageRouter.delete("/clear/:id", protectRoute, clearConversation);
messageRouter.delete("/conversation/:id", protectRoute, deleteConversation);
messageRouter.post("/send/:id", protectRoute, sendMessage);

export default messageRouter;
