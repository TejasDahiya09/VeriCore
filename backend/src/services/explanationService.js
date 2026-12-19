function toPercent(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return 0;
  }

  return Math.round(Math.max(0, Math.min(1, numeric)) * 100);
}

function extractKeywordMatches(matchReasons = []) {
  const keywordReason = matchReasons.find((reason) => /^Keyword match/i.test(String(reason || "")));
  if (!keywordReason || !keywordReason.includes(":")) {
    return [];
  }

  return keywordReason
    .split(":")
    .slice(1)
    .join(":")
    .split(",")
    .map((keyword) => keyword.trim())
    .filter(Boolean);
}

function extractCalibrationRules(matchReasons = []) {
  return matchReasons
    .filter((reason) => (
      /^Calibration boost:/i.test(String(reason || "")) ||
      /^Boosted by /i.test(String(reason || ""))
    ))
    .map((reason) => String(reason)
      .replace(/^Calibration boost:\s*/i, "")
      .replace(/^Boosted by\s*/i, "")
      .replace(/\s+rule$/i, "")
      .trim())
    .filter(Boolean);
}

function buildRetrievalExplanation(legalMatch = {}, retrievalRank = 1) {
  const matchReasons = Array.isArray(legalMatch.match_reasons)
    ? legalMatch.match_reasons
    : [];
  const hybridScore = Number(legalMatch.hybrid_score ?? legalMatch.similarity_score ?? legalMatch.similarity ?? 0);
  const similarityScore = Number(legalMatch.vector_score ?? legalMatch.similarity ?? legalMatch.similarity_score ?? 0);
  const titleScore = Number(legalMatch.title_score || 0);

  return {
    selected_section: String(legalMatch.section_number || legalMatch.section || "").trim() || null,
    confidence: toPercent(hybridScore),
    retrieval_rank: retrievalRank,
    retrieval_explanation: {
      similarity: toPercent(similarityScore),
      hybrid_score: toPercent(hybridScore),
      keyword_matches: extractKeywordMatches(matchReasons),
      title_match: titleScore > 0 || matchReasons.some((reason) => /title match/i.test(String(reason || ""))),
      calibration_rules: extractCalibrationRules(matchReasons),
      match_reasons: matchReasons,
    },
    verdict_explanation: null,
    citation_explanation: null,
  };
}

function buildRetrievalExplanations(legalMatches = []) {
  return (Array.isArray(legalMatches) ? legalMatches : []).map((match, index) => (
    buildRetrievalExplanation(match, index + 1)
  ));
}

module.exports = {
  buildRetrievalExplanation,
  buildRetrievalExplanations,
};
