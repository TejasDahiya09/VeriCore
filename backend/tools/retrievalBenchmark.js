require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });

const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const dataset = require("../data/retrievalBenchmarkDataset");
const { getEmbedding } = require("../src/services/embeddingService");
const { retrieveHybridSections } = require("../src/services/hybridRetrievalService");

const REPORT_JSON_PATH = path.resolve(__dirname, "../retrieval_benchmark_report.json");
const REPORT_MD_PATH = path.resolve(__dirname, "../retrieval_benchmark_report.md");

function normalizeSection(section) {
  return String(section || "").trim();
}

function percent(value) {
  return Math.round(value * 100);
}

function average(values = []) {
  const finite = values.filter((value) => Number.isFinite(value));
  if (!finite.length) return 0;
  return finite.reduce((sum, value) => sum + value, 0) / finite.length;
}

function hasHit(retrievedSections, expectedSections, limit) {
  const expected = new Set(expectedSections.map(normalizeSection));
  return retrievedSections.slice(0, limit).some((section) => expected.has(normalizeSection(section)));
}

function buildSectionStats(results = []) {
  const stats = new Map();

  for (const result of results) {
    for (const section of result.expected) {
      const key = normalizeSection(section);
      if (!stats.has(key)) {
        stats.set(key, {
          section: key,
          tests: 0,
          top1_hits: 0,
          top3_hits: 0,
          top5_hits: 0,
          average_hybrid_score: 0,
          hybrid_scores: [],
        });
      }

      const entry = stats.get(key);
      entry.tests += 1;
      if (result.top1) entry.top1_hits += 1;
      if (result.top3) entry.top3_hits += 1;
      if (result.top5) entry.top5_hits += 1;

      const matchingRetrieved = result.retrieved.find((item) => normalizeSection(item.section) === key);
      if (matchingRetrieved && Number.isFinite(matchingRetrieved.hybrid_score)) {
        entry.hybrid_scores.push(matchingRetrieved.hybrid_score);
      }
    }
  }

  return [...stats.values()].map((entry) => ({
    section: entry.section,
    tests: entry.tests,
    top1_accuracy: percent(entry.top1_hits / entry.tests),
    top3_accuracy: percent(entry.top3_hits / entry.tests),
    top5_accuracy: percent(entry.top5_hits / entry.tests),
    average_hybrid_score: percent(average(entry.hybrid_scores)),
  })).sort((a, b) => Number(a.section) - Number(b.section));
}

function buildSummary(results = []) {
  const tests = results.length;
  const sectionWiseAccuracy = buildSectionStats(results);

  const summary = {
    tests,
    top1_accuracy: tests ? percent(results.filter((result) => result.top1).length / tests) : 0,
    top3_accuracy: tests ? percent(results.filter((result) => result.top3).length / tests) : 0,
    top5_accuracy: tests ? percent(results.filter((result) => result.top5).length / tests) : 0,
    average_similarity: percent(average(results.map((result) => result.top_similarity))),
    average_hybrid_score: percent(average(results.map((result) => result.top_hybrid_score))),
    section_wise_accuracy: sectionWiseAccuracy,
    weak_sections: sectionWiseAccuracy
      .filter((entry) => entry.top5_accuracy < 100 || entry.top1_accuracy < 70)
      .map((entry) => entry.section),
    strongest_sections: sectionWiseAccuracy
      .filter((entry) => entry.top1_accuracy === 100 && entry.top5_accuracy === 100)
      .map((entry) => entry.section),
  };

  return summary;
}

function buildMarkdownReport(report) {
  const lines = [
    "# VeriCore Retrieval Benchmark Report",
    "",
    `Date: ${new Date().toISOString()}`,
    "",
    "## Summary",
    "",
    `- Tests: ${report.summary.tests}`,
    `- Top-1 Accuracy: ${report.summary.top1_accuracy}%`,
    `- Top-3 Accuracy: ${report.summary.top3_accuracy}%`,
    `- Top-5 Accuracy: ${report.summary.top5_accuracy}%`,
    `- Average Similarity: ${report.summary.average_similarity}%`,
    `- Average Hybrid Score: ${report.summary.average_hybrid_score}%`,
    "",
    "## Weak Sections",
    "",
    report.summary.weak_sections.length ? report.summary.weak_sections.map((section) => `- Section ${section}`).join("\n") : "None",
    "",
    "## Strongest Sections",
    "",
    report.summary.strongest_sections.length ? report.summary.strongest_sections.map((section) => `- Section ${section}`).join("\n") : "None",
    "",
    "## Section-Wise Accuracy",
    "",
    "| Section | Tests | Top-1 | Top-3 | Top-5 | Avg Hybrid |",
    "|---|---:|---:|---:|---:|---:|",
    ...report.summary.section_wise_accuracy.map((entry) => (
      `| ${entry.section} | ${entry.tests} | ${entry.top1_accuracy}% | ${entry.top3_accuracy}% | ${entry.top5_accuracy}% | ${entry.average_hybrid_score}% |`
    )),
    "",
    "## Test Details",
    "",
    ...report.results.flatMap((result) => [
      `### ${result.id}`,
      "",
      `Query: ${result.query}`,
      "",
      `Expected: ${result.expected.join(", ")}`,
      "",
      `Retrieved: ${result.retrieved.map((item) => `${item.section} (${item.hybrid_score_percent}%)`).join(", ")}`,
      "",
      `Top-1: ${result.top1 ? "PASS" : "FAIL"} | Top-3: ${result.top3 ? "PASS" : "FAIL"} | Top-5: ${result.top5 ? "PASS" : "FAIL"}`,
      "",
    ]),
  ];

  return lines.join("\n");
}

async function runBenchmark() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error("MONGO_URI or MONGODB_URI is required");
  }

  await mongoose.connect(mongoUri);
  console.log(`[retrievalBenchmark] Connected to MongoDB. Running ${dataset.length} tests...`);

  const results = [];

  for (let index = 0; index < dataset.length; index += 1) {
    const item = dataset[index];
    console.log(`[retrievalBenchmark] ${index + 1}/${dataset.length} ${item.id}`);

    const embedding = await getEmbedding(item.query);
    if (!embedding) {
      results.push({
        id: item.id,
        query: item.query,
        expected: item.expected_sections,
        retrieved: [],
        top1: false,
        top3: false,
        top5: false,
        top_similarity: 0,
        top_hybrid_score: 0,
        error: "Embedding failed",
      });
      continue;
    }

    const retrieved = await retrieveHybridSections(item.query, embedding, { limit: 5 });
    const retrievedSections = retrieved.map((section) => normalizeSection(section.section_number || section.section));
    const topSimilarity = Number(retrieved[0]?.vector_score ?? retrieved[0]?.similarity_score ?? 0);
    const topHybridScore = Number(retrieved[0]?.hybrid_score ?? retrieved[0]?.similarity_score ?? 0);

    results.push({
      id: item.id,
      query: item.query,
      expected: item.expected_sections.map(normalizeSection),
      retrieved: retrieved.map((section) => ({
        section: normalizeSection(section.section_number || section.section),
        title: section.title || null,
        similarity: Number(section.vector_score ?? section.similarity_score ?? 0),
        similarity_percent: percent(Number(section.vector_score ?? section.similarity_score ?? 0)),
        hybrid_score: Number(section.hybrid_score ?? section.similarity_score ?? 0),
        hybrid_score_percent: percent(Number(section.hybrid_score ?? section.similarity_score ?? 0)),
        keyword_score: Number(section.keyword_score || 0),
        title_score: Number(section.title_score || 0),
        legal_boost_score: Number(section.legal_boost_score || 0),
        match_reasons: section.match_reasons || [],
      })),
      top1: hasHit(retrievedSections, item.expected_sections, 1),
      top3: hasHit(retrievedSections, item.expected_sections, 3),
      top5: hasHit(retrievedSections, item.expected_sections, 5),
      top_similarity: topSimilarity,
      top_similarity_percent: percent(topSimilarity),
      top_hybrid_score: topHybridScore,
      top_hybrid_score_percent: percent(topHybridScore),
    });
  }

  const report = {
    generated_at: new Date().toISOString(),
    summary: buildSummary(results),
    results,
  };

  fs.writeFileSync(REPORT_JSON_PATH, JSON.stringify(report, null, 2));
  fs.writeFileSync(REPORT_MD_PATH, buildMarkdownReport(report));

  console.log(`[retrievalBenchmark] Wrote ${REPORT_JSON_PATH}`);
  console.log(`[retrievalBenchmark] Wrote ${REPORT_MD_PATH}`);
  console.log(JSON.stringify(report.summary, null, 2));

  await mongoose.connection.close();
}

if (require.main === module) {
  runBenchmark().catch(async (err) => {
    console.error(`[retrievalBenchmark] ${err.stack || err.message}`);
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close().catch(() => {});
    }
    process.exit(1);
  });
}

module.exports = {
  runBenchmark,
  buildSummary,
};
