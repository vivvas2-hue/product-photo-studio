const express = require("express");
const router = express.Router();

router.get("/config/status", (req, res) => {
  res.json({ hasApiKey: Boolean(process.env.OPENAI_API_KEY) });
});

module.exports = router;
