
const Campaign = require("../models/Campaign");
const CallLog = require("../models/CallLog");
const sheets = require("../config/googleSheets");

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

    if (campaign.status !== "draft") {
      return res.status(400).json({
        success: false,
        message: "Only draft campaigns can be queued"
      });
    }

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: process.env.GOOGLE_SHEET_ID,
      range: process.env.GOOGLE_SHEET_RANGE || "Sheet1!A:C"
    });

    const rows = response.data.values || [];

    const students = rows.slice(1)
      .map((row, index) => ({
        name: String(row[0] || "").trim(),
        mobile: String(row[1] || "").trim(),
        status: String(row[2] || "pending").trim().toLowerCase(),
        rowNumber: index + 2
      }))
      .filter(student =>
        student.name &&
        student.mobile &&
        student.status === "pending"
      );

    if (students.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No pending students found"
      });
    }

    const existingLogs = await CallLog.find({
      campaignId: campaign._id
    }).select("sheetRowNumber");

    const existingRows = new Set(
      existingLogs.map(log => log.sheetRowNumber)
    );

    const newStudents = students.filter(
      student => !existingRows.has(student.rowNumber)
    );

    if (newStudents.length === 0) {
      return res.status(409).json({
        success: false,
        message: "Calling queue already exists"
      });
    }

    const logs = newStudents.map(student => ({
      campaignId: campaign._id,
      studentName: student.name,
      mobile: student.mobile,
      sheetRowNumber: student.rowNumber,
      status: "pending"
    }));

    await CallLog.insertMany(logs);

    campaign.totalStudents = newStudents.length;
    campaign.status = "pending";
    await campaign.save();

    res.status(201).json({
      success: true,
      message: "Calling queue created successfully",
      totalStudents: newStudents.length
    });

  } catch (error) {
    console.error("Queue Error:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to create calling queue"
    });
  }
};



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

    res.json({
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
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};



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
      status: "pending"
    }).sort({ createdAt: 1 });

    if (!nextStudent) {
      return res.json({
        success: true,
        message: "All students have been processed",
        student: null
      });
    }

    res.json({
      success: true,
      message: "Next student found",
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
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};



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

    callLog.status = status;

    if (status === "initiated") {
      callLog.callAttempts += 1;
      callLog.calledAt = new Date();
    }

    if (callSid) {
      callLog.callSid = callSid;
    }

    if (Number.isFinite(callDuration) && callDuration >= 0) {
      callLog.callDuration = callDuration;
    }

    await callLog.save();

    const logs = await CallLog.find({
      campaignId: campaign._id
    });

    campaign.completedCalls = logs.filter(
      log => log.status === "completed"
    ).length;

    campaign.failedCalls = logs.filter(
      log => ["failed", "no_answer", "busy"].includes(log.status)
    ).length;

    await campaign.save();

    res.json({
      success: true,
      message: "Call status updated successfully",
      callLog
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


