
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
      { new: true, upsert: true }
    );

    res.json({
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

// Get all conversations
exports.getConversations = async (req, res) => {
  try {
    const conversations = await Conversation.find()
      .sort({ createdAt: -1 })
      .limit(100);

    res.json({
      success: true,
      total: conversations.length,
      conversations
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Get single conversation
exports.getConversationById = async (req, res) => {
  try {
    const conversation = await Conversation.findOne({
      conversationId: req.params.conversationId
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found"
      });
    }

    res.json({ success: true, conversation });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};
