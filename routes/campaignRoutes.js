
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");

const {
  createCampaign,
  getCampaigns,
  getCampaignById
} = require("../controllers/campaignController");

router.post("/", authMiddleware, createCampaign);
router.get("/", authMiddleware, getCampaigns);
router.get("/:id", authMiddleware, getCampaignById);

module.exports = router;
