
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");

const {
  saveConversation,
  getConversations,
  getConversationById
} = require("../controllers/conversationController");

// n8n webhook
router.post("/save", saveConversation);

// Protected history APIs
router.get("/", authMiddleware, getConversations);
router.get("/:conversationId", authMiddleware, getConversationById);

module.exports = router;
