const express = require("express");
const path = require("path");
const router = express.Router();
const { randomUUID } = require("crypto");
const upload = require("../middleware/upload");
const supabaseAuth = require("../middleware/auth");

const {
  extractTextFromPDF,
  splitIntoSentences,
} = require("../services/documentService");

const { detectClaimsHybrid, detectionModes } = require("../services/hybridClaimDetectionService");
// const { getAPIStats } = require("../services/aiClaimDetectionService");
const { verifyBatch } = require("../services/batchVerificationService");
const { generatePDFBuffer } = require("../services/pdfReportService");
const { uploadFileWithCategory } = require("../services/s3Service");
const {
  upsertJob,
  getJob,
  completeJob,
  failJob,
} = require("../services/uploadProgressService");
const {
  insertDocument,
  updateDocumentCounts,
  saveReportMetadata,
  normalizeVerdictBucket,
  attachDocumentMetadata,
} = require("../services/supabaseService");
const {
  saveClaimRecords,
} = require("../services/claimRecordService");
const { detectClauseRisks } = require("../services/riskDetectionService");
const { analyzeClauseCompleteness } = require("../services/clauseCompletenessService");
const { calculateContractHealth } = require("../services/contractHealthService");
const { generateClaimRecommendations, generateDocumentRecommendations } = require("../services/recommendationService");

// 🔐 Safety caps
const MAX_CLAIMS_DEFAULT = 25;
const MAX_CLAIMS_HARD_LIMIT = 100;

function buildSummary(results, sentencesLength, processingTimeMs) {
  const verdictCounts = {
    safe: 0,
    risky: 0,
    uncertain: 0,
    error: 0,
  };

  results.forEach((result) => {
    if (result.error || result.verdict === "ERROR") {
      verdictCounts.error += 1;
    } else {
      verdictCounts[normalizeVerdictBucket(result.verdict)] += 1;
    }
  });

  return {
    total_sentences: sentencesLength,
    total_claims: results.length,
    safe: verdictCounts.safe,
    risky: verdictCounts.risky,
    uncertain: verdictCounts.uncertain,
    errors: verdictCounts.error,
    processing_time_ms: processingTimeMs,
  };
}

function buildRiskyClaims(results) {
  return results
    .filter((r) => normalizeVerdictBucket(r.verdict) === "risky")
    .sort((a, b) => (a.score || 1) - (b.score || 1))
    .slice(0, 5)
    .map((r) => ({
      claim: r.claim,
      verdict: r.verdict,
      score: r.score,
      confidence: r.confidence,
    }));
}

function buildClaimRows(results, documentId, userId) {
  return results.map((result) => {
    const claimText = result.claim || "";
    const riskAnalysis = Array.isArray(result.risks)
      ? { risks: result.risks }
      : detectClauseRisks(claimText);
    const recommendations = generateClaimRecommendations({
      ...result,
      claim_text: claimText,
      risks: riskAnalysis.risks,
    }).recommendations;

    return {
      document_id: documentId,
      user_id: userId || null,
      claim_text: claimText || null,
      verdict: result.verdict || null,
      confidence: Number.isFinite(result.confidence) ? result.confidence : null,
      confidence_label: typeof result.confidence === "string" ? result.confidence : null,
      score: Number.isFinite(result.score) ? result.score : null,
      llm_score: Number.isFinite(result.signals?.llm_score) ? result.signals.llm_score : null,
      similarity_score: Number.isFinite(result.signals?.similarity_score) ? result.signals.similarity_score : null,
      external_score: Number.isFinite(result.signals?.external_score) ? result.signals.external_score : null,
      contradiction_score: Number.isFinite(result.signals?.contradiction_score) ? result.signals.contradiction_score : null,
      verdict_label: result.verdict_label || null,
      legal_match_quality: result.legal_match_quality || null,
      evidence_strength: result.evidence_strength || null,
      risk: result.risk || null,
      risks: riskAnalysis.risks,
      recommendations,
      summary: result.summary || null,
      reasons: Array.isArray(result.reasons) ? result.reasons : [],
      legal_references: Array.isArray(result.legal_references) ? result.legal_references : [],
      relevant_laws: Array.isArray(result.relevant_laws) ? result.relevant_laws : [],
      legal_reasoning: result.legal_reasoning || "",
      plain_english_explanation: result.plain_english_explanation || "",
      matched_sections: Array.isArray(result.matched_sections) ? result.matched_sections : [],
      confidence_explanation: result.confidence_explanation || "",
      retrieval_explanations: Array.isArray(result.retrieval_explanations) ? result.retrieval_explanations : [],
      error: result.error || null,
      error_code: result.error_code || null,
      status_code: result.status_code || null,
    };
  });
}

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

router.get("/sample-upload-test", supabaseAuth, async (req, res) => {
  const sampleFilePath = path.join(__dirname, "..", "..", "..", "practical-claims.pdf");

  res.download(sampleFilePath, "vericore-sample-claims.pdf", (error) => {
    if (error && !res.headersSent) {
      console.error("[Sample Upload Test] Failed to send sample PDF:", error.message);
      res.status(500).json({ error: "Failed to load sample PDF" });
    }
  });
});

router.post("/verify-document", supabaseAuth, upload.single("file"), async (req, res) => {
  const startTime = Date.now();
  let filePath = null;
  let sourceUpload = null;
  let documentRecord = null;
  let claimInsertResult = null;
  let reportUpload = null;
  let reportRecord = null;
  const cloudWarnings = [];
  const pipelineWarnings = [];
  let documentId = null;
  const jobId = req.get("x-vericore-job-id") || req.body?.job_id || randomUUID();
  const storeSourceFile = parseBoolean(req.body?.store_source_file, false);
  const storeReport = parseBoolean(req.body?.store_report, false);

  upsertJob(jobId, {
    status: "processing",
    stage: "received",
    progress: 5,
    message: "Request received",
    detail: "The backend accepted the file and is starting the verification pipeline.",
    completed: false,
  });

  res.setHeader("x-vericore-job-id", jobId);

  const markJob = (stage, progress, message, detail) => {
    upsertJob(jobId, {
      status: "processing",
      stage,
      progress,
      message,
      detail,
      completed: false,
    });
  };

  try {
    if (!req.file) {
      failJob(jobId, new Error("No file uploaded"), {
        stage: "error",
        progress: 100,
        message: "No file uploaded",
        detail: "The request did not include a PDF file.",
      });
      return res.status(400).json({ error: "No file uploaded" });
    }

    console.log(`[Document Verification] Processing: ${req.file.originalname}`);

    const sourceBuffer = req.file.buffer;

    if (storeSourceFile) {
      markJob("storing", 15, "Uploading source file", "The PDF is being uploaded to cloud storage.");
      sourceUpload = await uploadFileWithCategory(
        sourceBuffer,
        req.file.originalname,
        req.file.mimetype,
        "documents"
      );
      markJob("storing", 20, "Source file stored", "The original PDF is now stored in cloud storage.");
    } else {
      pipelineWarnings.push("Source file upload skipped by user choice.");
      markJob("storing", 20, "Source file skipped", "The original PDF was not uploaded to AWS S3.");
    }

    // 1️⃣ Extract text from PDF (buffer-based)
    markJob("extracting", 30, "Extracting text", "The backend is reading the PDF buffer in memory.");
    const text = await extractTextFromPDF(sourceBuffer);
    console.log(`[Document Verification] Extracted ${text.length} characters`);

    // 2️⃣ Split into sentences
    markJob("detecting", 40, "Splitting text", "The extracted text is being split into sentences.");
    const sentences = splitIntoSentences(text);
    console.log(`[Document Verification] Split into ${sentences.length} sentences`);

    // 3️⃣ Detect claims using OCR-enhanced text plus hybrid AI refinement.
    markJob("detecting", 50, "Detecting claims", "The backend is extracting claims with OCR and Gemini refinement.");
    const claimDetectionMode = (process.env.CLAIM_DETECTION_MODE || "premium").toLowerCase();
    const claimDetectionConfig = detectionModes[claimDetectionMode] || detectionModes.premium;
    let claims = await detectClaimsHybrid(text, {
      ...claimDetectionConfig,
      maxClaims: MAX_CLAIMS_DEFAULT,
    });
    console.log(`[Document Verification] Detected ${claims.length} claims (OCR + hybrid AI)`);
    const clauseCompleteness = analyzeClauseCompleteness(text);

    // 🔒 Cap claims to avoid overload
    const requestedMax = parseInt(req.body.max_claims || MAX_CLAIMS_DEFAULT, 10);
    const maxClaims = Math.min(requestedMax, MAX_CLAIMS_HARD_LIMIT);
    
    if (claims.length > maxClaims) {
      console.log(
        `[Document Verification] Capping claims from ${claims.length} to ${maxClaims}`
      );
      claims = claims.slice(0, maxClaims);
    }

    // 4️⃣ Batch verify all claims
    markJob("verifying", 60, "Verifying claims", "Claims are being checked with embeddings and NLI.");
    console.log(`[Document Verification] Starting batch verification (${claims.length} claims)`);
    const results = await verifyBatch(claims);
    console.log(`[Document Verification] Batch verification complete`);
    markJob("verifying", 72, "Verification complete", "The backend finished claim verification.");

    // 5️⃣ Aggregate summary
    const summary = buildSummary(results, sentences.length, Date.now() - startTime);
    const risky_claims = buildRiskyClaims(results);

    console.log(
      `[Document Verification] Summary: ${summary.safe} SAFE, ${summary.risky} RISKY, ${summary.uncertain} UNCERTAIN`
    );

    documentRecord = await insertDocument({
      user_id: req.user?.id || null,
      file_name: req.file.originalname,
      file_url: sourceUpload?.file_url || null,
      total_claims: summary.total_claims,
      safe_count: summary.safe,
      risky_count: summary.risky,
      uncertain_count: summary.uncertain,
      processing_time_ms: summary.processing_time_ms,
    });

    documentId = documentRecord.record.id;
    markJob("saving", 80, "Saved document metadata", "Document metadata is now stored in Supabase.");

    const claimRows = buildClaimRows(results, documentId, req.user?.id);
    claimInsertResult = await saveClaimRecords(
      claimRows,
      documentId,
      req.user?.id,
      req.file.originalname
    );
    markJob("saving", 88, "Saved claim records", "Claim rows are now stored in MongoDB.");
    await updateDocumentCounts(documentId);

    const contractHealth = calculateContractHealth({
      claims: claimInsertResult?.records?.length ? claimInsertResult.records : claimRows,
      completeness_score: clauseCompleteness.completeness_score,
    });
    const documentRecommendations = generateDocumentRecommendations({
      claims: claimInsertResult?.records?.length ? claimInsertResult.records : claimRows,
      clauseCompleteness,
    });
    documentRecord.record = attachDocumentMetadata({
      ...documentRecord.record,
      completeness_score: clauseCompleteness.completeness_score,
      health_score: contractHealth.health_score,
      health_grade: contractHealth.grade,
    }, {
      clause_completeness: clauseCompleteness,
      contract_health: contractHealth,
      recommendations: documentRecommendations.recommendations,
    });

    const reportBuffer = await generatePDFBuffer({
      file_name: req.file.originalname,
      document_id: documentId,
      generated_at: new Date().toISOString(),
      summary,
      document_metadata: documentRecord?.record?.metadata || {},
      risky_claims,
      results,
    });

    markJob("building", 92, "Building report", "The PDF report is being generated.");

    if (storeReport) {
      try {
        reportUpload = await uploadFileWithCategory(
          reportBuffer,
          `${documentId}-report.pdf`,
          "application/pdf",
          "reports",
          documentId
        );
        markJob("building", 96, "Report uploaded", "The generated report is now stored in cloud storage.");

        reportRecord = await saveReportMetadata({
          document_id: documentId,
          user_id: req.user?.id || null,
          report_url: reportUpload.file_url,
        });
        markJob("building", 98, "Report metadata saved", "The report link is now stored in Supabase.");
      } catch (reportErr) {
        const message = `Report save skipped: ${reportErr.message}`;
        console.warn(`[Document Verification] ${message}`);
        pipelineWarnings.push(message);
      }
    } else {
      pipelineWarnings.push("Report upload skipped by user choice.");
      markJob("building", 98, "Report skipped", "The generated report was not uploaded to AWS S3.");
    }

    const responsePayload = {
      success: true,
      document_id: documentId,
      document_record: documentRecord?.record || null,
      claims_inserted: claimInsertResult?.inserted || 0,
      summary,
      risky_claims,
      results,
      report_url: reportUpload?.file_url || null,
      cloud: {
        source_upload: sourceUpload,
        report_upload: reportUpload,
        document_save: documentRecord,
        claims_save: claimInsertResult,
        report_save: reportRecord,
        warnings: cloudWarnings,
        pipeline_warnings: pipelineWarnings,
      },
    };

    completeJob(jobId, {
      stage: "complete",
      progress: 100,
      message: "Processing complete",
      detail: "The document has been verified, stored, and the report is ready.",
      document_id: documentId,
    });

    return res.json(responsePayload);

  } catch (err) {
    console.error("Document verification error:", err.message || err);

    failJob(jobId, err, {
      stage: "error",
      progress: 100,
      message: "Verification failed",
      detail: err.message || String(err),
    });

    return res.status(500).json({
      error: "Document verification failed",
      details: err.message || String(err),
    });
  }
});

router.get("/verify-document/status/:jobId", supabaseAuth, (req, res) => {
  const job = getJob(req.params.jobId);

  if (!job) {
    return res.status(404).json({
      success: false,
      message: "Job not found",
    });
  }

  return res.json({
    success: true,
    job,
  });
});

// 📊 AI Cost Tracking Endpoint - DISABLED (LLM feature disabled)
// router.get("/ai-stats", supabaseAuth, (req, res) => {
//   const stats = getAPIStats();
//   const uptimeDays = stats.uptime / (1000 * 60 * 60 * 24);
//
//   return res.json({
//     success: true,
//     ai_statistics: {
//       total_api_calls: stats.totalCalls,
//       total_tokens_used: stats.totalTokensUsed,
//       estimated_cost_usd: stats.estimatedCost,
//       uptime_hours: (stats.uptime / (1000 * 60 * 60)).toFixed(2),
//       uptime_days: uptimeDays.toFixed(2),
//       average_tokens_per_call: stats.totalCalls > 0 ? Math.round(stats.totalTokensUsed / stats.totalCalls) : 0,
//       cost_per_1k_tokens: 0.001,
//       note: "Google Generative AI pricing: ~$0.001 per 1K tokens (varies by model)"
//     }
//   });
// });

module.exports = router;
