const VERDICT_SCORES = {
  VERIFIED: 100,
  SAFE: 100,
  "PARTIALLY VERIFIED": 60,
  UNCERTAIN: 60,
  "NOT VERIFIED": 20,
  RISKY: 20,
  ERROR: 0,
};

const RISK_PENALTIES = {
  High: 15,
  Medium: 8,
  Low: 3,
};

function clampScore(value) {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round(value)));
}

function scoreVerdict(verdict) {
  const normalized = String(verdict || "").trim().toUpperCase();
  return Object.prototype.hasOwnProperty.call(VERDICT_SCORES, normalized)
    ? VERDICT_SCORES[normalized]
    : 60;
}

function calculateLegalCompliance(claims = []) {
  if (!claims.length) {
    return 0;
  }

  const total = claims.reduce((sum, claim) => sum + scoreVerdict(claim?.verdict), 0);
  return clampScore(total / claims.length);
}

function extractRisks(claims = []) {
  return claims.flatMap((claim) => {
    if (Array.isArray(claim?.metadata?.risks)) {
      return claim.metadata.risks;
    }
    if (Array.isArray(claim?.risks)) {
      return claim.risks;
    }
    return [];
  });
}

function calculateRiskScore(claims = []) {
  const risks = extractRisks(claims);
  const totalPenalty = risks.reduce((sum, risk) => {
    const severity = String(risk?.severity || "").trim();
    return sum + (RISK_PENALTIES[severity] || 0);
  }, 0);

  return clampScore(100 - totalPenalty);
}

function calculateContradictionScore(claims = []) {
  const values = claims
    .map((claim) => claim?.contradiction_score)
    .filter((value) => Number.isFinite(value));

  if (!values.length) {
    return 100;
  }

  const averageContradiction = values.reduce((sum, value) => sum + value, 0) / values.length;
  return clampScore((1 - averageContradiction) * 100);
}

function gradeHealthScore(score) {
  if (score >= 90) return "Excellent";
  if (score >= 75) return "Good";
  if (score >= 60) return "Needs Review";
  return "High Risk";
}

function calculateContractHealth({ claims = [], completeness_score = 0 } = {}) {
  const legalCompliance = calculateLegalCompliance(claims);
  const completeness = clampScore(completeness_score);
  const riskScore = calculateRiskScore(claims);
  const contradictionScore = calculateContradictionScore(claims);

  let healthScore = clampScore(
    (legalCompliance * 0.4) +
    (completeness * 0.3) +
    (riskScore * 0.2) +
    (contradictionScore * 0.1)
  );

  if (completeness < 50) {
    healthScore = Math.min(healthScore, 59);
  } else if (completeness < 65) {
    healthScore = Math.min(healthScore, 74);
  }

  return {
    health_score: healthScore,
    grade: gradeHealthScore(healthScore),
    components: {
      legal_compliance: legalCompliance,
      completeness,
      risk_score: riskScore,
      contradiction_score: contradictionScore,
    },
  };
}

module.exports = {
  VERDICT_SCORES,
  RISK_PENALTIES,
  calculateContractHealth,
  calculateLegalCompliance,
  calculateRiskScore,
  calculateContradictionScore,
  gradeHealthScore,
};
