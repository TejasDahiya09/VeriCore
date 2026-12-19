const fs = require("fs");
const path = require("path");
const axios = require("axios");

require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const { legalCases, documentCases, chatCase } = require("./legalRegressionDataset");
const { detectClauseRisks } = require("../../src/services/riskDetectionService");
const { analyzeClauseCompleteness } = require("../../src/services/clauseCompletenessService");
const {
  generateClaimRecommendations,
  generateDocumentRecommendations,
} = require("../../src/services/recommendationService");
const { answerContractQuestion } = require("../../src/services/contractChatService");

const VERIFY_URL = process.env.REGRESSION_VERIFY_URL || "http://127.0.0.1:5000/api/verify";
const REQUEST_TIMEOUT_MS = Number(process.env.REGRESSION_VERIFY_TIMEOUT_MS || 120000);
const MAX_CASES = Number(process.env.REGRESSION_MAX_CASES || legalCases.length);
const RUN_CHAT = String(process.env.REGRESSION_SKIP_CHAT || "").toLowerCase() !== "true";
const REPORT_JSON_PATH = path.resolve(__dirname, "../../legal_regression_report.json");
const REPORT_MD_PATH = path.resolve(__dirname, "../../legal_regression_report.md");

function normalizeSection(value) {
  return String(value || "")
    .replace(/^section\s+/i, "")
    .trim();
}

function getLegalReferences(result = {}) {
  const refs = [];
  if (Array.isArray(result.legal_references)) refs.push(...result.legal_references);
  if (Array.isArray(result.relevant_laws)) refs.push(...result.relevant_laws);
  if (Array.isArray(result.matched_sections)) {
    refs.push(...result.matched_sections.map((item) => (
      typeof item === "object" && item !== null ? item : { section: item }
    )));
  }
  return refs;
}

function extractSections(result = {}) {
  return [...new Set(
    getLegalReferences(result)
      .map((ref) => ref.section || ref.section_number || ref.selected_section || ref.number || ref.id)
      .map(normalizeSection)
      .filter(Boolean)
  )];
}

function intersects(actual = [], expected = []) {
  const actualSet = new Set(actual.map((item) => String(item).toLowerCase()));
  return expected.some((item) => actualSet.has(String(item).toLowerCase()));
}

function includesAll(actual = [], expected = []) {
  const actualSet = new Set(actual.map((item) => String(item).toLowerCase()));
  return expected.every((item) => actualSet.has(String(item).toLowerCase()));
}

function excludesAll(actual = [], expected = []) {
  const actualSet = new Set(actual.map((item) => String(item).toLowerCase()));
  return expected.every((item) => !actualSet.has(String(item).toLowerCase()));
}

function names(items = []) {
  return items.map((item) => (typeof item === "string" ? item : item?.name || item?.category)).filter(Boolean);
}

function addCheck(checks, name, passed, expected, actual) {
  checks.push({
    name,
    status: passed ? "PASS" : "FAIL",
    expected,
    actual,
  });
}

function checkRetrieval(sections = [], expectedSections = []) {
  const normalizedExpected = expectedSections.map(normalizeSection);
  const top1 = sections.length > 0 && intersects(sections.slice(0, 1), normalizedExpected);
  const top3 = intersects(sections.slice(0, 3), normalizedExpected);
  const top5 = intersects(sections.slice(0, 5), normalizedExpected);
  return { top1, top3, top5 };
}

function buildClaimForRecommendations(testCase, verifyResult, risks) {
  return {
    claim_text: testCase.text,
    input_text: testCase.text,
    verdict: verifyResult.verdict,
    verdict_label: verifyResult.verdict_label,
    score: verifyResult.final_score,
    metadata: {
      verdict_label: verifyResult.verdict_label,
      risks,
    },
  };
}

async function runLegalCase(testCase) {
  const start = Date.now();
  const response = await axios.post(
    VERIFY_URL,
    { text: testCase.text },
    { timeout: REQUEST_TIMEOUT_MS }
  );
  const verifyResult = response.data || {};
  const sections = extractSections(verifyResult);
  const retrieval = checkRetrieval(sections, testCase.expected_sections || []);
  const riskResult = detectClauseRisks(testCase.text);
  const riskCategories = riskResult.risks.map((risk) => risk.category);
  const claim = buildClaimForRecommendations(testCase, verifyResult, riskResult.risks);
  const recommendations = generateClaimRecommendations(claim).recommendations;
  const recommendationCategories = recommendations.map((item) => item.category);
  const checks = [];

  addCheck(checks, "top-5 retrieval", retrieval.top5, testCase.expected_sections, sections);

  if (testCase.expected_verdicts) {
    addCheck(
      checks,
      "verdict consistency",
      testCase.expected_verdicts.includes(verifyResult.verdict_label),
      testCase.expected_verdicts,
      verifyResult.verdict_label
    );
  }

  if (testCase.expected_risks) {
    addCheck(
      checks,
      "risk detection",
      intersects(riskCategories, testCase.expected_risks),
      testCase.expected_risks,
      riskCategories
    );
    addCheck(
      checks,
      "risk recommendation",
      intersects(recommendationCategories, testCase.expected_risks),
      testCase.expected_risks,
      recommendationCategories
    );
  }

  if (testCase.absent_risks) {
    addCheck(
      checks,
      "risk false-positive control",
      excludesAll(riskCategories, testCase.absent_risks),
      `none of ${testCase.absent_risks.join(", ")}`,
      riskCategories
    );
  }

  return {
    id: testCase.id,
    category: testCase.category,
    text: testCase.text,
    status: checks.every((check) => check.status === "PASS") ? "PASS" : "FAIL",
    elapsed_ms: Date.now() - start,
    expected_sections: testCase.expected_sections,
    retrieved_sections: sections,
    retrieval,
    verdict_label: verifyResult.verdict_label,
    legal_match_quality: verifyResult.legal_match_quality,
    risk_categories: riskCategories,
    recommendation_categories: recommendationCategories,
    checks,
  };
}

function runDocumentCase(testCase) {
  const completeness = analyzeClauseCompleteness(testCase.text);
  const present = names(completeness.present_clauses);
  const missing = names(completeness.missing_clauses);
  const documentRecommendations = generateDocumentRecommendations({
    claims: [],
    clauseCompleteness: completeness,
  }).recommendations;
  const checks = [];

  if (testCase.expected_present) {
    addCheck(checks, "present clause detection", includesAll(present, testCase.expected_present), testCase.expected_present, present);
  }
  if (testCase.expected_missing) {
    addCheck(checks, "missing clause detection", includesAll(missing, testCase.expected_missing), testCase.expected_missing, missing);
  }
  if (Number.isFinite(testCase.min_completeness)) {
    addCheck(checks, "minimum completeness", completeness.completeness_score >= testCase.min_completeness, `>= ${testCase.min_completeness}`, completeness.completeness_score);
  }
  if (Number.isFinite(testCase.max_completeness)) {
    addCheck(checks, "maximum completeness", completeness.completeness_score <= testCase.max_completeness, `<= ${testCase.max_completeness}`, completeness.completeness_score);
  }

  return {
    id: testCase.id,
    name: testCase.name,
    status: checks.every((check) => check.status === "PASS") ? "PASS" : "FAIL",
    completeness_score: completeness.completeness_score,
    present_clauses: present,
    missing_clauses: missing,
    recommendation_categories: documentRecommendations.map((item) => item.category),
    checks,
  };
}

async function runChatValidation() {
  if (!RUN_CHAT) {
    return {
      skipped: true,
      total_questions: 0,
      passed: 0,
      failed: 0,
      success_rate: 0,
      results: [],
    };
  }

  const results = [];
  for (const question of chatCase.questions) {
    const start = Date.now();
    try {
      const response = await answerContractQuestion({
        document: chatCase.document,
        claims: chatCase.claims,
        question,
      });
      const answer = String(response.answer || "");
      const sources = response.sources || [];
      const passed = answer.length >= 20 && sources.length > 0 && !/undefined|null/i.test(answer);
      results.push({
        question,
        status: passed ? "PASS" : "FAIL",
        elapsed_ms: Date.now() - start,
        answer_excerpt: answer.slice(0, 300),
        sources,
      });
    } catch (error) {
      results.push({
        question,
        status: "FAIL",
        elapsed_ms: Date.now() - start,
        error: error.message,
      });
    }
  }

  const passed = results.filter((item) => item.status === "PASS").length;
  const failed = results.length - passed;
  return {
    skipped: false,
    total_questions: results.length,
    passed,
    failed,
    success_rate: results.length ? Math.round((passed / results.length) * 100) : 0,
    results,
  };
}

function summarizeLegalResults(results = []) {
  const withRetrieval = results.filter((result) => result.expected_sections?.length);
  const top1 = withRetrieval.filter((result) => result.retrieval.top1).length;
  const top3 = withRetrieval.filter((result) => result.retrieval.top3).length;
  const top5 = withRetrieval.filter((result) => result.retrieval.top5).length;
  const verdictChecks = results.flatMap((result) => result.checks.filter((check) => check.name === "verdict consistency"));
  const riskChecks = results.flatMap((result) => result.checks.filter((check) => check.name.includes("risk detection") || check.name.includes("risk false-positive")));
  const recommendationChecks = results.flatMap((result) => result.checks.filter((check) => check.name === "risk recommendation"));

  return {
    total_cases: results.length,
    passed: results.filter((result) => result.status === "PASS").length,
    failed: results.filter((result) => result.status === "FAIL").length,
    retrieval_top1_accuracy: withRetrieval.length ? Math.round((top1 / withRetrieval.length) * 100) : 0,
    retrieval_top3_accuracy: withRetrieval.length ? Math.round((top3 / withRetrieval.length) * 100) : 0,
    retrieval_top5_accuracy: withRetrieval.length ? Math.round((top5 / withRetrieval.length) * 100) : 0,
    verdict_consistency: verdictChecks.length
      ? Math.round((verdictChecks.filter((check) => check.status === "PASS").length / verdictChecks.length) * 100)
      : 0,
    risk_detection_accuracy: riskChecks.length
      ? Math.round((riskChecks.filter((check) => check.status === "PASS").length / riskChecks.length) * 100)
      : 0,
    recommendation_quality: recommendationChecks.length
      ? Math.round((recommendationChecks.filter((check) => check.status === "PASS").length / recommendationChecks.length) * 100)
      : 100,
  };
}

function summarizeDocumentResults(results = []) {
  const checks = results.flatMap((result) => result.checks);
  return {
    total_cases: results.length,
    passed: results.filter((result) => result.status === "PASS").length,
    failed: results.filter((result) => result.status === "FAIL").length,
    completeness_accuracy: checks.length
      ? Math.round((checks.filter((check) => check.status === "PASS").length / checks.length) * 100)
      : 0,
  };
}

function renderMarkdown(report) {
  const failedLegal = report.legal_results.filter((result) => result.status === "FAIL");
  const failedDocuments = report.document_results.filter((result) => result.status === "FAIL");
  const failedChat = report.chat_validation.results.filter((result) => result.status === "FAIL");

  const lines = [
    "# VeriCore Legal Regression Report",
    "",
    `Generated: ${report.generated_at}`,
    "",
    "## Summary",
    "",
    `- Verify URL: \`${report.verify_url}\``,
    `- Legal cases: ${report.legal_summary.total_cases}`,
    `- Legal pass rate: ${report.legal_summary.total_cases ? Math.round((report.legal_summary.passed / report.legal_summary.total_cases) * 100) : 0}%`,
    `- Retrieval Top-1 accuracy: ${report.legal_summary.retrieval_top1_accuracy}%`,
    `- Retrieval Top-3 accuracy: ${report.legal_summary.retrieval_top3_accuracy}%`,
    `- Retrieval Top-5 accuracy: ${report.legal_summary.retrieval_top5_accuracy}%`,
    `- Verdict consistency: ${report.legal_summary.verdict_consistency}%`,
    `- Risk detection accuracy: ${report.legal_summary.risk_detection_accuracy}%`,
    `- Recommendation quality: ${report.legal_summary.recommendation_quality}%`,
    `- Completeness accuracy: ${report.document_summary.completeness_accuracy}%`,
    `- Chat success rate: ${report.chat_validation.skipped ? "Skipped" : `${report.chat_validation.success_rate}%`}`,
    `- Average legal-case processing time: ${report.average_processing_time_ms} ms`,
    "",
    "## Legal Case Results",
    "",
    "| Case | Status | Category | Verdict | Top Sections | Risks |",
    "|---|---:|---|---|---|---|",
    ...report.legal_results.map((result) => [
      `| ${result.id}`,
      result.status,
      result.category,
      result.verdict_label || "n/a",
      result.retrieved_sections.slice(0, 5).join(", ") || "n/a",
      `${result.risk_categories.join(", ") || "None"} |`,
    ].join(" | ")),
    "",
  ];

  if (failedLegal.length || failedDocuments.length || failedChat.length) {
    lines.push("## Failures", "");
    for (const result of failedLegal) {
      lines.push(`### ${result.id}`, "");
      for (const check of result.checks.filter((item) => item.status === "FAIL")) {
        lines.push(`- ${check.name}: expected ${JSON.stringify(check.expected)}, actual ${JSON.stringify(check.actual)}`);
      }
      lines.push("");
    }
    for (const result of failedDocuments) {
      lines.push(`### ${result.id}`, "");
      for (const check of result.checks.filter((item) => item.status === "FAIL")) {
        lines.push(`- ${check.name}: expected ${JSON.stringify(check.expected)}, actual ${JSON.stringify(check.actual)}`);
      }
      lines.push("");
    }
    for (const result of failedChat) {
      lines.push(`### Chat: ${result.question}`, "");
      lines.push(`- Error/result: ${JSON.stringify(result.error || result.answer_excerpt || "")}`);
      lines.push("");
    }
  }

  lines.push("## Document Completeness Results", "");
  for (const result of report.document_results) {
    lines.push(`- ${result.status}: ${result.name} (${result.completeness_score}%)`);
  }

  lines.push("", "## Chat Validation", "");
  if (report.chat_validation.skipped) {
    lines.push("- Chat validation skipped with `REGRESSION_SKIP_CHAT=true`.");
  } else {
    for (const result of report.chat_validation.results) {
      lines.push(`- ${result.status}: ${result.question} (${result.elapsed_ms} ms)`);
      if (result.sources?.length) {
        lines.push(`  - Sources: ${result.sources.join(", ")}`);
      }
    }
  }

  lines.push("", "## Notes", "");
  lines.push("- This regression suite does not modify product code.");
  lines.push("- Legal clause cases use the existing `/api/verify` endpoint.");
  lines.push("- Risk, completeness, recommendation, and chat checks use existing services.");

  return `${lines.join("\n")}\n`;
}

async function main() {
  const selectedCases = legalCases.slice(0, Math.max(0, Math.min(MAX_CASES, legalCases.length)));
  const legalResults = [];

  for (const testCase of selectedCases) {
    process.stdout.write(`[regression] ${testCase.id}... `);
    try {
      const result = await runLegalCase(testCase);
      legalResults.push(result);
      process.stdout.write(`${result.status} (${result.elapsed_ms}ms)\n`);
    } catch (error) {
      legalResults.push({
        id: testCase.id,
        category: testCase.category,
        text: testCase.text,
        status: "FAIL",
        elapsed_ms: 0,
        expected_sections: testCase.expected_sections,
        retrieved_sections: [],
        retrieval: { top1: false, top3: false, top5: false },
        verdict_label: null,
        risk_categories: [],
        recommendation_categories: [],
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
      });
      process.stdout.write(`FAIL (${error.message})\n`);
    }
  }

  const documentResults = documentCases.map(runDocumentCase);
  const chatValidation = await runChatValidation();
  const legalSummary = summarizeLegalResults(legalResults);
  const documentSummary = summarizeDocumentResults(documentResults);
  const averageProcessingTimeMs = legalResults.length
    ? Math.round(legalResults.reduce((sum, result) => sum + result.elapsed_ms, 0) / legalResults.length)
    : 0;

  const report = {
    generated_at: new Date().toISOString(),
    verify_url: VERIFY_URL,
    legal_summary: legalSummary,
    document_summary: documentSummary,
    chat_validation: chatValidation,
    average_processing_time_ms: averageProcessingTimeMs,
    legal_results: legalResults,
    document_results: documentResults,
  };

  fs.writeFileSync(REPORT_JSON_PATH, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(REPORT_MD_PATH, renderMarkdown(report));

  console.log(`[regression] Wrote ${REPORT_JSON_PATH}`);
  console.log(`[regression] Wrote ${REPORT_MD_PATH}`);

  const failed =
    legalSummary.failed +
    documentSummary.failed +
    (chatValidation.skipped ? 0 : chatValidation.failed);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main();
