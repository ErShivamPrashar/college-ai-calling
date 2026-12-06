
const mongoose = require("mongoose");

const campaignSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true
    },

    message: {
      type: String,
      required: true
    },

    language: {
      type: String,
      default: "hi"
    },

    status: {
      type: String,
      enum: ["draft", "pending", "running", "completed", "paused", "failed"],
      default: "draft"
    },

    totalStudents: {
      type: Number,
      default: 0
    },

    completedCalls: {
      type: Number,
      default: 0
    },

    failedCalls: {
      type: Number,
      default: 0
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Campaign", campaignSchema);

