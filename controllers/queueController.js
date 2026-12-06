
const Campaign = require("../models/Campaign");
const CallLog = require("../models/CallLog");
const sheets = require("../config/googleSheets");

// CREATE / SYNC CALLING QUEUE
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

    // READ GOOGLE SHEET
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
        ["pending", "completed"].includes(student.status)
      );

    const pendingStudents = students.filter(
      student => student.status === "pending"
    );

    if (pendingStudents.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No pending students found in Google Sheet"
      });
    }

    // GET EXISTING CALL LOGS
    const existingLogs = await CallLog.find({
      campaignId: campaign._id
    });

    const existingMap = new Map(
      existingLogs.map(log => [log.sheetRowNumber, log])
    );

    let addedCount = 0;
    let resetCount = 0;

    // SYNC PENDING STUDENTS
    for (const student of pendingStudents) {
      const existingLog = existingMap.get(student.rowNumber);

      if (existingLog) {
        existingLog.studentName = student.name;
        existingLog.mobile = student.mobile;

        // Reset only terminal statuses for testing.
        if (
          ["completed", "failed", "no_answer", "busy"].includes(
            existingLog.status
          )
        ) {
          existingLog.status = "pending";
          existingLog.callSid = undefined;
          existingLog.callDuration = undefined;
          existingLog.calledAt = undefined;

          await existingLog.save();
          resetCount++;
        }
      } else {
        await CallLog.create({
          campaignId: campaign._id,
          studentName: student.name,
          mobile: student.mobile,
          sheetRowNumber: student.rowNumber,
          status: "pending"
        });

        addedCount++;
      }
    }

    // UPDATE CAMPAIGN COUNTS
    const totalLogs = await CallLog.countDocuments({
      campaignId: campaign._id
    });

    const completedLogs = await CallLog.countDocuments({
      campaignId: campaign._id,
      status: "completed"
    });

    const failedLogs = await CallLog.countDocuments({
      campaignId: campaign._id,
      status: { $in: ["failed", "no_answer", "busy"] }
    });

    campaign.totalStudents = totalLogs;
    campaign.completedCalls = completedLogs;
    campaign.failedCalls = failedLogs;
    campaign.status = "pending";

    await campaign.save();

    return res.status(200).json({
      success: true,
      message: "Calling queue synchronized successfully",
      totalStudents: totalLogs,
      pendingStudents: pendingStudents.length,
      addedStudents: addedCount,
      resetStudents: resetCount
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


// GET CALLING QUEUE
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
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// GET NEXT PENDING STUDENT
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

    return res.json({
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
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// UPDATE CALL STATUS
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
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};
