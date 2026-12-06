
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");

const {
  getStudents,
  updateStudentStatus
} = require("../controllers/studentController");

router.get("/", authMiddleware, getStudents);
router.patch("/status", authMiddleware, updateStudentStatus);

module.exports = router;
