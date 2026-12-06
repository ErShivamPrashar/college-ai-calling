const Conversation = require("../models/Conversation");

exports.saveConversation = async (req, res) => {
  try {
    const {
      conversation_id,
      call_status,
      call_duration_secs,
      transcript,
      call_successful,
      transcript_summary
    } = req.body;

    if (!conversation_id) {
      return res.status(400).json({
        success: false,
        message: "Conversation ID is required"
      });
    }

    const conversation = await Conversation.findOneAndUpdate(
      { conversationId: conversation_id },
      {
        conversationId: conversation_id,
        callStatus: call_status,
        callSuccessful: call_successful,
        callDuration: call_duration_secs,
        transcript: transcript || [],
        transcriptSummary: transcript_summary
      },
      { new: true, upsert: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: "Conversation saved successfully",
      conversation
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};