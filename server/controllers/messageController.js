import Message, { MESSAGE_EXPIRATION_MS } from "../models/Messages.js";
import User from "../models/User.js";
import cloudinary from "../lib/cloudinary.js";
import { io, userSocketMap } from "../server.js";

const notifyMessageSeen = (message) => {
  const senderSocketId = userSocketMap[String(message.senderId)];

  if (senderSocketId) {
    io.to(senderSocketId).emit("messageSeen", {
      _id: String(message._id),
    });
  }
};

// Get all users except the logged in user
export const getUsersForSidebar = async (req, res) => {
  try {
    const userId = req.user._id;
    const filteredUsers = await User.find({ _id: { $ne: userId } }).select(
      "-password"
    );

    // Count number of messages not seen
    const unseenMessages = {};
    const promises = filteredUsers.map(async (user) => {
      const messages = await Message.find({
        senderId: user._id,
        receiverId: userId,
        seen: false,
      });
      if (messages.length > 0) {
        unseenMessages[user._id] = messages.length;
      }
    });

    await Promise.all(promises);

    res.json({ success: true, users: filteredUsers, unseenMessages });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

// Get all messages for selected user
export const getMessages = async (req, res) => {
  try {
    const { id: selectedUserId } = req.params;
    const myId = req.user._id;

    const messages = await Message.find({
      $or: [
        { senderId: myId, receiverId: selectedUserId },
        { senderId: selectedUserId, receiverId: myId },
      ],
    });

    const unseenMessages = messages.filter(
      (message) =>
        String(message.receiverId) === String(myId) && !message.seen
    );

    const deleteAt = new Date(Date.now() + MESSAGE_EXPIRATION_MS);

    await Message.updateMany(
      { senderId: selectedUserId, receiverId: myId, seen: false },
      { $set: { seen: true, deleteAt } }
    );

    unseenMessages.forEach((message) => {
      message.seen = true;
      message.deleteAt = deleteAt;
      notifyMessageSeen(message);
    });

    res.json({ success: true, messages });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

// API to mark messages as seen using message id
export const markMessageAsSeen = async (req, res) => {
  try {
    const { id } = req.params;

    const message = await Message.findOne({
      _id: id,
      receiverId: req.user._id,
    });

    if (!message) {
      return res.json({ success: false, message: "Message not found" });
    }

    if (!message.seen) {
      message.seen = true;
      message.deleteAt = new Date(Date.now() + MESSAGE_EXPIRATION_MS);
      await message.save();
      notifyMessageSeen(message);
    }

    res.json({ success: true });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

export const editMessage = async (req, res) => {
  try {
    const { id } = req.params;
    const { text } = req.body;

    if (typeof text !== "string" || !text.trim()) {
      return res.json({
        success: false,
        message: "Message text cannot be empty",
      });
    }

    const message = await Message.findOneAndUpdate(
      { _id: id, senderId: req.user._id },
      { $set: { text: text.trim() } },
      { new: true }
    );

    if (!message) {
      return res.json({
        success: false,
        message: "Message not found or you cannot edit it",
      });
    }

    const receiverSocketId = userSocketMap[String(message.receiverId)];
    if (receiverSocketId) {
      io.to(receiverSocketId).emit("messageUpdated", message);
    }

    res.json({ success: true, message });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

export const deleteMessage = async (req, res) => {
  try {
    const { id } = req.params;

    const message = await Message.findOneAndDelete({
      _id: id,
      senderId: req.user._id,
    });

    if (!message) {
      return res.json({
        success: false,
        message: "Message not found or you cannot delete it",
      });
    }

    const receiverSocketId = userSocketMap[String(message.receiverId)];
    if (receiverSocketId) {
      io.to(receiverSocketId).emit("messageDeleted", {
        _id: message._id,
        senderId: message.senderId,
        receiverId: message.receiverId,
      });
    }

    res.json({ success: true, messageId: message._id });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

// Send message to selected user
export const sendMessage = async (req, res) => {
  try {
    const { text, image } = req.body;
    const receiverId = req.params.id;
    const senderId = req.user._id;

    let imageUrl;
    if (image) {
      const uploadResponse = await cloudinary.uploader.upload(image, {
        folder: "ChatApp",
      });
      imageUrl = uploadResponse.secure_url;
    }

    const newMessage = await Message.create({
      senderId,
      receiverId,
      text,
      image: imageUrl,
    });

    // Emit the new message to the receiver's socket
    const receiverSocketId = userSocketMap[receiverId];

    if (receiverSocketId) {
      io.to(receiverSocketId).emit("newMessage", newMessage);
    }

    res.json({ success: true, newMessage });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};
