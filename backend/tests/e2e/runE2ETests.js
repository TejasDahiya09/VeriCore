const fs = require("fs");
const path = require("path");
const axios = require("axios");

require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const contracts = require("../contracts/testContracts");
const { detectClauseRisks } = require("../../src/services/riskDetectionService");
const { analyzeClauseCompleteness } = require("../../src/services/clauseCompletenessService");
const { calculateContractHealth } = require("../../src/services/contractHealthService");
const {
  generateClaimRecommendations,
  generateDocumentRecommendations,
} = require("../../src/services/recommendationService");

const VERIFY_URL = process.env.E2E_VERIFY_URL || "http://127.0.0.1:5000/api/verify";
const REQUEST_TIMEOUT_MS = Number(process.env.E2E_VERIFY_TIMEOUT_MS || 120000);
const REPORT_JSON_PATH = path.resolve(__dirname, "../../e2e_test_report.json");
const REPORT_MD_PATH = path.resolve(__dirname, "../../e2e_test_report.md");

function normalizeSection(value) {
  return String(value || "")
    .replace(/^section\s+/i, "")
    .trim();
}

function getArrayNames(items = []) {
  return items
    .map((item) => (typeof item === "string" ? item : item?.name || item?.category))
    .filter(Boolean);
}

function getLegalReferences(result = {}) {
  const refs = [];

  if (Array.isArray(result.legal_references)) refs.push(...result.legal_references);
  if (Array.isArray(result.relevant_laws)) refs.push(...result.relevant_laws);
  if (Array.isArray(result.matched_sections)) {
    refs.push(...result.matched_sections.map((section) => (
      typeof section === "object" && section !== null ? section : { section }
    )));
  }

  return refs;
}

function extractSections(result = {}) {
  return [...new Set(
    getLegalReferences(result)
      .map((ref) => ref?.section || ref?.section_number || ref?.selected_section || ref?.number || ref?.id || ref)
      .map(normalizeSection)
      .filter((section) => section && section !== "[object Object]")
  )];
}

function extractMatchReasons(result = {}) {
  const directReasons = [];

  for (const ref of getLegalReferences(result)) {
    if (Array.isArray(ref?.match_reasons)) directReasons.push(...ref.match_reasons);
    if (Array.isArray(ref?.retrieval_explanation?.match_reasons)) {
      directReasons.push(...ref.retrieval_explanation.match_reasons);
    }
    if (Array.isArray(ref?.explanation?.retrieval_explanation?.match_reasons)) {
      directReasons.push(...ref.explanation.retrieval_explanation.match_reasons);
    }
  }

  if (Array.isArray(result.retrieval_explanations)) {
    for (const explanation of result.retrieval_explanations) {
      const reasons = explanation?.retrieval_explanation?.match_reasons;
      if (Array.isArray(reasons)) directReasons.push(...reasons);
    }
  }

  return [...new Set(directReasons.filter(Boolean))];
}

function normalizePercent(value) {
  if (!Number.isFinite(Number(value))) return null;
  const number = Number(value);
  return number <= 1 ? Math.round(number * 100) : Math.round(number);
}

function addCheck(checks, name, passed, expected, actual) {
  checks.push({
    name,
    status: passed ? "PASS" : "FAIL",
    expected,
    actual,
  });
}

function intersects(actual = [], expected = []) {
  const actualSet = new Set(actual.map((item) => String(item).toLowerCase()));
  return expected.some((item) => actualSet.has(String(item).toLowerCase()));
}

function excludes(actual = [], expected = []) {
  const actualSet = new Set(actual.map((item) => String(item).toLowerCase()));
  return expected.every((item) => !actualSet.has(String(item).toLowerCase()));
}

function containsReason(reasons = [], expectedFragments = []) {
  const haystack = reasons.join(" | ").toLowerCase();
  return expectedFragments.some((fragment) => haystack.includes(String(fragment).toLowerCase()));
}

function buildClaimForAnalytics(contract, verifyResult, risks) {
  return {
    claim_text: contract.verification_text || contract.text,
    input_text: contract.verification_text || contract.text,
    verdict: verifyResult.verdict,
    verdict_label: verifyResult.verdict_label,
    contradiction_score: verifyResult.signals?.contradiction_score ||
      verifyResult.contradiction_score ||
      verifyResult.contradiction ||
      null,
    metadata: {
      verdict_label: verifyResult.verdict_label,
      risks,
    },
  };
}

function evaluateExpectations(contract, analysis) {
  const checks = [];
  const expected = contract.expected || {};

  if (expected.sections_any) {
    addCheck(
      checks,
      "retrieved sections",
      intersects(analysis.sections, expected.sections_any.map(normalizeSection)),
      expected.sections_any,
      analysis.sections
    );
  }

  if (expected.verdict_labels_any) {
    addCheck(
      checks,
      "verdict label",
      expected.verdict_labels_any.includes(analysis.verdict_label),
      expected.verdict_labels_any,
      analysis.verdict_label
    );
  }

  if (expected.legal_match_quality_any) {
    addCheck(
      checks,
      "legal match quality",
      expected.legal_match_quality_any.includes(analysis.legal_match_quality),
      expected.legal_match_quality_any,
      analysis.legal_match_quality
    );
  }

  if (expected.match_reason_contains_any) {
    addCheck(
      checks,
      "match reason",
      containsReason(analysis.match_reasons, expected.match_reason_contains_any),
      expected.match_reason_contains_any,
      analysis.match_reasons
    );
  }

  if (expected.risk_categories_any) {
    addCheck(
      checks,
      "risk detection",
      intersects(analysis.risk_categories, expected.risk_categories_any),
      expected.risk_categories_any,
      analysis.risk_categories
    );
  }

  if (expected.risk_categories_absent) {
    addCheck(
      checks,
      "risk absence",
      excludes(analysis.risk_categories, expected.risk_categories_absent),
      `none of ${expected.risk_categories_absent.join(", ")}`,
      analysis.risk_categories
    );
  }

  if (expected.present_clauses_any) {
    addCheck(
      checks,
      "present clauses",
      intersects(analysis.present_clauses, expected.present_clauses_any),
      expected.present_clauses_any,
      analysis.present_clauses
    );
  }

  if (expected.missing_clauses_any) {
    addCheck(
      checks,
      "missing clauses",
      intersects(analysis.missing_clauses, expected.missing_clauses_any),
      expected.missing_clauses_any,
      analysis.missing_clauses
    );
  }

  if (expected.recommendation_categories_any) {
    addCheck(
      checks,
      "recommendations",
      intersects(analysis.recommendation_categories, expected.recommendation_categories_any),
      expected.recommendation_categories_any,
      analysis.recommendation_categories
    );
  }

  if (Number.isFinite(expected.min_health_score)) {
    addCheck(
      checks,
      "minimum health score",
      analysis.health_score >= expected.min_health_score,
      `>= ${expected.min_health_score}`,
      analysis.health_score
    );
  }

  if (Number.isFinite(expected.max_health_score)) {
    addCheck(
      checks,
      "maximum health score",
      analysis.health_score <= expected.max_health_score,
      `<= ${expected.max_health_score}`,
      analysis.health_score
    );
  }

  return checks;
}

async function runContractTest(contract) {
  const startedAt = Date.now();
  const verifyText = contract.verification_text || contract.text;
  const response = await axios.post(
    VERIFY_URL,
    { text: verifyText },
    { timeout: REQUEST_TIMEOUT_MS }
  );

  const verifyResult = response.data || {};
  const riskAnalysis = detectClauseRisks(verifyText);
  const completeness = analyzeClauseCompleteness(contract.text);
  const claimForAnalytics = buildClaimForAnalytics(contract, verifyResult, riskAnalysis.risks);
  const claimRecommendations = generateClaimRecommendations(claimForAnalytics).recommendations;
  const documentRecommendations = generateDocumentRecommendations({
    claims: [claimForAnalytics],
    clauseCompleteness: completeness,
  }).recommendations;
  const health = calculateContractHealth({
    claims: [claimForAnalytics],
    completeness_score: completeness.completeness_score,
  });

  const recommendations = [...claimRecommendations, ...documentRecommendations];
  const analysis = {
    sections: extractSections(verifyResult),
    verdict: verifyResult.verdict,
    verdict_label: verifyResult.verdict_label,
    legal_match_quality: verifyResult.legal_match_quality,
    confidence: verifyResult.confidence,
    score: normalizePercent(verifyResult.score || verifyResult.final_score),
    risk_categories: riskAnalysis.risks.map((risk) => risk.category),
    risks: riskAnalysis.risks,
    present_clauses: getArrayNames(completeness.present_clauses),
    missing_clauses: getArrayNames(completeness.missing_clauses),
    completeness_score: completeness.completeness_score,
    health_score: health.health_score,
    health_grade: health.grade,
    health_components: health.components,
    recommendation_categories: recommendations.map((recommendation) => recommendation.category),
    recommendations,
    match_reasons: extractMatchReasons(verifyResult),
  };

  const checks = evaluateExpectations(contract, analysis);
  const elapsedMs = Date.now() - startedAt;
  const passed = checks.every((check) => check.status === "PASS");

  return {
    id: contract.id,
    name: contract.name,
    status: passed ? "PASS" : "FAIL",
    elapsed_ms: elapsedMs,
    expected: contract.expected,
    checks,
    analysis,
  };
}

function renderMarkdown(report) {
  const failed = report.results.filter((result) => result.status === "FAIL");
  const lines = [
    "# VeriCore Sprint 2 E2E Test Report",
    "",
    `Generated: ${report.generated_at}`,
    "",
    "## Summary",
    "",
    `- Verify URL: \`${report.verify_url}\``,
    `- Total tests: ${report.total_tests}`,
    `- Passed: ${report.passed}`,
    `- Failed: ${report.failed}`,
    `- Pass rate: ${report.pass_rate}%`,
    `- Average processing time: ${report.average_processing_time_ms} ms`,
    "",
    "## Results",
    "",
    "| Test | Status | Time | Verdict | Sections | Risks | Health |",
    "|---|---:|---:|---|---|---|---:|",
    ...report.results.map((result) => [
      `| ${result.name}`,
      result.status,
      `${result.elapsed_ms} ms`,
      result.analysis.verdict_label || result.analysis.verdict || "n/a",
      result.analysis.sections.join(", ") || "n/a",
      result.analysis.risk_categories.join(", ") || "None",
      `${result.analysis.health_score} |`,
    ].join(" | ")),
    "",
  ];

  if (failed.length) {
    lines.push("## Failed Tests", "");
    for (const result of failed) {
      lines.push(`### ${result.name}`, "");
      for (const check of result.checks.filter((item) => item.status === "FAIL")) {
        lines.push(`- ${check.name}`);
        lines.push(`  - Expected: ${JSON.stringify(check.expected)}`);
        lines.push(`  - Actual: ${JSON.stringify(check.actual)}`);
      }
      lines.push("");
    }
  }

  lines.push("## Check Details", "");
  for (const result of report.results) {
    lines.push(`### ${result.name}`, "");
    for (const check of result.checks) {
      lines.push(`- ${check.status}: ${check.name}`);
      lines.push(`  - Expected: ${JSON.stringify(check.expected)}`);
      lines.push(`  - Actual: ${JSON.stringify(check.actual)}`);
    }
    lines.push("");
  }

  lines.push("## Notes", "");
  lines.push("- This runner validates the existing verification API and existing deterministic contract-intelligence services.");
  lines.push("- It does not modify retrieval, embeddings, Gemini, fusion, verdict calibration, schemas, or explanation logic.");
  lines.push("- Failing checks should be treated as a focused pre-freeze bug list.");

  return `${lines.join("\n")}\n`;
}

async function main() {
  const results = [];

  for (const contract of contracts) {
    process.stdout.write(`[e2e] ${contract.name}... `);
    try {
      const result = await runContractTest(contract);
      results.push(result);
      process.stdout.write(`${result.status} (${result.elapsed_ms}ms)\n`);
    } catch (error) {
      const elapsedMs = 0;
      results.push({
        id: contract.id,
        name: contract.name,
        status: "FAIL",
        elapsed_ms: elapsedMs,
        expected: contract.expected,
        checks: [
          {
            name: "verification request",
            status: "FAIL",
            expected: "successful /api/verify response",
            actual: {
              message: error.message,
              code: error.code,
              status: error.response?.status || null,
              data: error.response?.data || null,
            },
          },
        ],
        analysis: {
          sections: [],
          risk_categories: [],
          health_score: 0,
        },
      });
      process.stdout.write(`FAIL (${error.message})\n`);
    }
  }

  const passed = results.filter((result) => result.status === "PASS").length;
  const failed = results.length - passed;
  const averageProcessingTimeMs = results.length
    ? Math.round(results.reduce((sum, result) => sum + result.elapsed_ms, 0) / results.length)
    : 0;

  const report = {
    generated_at: new Date().toISOString(),
    verify_url: VERIFY_URL,
    total_tests: results.length,
    passed,
    failed,
    pass_rate: results.length ? Math.round((passed / results.length) * 100) : 0,
    average_processing_time_ms: averageProcessingTimeMs,
    results,
  };

  fs.writeFileSync(REPORT_JSON_PATH, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(REPORT_MD_PATH, renderMarkdown(report));

  console.log(`[e2e] Wrote ${REPORT_JSON_PATH}`);
  console.log(`[e2e] Wrote ${REPORT_MD_PATH}`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main();
