const express = require("express");
const { uploadFile } = require("../services/s3Service");
const {
  saveFileMetadata,
  listDocumentsForUserWithMongoStats,
  getDashboardDataForUser,
  getDocumentForUser,
  attachDocumentMetadata,
} = require("../services/supabaseService");
const {
  getClaimRecordsForDocument,
  getClaimRecordById,
} = require("../services/claimRecordService");
const { analyzeClaimRecordsCompleteness } = require("../services/clauseCompletenessService");
const { calculateContractHealth } = require("../services/contractHealthService");
const { generateClaimRecommendations, generateDocumentRecommendations } = require("../services/recommendationService");
const { answerContractQuestion } = require("../services/contractChatService");
const upload = require("../middleware/upload");
const supabaseAuth = require("../middleware/auth");

const router = express.Router();

function isPdfFile(file) {
  if (!file) {
    return false;
  }

  const mimeType = String(file.mimetype || "").toLowerCase();
  const fileName = String(file.originalname || "").toLowerCase();

  return mimeType === "application/pdf" || fileName.endsWith(".pdf");
}

async function uploadAndSaveMetadata(file, user) {
  const uploadResult = await uploadFile(file.buffer, file.originalname, file.mimetype);

  const dbResult = await saveFileMetadata({
    user_id: user?.id || null,
    file_name: file.originalname,
    file_url: uploadResult.file_url,
    total_claims: 0,
    safe_count: 0,
    risky_count: 0,
    uncertain_count: 0,
    created_at: new Date().toISOString(),
  });

  return {
    uploadResult,
    dbResult,
  };
}

router.post("/upload", supabaseAuth, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded",
      });
    }

    if (!isPdfFile(req.file)) {
      return res.status(400).json({
        success: false,
        message: "Only PDF files are allowed",
      });
    }

    const { uploadResult, dbResult } = await uploadAndSaveMetadata(req.file, req.user);

    return res.status(201).json({
      success: true,
      file_url: uploadResult.file_url,
      db_record: dbResult.record,
    });
  } catch (error) {
    console.error("File upload error:", error);

    return res.status(500).json({
      success: false,
      message: "File upload failed",
      error: error.message,
    });
  }
});

router.get("/documents", supabaseAuth, async (req, res) => {
  try {
    const documents = await listDocumentsForUserWithMongoStats(req.user.id, 100);
    return res.json({ success: true, documents });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

router.get("/dashboard", supabaseAuth, async (req, res) => {
  try {
    const data = await getDashboardDataForUser(req.user.id);
    return res.json({ success: true, ...data });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

router.get("/documents/:documentId", supabaseAuth, async (req, res) => {
  try {
    const document = await getDocumentForUser(req.params.documentId, req.user.id);

    if (!document) {
      return res.status(404).json({ success: false, message: "Document not found" });
    }

    const claims = await getClaimRecordsForDocument(req.params.documentId, req.user.id);
    const clauseCompleteness = analyzeClaimRecordsCompleteness(claims);
    const contractHealth = calculateContractHealth({
      claims,
      completeness_score: clauseCompleteness.completeness_score,
    });
    const documentRecommendations = generateDocumentRecommendations({
      claims,
      clauseCompleteness,
    });
    const enrichedDocument = attachDocumentMetadata({
      ...document,
      completeness_score: clauseCompleteness.completeness_score,
      health_score: contractHealth.health_score,
      health_grade: contractHealth.grade,
    }, {
      clause_completeness: clauseCompleteness,
      contract_health: contractHealth,
      recommendations: documentRecommendations.recommendations,
    });

    return res.json({ success: true, document: enrichedDocument, claims });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

router.post("/contracts/:documentId/chat", supabaseAuth, async (req, res) => {
  try {
    const { question } = req.body || {};
    if (!question || !String(question).trim()) {
      return res.status(400).json({ success: false, message: "Question is required" });
    }

    const document = await getDocumentForUser(req.params.documentId, req.user.id);
    if (!document) {
      return res.status(404).json({ success: false, message: "Document not found" });
    }

    const claims = await getClaimRecordsForDocument(req.params.documentId, req.user.id);
    const chatResult = await answerContractQuestion({
      document,
      claims,
      question,
    });

    return res.json({
      success: true,
      answer: chatResult.answer,
      sources: chatResult.sources,
    });
  } catch (error) {
    console.error(`[Contract Chat] ${error.message}`);
    return res.status(500).json({ success: false, message: "Contract chat failed", error: error.message });
  }
});

router.get("/claims/:claimId", supabaseAuth, async (req, res) => {
  try {
    const claim = await getClaimRecordById(req.params.claimId, req.user.id);

    if (!claim) {
      return res.status(404).json({ success: false, message: "Claim not found" });
    }

    const siblingClaims = claim.document_id
      ? await getClaimRecordsForDocument(claim.document_id, req.user.id)
      : [];
    const clauseCompleteness = analyzeClaimRecordsCompleteness(siblingClaims);
    const contractHealth = calculateContractHealth({
      claims: siblingClaims,
      completeness_score: clauseCompleteness.completeness_score,
    });
    const claimRecommendations = generateClaimRecommendations(claim);
    const documentRecommendations = generateDocumentRecommendations({
      claims: siblingClaims,
      clauseCompleteness,
    });

    const enrichedClaim = {
      ...claim,
      metadata: {
        ...(claim.metadata || {}),
        recommendations: Array.isArray(claim.metadata?.recommendations) && claim.metadata.recommendations.length
          ? claim.metadata.recommendations
          : claimRecommendations.recommendations,
      },
    };

    return res.json({
      success: true,
      claim: enrichedClaim,
      document_intelligence: {
        clause_completeness: clauseCompleteness,
        contract_health: contractHealth,
        recommendations: documentRecommendations.recommendations,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
