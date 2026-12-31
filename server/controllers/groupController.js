import Group from "../models/Group.js";
import GroupMessage from "../models/GroupMessage.js";
import User from "../models/User.js";
import cloudinary from "../lib/cloudinary.js";
import { emitToGroup } from "../server.js";
import ConversationState from "../models/ConversationState.js";

const withGroupFlag = (group) => ({
  ...group,
  isGroup: true,
  profilePic: "",
});

const serializeMessage = (message) => ({
  ...message,
  senderId: String(message.senderId?._id || message.senderId),
  senderName: message.senderId?.fullName || message.senderName,
});

export const createGroup = async (req, res) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const memberIds = Array.isArray(req.body.memberIds)
      ? req.body.memberIds
      : [];
    const creationKey =
      typeof req.body.creationKey === "string"
        ? req.body.creationKey.trim().slice(0, 128)
        : "";

    if (creationKey) {
      const existingGroup = await Group.findOne({
        creationKey,
        createdBy: req.user._id,
      }).lean();
      if (existingGroup) {
        return res.json({
          success: true,
          group: withGroupFlag(existingGroup),
        });
      }
    }

    if (!name || name.length > 80) {
      return res.json({ success: false, message: "Group name is required" });
    }

    if (memberIds.length > 100) {
      return res.json({
        success: false,
        message: "A group can contain at most 100 selected members",
      });
    }

    const members = [
      ...new Set([String(req.user._id), ...memberIds.map(String)]),
    ];
    const validUsers = await User.find({ _id: { $in: members } })
      .select("_id")
      .lean();

    if (validUsers.length !== members.length) {
      return res.json({
        success: false,
        message: "One or more group members were not found",
      });
    }

    const group = await Group.create({
      name,
      members,
      createdBy: req.user._id,
      ...(creationKey ? { creationKey } : {}),
    });

    res.json({
      success: true,
      group: withGroupFlag(group.toObject()),
    });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

export const getGroups = async (req, res) => {
  try {
    const groups = await Group.find({ members: req.user._id })
      .sort({ updatedAt: -1 })
      .lean();

    res.json({
      success: true,
      groups: groups.map(withGroupFlag),
    });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

export const getGroupMessages = async (req, res) => {
  try {
    const group = await Group.exists({
      _id: req.params.id,
      members: req.user._id,
    });

    if (!group) {
      return res.json({
        success: false,
        message: "Group not found or you are not a member",
      });
    }

    const conversationState = await ConversationState.findOne({
      userId: req.user._id,
      conversationType: "group",
      targetId: req.params.id,
    }).lean();
    const messageQuery = { groupId: req.params.id };
    if (conversationState?.clearedAt) {
      messageQuery.createdAt = { $gt: conversationState.clearedAt };
    }

    const messages = await GroupMessage.find(messageQuery)
      .populate("senderId", "fullName")
      .sort({ createdAt: 1 })
      .lean();

    res.json({
      success: true,
      messages: messages.map(serializeMessage),
    });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

export const clearGroupConversation = async (req, res) => {
  try {
    const group = await Group.exists({
      _id: req.params.id,
      members: req.user._id,
    });
    if (!group) {
      return res.json({ success: false, message: "Group not found" });
    }

    await ConversationState.findOneAndUpdate(
      {
        userId: req.user._id,
        conversationType: "group",
        targetId: req.params.id,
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

export const leaveGroup = async (req, res) => {
  try {
    const group = await Group.findOneAndUpdate(
      { _id: req.params.id, members: req.user._id },
      { $pull: { members: req.user._id } },
      { new: true },
    );

    if (!group) {
      return res.json({ success: false, message: "Group not found" });
    }

    await ConversationState.deleteMany({
      userId: req.user._id,
      conversationType: "group",
      targetId: req.params.id,
    });

    res.json({ success: true });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

export const deleteGroup = async (req, res) => {
  try {
    const group = await Group.findOne({
      _id: req.params.id,
      members: req.user._id,
    }).lean();

    if (!group) {
      return res.json({ success: false, message: "Group not found" });
    }

    const isCreator =
      String(group.createdBy) === String(req.user._id);

    if (isCreator) {
      await Promise.all([
        Group.deleteOne({ _id: group._id }),
        GroupMessage.deleteMany({ groupId: group._id }),
        ConversationState.deleteMany({
          conversationType: "group",
          targetId: group._id,
        }),
      ]);
      emitToGroup(req.params.id, "groupDeleted", { _id: String(group._id) });
    } else {
      await Group.updateOne(
        { _id: group._id },
        { $pull: { members: req.user._id } },
      );
      await ConversationState.deleteMany({
        userId: req.user._id,
        conversationType: "group",
        targetId: group._id,
      });
      emitToGroup(req.params.id, "groupMemberLeft", {
        _id: String(group._id),
        userId: String(req.user._id),
      });
    }

    res.json({ success: true, deleted: isCreator });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

export const sendGroupMessage = async (req, res) => {
  try {
    const group = await Group.exists({
      _id: req.params.id,
      members: req.user._id,
    });

    if (!group) {
      return res.json({
        success: false,
        message: "Group not found or you are not a member",
      });
    }

    const text = typeof req.body.text === "string" ? req.body.text : "";
    const image = req.body.image;

    if (
      (!text.trim() && !image) ||
      text.length > 5000 ||
      (image && typeof image !== "string")
    ) {
      return res.json({
        success: false,
        message: "A text message or image is required",
      });
    }

    let imageUrl;
    if (image) {
      const uploadResponse = await cloudinary.uploader.upload(image, {
        folder: "ChatApp",
      });
      imageUrl = uploadResponse.secure_url;
    }

    const createdMessage = await GroupMessage.create({
      groupId: req.params.id,
      senderId: req.user._id,
      text: text.trim() ? text : undefined,
      image: imageUrl,
    });
    const message = {
      ...createdMessage.toObject(),
      senderId: String(createdMessage.senderId),
      senderName: req.user.fullName,
    };

    emitToGroup(req.params.id, "newGroupMessage", message);

    res.json({ success: true, newMessage: message });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};
