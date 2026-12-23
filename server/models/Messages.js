import mongoose from "mongoose";

export const MESSAGE_EXPIRATION_MS = 10 * 60 * 1000;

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
    replyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },
    reactions: [
      {
        userId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        emoji: { type: String, required: true },
      },
    ],
    seen: { type: Boolean, default: false },
    seenAt: { type: Date },
    deliveryStatus: {
      type: String,
      enum: ["sent", "delivered", "read"],
      default: "sent",
    },
    deliveredAt: { type: Date },
    deleteAt: { type: Date },
  },
  { timestamps: true }
);

messageSchema.index({ deleteAt: 1 }, { expireAfterSeconds: 0 });
messageSchema.index({ senderId: 1, receiverId: 1, createdAt: 1 });
messageSchema.index({ receiverId: 1, seen: 1, senderId: 1 });
messageSchema.index({ replyTo: 1 });

const Message = mongoose.model("Message", messageSchema);

export default Message;
