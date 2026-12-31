import mongoose from "mongoose";

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    creationKey: {
      type: String,
      unique: true,
      sparse: true,
    },
  },
  { timestamps: true },
);

groupSchema.index({ members: 1, updatedAt: -1 });

const Group = mongoose.model("Group", groupSchema);

export default Group;
