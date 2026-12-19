const {
  RISK_RECOMMENDATION_TEMPLATES,
  MISSING_CLAUSE_TEMPLATES,
  LEGAL_IMPROVEMENT_TEMPLATES,
} = require("../data/recommendationTemplates");

function uniqueRecommendations(recommendations = []) {
  const seen = new Set();

  return recommendations.filter((recommendation) => {
    const key = `${recommendation.type}:${recommendation.category}:${recommendation.suggested_text}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function getClaimRisks(claim = {}) {
  if (Array.isArray(claim.risks)) {
    return claim.risks;
  }
  if (Array.isArray(claim.metadata?.risks)) {
    return claim.metadata.risks;
  }
  return [];
}

function getVerdictLabel(claim = {}) {
  return claim.verdict_label || claim.metadata?.verdict_label || claim.verdict || "";
}

function generateClaimRecommendations(claim = {}) {
  const recommendations = [];

  for (const risk of getClaimRisks(claim)) {
    const template = RISK_RECOMMENDATION_TEMPLATES[risk.category];
    if (!template) {
      continue;
    }

    recommendations.push({
      type: template.type,
      category: risk.category,
      suggested_text: template.suggested_text,
    });
  }

  const verdictLabel = getVerdictLabel(claim);
  const legalTemplate = LEGAL_IMPROVEMENT_TEMPLATES[verdictLabel] ||
    LEGAL_IMPROVEMENT_TEMPLATES[String(verdictLabel).toUpperCase()];

  if (legalTemplate) {
    recommendations.push({
      type: "Legal Improvement",
      category: verdictLabel,
      suggested_text: legalTemplate,
    });
  }

  return {
    recommendations: uniqueRecommendations(recommendations),
  };
}

function generateMissingClauseRecommendations(clauseCompleteness = {}) {
  const missingClauses = Array.isArray(clauseCompleteness.missing_clauses)
    ? clauseCompleteness.missing_clauses
    : [];

  const recommendations = missingClauses
    .map((clause) => {
      const name = clause.name || clause;
      const suggestedText = MISSING_CLAUSE_TEMPLATES[name];
      if (!suggestedText) {
        return null;
      }

      return {
        type: "Missing Clause",
        category: name,
        suggested_text: suggestedText,
      };
    })
    .filter(Boolean);

  return {
    recommendations: uniqueRecommendations(recommendations),
  };
}

function generateDocumentRecommendations({ claims = [], clauseCompleteness = {} } = {}) {
  const claimRecommendations = claims.flatMap((claim) => {
    const claimText = claim.claim_text || claim.input_text || null;
    return generateClaimRecommendations(claim).recommendations.map((recommendation) => ({
      ...recommendation,
      claim_text: claimText,
    }));
  });

  const missingClauseRecommendations = generateMissingClauseRecommendations(clauseCompleteness).recommendations;

  return {
    recommendations: uniqueRecommendations([
      ...missingClauseRecommendations,
      ...claimRecommendations,
    ]),
  };
}

module.exports = {
  generateClaimRecommendations,
  generateMissingClauseRecommendations,
  generateDocumentRecommendations,
};
