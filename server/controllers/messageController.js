import Message, { MESSAGE_EXPIRATION_MS } from "../models/Messages.js";
import User from "../models/User.js";
import cloudinary from "../lib/cloudinary.js";
import { emitToUser } from "../server.js";
import Presence from "../models/Presence.js";
import ConversationState from "../models/ConversationState.js";

const notifyMessageSeen = (message) => {
  emitToUser(message.senderId, "messageSeen", {
    _id: String(message._id),
    seenAt: message.seenAt,
    deliveryStatus: "read",
  });
};

// Get all users except the logged in user
export const getUsersForSidebar = async (req, res) => {
  try {
    const userId = req.user._id;
    const [filteredUsers, unseenCounts, latestMessages, presence, deletedStates] =
      await Promise.all([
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
      Presence.find({}).select("userId lastSeenAt").lean(),
      ConversationState.find({
        userId,
        conversationType: "direct",
        deletedAt: { $ne: null },
      })
        .select("targetId")
        .lean(),
    ]);

    const lastSeenByUser = new Map(
      presence.map(({ userId, lastSeenAt }) => [
        String(userId),
        lastSeenAt,
      ]),
    );

    const unseenMessages = Object.fromEntries(
      unseenCounts.map(({ _id, count }) => [String(_id), count]),
    );
    const latestMessagesByUser = new Map(
      latestMessages.map(({ _id, lastMessageAt }) => [
        String(_id),
        lastMessageAt,
      ]),
    );
    const deletedUserIds = new Set(
      deletedStates.map(({ targetId }) => String(targetId)),
    );
    const users = filteredUsers
      .filter((user) => !deletedUserIds.has(String(user._id)))
      .map((user) => ({
        ...user,
        lastMessageAt: latestMessagesByUser.get(String(user._id)) || null,
        lastSeenAt: lastSeenByUser.get(String(user._id)) || null,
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

export const getAllUsers = async (req, res) => {
  try {
    const users = await User.find({ _id: { $ne: req.user._id } })
      .select("-password")
      .lean();

    res.json({ success: true, users });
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
    const conversationState = await ConversationState.findOne({
      userId: myId,
      conversationType: "direct",
      targetId: selectedUserId,
    }).lean();
    const clearedAt = conversationState?.clearedAt;

    const messageQuery = {
      $or: [
        { senderId: myId, receiverId: selectedUserId },
        { senderId: selectedUserId, receiverId: myId },
      ],
    };
    if (clearedAt) {
      messageQuery.createdAt = { $gt: clearedAt };
    }

    await ConversationState.findOneAndUpdate(
      {
        userId: myId,
        conversationType: "direct",
        targetId: selectedUserId,
      },
      { $set: { deletedAt: null } },
    );

    const messages = await Message.find(messageQuery)
      .populate("replyTo", "text image senderId createdAt")
      .sort({ createdAt: 1 })
      .lean();

    const unseenMessages = messages.filter(
      (message) => String(message.receiverId) === String(myId) && !message.seen,
    );

    const deleteAt = new Date(Date.now() + MESSAGE_EXPIRATION_MS);

    await Message.updateMany(
      { senderId: selectedUserId, receiverId: myId, seen: false },
      {
        $set: {
          seen: true,
          seenAt: new Date(),
          deliveryStatus: "read",
          deleteAt,
        },
      },
    );

    unseenMessages.forEach((message) => {
      message.seen = true;
      message.seenAt = new Date();
      message.deliveryStatus = "read";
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
      message.seenAt = new Date();
      message.deliveryStatus = "read";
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

export const markMessageAsDelivered = async (req, res) => {
  try {
    const message = await Message.findOne({
      _id: req.params.id,
      receiverId: req.user._id,
    });

    if (!message) {
      return res.json({ success: false, message: "Message not found" });
    }

    if (message.deliveryStatus === "sent") {
      message.deliveryStatus = "delivered";
      message.deliveredAt = new Date();
      await message.save();
      emitToUser(message.senderId, "messageDelivered", {
        _id: String(message._id),
        deliveredAt: message.deliveredAt,
        deliveryStatus: "delivered",
      });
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
      { $set: { text } },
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

export const clearConversation = async (req, res) => {
  try {
    const targetId = req.params.id;
    await ConversationState.findOneAndUpdate(
      {
        userId: req.user._id,
        conversationType: "direct",
        targetId,
      },
      { $set: { clearedAt: new Date() } },
      { upsert: true, new: true },
    );

    res.json({ success: true });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

export const deleteConversation = async (req, res) => {
  try {
    const targetId = req.params.id;
    const clearedAt = new Date();
    await ConversationState.findOneAndUpdate(
      {
        userId: req.user._id,
        conversationType: "direct",
        targetId,
      },
      { $set: { clearedAt, deletedAt: clearedAt } },
      { upsert: true, new: true },
    );

    res.json({ success: true });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

// Send message to selected user
export const sendMessage = async (req, res) => {
  try {
    const { text, image, replyTo } = req.body;
    const receiverId = req.params.id;
    const senderId = req.user._id;
    const normalizedText = typeof text === "string" ? text : "";

    if (
      (!normalizedText.trim() && !image) ||
      normalizedText.length > 5000 ||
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

    const sender = await User.findById(senderId).select("blockedUsers").lean();
    const receiverUser = await User.findById(receiverId)
      .select("blockedUsers")
      .lean();
    if (
      sender?.blockedUsers?.some(
        (id) => String(id) === String(receiverId),
      ) ||
      receiverUser?.blockedUsers?.some(
        (id) => String(id) === String(senderId),
      )
    ) {
      return res.json({
        success: false,
        message: "You cannot send a message to this user",
      });
    }

    let replyToMessage;
    if (replyTo) {
      replyToMessage = await Message.findOne({
        _id: replyTo,
        $or: [
          { senderId, receiverId },
          { senderId: receiverId, receiverId: senderId },
        ],
      }).lean();
      if (!replyToMessage) {
        return res.json({
          success: false,
          message: "Reply message not found",
        });
      }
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
      text: normalizedText.trim() ? normalizedText : undefined,
      image: imageUrl,
      replyTo: replyToMessage?._id,
    });
    const populatedMessage = await Message.findById(newMessage._id)
      .populate("replyTo", "text image senderId createdAt")
      .lean();

    await ConversationState.bulkWrite([
      {
        updateOne: {
          filter: {
            userId: senderId,
            conversationType: "direct",
            targetId: receiverId,
          },
          update: {
            $set: { deletedAt: null, clearedAt: null },
          },
          upsert: true,
        },
      },
      {
        updateOne: {
          filter: {
            userId: receiverId,
            conversationType: "direct",
            targetId: senderId,
          },
          update: {
            $set: { deletedAt: null, clearedAt: null },
          },
          upsert: true,
        },
      },
    ]);

    // Emit the new message to the receiver's socket
    emitToUser(receiverId, "newMessage", populatedMessage);

    res.json({ success: true, newMessage: populatedMessage });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

export const reactToMessage = async (req, res) => {
  try {
    const { emoji } = req.body;
    if (typeof emoji !== "string" || !emoji.trim()) {
      return res.json({ success: false, message: "Emoji is required" });
    }

    const message = await Message.findOne({
      _id: req.params.id,
      $or: [{ senderId: req.user._id }, { receiverId: req.user._id }],
    });
    if (!message) {
      return res.json({ success: false, message: "Message not found" });
    }

    const userId = String(req.user._id);
    const existingReaction = message.reactions.find(
      (reaction) =>
        String(reaction.userId) === userId && reaction.emoji === emoji,
    );

    if (existingReaction) {
      message.reactions = message.reactions.filter(
        (reaction) =>
          !(
            String(reaction.userId) === userId &&
            reaction.emoji === emoji
          ),
      );
    } else {
      message.reactions.push({ userId: req.user._id, emoji });
    }

    await message.save();
    emitToUser(message.receiverId, "messageUpdated", message);
    emitToUser(message.senderId, "messageUpdated", message);
    res.json({ success: true, message });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};
