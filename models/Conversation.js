
const mongoose = require("mongoose");

const conversationSchema = new mongoose.Schema(
  {
    conversationId: {
      type: String,
      required: true,
      unique: true
    },
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Campaign"
    },
    callLogId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CallLog"
    },
    callLogStatus: {
  type: String,
  enum: [
    "pending",
    "completed",
    "no_answer",
    "busy",
    "failed"
  ],
  default: "pending"
},
    studentName: String,
    callStatus: String,
    callSuccessful: String,
    callDuration: Number,
    transcript: Array,
    transcriptSummary: String
  },
  { timestamps: true }
);

module.exports = mongoose.model("Conversation", conversationSchema);
