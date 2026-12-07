
const Campaign = require("../models/Campaign");
const CallLog = require("../models/CallLog");
const sheets = require("../config/googleSheets");

// ---------------- HELPERS ----------------

const normalize = (value) =>
  String(value ?? "").trim().toLowerCase();

const isYes = (value) =>
  ["yes", "true", "1", "y"].includes(normalize(value));

const getSheetTab = () => {
  const configuredRange =
    process.env.GOOGLE_SHEET_RANGE || "Sheet1!A:E";

  return configuredRange.split("!")[0] || "Sheet1";
};

const getSheetRowRange = (rowNumber) =>
  `${getSheetTab()}!A${rowNumber}:E${rowNumber}`;

// ---------------- N8N WEBHOOK ----------------

const triggerN8nWebhook = async (campaign) => {
  const webhookUrl = process.env.N8N_START_WEBHOOK_URL;
  const webhookSecret = process.env.N8N_WEBHOOK_SECRET;

  if (!webhookUrl || !webhookSecret) {
    throw new Error("n8n webhook configuration missing");
  }

  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-shivexa-secret": webhookSecret
    },
    body: JSON.stringify({
      campaign_id: campaign._id.toString(),
      campaign_title: campaign.title,
      message: campaign.message,
      language: campaign.language || "Hindi",
      source: "frontend"
    }),
    signal: AbortSignal.timeout(15000)
  });

  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(
      `n8n webhook failed: ${response.status} ${responseText}`
    );
  }

  console.log("N8N WEBHOOK SUCCESS:", responseText);

  return true;
};

// ---------------- CREATE / SYNC QUEUE ----------------

exports.createCallingQueue = async (req, res) => {
  try {
    const { campaignId } = req.body;

    if (!campaignId) {
      return res.status(400).json({
        success: false,
        message: "Campaign ID is required"
      });
    }

    const campaign = await Campaign.findOne({
      _id: campaignId,
      createdBy: req.user.id
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found"
      });
    }

    if (!["draft", "pending"].includes(campaign.status)) {
      return res.status(400).json({
        success: false,
        message: "Campaign cannot be queued in its current status"
      });
    }

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: process.env.GOOGLE_SHEET_ID,
      range: process.env.GOOGLE_SHEET_RANGE || "Sheet1!A:E"
    });

    const rows = response.data.values || [];

    let addedCount = 0;
    let skippedCount = 0;

    const skippedReasons = {
      wrongStatus: 0,
      noConsent: 0,
      optedOut: 0
    };

    const students = rows.slice(1).map((row, index) => ({
      name: String(row[0] || "").trim(),
      mobile: String(row[1] || "").trim(),
      status: normalize(row[2] || "pending"),
      consent: isYes(row[3]),
      optOut: isYes(row[4]),
      rowNumber: index + 2
    })).filter(student => student.name && student.mobile);

    for (const student of students) {
      const existingLog = await CallLog.findOne({
        campaignId: campaign._id,
        sheetRowNumber: student.rowNumber
      });

      if (existingLog) {
        existingLog.consent = student.consent;
        existingLog.optOut = student.optOut;

        if (existingLog.status === "pending") {
          existingLog.studentName = student.name;
          existingLog.mobile = student.mobile;
        }

        await existingLog.save();
        continue;
      }

      if (student.status !== "pending") {
        skippedReasons.wrongStatus++;
        skippedCount++;
        continue;
      }

      if (!student.consent) {
        skippedReasons.noConsent++;
        skippedCount++;
        continue;
      }

      if (student.optOut) {
        skippedReasons.optedOut++;
        skippedCount++;
        continue;
      }

      await CallLog.create({
        campaignId: campaign._id,
        studentName: student.name,
        mobile: student.mobile,
        sheetRowNumber: student.rowNumber,
        consent: student.consent,
        optOut: student.optOut,
        status: "pending"
      });

      addedCount++;
    }

    const totalLogs = await CallLog.countDocuments({
      campaignId: campaign._id
    });

    const pendingCount = await CallLog.countDocuments({
      campaignId: campaign._id,
      status: "pending",
      consent: true,
      optOut: false
    });

    const completedCount = await CallLog.countDocuments({
      campaignId: campaign._id,
      status: "completed"
    });

    const failedCount = await CallLog.countDocuments({
      campaignId: campaign._id,
      status: { $in: ["failed", "no_answer", "busy"] }
    });

    campaign.totalStudents = totalLogs;
    campaign.completedCalls = completedCount;
    campaign.failedCalls = failedCount;
    campaign.status = "pending";

    await campaign.save();

    // Trigger n8n only after successful queue synchronization.
    let webhookTriggered = false;
    let webhookError = null;

    if (pendingCount > 0) {
      try {
        webhookTriggered = await triggerN8nWebhook(campaign);
      } catch (error) {
        webhookError = error.message;
        console.error("N8N TRIGGER ERROR:", error.message);
      }
    }

    return res.status(200).json({
      success: true,
      message: "Calling queue synchronized successfully",
      webhookTriggered,
      webhookError,
      totalStudents: totalLogs,
      pendingStudents: pendingCount,
      addedStudents: addedCount,
      skippedStudents: skippedCount,
      skippedReasons,
      sheetStudentsRead: students.length
    });

  } catch (error) {
    console.error("Queue Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create calling queue",
      error: error.message
    });
  }
};

// ---------------- GET CALLING QUEUE ----------------

exports.getCallingQueue = async (req, res) => {
  try {
    const { campaignId } = req.params;

    const campaign = await Campaign.findOne({
      _id: campaignId,
      createdBy: req.user.id
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found"
      });
    }

    const logs = await CallLog.find({
      campaignId: campaign._id
    }).sort({ createdAt: 1 });

    return res.json({
      success: true,
      campaign: {
        id: campaign._id,
        title: campaign.title,
        message: campaign.message,
        status: campaign.status
      },
      total: logs.length,
      queue: logs
    });

  } catch (error) {
    console.error("Get Queue Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// ---------------- GET NEXT PENDING STUDENT ----------------

exports.getNextStudent = async (req, res) => {
  try {
    const { campaignId } = req.params;

    const campaign = await Campaign.findOne({
      _id: campaignId,
      createdBy: req.user.id
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found"
      });
    }

    const nextStudent = await CallLog.findOne({
      campaignId: campaign._id,
      status: "pending",
      consent: true,
      optOut: false
    }).sort({ createdAt: 1 });

    if (!nextStudent) {
      return res.json({
        success: true,
        message: "No eligible pending students found",
        student: null
      });
    }

    return res.json({
      success: true,
      message: "Next eligible student found",
      campaign: {
        id: campaign._id,
        title: campaign.title,
        message: campaign.message,
        language: campaign.language
      },
      student: {
        id: nextStudent._id,
        name: nextStudent.studentName,
        mobile: nextStudent.mobile,
        rowNumber: nextStudent.sheetRowNumber,
        status: nextStudent.status
      }
    });

  } catch (error) {
    console.error("Get Next Student Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// ---------------- CLAIM NEXT STUDENT ----------------

exports.claimNextStudent = async (req, res) => {
  try {
    const { campaignId } = req.params;

    const campaign = await Campaign.findOne({
      _id: campaignId,
      createdBy: req.user.id
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found"
      });
    }

    if (!["pending", "running"].includes(campaign.status)) {
      return res.status(400).json({
        success: false,
        message: "Campaign is not ready for processing"
      });
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 2 * 60 * 1000);

    const claimedStudent = await CallLog.findOneAndUpdate(
      {
        campaignId: campaign._id,
        consent: true,
        optOut: false,
        $or: [
          { status: "pending" },
          { status: "claimed", claimExpiresAt: { $lte: now } },
          { status: "claimed", claimExpiresAt: { $exists: false } }
        ]
      },
      {
        $set: {
          status: "claimed",
          claimedAt: now,
          claimExpiresAt: expiresAt
        }
      },
      {
        sort: { createdAt: 1 },
        new: true,
        runValidators: true
      }
    );

    if (!claimedStudent) {
      return res.json({
        success: true,
        message: "No eligible students available",
        student: null
      });
    }

    return res.json({
      success: true,
      message: "Student claimed successfully",
      campaign: {
        id: campaign._id,
        title: campaign.title,
        message: campaign.message,
        language: campaign.language
      },
      student: {
        id: claimedStudent._id,
        name: claimedStudent.studentName,
        mobile: claimedStudent.mobile,
        rowNumber: claimedStudent.sheetRowNumber,
        status: claimedStudent.status
      }
    });

  } catch (error) {
    console.error("Claim Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// ---------------- UPDATE CALL STATUS ----------------

exports.updateCallStatus = async (req, res) => {
  try {
    const { campaignId, callLogId } = req.params;
    const { status, callSid, callDuration } = req.body;

    const allowedStatuses = [
      "initiated",
      "in_progress",
      "completed",
      "no_answer",
      "busy",
      "failed"
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid call status"
      });
    }

    const campaign = await Campaign.findOne({
      _id: campaignId,
      createdBy: req.user.id
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found"
      });
    }

    const callLog = await CallLog.findOne({
      _id: callLogId,
      campaignId: campaign._id
    });

    if (!callLog) {
      return res.status(404).json({
        success: false,
        message: "Call record not found"
      });
    }

    const terminalStatuses = [
      "completed",
      "no_answer",
      "busy",
      "failed"
    ];

    if (terminalStatuses.includes(callLog.status)) {
      return res.json({
        success: true,
        message: "Call already processed",
        callLog
      });
    }

    if (status === "initiated" && callLog.status !== "claimed") {
      return res.status(409).json({
        success: false,
        message: "Student must be claimed before initiating"
      });
    }

    if (status === "in_progress" && callLog.status !== "initiated") {
      return res.status(409).json({
        success: false,
        message: "Call must be initiated first"
      });
    }

    if (
      terminalStatuses.includes(status) &&
      !["initiated", "in_progress"].includes(callLog.status)
    ) {
      return res.status(409).json({
        success: false,
        message: "Call must be initiated before completion"
      });
    }

    if (status === "initiated") {
      callLog.callAttempts += 1;
      callLog.calledAt = new Date();
    }

    callLog.status = status;
    callLog.claimExpiresAt = undefined;

    if (callSid) callLog.callSid = callSid;

    if (
      callDuration !== undefined &&
      Number.isFinite(Number(callDuration)) &&
      Number(callDuration) >= 0
    ) {
      callLog.callDuration = Number(callDuration);
    }

    await callLog.save();

    const completedCount = await CallLog.countDocuments({
      campaignId: campaign._id,
      status: "completed"
    });

    const failedCount = await CallLog.countDocuments({
      campaignId: campaign._id,
      status: { $in: ["failed", "no_answer", "busy"] }
    });

    campaign.completedCalls = completedCount;
    campaign.failedCalls = failedCount;

    await campaign.save();

    return res.json({
      success: true,
      message: "Call status updated successfully",
      callLog
    });

  } catch (error) {
    console.error("Update Call Status Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// ---------------- RELEASE CLAIMED STUDENT ----------------

exports.releaseClaimedStudent = async (req, res) => {
  try {
    const { campaignId, callLogId } = req.params;

    const campaign = await Campaign.findOne({
      _id: campaignId,
      createdBy: req.user.id
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found"
      });
    }

    const student = await CallLog.findOneAndUpdate(
      {
        _id: callLogId,
        campaignId: campaign._id,
        status: "claimed"
      },
      {
        $set: { status: "pending" },
        $unset: {
          claimedAt: 1,
          claimExpiresAt: 1
        }
      },
      { new: true }
    );

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Claimed student not found"
      });
    }

    return res.json({
      success: true,
      message: "Student released back to pending queue",
      student
    });

  } catch (error) {
    console.error("Release Student Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// ---------------- PRE-CALL CONSENT RECHECK ----------------

exports.preCallConsentCheck = async (req, res) => {
  try {
    const { campaignId, callLogId } = req.params;

    const campaign = await Campaign.findOne({
      _id: campaignId,
      createdBy: req.user.id
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: "Campaign not found"
      });
    }

    const callLog = await CallLog.findOne({
      _id: callLogId,
      campaignId: campaign._id
    });

    if (!callLog) {
      return res.status(404).json({
        success: false,
        message: "Call record not found"
      });
    }

    if (callLog.status !== "claimed") {
      return res.status(409).json({
        success: false,
        message: "Student must be claimed before consent check"
      });
    }

    const rowNumber = callLog.sheetRowNumber;

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: process.env.GOOGLE_SHEET_ID,
      range: getSheetRowRange(rowNumber)
    });

    const row = response.data.values?.[0] || [];

    const latestConsent = isYes(row[3]);
    const latestOptOut = isYes(row[4]);

    callLog.consent = latestConsent;
    callLog.optOut = latestOptOut;

    if (!latestConsent || latestOptOut) {
      callLog.status = "pending";
      callLog.claimedAt = undefined;
      callLog.claimExpiresAt = undefined;

      await callLog.save();

      return res.status(200).json({
        success: true,
        eligible: false,
        message: "Call blocked: consent missing or student opted out"
      });
    }

    await callLog.save();

    return res.status(200).json({
      success: true,
      eligible: true,
      message: "Consent verified. Student is eligible for calling",
      student: {
        id: callLog._id,
        name: callLog.studentName,
        status: callLog.status
      }
    });

  } catch (error) {
    console.error("Pre-Call Consent Check Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to verify student consent",
      error: error.message
    });
  }
};
