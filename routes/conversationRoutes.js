const express = require("express");
const router = express.Router();

const {
  saveConversation
} = require("../controllers/conversationController");

router.post("/save", saveConversation);

module.exports = router;