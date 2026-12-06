
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/db");

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "College AI Calling Backend Running"
  });
});

const authRoutes = require("./routes/authRoutes");

app.use("/api/auth", authRoutes);

const campaignRoutes = require("./routes/campaignRoutes");

app.use("/api/campaigns", campaignRoutes);

const studentRoutes = require("./routes/studentRoutes");

app.use("/api/students", studentRoutes);

const queueRoutes = require("./routes/queueRoutes");

app.use("/api/queue", queueRoutes);

const conversationRoutes = require("./routes/conversationRoutes");

app.use("/api/conversations", conversationRoutes);

const optOutRoutes = require("./routes/optOutRoutes");

app.use("/api/opt-out", optOutRoutes);







const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
};

startServer();
