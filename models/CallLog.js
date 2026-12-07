
const mongoose = require("mongoose");

const callLogSchema = new mongoose.Schema(
  {
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Campaign",
      required: true
    },

    studentName: {
      type: String,
      required: true
    },

    mobile: {
      type: String,
      required: true
    },

    sheetRowNumber: {
      type: Number,
      required: true
    },

    status: {
      type: String,
      enum: [
        "pending",
        "claimed",
        "initiated",
        "in_progress",
        "completed",
        "no_answer",
        "busy",
        "failed"
      ],
      default: "pending"
    },

    callAttempts: {
      type: Number,
      default: 0
    },

    callSid: String,
    conversationId: String,

    // ElevenLabs conversation data
    transcript: String,
    transcriptSummary: String,
    sentiment: String,
    callSuccessful: Boolean,
    disconnectionReason: String,

    claimedAt: Date,
    claimExpiresAt: Date,

    consent: {
      type: Boolean,
      default: false
    },

    optOut: {
      type: Boolean,
      default: false
    },

    calledAt: Date,
    callDuration: Number
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("CallLog", callLogSchema);
