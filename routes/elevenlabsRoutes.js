
const express = require("express");

const router = express.Router();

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

      const { ElevenLabsClient } = await import("@elevenlabs/elevenlabs-js");
      const elevenlabs = new ElevenLabsClient();

      const event = await elevenlabs.webhooks.constructEvent(
        req.body,
        signature,
        secret
      );

      console.log("ELEVENLABS WEBHOOK VERIFIED:", event.type);

      if (event.type === "post_call_transcription") {
        console.log(
          "Conversation ID:",
          event.data?.conversation_id || "Not available"
        );
      }

      return res.status(200).json({
        success: true,
        message: "ElevenLabs webhook verified",
        eventType: event.type
      });

    } catch (error) {
      console.error("ELEVENLABS WEBHOOK VERIFICATION FAILED:", error.message);

      return res.status(401).json({
        success: false,
        message: "Webhook signature verification failed"
      });
    }
  }
);

module.exports = router;
