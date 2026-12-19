require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });

const fs = require("fs");
const path = require("path");

const CURRENT_REPORT_PATH = path.resolve(__dirname, "../retrieval_benchmark_report.json");
const OUT_JSON_PATH = path.resolve(__dirname, "../retrieval_calibration_report.json");
const OUT_MD_PATH = path.resolve(__dirname, "../retrieval_calibration_report.md");

const baselineSummary = {
  tests: 31,
  top1_accuracy: 52,
  top3_accuracy: 74,
  top5_accuracy: 84,
  average_similarity: 78,
  average_hybrid_score: 77,
  weak_sections: ["10", "11", "23", "25", "182", "183", "190", "191", "193", "194", "195"],
  strongest_sections: ["12", "28", "29", "73", "184", "185", "186", "187", "188", "192"],
};

function delta(after, before) {
  return Number(after || 0) - Number(before || 0);
}

function buildMarkdown(report) {
  const { before, after, improvements } = report;
  const lines = [
    "# VeriCore Retrieval Calibration Report",
    "",
    `Date: ${report.generated_at}`,
    "",
    "## Summary",
    "",
    "| Metric | Before | After | Change |",
    "|---|---:|---:|---:|",
    `| Tests | ${before.tests} | ${after.tests} | ${delta(after.tests, before.tests)} |`,
    `| Top-1 Accuracy | ${before.top1_accuracy}% | ${after.top1_accuracy}% | +${improvements.top1_accuracy_delta}% |`,
    `| Top-3 Accuracy | ${before.top3_accuracy}% | ${after.top3_accuracy}% | +${improvements.top3_accuracy_delta}% |`,
    `| Top-5 Accuracy | ${before.top5_accuracy}% | ${after.top5_accuracy}% | +${improvements.top5_accuracy_delta}% |`,
    `| Average Similarity | ${before.average_similarity}% | ${after.average_similarity}% | +${improvements.average_similarity_delta}% |`,
    `| Average Hybrid Score | ${before.average_hybrid_score}% | ${after.average_hybrid_score}% | +${improvements.average_hybrid_score_delta}% |`,
    "",
    "## Target Check",
    "",
    `- Top-1 target >= 75%: ${after.top1_accuracy >= 75 ? "PASS" : "MISS"} (${after.top1_accuracy}%)`,
    `- Top-3 target >= 90%: ${after.top3_accuracy >= 90 ? "PASS" : "MISS"} (${after.top3_accuracy}%)`,
    `- Top-5 target >= 95%: ${after.top5_accuracy >= 95 ? "PASS" : "MISS"} (${after.top5_accuracy}%)`,
    "",
    "## Weak Sections After Calibration",
    "",
    after.weak_sections.length ? after.weak_sections.map((section) => `- Section ${section}`).join("\n") : "None",
    "",
    "## Strongest Sections After Calibration",
    "",
    after.strongest_sections.length ? after.strongest_sections.map((section) => `- Section ${section}`).join("\n") : "None",
    "",
    "## Section-Wise Accuracy After Calibration",
    "",
    "| Section | Tests | Top-1 | Top-3 | Top-5 | Avg Hybrid |",
    "|---|---:|---:|---:|---:|---:|",
    ...after.section_wise_accuracy.map((entry) => (
      `| ${entry.section} | ${entry.tests} | ${entry.top1_accuracy}% | ${entry.top3_accuracy}% | ${entry.top5_accuracy}% | ${entry.average_hybrid_score}% |`
    )),
    "",
    "## Notes",
    "",
    "Retrieval calibration was applied after hybrid ranking. It injects section-specific candidates and applies bounded score boosts or reductions based on legal trigger phrases.",
    "",
    "No changes were made to Gemini, embeddings, Atlas vector search, verdict calibration, or schemas.",
  ];

  return lines.join("\n");
}

function main() {
  const currentReport = JSON.parse(fs.readFileSync(CURRENT_REPORT_PATH, "utf8"));
  const after = currentReport.summary;
  const report = {
    generated_at: new Date().toISOString(),
    before: baselineSummary,
    after,
    improvements: {
      top1_accuracy_delta: delta(after.top1_accuracy, baselineSummary.top1_accuracy),
      top3_accuracy_delta: delta(after.top3_accuracy, baselineSummary.top3_accuracy),
      top5_accuracy_delta: delta(after.top5_accuracy, baselineSummary.top5_accuracy),
      average_similarity_delta: delta(after.average_similarity, baselineSummary.average_similarity),
      average_hybrid_score_delta: delta(after.average_hybrid_score, baselineSummary.average_hybrid_score),
    },
    calibrated_results: currentReport.results,
  };

  fs.writeFileSync(OUT_JSON_PATH, JSON.stringify(report, null, 2));
  fs.writeFileSync(OUT_MD_PATH, buildMarkdown(report));
  console.log(`Wrote ${OUT_JSON_PATH}`);
  console.log(`Wrote ${OUT_MD_PATH}`);
}

if (require.main === module) {
  main();
}
