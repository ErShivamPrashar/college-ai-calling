
const Campaign = require("../models/Campaign");

// CREATE CAMPAIGN
exports.createCampaign = async (req, res) => {
  try {
    const { title, message, language } = req.body;

    if (!title || !message) {
      return res.status(400).json({
        success: false,
        message: "Title and message are required"
      });
    }

    const campaign = await Campaign.create({
      title,
      message,
      language: language || "hi",
      status: "draft",
      createdBy: req.user.id
    });

    res.status(201).json({
      success: true,
      message: "Campaign created successfully",
      campaign
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// GET ALL CAMPAIGNS
exports.getCampaigns = async (req, res) => {
  try {
    const campaigns = await Campaign.find({
      createdBy: req.user.id
    }).sort({ createdAt: -1 });

    res.json({
      success: true,
      total: campaigns.length,
      campaigns
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// GET SINGLE CAMPAIGN
exports.getCampaignById = async (req, res) => {
  try {
    const campaign = await Campaign.findOne({
      _id: req.params.id,
      createdBy: req.user.id
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found"
      });
    }

    res.json({
      success: true,
      campaign
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};
