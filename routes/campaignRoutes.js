
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");

const {
  createCampaign,
  getCampaigns,
  getCampaignById,
  startCampaign
} = require("../controllers/campaignController");

router.post("/", authMiddleware, createCampaign);
router.get("/", authMiddleware, getCampaigns);

// Start campaign - must be before GET /:id
router.post("/:id/start", authMiddleware, startCampaign);

router.get("/:id", authMiddleware, getCampaignById);

module.exports = router;
