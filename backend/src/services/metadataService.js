const { supabaseClient } = require("../config/integrations");

async function saveVerificationMetadata(payload = {}) {
  if (!supabaseClient) {
    return {
      provider: "local",
      configured: false,
      saved: false,
    };
  }

  const tableName = process.env.SUPABASE_DOCUMENTS_TABLE || "vericore_documents";

  const record = {
    document_name: payload.document_name || null,
    original_file_name: payload.original_file_name || null,
    status: payload.status || "verified",
    summary: payload.summary || {},
    risky_claims: payload.risky_claims || [],
    results: payload.results || [],
    source_file_key: payload.source_file_key || null,
    source_file_url: payload.source_file_url || null,
    report_file_key: payload.report_file_key || null,
    report_file_url: payload.report_file_url || null,
    user_id: payload.user_id || null,
    metadata: payload.metadata || {},
    processing_time_ms: payload.processing_time_ms || null,
    created_at: new Date().toISOString(),
  };

  const { data, error } = await supabaseClient.from(tableName).insert(record).select("*").single();

  if (error) {
    throw new Error(`Supabase metadata save failed: ${error.message}`);
  }

  return {
    provider: "supabase",
    configured: true,
    saved: true,
    table: tableName,
    record: data,
  };
}

async function saveReportMetadata(payload = {}) {
  if (!supabaseClient) {
    return {
      provider: "local",
      configured: false,
      saved: false,
    };
  }

  const tableName = process.env.SUPABASE_REPORTS_TABLE || "vericore_reports";

  const record = {
    document_name: payload.document_name || null,
    report_file_name: payload.report_file_name || null,
    report_file_key: payload.report_file_key || null,
    report_file_url: payload.report_file_url || null,
    summary: payload.summary || {},
    results: payload.results || [],
    risky_claims: payload.risky_claims || [],
    source_document_name: payload.source_document_name || null,
    user_id: payload.user_id || null,
    created_at: new Date().toISOString(),
  };

  const { data, error } = await supabaseClient.from(tableName).insert(record).select("*").single();

  if (error) {
    throw new Error(`Supabase report save failed: ${error.message}`);
  }

  return {
    provider: "supabase",
    configured: true,
    saved: true,
    table: tableName,
    record: data,
  };
}

module.exports = {
  saveVerificationMetadata,
  saveReportMetadata,
};