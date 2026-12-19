const ClaimRecord = require("../models/ClaimRecord");

function normalizeClaimText(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

async function saveClaimRecords(claimRows = [], documentId, userId, fileName) {
  if (!Array.isArray(claimRows) || claimRows.length === 0) {
    return {
      collection: "claimrecords",
      inserted: 0,
      records: [],
    };
  }

  const records = claimRows.map((row) => ({
    document_id: documentId,
    user_id: userId || null,
    file_name: fileName || null,
    claim_text: row.claim_text || null,
    claim_key: normalizeClaimText(row.claim_text),
    verdict: row.verdict || null,
    confidence: Number.isFinite(row.confidence) ? row.confidence : null,
    score: Number.isFinite(row.score) ? row.score : null,
    llm_score: Number.isFinite(row.llm_score) ? row.llm_score : null,
    similarity_score: Number.isFinite(row.similarity_score) ? row.similarity_score : null,
    external_score: Number.isFinite(row.external_score) ? row.external_score : null,
    contradiction_score: Number.isFinite(row.contradiction_score) ? row.contradiction_score : null,
    metadata: {
      source: "document-verification",
      verdict_label: row.verdict_label || null,
      confidence_label: row.confidence_label || null,
      legal_match_quality: row.legal_match_quality || null,
      evidence_strength: row.evidence_strength || null,
      risk: row.risk || null,
      risks: Array.isArray(row.risks) ? row.risks : [],
      recommendations: Array.isArray(row.recommendations) ? row.recommendations : [],
      summary: row.summary || null,
      reasons: Array.isArray(row.reasons) ? row.reasons : [],
      legal_references: Array.isArray(row.legal_references) ? row.legal_references : [],
      relevant_laws: Array.isArray(row.relevant_laws) ? row.relevant_laws : [],
      legal_reasoning: row.legal_reasoning || null,
      plain_english_explanation: row.plain_english_explanation || null,
      matched_sections: Array.isArray(row.matched_sections) ? row.matched_sections : [],
      confidence_explanation: row.confidence_explanation || null,
      retrieval_explanations: Array.isArray(row.retrieval_explanations) ? row.retrieval_explanations : [],
      error: row.error || null,
      error_code: row.error_code || null,
      status_code: row.status_code || null,
    },
  }));

  try {
    const deleteQuery = { document_id: documentId };
    if (userId) {
      deleteQuery.user_id = userId;
    }
    await ClaimRecord.deleteMany(deleteQuery);

    // Add 8 second timeout for insertMany operation
    const insertPromise = ClaimRecord.insertMany(records, { ordered: false });
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error("MongoDB operation timed out")), 8000)
    );
    
    const insertedRecords = await Promise.race([insertPromise, timeoutPromise]);

    return {
      collection: "claimrecords",
      inserted: insertedRecords.length,
      records: insertedRecords,
    };
  } catch (err) {
    // If MongoDB fails, still allow pipeline to continue
    console.warn(`[ClaimRecords] Failed to save to MongoDB: ${err.message}. Continuing without DB persistence.`);
    
    // Return partial success - records were processed even if not saved to DB
    return {
      collection: "claimrecords",
      inserted: 0,
      records: records, // Return records even if DB save failed
      warning: `Records not persisted to MongoDB: ${err.message}`,
    };
  }
}

async function getClaimRecordsForDocument(documentId, userId) {
  const query = { document_id: documentId };

  if (userId) {
    query.user_id = userId;
  }

  return ClaimRecord.find(query).sort({ created_at: 1 }).lean();
}

async function getClaimRecordsForUser(userId) {
  if (!userId) {
    return [];
  }

  return ClaimRecord.find({ user_id: userId })
    .sort({ created_at: -1 })
    .lean();
}

async function getClaimRecordById(claimId, userId) {
  const query = { _id: claimId };

  if (userId) {
    query.user_id = userId;
  }

  return ClaimRecord.findOne(query).lean();
}

async function findClaimHistoryByText(claimText, userId = null) {
  const claimKey = normalizeClaimText(claimText);
  const query = { claim_key: claimKey };

  if (userId) {
    query.user_id = userId;
  }

  return ClaimRecord.find(query).sort({ created_at: -1 }).limit(10).lean();
}

module.exports = {
  normalizeClaimText,
  saveClaimRecords,
  getClaimRecordsForDocument,
  getClaimRecordsForUser,
  getClaimRecordById,
  findClaimHistoryByText,
};
