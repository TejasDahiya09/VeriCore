/**
 * NLI Service - Natural Language Inference
 * 
 * Computes contradiction scores by checking if claims entail, are neutral to,
 * or contradict external evidence (Wikipedia summaries).
 * 
 * Uses RoBERTa-MNLI model loaded on GPU via FastAPI microservice.
 */

const axios = require("axios");

const NLI_SERVICE_URL = process.env.NLI_SERVICE_URL || "http://127.0.0.1:8000/nli";

// If Wikipedia snippet is meta-discussing a debunked topic (e.g., "Flat Earth"),
// we use a reference premise that's commonly accepted
const REFERENCE_PREMISES = {
  "flat earth": "The Earth is a spheroid that orbits the Sun.",
  "ancient earth model": "The Earth is a sphere.",
  "geocentric": "The Earth orbits the Sun."
};

/**
 * Get a good reference premise if the Wikipedia article is meta-discussing a false claim
 */
function getReferenceForTopic(wikipediaTitle) {
  for (const [keyword, premise] of Object.entries(REFERENCE_PREMISES)) {
    if (wikipediaTitle && wikipediaTitle.toLowerCase().includes(keyword)) {
      return premise;
    }
  }
  return null; // Use snippet if no special reference
}

/**
 * Compute NLI between premise (evidence) and hypothesis (claim)
 * 
 * Returns:
 * {
 *   entailment: float (0-1),
 *   neutral: float (0-1),
 *   contradiction: float (0-1)
 * }
 * 
 * Contradiction score is used when claim directly contradicts evidence.
 * High contradiction_score → verdict should lean toward FALSE.
 */
async function computeNLI(claim, wikipediaTitle, wikipediaSnippet) {
  try {
    if (!claim) {
      console.log("[NLI] Missing claim");
      return {
        entailment: 0.33,
        neutral: 0.34,
        contradiction: 0.33,
        error: "Missing claim"
      };
    }

    // Determine best premise: reference or snippet
    let premise = getReferenceForTopic(wikipediaTitle) || wikipediaSnippet || "";
    
    if (!premise) {
      console.log("[NLI] No premise available");
      return {
        entailment: 0.33,
        neutral: 0.34,
        contradiction: 0.33,
        error: "No premise"
      };
    }

    // Truncate very long texts to avoid tokenization issues
    const MAX_LENGTH = 1000;
    const truncatedPremise = premise.substring(0, MAX_LENGTH);
    const truncatedHypothesis = claim.substring(0, MAX_LENGTH);

    const response = await axios.post(NLI_SERVICE_URL, {
      premise: truncatedPremise,
      hypothesis: truncatedHypothesis
    }, {
      timeout: 30000
    });

    const nliResult = response.data;

    console.log(
      `[NLI] Premise: "${truncatedPremise.substring(0, 50)}..."` +
      ` | E:${(nliResult.entailment || 0).toFixed(3)} ` +
      `N:${(nliResult.neutral || 0).toFixed(3)} ` +
      `C:${(nliResult.contradiction || 0).toFixed(3)}`
    );

    return nliResult;

  } catch (error) {
    console.error(`[NLI ERROR] ${error.message}`);
    // Fallback to uniform distribution (uncertain)
    return {
      entailment: 0.33,
      neutral: 0.34,
      contradiction: 0.33,
      error: error.message
    };
  }
}

module.exports = {
  computeNLI
};
