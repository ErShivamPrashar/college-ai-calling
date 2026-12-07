
const express = require("express");
const crypto = require("crypto");

const router = express.Router();

router.post(
  "/",
  express.text({ type: "application/json", limit: "10mb" }),
  async (req, res) => {
    try {
      const secret = process.env.ELEVENLABS_WEBHOOK_SECRET;
      const signature = req.headers["elevenlabs-signature"];
      const rawBody = req.body;

      if (!secret || !signature || typeof rawBody !== "string") {
        return res.status(400).json({
          success: false,
          message: "Webhook configuration or body missing"
        });
      }

      const parts = Object.fromEntries(
        signature.split(",").map((part) => {
          const [key, ...value] = part.trim().split("=");
          return [key, value.join("=")];
        })
      );

      const timestamp = parts.t;
      const receivedSignature = parts.v0;

      if (!timestamp || !receivedSignature) {
        return res.status(401).json({
          success: false,
          message: "Invalid signature format"
        });
      }

      const age = Math.abs(Date.now() / 1000 - Number(timestamp));

      if (!Number.isFinite(age) || age > 1800) {
        return res.status(401).json({
          success: false,
          message: "Webhook timestamp expired"
        });
      }

      const expectedSignature = crypto
        .createHmac("sha256", secret)
        .update(`${timestamp}.${rawBody}`)
        .digest("hex");

      const received = Buffer.from(receivedSignature, "hex");
      const expected = Buffer.from(expectedSignature, "hex");

      if (
        received.length !== expected.length ||
        !crypto.timingSafeEqual(received, expected)
      ) {
        return res.status(401).json({
          success: false,
          message: "Invalid ElevenLabs signature"
        });
      }

      const event = JSON.parse(rawBody);

      console.log("ELEVENLABS WEBHOOK VERIFIED:", event.type);

      return res.status(200).json({
        success: true,
        message: "ElevenLabs webhook verified",
        eventType: event.type
      });

    } catch (error) {
      console.error("ELEVENLABS WEBHOOK ERROR:", error.message);

      return res.status(400).json({
        success: false,
        message: "Webhook processing failed"
      });
    }
  }
);

module.exports = router;
