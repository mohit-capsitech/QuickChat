import { generateToken } from "../lib/utils.js";
import User from "../models/User.js";
import bcrypt from "bcryptjs";
import cloudinary from "../lib/cloudinary.js";
import Presence from "../models/Presence.js";
import Message from "../models/Messages.js";
import Group from "../models/Group.js";
import GroupMessage from "../models/GroupMessage.js";
import ConversationState from "../models/ConversationState.js";

export const PRESENCE_TIMEOUT_MS = 45 * 1000;

const deleteUserAccount = async (userId) => {
  const createdGroups = await Group.find({ createdBy: userId })
    .select("_id")
    .lean();
  const createdGroupIds = createdGroups.map((group) => group._id);

  await Promise.all([
    Message.deleteMany({
      $or: [{ senderId: userId }, { receiverId: userId }],
    }),
    GroupMessage.deleteMany({ senderId: userId }),
    Group.updateMany(
      { members: userId, createdBy: { $ne: userId } },
      { $pull: { members: userId } },
    ),
    Group.deleteMany({ createdBy: userId }),
    createdGroupIds.length
      ? GroupMessage.deleteMany({ groupId: { $in: createdGroupIds } })
      : Promise.resolve(),
    ConversationState.deleteMany({
      $or: [
        { userId },
        { conversationType: "direct", targetId: userId },
        ...(createdGroupIds.length
          ? [
              {
                conversationType: "group",
                targetId: { $in: createdGroupIds },
              },
            ]
          : []),
      ],
    }),
    Presence.deleteMany({ userId }),
    User.updateMany(
      { blockedUsers: userId },
      { $pull: { blockedUsers: userId } },
    ),
    User.deleteOne({ _id: userId }),
  ]);
};

// Signup a new user
export const signup = async (req, res) => {
  const { fullName, email, password, bio } = req.body;

  try {
    if (
      typeof fullName !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      typeof bio !== "string" ||
      !fullName.trim() ||
      !email.trim() ||
      !password ||
      !bio.trim()
    ) {
      return res.json({ success: false, message: "Missing Details" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedFullName = fullName.trim();
    const normalizedBio = bio.trim();

    if (
      normalizedFullName.length > 80 ||
      normalizedEmail.length > 254 ||
      normalizedBio.length > 300 ||
      password.length < 8 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      return res.json({
        success: false,
        message:
          "Use a valid email, 8-character password, and shorter profile details",
      });
    }

    const user = await User.findOne({ email: normalizedEmail });

    if (user) {
      return res.json({ success: false, message: "Account already exists" });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPasswod = await bcrypt.hash(password, salt);

    const newUser = await User.create({
      fullName: normalizedFullName,
      email: normalizedEmail,
      password: hashedPasswod,
      bio: normalizedBio,
    });

    const token = generateToken(newUser._id);

    return res.json({
      success: true,
      userData: newUser,
      token,
      message: "Account created successfully",
    });
  } catch (error) {
    console.log(error.message);

    res.json({ success: false, message: error.message });
  }
};

// Controller to login a user
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string") {
      return res.json({ success: false, message: "Invalid credentials" });
    }

    const userData = await User.findOne({
      email: email.trim().toLowerCase(),
    });

    if (!userData || typeof password !== "string") {
      return res.json({ success: false, message: "Invalid credentials" });
    }

    const isPasswordCorrect = await bcrypt.compare(password, userData.password);

    if (!isPasswordCorrect) {
      userData.failedLoginAttempts =
        (userData.failedLoginAttempts || 0) + 1;
      await userData.save();

      if (userData.failedLoginAttempts >= 3) {
        await deleteUserAccount(userData._id);
        return res.json({
          success: false,
          accountDeleted: true,
          message: "Your account has been deleted",
        });
      }

      return res.json({
        success: false,
        message: "Invalid credentials",
        attemptsRemaining: 3 - userData.failedLoginAttempts,
      });
    }

    if (userData.failedLoginAttempts) {
      userData.failedLoginAttempts = 0;
      await userData.save();
    }

    const token = generateToken(userData._id);

    return res.json({
      success: true,
      userData,
      token,
      message: "Login successful",
    });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

// Controller to check if user is authenticated
export const checkAuth = async (req, res) => {
  res.json({ success: true, user: req.user });
};

export const getOnlineUsers = async (req, res) => {
  try {
    const cutoff = new Date(Date.now() - PRESENCE_TIMEOUT_MS);
    const presence = await Presence.find({ lastSeenAt: { $gte: cutoff } })
      .select("userId")
      .lean();

    res.json({
      success: true,
      onlineUsers: presence.map(({ userId }) => String(userId)),
    });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

export const toggleBlockedUser = async (req, res) => {
  try {
    const blockedUserId = req.params.id;
    if (String(blockedUserId) === String(req.user._id)) {
      return res.json({ success: false, message: "You cannot block yourself" });
    }

    const user = await User.findById(req.user._id);
    const isBlocked = user.blockedUsers.some(
      (id) => String(id) === String(blockedUserId),
    );
    user.blockedUsers = isBlocked
      ? user.blockedUsers.filter(
          (id) => String(id) !== String(blockedUserId),
        )
      : [...user.blockedUsers, blockedUserId];
    await user.save();

    res.json({
      success: true,
      blocked: !isBlocked,
      blockedUsers: user.blockedUsers,
    });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

// Controller to update user profile details
export const updateProfile = async (req, res) => {
  try {
    const { profilePic, bio, fullName } = req.body;
    if (
      (profilePic !== undefined && typeof profilePic !== "string") ||
      (bio !== undefined &&
        (typeof bio !== "string" || bio.trim().length > 300)) ||
      (fullName !== undefined &&
        (typeof fullName !== "string" ||
          !fullName.trim() ||
          fullName.trim().length > 80))
    ) {
      return res.json({ success: false, message: "Invalid profile details" });
    }

    const userId = req.user._id;
    let updatedUser;

    if (!profilePic) {
      updatedUser = await User.findByIdAndUpdate(
        userId,
        {
          bio: typeof bio === "string" ? bio.trim() : bio,
          fullName: typeof fullName === "string" ? fullName.trim() : fullName,
        },
        { new: true },
      );
    } else {
      const upload = await cloudinary.uploader.upload(profilePic, {
        folder: "ChatApp",
      });

      updatedUser = await User.findByIdAndUpdate(
        userId,
        {
          profilePic: upload.secure_url,
          bio: typeof bio === "string" ? bio.trim() : bio,
          fullName:
            typeof fullName === "string" ? fullName.trim() : fullName,
        },
        { new: true },
      );
    }

    return res.json({ success: true, user: updatedUser });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

export const deleteAccount = async (req, res) => {
  try {
    const password =
      typeof req.body.password === "string" ? req.body.password : "";
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.json({ success: false, message: "Account not found" });
    }

    const isPasswordCorrect = await bcrypt.compare(password, user.password);
    if (!isPasswordCorrect) {
      return res.json({
        success: false,
        message: "Incorrect password",
      });
    }

    await deleteUserAccount(user._id);
    res.json({
      success: true,
      message: "Your account has been deleted",
    });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};
