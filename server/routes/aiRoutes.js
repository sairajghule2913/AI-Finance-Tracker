const express = require("express");
const {
  getInsights,
  askAssistant,
  categorizeText,
} = require("../controllers/aiController");
const protect = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/insights", protect, getInsights);
router.post("/ask", protect, askAssistant);
router.post("/categorize", protect, categorizeText);

module.exports = router;
