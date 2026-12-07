
const express = require("express");
const mongoose = require("mongoose");
const { ElevenLabsClient } = require("@elevenlabs/elevenlabs-js");
const CallLog = require("../models/CallLog");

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

      // Verify HMAC signature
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

      // Transcript array to readable text
      const transcript = Array.isArray(data.transcript)
        ? data.transcript
            .map(item => `${item.role}: ${item.message || ""}`)
            .join("\n")
        : "";

      const analysis = data.analysis || {};
      const metadata = data.metadata || {};

      // Match only using a trusted CallLog ID or existing conversation ID
      const dynamicVariables =
        data.conversation_initiation_client_data?.dynamic_variables || {};

      const callLogId = dynamicVariables.call_log_id;

      let callLog = null;

      if (callLogId && mongoose.Types.ObjectId.isValid(callLogId)) {
        callLog = await CallLog.findById(callLogId);
      }

      if (!callLog) {
        callLog = await CallLog.findOne({ conversationId });
      }

      if (!callLog) {
        console.log("No matching CallLog:", conversationId);

        return res.status(200).json({
          success: true,
          message: "Webhook verified; no matching CallLog",
          conversationId
        });
      }

      // Save conversation details
      callLog.conversationId = conversationId;
      callLog.transcript = transcript;
      callLog.transcriptSummary = analysis.transcript_summary || "";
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

      if (data.status === "done") {
        callLog.status = "completed";
      }

      await callLog.save();

      console.log("CALL LOG UPDATED:", conversationId);

      return res.status(200).json({
        success: true,
        message: "CallLog updated successfully",
        conversationId
      });

    } catch (error) {
      console.error("ELEVENLABS WEBHOOK ERROR:", error.message);

      return res.status(500).json({
        success: false,
        message: "Webhook processing failed"
      });
    }
  }
);

module.exports = router;
