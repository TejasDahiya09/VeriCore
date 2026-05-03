const express = require("express");
const router = express.Router();

const { generatePDFBuffer } = require("../services/pdfReportService");
const { uploadFileWithCategory } = require("../services/s3Service");
const { saveReportMetadata } = require("../services/supabaseService");
const supabaseAuth = require("../middleware/auth");

function parseBoolean(value, defaultValue = false) {
  if (value == null) {
    return defaultValue;
  }

  if (typeof value === "boolean") {
    return value;
  }

  const normalized = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) {
    return true;
  }
  if (["0", "false", "no", "off"].includes(normalized)) {
    return false;
  }

  return defaultValue;
}

router.post("/generate-report", supabaseAuth, async (req, res) => {
  try {
    const data = req.body || {};
    const pdfBuffer = await generatePDFBuffer(data);
    const reportName = `${String(data.file_name || "vericore-analysis").replace(/\.pdf$/i, "")}-vericore-report.pdf`;
    const storeReport = parseBoolean(data.store_report, false);

    let reportUpload = null;
    let reportMetadata = null;

    if (storeReport) {
      try {
        reportUpload = await uploadFileWithCategory(
          pdfBuffer,
          reportName,
          "application/pdf",
          "reports",
          data.document_id || undefined
        );
      } catch (storageErr) {
        console.warn(`[Report Route] Report upload skipped: ${storageErr.message}`);
      }

      try {
        reportMetadata = await saveReportMetadata({
          document_id: data.document_id || null,
          user_id: req.user?.id || null,
          report_url: reportUpload?.file_url || null,
        });
      } catch (metadataErr) {
        console.warn(`[Report Route] Report metadata skipped: ${metadataErr.message}`);
      }
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="vericore-report.pdf"');
    if (reportUpload || reportMetadata) {
      res.setHeader("X-VeriCore-Cloud", "enabled");
    }
    return res.send(pdfBuffer);
  } catch (error) {
    console.error("PDF report generation error:", error);
    res.status(500).json({ error: "Failed to generate PDF report" });
  }
});

// New endpoint: Store a report to cloud after generation
router.post("/store-report", supabaseAuth, async (req, res) => {
  try {
    const data = req.body || {};
    const pdfBuffer = await generatePDFBuffer(data);
    const reportName = `${String(data.file_name || "vericore-analysis").replace(/\.pdf$/i, "")}-vericore-report.pdf`;

    let reportUpload = null;
    let reportMetadata = null;

    try {
      reportUpload = await uploadFileWithCategory(
        pdfBuffer,
        reportName,
        "application/pdf",
        "reports",
        data.document_id || undefined
      );
    } catch (storageErr) {
      console.warn(`[Store Report Route] Upload failed: ${storageErr.message}`);
      return res.status(500).json({ error: "Failed to upload report to cloud storage" });
    }

    try {
      reportMetadata = await saveReportMetadata({
        document_id: data.document_id || null,
        user_id: req.user?.id || null,
        report_url: reportUpload?.file_url || null,
      });
    } catch (metadataErr) {
      console.warn(`[Store Report Route] Metadata save failed: ${metadataErr.message}`);
    }

    res.json({
      success: true,
      message: "Report stored to cloud successfully",
      report_url: reportUpload?.file_url || null,
      metadata: reportMetadata || {}
    });
  } catch (error) {
    console.error("Store report error:", error);
    res.status(500).json({ error: "Failed to store report" });
  }
});

module.exports = router;