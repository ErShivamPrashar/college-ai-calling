
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");

const {
  createCallingQueue,
  getCallingQueue,
  getNextStudent,
  claimNextStudent,
  updateCallStatus
} = require("../controllers/queueController");

router.post("/create", authMiddleware, createCallingQueue);

router.get("/next/:campaignId", authMiddleware, getNextStudent);

// Atomically claim the next available student
router.post("/claim/:campaignId", authMiddleware, claimNextStudent);

router.get("/:campaignId", authMiddleware, getCallingQueue);

router.patch(
  "/:campaignId/:callLogId/status",
  authMiddleware,
  updateCallStatus
);

module.exports = router;
