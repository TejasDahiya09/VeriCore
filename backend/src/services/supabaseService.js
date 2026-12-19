const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const documentsTable = process.env.SUPABASE_DOCUMENTS_TABLE || "documents";
const claimsTable = process.env.SUPABASE_CLAIMS_TABLE || "claims";
const reportsTable = process.env.SUPABASE_REPORTS_TABLE || "reports";
const { analyzeClaimRecordsCompleteness } = require("./clauseCompletenessService");
const { calculateContractHealth } = require("./contractHealthService");
const { generateDocumentRecommendations } = require("./recommendationService");
const { calculatePortfolioAnalytics } = require("./legalAnalyticsService");

const supabaseClient =
  supabaseUrl && supabaseServiceRoleKey
    ? createClient(supabaseUrl, supabaseServiceRoleKey, {
        auth: { persistSession: false },
      })
    : null;

function normalizeVerdictBucket(verdict) {
  const normalized = String(verdict || "").trim().toUpperCase();

  if (normalized === "SAFE" || normalized === "VERIFIED") {
    return "safe";
  }
  if (normalized === "RISKY" || normalized === "NOT VERIFIED") {
    return "risky";
  }
  if (normalized === "UNCERTAIN" || normalized === "PARTIALLY VERIFIED") {
    return "uncertain";
  }
  if (normalized === "ERROR") {
    return "error";
  }

  return "uncertain";
}

function countVerdictBuckets(claims = []) {
  return claims.reduce(
    (counts, claim) => {
      const bucket = normalizeVerdictBucket(claim?.verdict);
      counts[bucket] += 1;
      return counts;
    },
    { safe: 0, risky: 0, uncertain: 0, error: 0 }
  );
}

function confidenceToPercent(value) {
  if (typeof value === "string") {
    const labelScores = {
      "very high": 95,
      high: 85,
      moderate: 70,
      low: 50,
      "very low": 25,
    };
    const normalized = value.trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(labelScores, normalized)) {
      return labelScores[normalized];
    }

    const match = value.match(/(\d+)%?/);
    return match ? Number(match[1]) : null;
  }

  if (!Number.isFinite(value)) {
    return null;
  }

  return value <= 1 ? Math.round(value * 100) : Math.round(value);
}

function claimConfidencePercent(claim = {}) {
  const metadata = claim.metadata || {};
  const candidates = [
    metadata.confidence_label,
    claim.confidence,
    claim.final_score,
    claim.confidence_raw,
    claim.score,
  ];

  for (const candidate of candidates) {
    const percent = confidenceToPercent(candidate);
    if (percent !== null) {
      return percent;
    }
  }

  return null;
}

function buildClaimStats(claims = []) {
  const counts = countVerdictBuckets(claims);
  const confidenceValues = claims
    .map((claim) => claimConfidencePercent(claim))
    .filter((value) => value !== null);

  return {
    total: claims.length,
    safe: counts.safe,
    risky: counts.risky,
    uncertain: counts.uncertain,
    error: counts.error,
    avg_confidence: confidenceValues.length
      ? Math.round(confidenceValues.reduce((sum, value) => sum + value, 0) / confidenceValues.length)
      : null,
  };
}

function attachDocumentMetadata(document = {}, metadata = {}) {
  return {
    ...document,
    metadata: {
      ...(document.metadata || {}),
      ...metadata,
    },
  };
}

async function enrichDocumentsWithMongoStats(documents = [], userId) {
  if (!Array.isArray(documents) || documents.length === 0) {
    return documents;
  }

  const { getClaimRecordsForUser } = require("./claimRecordService");
  let allClaims = [];
  try {
    allClaims = await getClaimRecordsForUser(userId);
  } catch (err) {
    console.warn(`[Documents] Failed to enrich from MongoDB: ${err.message}`);
    return documents;
  }

  const claimsByDocument = allClaims.reduce((groups, claim) => {
    if (!claim.document_id) {
      return groups;
    }
    if (!groups.has(claim.document_id)) {
      groups.set(claim.document_id, []);
    }
    groups.get(claim.document_id).push(claim);
    return groups;
  }, new Map());

  return documents.map((document) => {
    const claims = claimsByDocument.get(document.id) || [];
    if (claims.length === 0) {
      return document;
    }

    const stats = buildClaimStats(claims);
    const clauseCompleteness = analyzeClaimRecordsCompleteness(claims);
    const contractHealth = calculateContractHealth({
      claims,
      completeness_score: clauseCompleteness.completeness_score,
    });
    const documentRecommendations = generateDocumentRecommendations({
      claims,
      clauseCompleteness,
    });
    return attachDocumentMetadata({
      ...document,
      total_claims: stats.total,
      safe_count: stats.safe,
      risky_count: stats.risky,
      uncertain_count: stats.uncertain,
      error_count: stats.error,
      avg_confidence: stats.avg_confidence,
      completeness_score: clauseCompleteness.completeness_score,
      health_score: contractHealth.health_score,
      health_grade: contractHealth.grade,
    }, {
      clause_completeness: clauseCompleteness,
      contract_health: contractHealth,
      recommendations: documentRecommendations.recommendations,
    });
  });
}

async function saveFileMetadata(data = {}) {
  return insertDocument(data);
}

function scopedTableQuery(tableName, userId) {
  if (!supabaseClient) {
    throw new Error("Supabase is not configured");
  }

  if (!userId) {
    throw new Error("user_id is required for scoped Supabase queries");
  }

  return supabaseClient.from(tableName).select("*").eq("user_id", userId);
}

async function insertDocument(data = {}) {
  if (!supabaseClient) {
    throw new Error("Supabase is not configured");
  }

  // Validate user_id is UUID-like; if not, store null to avoid DB errors
  const isUUID = (val) => typeof val === 'string' && /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/.test(val);

  const record = {
    user_id: isUUID(data.user_id) ? data.user_id : null,
    file_name: data.file_name || null,
    file_url: data.file_url || null,
    total_claims: Number.isFinite(data.total_claims) ? data.total_claims : 0,
    safe_count: Number.isFinite(data.safe_count) ? data.safe_count : 0,
    risky_count: Number.isFinite(data.risky_count) ? data.risky_count : 0,
    uncertain_count: Number.isFinite(data.uncertain_count) ? data.uncertain_count : 0,
    processing_time_ms: Number.isFinite(data.processing_time_ms)
      ? data.processing_time_ms
      : null,
    created_at: data.created_at || new Date().toISOString(),
  };

  const { data: insertedRecord, error } = await supabaseClient
    .from(documentsTable)
    .insert(record)
    .select("*")
    .single();

  if (error) {
    throw new Error(`Supabase document insert failed: ${error.message}`);
  }

  return {
    table: documentsTable,
    record: insertedRecord,
  };
}

async function insertClaims(claimRows = []) {
  if (!supabaseClient) {
    throw new Error("Supabase is not configured");
  }

  if (!Array.isArray(claimRows) || claimRows.length === 0) {
    return {
      table: claimsTable,
      inserted: 0,
      records: [],
    };
  }

  const { data: insertedRecords, error } = await supabaseClient
    .from(claimsTable)
    .insert(claimRows)
    .select("*");

  if (error) {
    throw new Error(`Supabase claims insert failed: ${error.message}`);
  }

  return {
    table: claimsTable,
    inserted: insertedRecords?.length || 0,
    records: insertedRecords || [],
  };
}

async function updateDocumentCounts(documentId) {
  if (!supabaseClient) {
    throw new Error("Supabase is not configured");
  }

  try {
    // Get actual claim counts from MongoDB (source of truth)
    const { getClaimRecordsForDocument } = require("./claimRecordService");
    const claims = await getClaimRecordsForDocument(documentId);
    
    // Calculate verdict counts using both engine and human-facing labels.
    const counts = countVerdictBuckets(claims);
    const safeClaims = counts.safe;
    const riskyClaims = counts.risky;
    const uncertainClaims = counts.uncertain;
    const errorClaims = counts.error;
    const totalClaims = claims.length;

    console.log(`[Document Counts] Syncing for document ${documentId}: ${totalClaims} total (${safeClaims} safe, ${riskyClaims} risky, ${uncertainClaims} uncertain, ${errorClaims} error)`);

    // Update the document record in Supabase with accurate counts
    const { error } = await supabaseClient
      .from(documentsTable)
      .update({
        total_claims: totalClaims,
        safe_count: safeClaims,
        risky_count: riskyClaims,
        uncertain_count: uncertainClaims,
      })
      .eq("id", documentId);

    if (error) {
      throw new Error(`Failed to update document counts: ${error.message}`);
    }

    return {
      updated: true,
      document_id: documentId,
      counts: {
        total: totalClaims,
        safe: safeClaims,
        risky: riskyClaims,
        uncertain: uncertainClaims,
      },
    };
  } catch (err) {
    console.error(`[Document Counts] Error: ${err.message}`);
    throw err;
  }
}

async function saveReportMetadata(data = {}) {
  if (!supabaseClient) {
    throw new Error("Supabase is not configured");
  }

  const isUUID = (val) => typeof val === 'string' && /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/.test(val);

  const record = {
    document_id: data.document_id || null,
    user_id: isUUID(data.user_id) ? data.user_id : null,
    report_url: data.report_url || null,
    created_at: data.created_at || new Date().toISOString(),
  };

  const { data: insertedRecord, error } = await supabaseClient
    .from(reportsTable)
    .insert(record)
    .select("*")
    .single();

  if (error) {
    throw new Error(`Supabase report insert failed: ${error.message}`);
  }

  return {
    table: reportsTable,
    record: insertedRecord,
  };
}

async function listDocumentsForUser(userId, limit = 50) {
  const { data, error } = await scopedTableQuery(documentsTable, userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Supabase documents query failed: ${error.message}`);
  }

  return data || [];
}

async function listDocumentsForUserWithMongoStats(userId, limit = 50) {
  const documents = await listDocumentsForUser(userId, limit);
  return enrichDocumentsWithMongoStats(documents, userId);
}

async function listReportsForUser(userId, limit = 50) {
  const { data, error } = await scopedTableQuery(reportsTable, userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Supabase reports query failed: ${error.message}`);
  }

  return data || [];
}

async function getDocumentForUser(documentId, userId) {
  const { data, error } = await supabaseClient
    .from(documentsTable)
    .select("*")
    .eq("id", documentId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Supabase document lookup failed: ${error.message}`);
  }

  return data || null;
}

async function getClaimsForDocument(documentId, userId) {
  const { data, error } = await supabaseClient
    .from(claimsTable)
    .select("*")
    .eq("document_id", documentId)
    .eq("user_id", userId)
    .order("id", { ascending: true });

  if (error) {
    throw new Error(`Supabase claims lookup failed: ${error.message}`);
  }

  return data || [];
}

async function getDashboardDataForUser(userId) {
  const [documents, reports] = await Promise.all([
    listDocumentsForUserWithMongoStats(userId, 100),
    listReportsForUser(userId, 10),
  ]);

  // Get claims count from MongoDB as source of truth
  const { getClaimRecordsForUser } = require("./claimRecordService");
  let allClaims = [];
  try {
    allClaims = await getClaimRecordsForUser(userId);
  } catch (err) {
    console.warn(`[Dashboard] Failed to fetch claims from MongoDB: ${err.message}`);
  }

  // Calculate aggregates from both sources for accuracy
  let totalDocuments = documents.length;
  let totalClaims = 0;
  let safeClaims = 0;
  let riskyClaims = 0;
  let uncertainClaims = 0;
  let avgConfidence = null;
  let avgCompleteness = null;
  let avgHealth = null;

  // Priority 1: Use MongoDB claims as source of truth (more reliable)
  if (allClaims.length > 0) {
    const stats = buildClaimStats(allClaims);
    totalClaims = stats.total;
    safeClaims = stats.safe;
    riskyClaims = stats.risky;
    uncertainClaims = stats.uncertain;
    avgConfidence = stats.avg_confidence;
    console.log(`[Dashboard] Aggregated from MongoDB: ${totalClaims} claims (${safeClaims} safe, ${riskyClaims} risky, ${uncertainClaims} uncertain)`);
  }

  const completenessValues = documents
    .map((document) => document?.metadata?.clause_completeness?.completeness_score)
    .filter((value) => Number.isFinite(value));

  if (completenessValues.length > 0) {
    avgCompleteness = Math.round(
      completenessValues.reduce((sum, value) => sum + value, 0) / completenessValues.length
    );
  }

  const healthValues = documents
    .map((document) => document?.metadata?.contract_health?.health_score)
    .filter((value) => Number.isFinite(value));

  if (healthValues.length > 0) {
    avgHealth = Math.round(
      healthValues.reduce((sum, value) => sum + value, 0) / healthValues.length
    );
  }

  // Fallback 2: Use Supabase document counts if MongoDB is empty
  if (totalClaims === 0) {
    console.log(`[Dashboard] MongoDB empty, falling back to Supabase document counts`);
    totalClaims = documents.reduce((sum, item) => sum + (Number(item.total_claims) || 0), 0);
    safeClaims = documents.reduce((sum, item) => sum + (Number(item.safe_count) || 0), 0);
    riskyClaims = documents.reduce((sum, item) => sum + (Number(item.risky_count) || 0), 0);
    uncertainClaims = documents.reduce((sum, item) => sum + (Number(item.uncertain_count) || 0), 0);
    const confidenceValues = documents
      .map((item) => confidenceToPercent(item.avg_confidence))
      .filter((value) => value !== null);
    avgConfidence = confidenceValues.length
      ? Math.round(confidenceValues.reduce((sum, value) => sum + value, 0) / confidenceValues.length)
      : null;
  }

  const analytics = calculatePortfolioAnalytics({
    documents,
    claims: allClaims,
  });

  return {
    documents,
    reports,
    summary: {
      total_documents: totalDocuments,
      total_claims: totalClaims,
      safe_count: safeClaims,
      risky_count: riskyClaims,
      uncertain_count: uncertainClaims,
      avg_confidence: avgConfidence,
      avg_completeness: avgCompleteness,
      avg_health_score: avgHealth,
    },
    analytics,
  };
}

async function syncDocumentCountsFromMongo() {
  if (!supabaseClient) {
    throw new Error("Supabase is not configured");
  }

  const { data: documents, error } = await supabaseClient
    .from(documentsTable)
    .select("id")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Supabase documents query failed: ${error.message}`);
  }

  const results = [];
  for (const document of documents || []) {
    results.push(await updateDocumentCounts(document.id));
  }

  return {
    synced: results.length,
    results,
  };
}

// Server-side helper: validate an access token with Supabase and return the user.
// Expects a raw access token string (the "Bearer <token>" value without "Bearer").
async function getUserFromToken(accessToken) {
  if (!supabaseClient) {
    throw new Error("Supabase is not configured");
  }

  if (!accessToken) return null;

  // supabase-js v2 exposes auth.getUser(token) which returns { data, error }
  const { data, error } = await supabaseClient.auth.getUser(accessToken).catch((e) => ({ error: e }));

  if (error) {
    const message = error.message || (typeof error === "string" ? error : "Unknown auth error");
    throw new Error(`Supabase token validation failed: ${message}`);
  }

  return data?.user || null;
}

module.exports = {
  supabaseClient,
  documentsTable,
  claimsTable,
  reportsTable,
  saveFileMetadata,
  insertDocument,
  insertClaims,
  updateDocumentCounts,
  saveReportMetadata,
  getUserFromToken,
  scopedTableQuery,
  listDocumentsForUser,
  listDocumentsForUserWithMongoStats,
  listReportsForUser,
  getDocumentForUser,
  getClaimsForDocument,
  getDashboardDataForUser,
  syncDocumentCountsFromMongo,
  normalizeVerdictBucket,
  countVerdictBuckets,
  confidenceToPercent,
  claimConfidencePercent,
  buildClaimStats,
  enrichDocumentsWithMongoStats,
  attachDocumentMetadata,
};
