const mongoose = require("mongoose");

const conversationSchema = new mongoose.Schema(
  {
    conversationId: {
      type: String,
      required: true,
      unique: true
    },
    callStatus: String,
    callSuccessful: String,
    callDuration: Number,
    transcript: Array,
    transcriptSummary: String
  },
  { timestamps: true }
);

module.exports = mongoose.model("Conversation", conversationSchema);