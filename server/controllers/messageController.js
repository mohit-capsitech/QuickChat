import Message, { MESSAGE_EXPIRATION_MS } from "../models/Messages.js";
import User from "../models/User.js";
import cloudinary from "../lib/cloudinary.js";
import { emitToUser } from "../server.js";

const notifyMessageSeen = (message) => {
  emitToUser(message.senderId, "messageSeen", {
    _id: String(message._id),
  });
};

// Get all users except the logged in user
export const getUsersForSidebar = async (req, res) => {
  try {
    const userId = req.user._id;
    const [filteredUsers, unseenCounts, latestMessages] = await Promise.all([
      User.find({ _id: { $ne: userId } })
        .select("-password")
        .lean(),
      Message.aggregate([
        { $match: { receiverId: userId, seen: false } },
        { $group: { _id: "$senderId", count: { $sum: 1 } } },
      ]),
      Message.aggregate([
        {
          $match: {
            $or: [{ senderId: userId }, { receiverId: userId }],
          },
        },
        {
          $project: {
            counterpartId: {
              $cond: [
                { $eq: ["$senderId", userId] },
                "$receiverId",
                "$senderId",
              ],
            },
            createdAt: 1,
          },
        },
        {
          $group: {
            _id: "$counterpartId",
            lastMessageAt: { $max: "$createdAt" },
          },
        },
      ]),
    ]);

    const unseenMessages = Object.fromEntries(
      unseenCounts.map(({ _id, count }) => [String(_id), count]),
    );
    const latestMessagesByUser = new Map(
      latestMessages.map(({ _id, lastMessageAt }) => [
        String(_id),
        lastMessageAt,
      ]),
    );
    const users = filteredUsers
      .map((user) => ({
        ...user,
        lastMessageAt: latestMessagesByUser.get(String(user._id)) || null,
      }))
      .sort(
        (a, b) =>
          new Date(b.lastMessageAt || 0).getTime() -
          new Date(a.lastMessageAt || 0).getTime(),
      );

    res.json({ success: true, users, unseenMessages });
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
    })
      .sort({ createdAt: 1 })
      .lean();

    const unseenMessages = messages.filter(
      (message) => String(message.receiverId) === String(myId) && !message.seen,
    );

    const deleteAt = new Date(Date.now() + MESSAGE_EXPIRATION_MS);

    await Message.updateMany(
      { senderId: selectedUserId, receiverId: myId, seen: false },
      { $set: { seen: true, deleteAt } },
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
      { new: true },
    );

    if (!message) {
      return res.json({
        success: false,
        message: "Message not found or you cannot edit it",
      });
    }

    emitToUser(message.receiverId, "messageUpdated", message);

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

    emitToUser(message.receiverId, "messageDeleted", {
      _id: message._id,
      senderId: message.senderId,
      receiverId: message.receiverId,
    });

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
    const normalizedText =
      typeof text === "string" ? text.trim() : "";

    if (
      (!normalizedText && !image) ||
      (image && typeof image !== "string")
    ) {
      return res.json({
        success: false,
        message: "A text message or image is required",
      });
    }

    if (String(receiverId) === String(senderId)) {
      return res.json({
        success: false,
        message: "You cannot send a message to yourself",
      });
    }

    const receiver = await User.exists({ _id: receiverId });
    if (!receiver) {
      return res.json({ success: false, message: "Receiver not found" });
    }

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
      text: normalizedText || undefined,
      image: imageUrl,
    });

    // Emit the new message to the receiver's socket
    emitToUser(receiverId, "newMessage", newMessage);

    res.json({ success: true, newMessage });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};
