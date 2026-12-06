
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");

const {
  createCallingQueue,
  getCallingQueue,
  getNextStudent,
  updateCallStatus
} = require("../controllers/queueController");


router.post("/create", authMiddleware, createCallingQueue);
router.get("/next/:campaignId", authMiddleware, getNextStudent);

router.get("/:campaignId", authMiddleware, getCallingQueue);

router.patch(
  "/:campaignId/:callLogId/status",
  authMiddleware,
  updateCallStatus
);

module.exports = router;
