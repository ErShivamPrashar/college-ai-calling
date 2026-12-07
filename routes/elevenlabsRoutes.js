
const express = require("express");
const mongoose = require("mongoose");
const { ElevenLabsClient } = require("@elevenlabs/elevenlabs-js");

const CallLog = require("../models/CallLog");
const sheets = require("../config/googleSheets");

const router = express.Router();

const elevenlabs = new ElevenLabsClient({
  apiKey: process.env.ELEVENLABS_API_KEY
});

router.post(
  "/",
  express.text({ type: "application/json", limit: "10mb" }),
  async (req, res) => {
    try {
      const secret = process.env.ELEVENLABS_WEBHOOK_SECRET;
      const signature = req.headers["elevenlabs-signature"];

      if (!secret || !signature || typeof req.body !== "string") {
        return res.status(400).json({
          success: false,
          message: "Webhook configuration or body missing"
        });
      }

      // Verify ElevenLabs webhook signature
      const event = await elevenlabs.webhooks.constructEvent(
        req.body,
        signature,
        secret
      );

      console.log("ELEVENLABS WEBHOOK VERIFIED:", event.type);

      if (event.type !== "post_call_transcription") {
        return res.status(200).json({
          success: true,
          message: "Event received"
        });
      }

      const data = event.data || {};
      const conversationId = data.conversation_id;

      if (!conversationId) {
        return res.status(200).json({
          success: true,
          message: "Conversation ID missing"
        });
      }

      // Prepare transcript
      const transcript = Array.isArray(data.transcript)
        ? data.transcript
            .map(item => `${item.role}: ${item.message || ""}`)
            .join("\n")
        : "";

      const analysis = data.analysis || {};
      const metadata = data.metadata || {};

      // Get CallLog ID from dynamic variables
      const dynamicVariables =
        data.conversation_initiation_client_data?.dynamic_variables || {};

      const callLogId = dynamicVariables.call_log_id;

      let callLog = null;

      if (
        callLogId &&
        mongoose.Types.ObjectId.isValid(callLogId)
      ) {
        callLog = await CallLog.findById(callLogId);
      }

      if (!callLog) {
        callLog = await CallLog.findOne({ conversationId });
      }

      if (!callLog) {
        console.log("No matching CallLog:", conversationId);

        return res.status(200).json({
          success: true,
          message: "No matching CallLog",
          conversationId
        });
      }

      // Save ElevenLabs conversation details
      callLog.conversationId = conversationId;
      callLog.transcript = transcript;
      callLog.transcriptSummary =
        analysis.transcript_summary || "";

      callLog.callSuccessful =
        analysis.call_successful === "success";

      if (typeof metadata.call_duration_secs === "number") {
        callLog.callDuration = metadata.call_duration_secs;
      }

      if (typeof metadata.start_time_unix_secs === "number") {
        callLog.calledAt = new Date(
          metadata.start_time_unix_secs * 1000
        );
      }

      // Update status after completed conversation
      if (data.status === "done") {
        callLog.status = "completed";
      }

      // Save MongoDB
      await callLog.save();

      console.log("CALL LOG UPDATED:", conversationId);

      // Update same student row in Google Sheets
      const spreadsheetId = process.env.GOOGLE_SHEET_ID;

      if (!spreadsheetId) {
        throw new Error("GOOGLE_SHEET_ID is missing");
      }

      if (!callLog.sheetRowNumber) {
        throw new Error("Student sheet row number is missing");
      }

      const sheetStatus = {
        pending: "Pending",
        claimed: "Claimed",
        initiated: "Initiated",
        in_progress: "In Progress",
        completed: "Completed",
        no_answer: "No Answer",
        busy: "Busy",
        failed: "Failed"
      };

      const displayStatus =
        sheetStatus[callLog.status] || callLog.status;

      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `Sheet1!C${callLog.sheetRowNumber}`,
        valueInputOption: "RAW",
        requestBody: {
          values: [[displayStatus]]
        }
      });

      console.log(
        "GOOGLE SHEET STATUS UPDATED:",
        callLog.studentName,
        displayStatus
      );

      return res.status(200).json({
        success: true,
        message: "CallLog and Google Sheet updated successfully",
        student: callLog.studentName,
        status: callLog.status,
        sheetRowNumber: callLog.sheetRowNumber
      });

    } catch (error) {
      console.error(
        "ELEVENLABS WEBHOOK ERROR:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Webhook processing failed"
      });
    }
  }
);

module.exports = router;
