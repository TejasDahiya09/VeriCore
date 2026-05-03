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
    },
  }));

  const insertedRecords = await ClaimRecord.insertMany(records, { ordered: false });

  return {
    collection: "claimrecords",
    inserted: insertedRecords.length,
    records: insertedRecords,
  };
}

async function getClaimRecordsForDocument(documentId, userId) {
  const query = { document_id: documentId };

  if (userId) {
    query.user_id = userId;
  }

  return ClaimRecord.find(query).sort({ created_at: 1 }).lean();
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
  findClaimHistoryByText,
};
