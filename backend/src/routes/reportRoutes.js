const express = require("express");
const router = express.Router();

const { generatePDFBuffer } = require("../services/pdfReportService");
const { uploadFileWithCategory } = require("../services/s3Service");
const {
  getDocumentForUser,
  normalizeVerdictBucket,
  saveReportMetadata,
} = require("../services/supabaseService");
const { getClaimRecordsForDocument } = require("../services/claimRecordService");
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

async function buildAuthoritativeReportData(input = {}, userId) {
  if (!input.document_id) {
    return input;
  }

  const document = await getDocumentForUser(input.document_id, userId);
  if (!document) {
    const error = new Error("Document not found");
    error.statusCode = 404;
    throw error;
  }

  const claims = await getClaimRecordsForDocument(input.document_id, userId);
  const counts = claims.reduce(
    (acc, claim) => {
      const bucket = normalizeVerdictBucket(claim.verdict);
      acc[bucket] += 1;
      return acc;
    },
    { safe: 0, risky: 0, uncertain: 0, error: 0 }
  );

  const results = claims.map((claim) => ({
    claim: claim.claim_text || null,
    verdict: claim.verdict || null,
    confidence: Number.isFinite(claim.confidence) ? claim.confidence : claim.metadata?.confidence_label || null,
    score: Number.isFinite(claim.score) ? claim.score : null,
    error: claim.metadata?.error || null,
    signals: {
      llm_score: Number.isFinite(claim.llm_score) ? claim.llm_score : null,
      similarity_score: Number.isFinite(claim.similarity_score) ? claim.similarity_score : null,
      external_score: Number.isFinite(claim.external_score) ? claim.external_score : null,
      contradiction_score: Number.isFinite(claim.contradiction_score) ? claim.contradiction_score : null,
    },
  }));

  const riskyClaims = results
    .filter((result) => normalizeVerdictBucket(result.verdict) === "risky")
    .slice(0, 5)
    .map((result) => ({
      claim: result.claim,
      verdict: result.verdict,
      score: result.score,
      confidence: result.confidence,
    }));

  return {
    ...input,
    document_id: input.document_id,
    file_name: document.file_name || input.file_name || "vericore-analysis.pdf",
    generated_at: input.generated_at || new Date().toISOString(),
    summary: {
      total_claims: claims.length,
      safe: counts.safe,
      risky: counts.risky,
      uncertain: counts.uncertain,
      errors: counts.error,
      processing_time_ms: Number.isFinite(document.processing_time_ms)
        ? document.processing_time_ms
        : null,
    },
    risky_claims: riskyClaims,
    results,
  };
}

router.post("/generate-report", supabaseAuth, async (req, res) => {
  try {
    const data = await buildAuthoritativeReportData(req.body || {}, req.user?.id);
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
    res.status(error.statusCode || 500).json({ error: error.statusCode === 404 ? "Document not found" : "Failed to generate PDF report" });
  }
});

// New endpoint: Store a report to cloud after generation
router.post("/store-report", supabaseAuth, async (req, res) => {
  try {
    const data = await buildAuthoritativeReportData(req.body || {}, req.user?.id);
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
    res.status(error.statusCode || 500).json({ error: error.statusCode === 404 ? "Document not found" : "Failed to store report" });
  }
});

module.exports = router;
