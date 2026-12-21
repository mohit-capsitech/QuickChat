import mongoose from "mongoose";

const presenceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    socketIds: [{ type: String }],
    lastSeenAt: { type: Date, required: true },
  },
  { timestamps: true },
);

presenceSchema.index({ lastSeenAt: 1 }, { expireAfterSeconds: 45 });

const Presence = mongoose.model("Presence", presenceSchema);

export default Presence;
