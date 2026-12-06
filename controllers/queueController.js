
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

    // Ignore duplicate terminal webhook updates
    if (terminalStatuses.includes(callLog.status)) {
      return res.json({
        success: true,
        message: "Call already processed",
        callLog
      });
    }

    if (
      status === "initiated" &&
      callLog.status !== "claimed"
    ) {
      return res.status(409).json({
        success: false,
        message: "Student must be claimed before initiating"
      });
    }

    if (
      status === "in_progress" &&
      callLog.status !== "initiated"
    ) {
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
    console.error("Update Call Status Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};
