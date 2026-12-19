const express = require("express");
const router = express.Router();

const { getIntegrationStatus } = require("../config/integrations");
const supabaseAuth = require("../middleware/auth");

router.get("/integrations/health", supabaseAuth, (req, res) => {
  const status = getIntegrationStatus();

  res.status(200).json({
    status: "OK",
    integrations: status,
    ready: {
      file_storage: Boolean(status.s3.configured),
      metadata_store: Boolean(status.supabase.configured),
    },
  });
});

module.exports = router;
