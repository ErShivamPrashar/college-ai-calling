
const express = require("express");
const router = express.Router();

const {
  optOutStudent
} = require("../controllers/optOutController");

router.post("/", optOutStudent);

module.exports = router;
