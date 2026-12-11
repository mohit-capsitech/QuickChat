import mongoose from "mongoose";

export const MESSAGE_EXPIRATION_MS = 15 * 60 * 1000;

const messageSchema = new mongoose.Schema(
  {
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    receiverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    text: { type: String },
    image: { type: String },
    seen: { type: Boolean, default: false },
    deleteAt: { type: Date },
  },
  { timestamps: true }
);

messageSchema.index({ deleteAt: 1 }, { expireAfterSeconds: 0 });
messageSchema.index({ senderId: 1, receiverId: 1, createdAt: 1 });
messageSchema.index({ receiverId: 1, seen: 1, senderId: 1 });

const Message = mongoose.model("Message", messageSchema);

export default Message;
