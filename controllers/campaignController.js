
const axios = require("axios");
const Campaign = require("../models/Campaign");
const CallLog = require("../models/CallLog");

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

// START CAMPAIGN - SECURE N8N TRIGGER
exports.startCampaign = async (req, res) => {
  let lockedCampaign = null;

  try {
    const { id } = req.params;

    if (!process.env.N8N_START_WEBHOOK_URL ||
        !process.env.N8N_WEBHOOK_SECRET) {
      return res.status(503).json({
        success: false,
        message: "N8N webhook configuration is missing"
      });
    }

    const campaign = await Campaign.findOne({
      _id: id,
      createdBy: req.user.id
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found"
      });
    }

    if (!["draft", "pending"].includes(campaign.status)) {
      return res.status(409).json({
        success: false,
        message: `Campaign cannot start from status: ${campaign.status}`
      });
    }

    const pendingCount = await CallLog.countDocuments({
      campaignId: campaign._id,
      status: "pending",
      consent: true,
      optOut: false
    });

    if (pendingCount === 0) {
      return res.status(400).json({
        success: false,
        message: "No eligible students in calling queue. Prepare queue first."
      });
    }

    // Atomic lock prevents duplicate campaign starts
    lockedCampaign = await Campaign.findOneAndUpdate(
      {
        _id: campaign._id,
        createdBy: req.user.id,
        status: { $in: ["draft", "pending"] }
      },
      {
        $set: { status: "running" }
      },
      { new: true }
    );

    if (!lockedCampaign) {
      return res.status(409).json({
        success: false,
        message: "Campaign is already running or cannot be started"
      });
    }

    const webhookResponse = await axios.post(
      process.env.N8N_START_WEBHOOK_URL,
      {
        campaign_id: lockedCampaign._id.toString()
      },
      {
        headers: {
          "Content-Type": "application/json",
          "x-shivexa-secret": process.env.N8N_WEBHOOK_SECRET
        },
        timeout: 15000
      }
    );

    return res.status(200).json({
      success: true,
      message: "Campaign start request sent to n8n",
      campaignId: lockedCampaign._id,
      pendingStudents: pendingCount,
      n8nStatus: webhookResponse.status
    });

  } catch (error) {
    // Roll back status if webhook trigger fails
    if (lockedCampaign) {
      await Campaign.updateOne(
        {
          _id: lockedCampaign._id,
          status: "running"
        },
        {
          $set: { status: "draft" }
        }
      );
    }

    return res.status(500).json({
      success: false,
      message: "Could not start campaign",
      error: error.response?.data?.message || error.message
    });
  }
};
