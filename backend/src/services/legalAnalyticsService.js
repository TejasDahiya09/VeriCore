const { analyzeClaimRecordsCompleteness } = require("./clauseCompletenessService");
const { calculateContractHealth } = require("./contractHealthService");

const RISK_BUCKETS = ["critical", "high", "medium", "low"];

function average(values = []) {
  const finite = values.filter((value) => Number.isFinite(value));
  if (!finite.length) return null;
  return Math.round(finite.reduce((sum, value) => sum + value, 0) / finite.length);
}

function incrementCounter(map, key) {
  if (!key) return;
  map.set(key, (map.get(key) || 0) + 1);
}

function topCounterValue(map) {
  let top = null;
  for (const [name, count] of map.entries()) {
    if (!top || count > top.count) {
      top = { name, count };
    }
  }
  return top;
}

function calculateClauseCoverage(claims = []) {
  const completeness = analyzeClaimRecordsCompleteness(claims);
  const present = completeness.present_clauses.length;
  const missing = completeness.missing_clauses.length;
  const total = present + missing;

  return {
    coverage: total ? Math.round((present / total) * 100) : 0,
    present,
    missing,
    completeness,
  };
}

function calculateRiskDistribution(claims = []) {
  const distribution = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };
  const riskCounts = new Map();

  for (const claim of claims) {
    const risks = Array.isArray(claim?.metadata?.risks)
      ? claim.metadata.risks
      : Array.isArray(claim?.risks)
        ? claim.risks
        : [];

    for (const risk of risks) {
      const severity = String(risk?.severity || "low").trim().toLowerCase();
      const bucket = RISK_BUCKETS.includes(severity) ? severity : "low";
      distribution[bucket] += 1;
      incrementCounter(riskCounts, risk?.category);
    }
  }

  return {
    distribution,
    most_common_risk: topCounterValue(riskCounts),
  };
}

function calculateHealthBreakdown(documents = []) {
  const componentValues = documents
    .map((document) => document?.metadata?.contract_health?.components)
    .filter(Boolean);

  const legalCompliance = average(componentValues.map((item) => item.legal_compliance));
  const completeness = average(componentValues.map((item) => item.completeness));
  const riskScore = average(componentValues.map((item) => item.risk_score));
  const contradictionScore = average(componentValues.map((item) => item.contradiction_score));

  return {
    legal_compliance: {
      score: legalCompliance ?? 0,
      weighted: legalCompliance === null ? 0 : Math.round(legalCompliance * 0.4),
      max: 40,
    },
    completeness: {
      score: completeness ?? 0,
      weighted: completeness === null ? 0 : Math.round(completeness * 0.3),
      max: 30,
    },
    risk: {
      score: riskScore ?? 0,
      weighted: riskScore === null ? 0 : Math.round(riskScore * 0.2),
      max: 20,
    },
    contradiction: {
      score: contradictionScore ?? 0,
      weighted: contradictionScore === null ? 0 : Math.round(contradictionScore * 0.1),
      max: 10,
    },
  };
}

function calculatePortfolioAnalytics({ documents = [], claims = [] } = {}) {
  const documentsWithClaims = documents.filter((document) => (Number(document.total_claims) || 0) > 0);
  const coverageValues = [];
  const healthValues = [];
  const missingClauseCounts = new Map();

  for (const document of documentsWithClaims) {
    const completeness = document?.metadata?.clause_completeness;
    const contractHealth = document?.metadata?.contract_health;

    if (completeness) {
      const present = completeness.present_clauses?.length || 0;
      const missing = completeness.missing_clauses?.length || 0;
      const total = present + missing;
      if (total > 0) {
        coverageValues.push(Math.round((present / total) * 100));
      }
      for (const clause of completeness.missing_clauses || []) {
        incrementCounter(missingClauseCounts, clause.name || clause);
      }
    }

    if (Number.isFinite(contractHealth?.health_score)) {
      healthValues.push(contractHealth.health_score);
    } else {
      const documentClaims = claims.filter((claim) => claim.document_id === document.id);
      if (documentClaims.length > 0 && completeness) {
        const calculated = calculateContractHealth({
          claims: documentClaims,
          completeness_score: completeness.completeness_score,
        });
        healthValues.push(calculated.health_score);
      }
    }
  }

  const riskResult = calculateRiskDistribution(claims);

  return {
    average_health_score: average(healthValues) ?? 0,
    average_clause_coverage: average(coverageValues) ?? 0,
    risk_distribution: riskResult.distribution,
    most_common_risk: riskResult.most_common_risk,
    most_missing_clause: topCounterValue(missingClauseCounts),
    health_breakdown: calculateHealthBreakdown(documentsWithClaims),
  };
}

module.exports = {
  calculateClauseCoverage,
  calculateRiskDistribution,
  calculateHealthBreakdown,
  calculatePortfolioAnalytics,
};
