import { generateToken } from "../lib/utils.js";
import User from "../models/User.js";
import bcrypt from "bcryptjs";
import cloudinary from "../lib/cloudinary.js";
import Presence from "../models/Presence.js";

export const PRESENCE_TIMEOUT_MS = 45 * 1000;

// Signup a new user
export const signup = async (req, res) => {
  const { fullName, email, password, bio } = req.body;

  try {
    if (!fullName || !email || !password || !bio) {
      return res.json({ success: false, message: "Missing Details" });
    }

    const user = await User.findOne({ email });

    if (user) {
      return res.json({ success: false, message: "Account already exists" });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPasswod = await bcrypt.hash(password, salt);

    const newUser = await User.create({
      fullName,
      email,
      password: hashedPasswod,
      bio,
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
    const userData = await User.findOne({ email });

    if (!userData || typeof password !== "string") {
      return res.json({ success: false, message: "Invalid credentials" });
    }

    const isPasswordCorrect = await bcrypt.compare(password, userData.password);

    if (!isPasswordCorrect) {
      return res.json({ success: false, message: "Invalid credentials" });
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

    const userId = req.user._id;
    let updatedUser;

    if (!profilePic) {
      updatedUser = await User.findByIdAndUpdate(
        userId,
        { bio, fullName },
        { new: true },
      );
    } else {
      const upload = await cloudinary.uploader.upload(profilePic, {
        folder: "ChatApp",
      });

      updatedUser = await User.findByIdAndUpdate(
        userId,
        { profilePic: upload.secure_url, bio, fullName },
        { new: true },
      );
    }

    return res.json({ success: true, user: updatedUser });
  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};
