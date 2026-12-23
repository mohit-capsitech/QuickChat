import mongoose from "mongoose";

const conversationStateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    conversationType: {
      type: String,
      enum: ["direct", "group"],
      required: true,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    clearedAt: { type: Date },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

conversationStateSchema.index(
  { userId: 1, conversationType: 1, targetId: 1 },
  { unique: true },
);

const ConversationState = mongoose.model(
  "ConversationState",
  conversationStateSchema,
);

export default ConversationState;
