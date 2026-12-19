/**
 * Convert numeric internal scores into human-facing verdict, confidence, risk
 * and evidence strength according to the Phase 1 mappings.
 */
function mapScoreToRisk(score) {
  if (score > 0.9) return "Low";
  if (score > 0.75) return "Medium";
  if (score > 0.5) return "High";
  return "Critical";
}

function mapScoreToConfidence(score) {
  if (score >= 0.95) return "Very High";
  if (score >= 0.85) return "High";
  if (score >= 0.7) return "Moderate";
  if (score >= 0.5) return "Low";
  return "Very Low";
}

function mapScoreToVerdict(score) {
  if (score >= 0.9) return "VERIFIED";
  if (score >= 0.75) return "PARTIALLY VERIFIED";
  return "NOT VERIFIED";
}

function mapVerdictToLabel(verdict) {
  const normalized = String(verdict || "").toUpperCase();
  if (normalized === "VERIFIED") return "Legally Supported";
  if (normalized === "PARTIALLY VERIFIED") return "Requires Legal Review";
  return "Potential Legal Issue";
}

function mapSimilarityToMatchQuality(similarityScore) {
  const score = Math.max(0, Math.min(1, Number(similarityScore) || 0));
  if (score >= 0.92) return "Excellent";
  if (score >= 0.8) return "Good";
  if (score >= 0.65) return "Fair";
  return "Weak";
}

function mapEvidenceStrength(matches = []) {
  const count = Array.isArray(matches) ? matches.length : 0;
  if (count === 0) return "Insufficient";

  const scores = matches
    .map((match) => Number(match?.hybrid_score ?? match?.similarity_score ?? match?.similarity ?? 0))
    .filter((score) => Number.isFinite(score));

  const topScore = scores.length ? Math.max(...scores) : 0;
  const averageScore = scores.length
    ? scores.reduce((sum, score) => sum + score, 0) / scores.length
    : 0;

  if (count >= 3 && (topScore >= 0.88 || averageScore >= 0.8)) return "Strong";
  if (count >= 3 && topScore >= 0.55) return "Moderate";
  if (count >= 2 && (topScore >= 0.8 || averageScore >= 0.7)) return "Moderate";
  if (topScore >= 0.65 || averageScore >= 0.6) return "Weak";
  return "Insufficient";
}

function buildHumanVerdict({
  final_score = 0,
  fusion_verdict = null,
  legalMatches = [],
  signals = {},
  text = "",
} = {}) {
  const score = Math.max(0, Math.min(1, Number(final_score) || 0));
  const normalizedFusionVerdict = String(fusion_verdict || "").toUpperCase();
  const legalReferenceCount = Array.isArray(legalMatches) ? legalMatches.length : 0;
  const contradictionScore = Math.max(0, Math.min(1, Number(signals.contradiction_score) || 0));
  const llmScore = Math.max(0, Math.min(1, Number(signals.llm_score) || 0));
  const fallbackVerdict = mapScoreToVerdict(score);
  const evidence_strength = mapEvidenceStrength(legalMatches);
  const topLegalSimilarity = legalReferenceCount
    ? Math.max(...legalMatches.map((match) => Number(match.hybrid_score ?? match.similarity_score ?? match.similarity ?? 0)))
    : 0;
  let legal_match_quality = mapSimilarityToMatchQuality(topLegalSimilarity);
  const hasUsefulEvidence = ["Moderate", "Strong"].includes(evidence_strength);
  const isFusionSafe = normalizedFusionVerdict === "SAFE";
  const isFusionRisky = normalizedFusionVerdict === "RISKY";
  const lowContradiction = contradictionScore < 0.2;
  const moderateContradiction = contradictionScore < 0.45;
  const highContradiction = contradictionScore > 0.6;
  const claimText = String(text || "").toLowerCase();
  const explicitLegalIssue = [
    /\bminor\b/,
    /\b16[-\s]?year[-\s]?old\b/,
    /\bunlawful object\b/,
    /\bunlawful consideration\b/,
    /\bwithout\s+lawful\s+consideration\b/,
    /\bwithout\s+consideration\b.*\bnot\s+be\s+enforceable\b/,
    /\bmay\s+not\s+be\s+enforceable\b.*\bconsideration\b/,
    /\bconsideration\s+is\s+unlawful\b/,
    /\bpart\s+of\s+(?:the\s+)?consideration\s+is\s+unlawful\b/,
    /\bconsideration\b.*\bunlawful\b/,
    /\bforbidden by law\b/,
    /\bopposed to public policy\b/,
    /\bvoid\b/,
    /\buncertain\b/,
    /\bindefinite\b/,
  ].some((pattern) => pattern.test(claimText));
  const supportedLegalSubject = [
    /\bbreach\b/,
    /\bcompensat(?:e|ion)\b/,
    /\bloss(?:es)?\b/,
    /\bdamages?\b/,
    /\bfree consent\b/,
    /\blawful consideration\b/,
    /\bcompetent\b/,
    /\bsound mind\b/,
    /\babove 18\b/,
    /\bnatural love and affection\b/,
    /\bregistered and written\b/,
    /\bclear formula\b/,
    /\bfixed later by a clear formula\b/,
    /\bagent\b.*\blawful thing\b/,
    /\blawful thing\b.*\bagency\b/,
    /\bnecessary for the agency\b/,
    /\bauthority\b.*\blawful\b/,
  ].some((pattern) => pattern.test(claimText));
  const reviewSupportedSubject = [
    /\bclear formula\b/,
    /\bfixed later by a clear formula\b/,
    /\bprice\b.*\bclear formula\b/,
    /\bagent\b.*\blawful thing\b/,
    /\blawful thing\b.*\bagency\b/,
    /\bnecessary for the agency\b/,
    /\bauthority\b.*\blawful\b/,
  ].some((pattern) => pattern.test(claimText));
  const neutralContractSubject = [
    /\bagreement\s+is\s+entered\s+into\s+between\b/,
    /\bentered\s+into\s+between\b/,
    /\bshall\s+provide\b.*\bservices?\b/,
    /\bsoftware development services?\b/,
    /\bagrees?\s+to\s+pay\b/,
    /\bper\s+month\b/,
    /\bmonthly\b/,
    /\bvalid\s+for\s+\d+\s+(?:day|month|year)s?\b/,
    /\bremain\s+valid\b/,
    /\bmutual discussion\b/,
    /\bbefore legal proceedings\b/,
  ].some((pattern) => pattern.test(claimText));
  const paymentConsiderationSupport =
    !explicitLegalIssue &&
    [/\bagrees?\s+to\s+pay\b/, /\bpayment\b/, /\bper\s+month\b/, /\bconsideration\b/, /₹\s?\d+/, /\binr\s?\d+/]
      .some((pattern) => pattern.test(claimText));
  const textbookCapacitySupport =
    !explicitLegalIssue &&
    [/\babove 18\b/, /\bsound mind\b/, /\blegally competent\b/, /\bcompetent\b.*\benter\b/]
      .some((pattern) => pattern.test(claimText));
  if (supportedLegalSubject && legalReferenceCount >= 2 && topLegalSimilarity >= 0.55 && ["Weak", "Fair"].includes(legal_match_quality)) {
    legal_match_quality = "Good";
  }
  const hasUsefulLegalMatch = ["Good", "Excellent"].includes(legal_match_quality);
  const strongLegalSupport =
    legalReferenceCount >= 2 &&
    hasUsefulLegalMatch &&
    hasUsefulEvidence;
  const strongReasonedSupport =
    strongLegalSupport &&
    moderateContradiction &&
    (llmScore >= 0.6 || supportedLegalSubject);

  let verdict = fallbackVerdict;
  let confidence = mapScoreToConfidence(score);
  let risk = mapScoreToRisk(score);

  if (highContradiction || explicitLegalIssue || legalReferenceCount === 0 || (isFusionRisky && !strongReasonedSupport)) {
    verdict = "NOT VERIFIED";
  } else if (
    (isFusionSafe || strongReasonedSupport) &&
    strongLegalSupport &&
    moderateContradiction
  ) {
    verdict = "VERIFIED";
  }

  if (verdict === "VERIFIED") {
    risk = "Low";

    if (
      legalReferenceCount >= 3 &&
      (legal_match_quality === "Excellent" || textbookCapacitySupport) &&
      (evidence_strength === "Strong" || (textbookCapacitySupport && evidence_strength === "Moderate")) &&
      contradictionScore < 0.1
    ) {
      confidence = "High";
    } else {
      confidence = "Moderate";
    }
  } else if (verdict === "PARTIALLY VERIFIED") {
    risk = lowContradiction ? "Medium" : "High";
    confidence = legal_match_quality === "Fair" ? "Low" : confidence;
  } else if (verdict === "NOT VERIFIED") {
    if (highContradiction || (legalReferenceCount === 0 && score < 0.35) || (isFusionRisky && llmScore < 0.3)) {
      risk = "Critical";
      confidence = "Very Low";
    } else if (legalReferenceCount >= 1 && contradictionScore < 0.6) {
      risk = "High";
      confidence = confidence === "Very Low" ? "Low" : confidence;
    }
  }

  if (
    verdict === "NOT VERIFIED" &&
    paymentConsiderationSupport &&
    legalReferenceCount >= 1 &&
    contradictionScore < 0.2
  ) {
    verdict = "VERIFIED";
    risk = "Low";
    confidence = hasUsefulLegalMatch ? "Moderate" : "Low";
  }

  if (
    verdict === "NOT VERIFIED" &&
    !explicitLegalIssue &&
    neutralContractSubject &&
    legalReferenceCount >= 1 &&
    contradictionScore < 0.6
  ) {
    verdict = "PARTIALLY VERIFIED";
    risk = "Medium";
    confidence = confidence === "Very Low" ? "Low" : confidence;
  }

  if (
    verdict === "NOT VERIFIED" &&
    !explicitLegalIssue &&
    reviewSupportedSubject &&
    legalReferenceCount >= 1 &&
    contradictionScore < 0.6
  ) {
    verdict = "PARTIALLY VERIFIED";
    risk = "Medium";
    confidence = confidence === "Very Low" ? "Low" : confidence;
  }

  if ((isFusionSafe || strongReasonedSupport) && legalReferenceCount >= 2 && moderateContradiction) {
    if (risk === "Critical") {
      risk = hasUsefulLegalMatch ? "Low" : "Medium";
    }

    if (confidence === "Very Low") {
      confidence = hasUsefulLegalMatch && hasUsefulEvidence ? "Moderate" : "Low";
    }
  }

  return {
    verdict,
    verdict_label: mapVerdictToLabel(verdict),
    confidence,
    risk,
    evidence_strength,
    legal_match_quality,
  };
}

module.exports = {
  buildHumanVerdict,
};
