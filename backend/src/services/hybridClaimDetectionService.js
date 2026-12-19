const { extractLikelyClaims } = require("./documentService");
const { detectClaimsWithAI, refineClaimsWithAI, logAPIUsage } = require("./aiClaimDetectionService");

// Hybrid claim detection: Rule-based + AI
async function detectClaimsHybrid(text, options = {}) {
  const {
    maxClaims = 25,
    useAI = true,
    aiThreshold = 20, // Use AI if rule-based finds between 10-30 claims
    forceAI = false, // For testing: always use AI
  } = options;

  console.log("[Hybrid Claim Detection] Starting...");
  const startTime = Date.now();

  try {
    // Stage 1: Fast baseline detection (rule-based)
    console.log("[Hybrid Claim Detection] Stage 1: Rule-based detection");
    let ruleClaims = extractLikelyClaims(text);
    console.log(`[Hybrid Claim Detection] Rule-based found: ${ruleClaims.length} claims`);

    // If forcing AI (for testing)
    if (forceAI && useAI) {
      console.log("[Hybrid Claim Detection] Force mode: Using AI detection");
      const aiClaims = await detectClaimsWithAI(text, maxClaims);
      if (!Array.isArray(aiClaims)) {
        console.warn("[Hybrid Claim Detection] AI unavailable, falling back to rule-based claims");
        const elapsed = Date.now() - startTime;
        console.log(`[Hybrid Claim Detection] ✅ Complete in ${elapsed}ms (Fallback: ${ruleClaims.length} claims)`);
        return ruleClaims.slice(0, maxClaims);
      }
      logAPIUsage(estimateTokens(text));
      const elapsed = Date.now() - startTime;
      console.log(`[Hybrid Claim Detection] ✅ Complete in ${elapsed}ms (AI: ${aiClaims.length} claims)`);
      return aiClaims.slice(0, maxClaims);
    }

    // Stage 2: Decide if we need AI refinement
    const needsAIRefinement = useAI && (
      ruleClaims.length < aiThreshold || // Too few
      ruleClaims.length > 30 // Too many, filter with AI
    );

    if (!needsAIRefinement) {
      // Rule-based claims are good, return them
      const elapsed = Date.now() - startTime;
      console.log(`[Hybrid Claim Detection] ✅ Complete in ${elapsed}ms (Rule-based: ${ruleClaims.length} claims)`);
      return ruleClaims.slice(0, maxClaims);
    }

    // Stage 3: AI refinement for uncertain cases
    console.log("[Hybrid Claim Detection] Stage 2: AI refinement for uncertainty");
    const refinedClaims = await refineClaimsWithAI(ruleClaims, text, maxClaims);
    if (!Array.isArray(refinedClaims)) {
      const elapsed = Date.now() - startTime;
      console.log(`[Hybrid Claim Detection] ✅ Complete in ${elapsed}ms (Fallback: ${ruleClaims.length} claims)`);
      return ruleClaims.slice(0, maxClaims);
    }
    logAPIUsage(estimateTokens(text));
    
    const elapsed = Date.now() - startTime;
    console.log(`[Hybrid Claim Detection] ✅ Complete in ${elapsed}ms (Refined: ${refinedClaims.length} claims)`);

    return refinedClaims.slice(0, maxClaims);
  } catch (err) {
    console.error("[Hybrid Claim Detection] Error:", err.message);
    console.log("[Hybrid Claim Detection] Falling back to rule-based only");

    // Fallback: Use only rule-based
    try {
      const fallbackClaims = extractLikelyClaims(text);
      console.log(`[Hybrid Claim Detection] Fallback succeeded: ${fallbackClaims.length} claims`);
      return fallbackClaims.slice(0, maxClaims);
    } catch (fallbackErr) {
      console.error("[Hybrid Claim Detection] Fallback also failed:", fallbackErr.message);
      return [];
    }
  }
}

// Estimate tokens in text (rough approximation)
// Google's counting: ~1 token per 4 characters
function estimateTokens(text) {
  return Math.ceil((text?.length || 0) / 4);
}

// Configuration for different use cases
const detectionModes = {
  // Production mode: balanced cost and accuracy
  production: {
    maxClaims: 25,
    useAI: true,
    aiThreshold: 20,
  },

  // Budget mode: mostly rule-based, AI only for edge cases
  budget: {
    maxClaims: 25,
    useAI: true,
    aiThreshold: 35, // Only refine if >35 found
  },

  // Premium mode: always use AI for maximum accuracy
  premium: {
    maxClaims: 50,
    useAI: true,
    aiThreshold: 0, // Always refine with AI
  },

  // Testing mode: force AI detection
  test: {
    maxClaims: 25,
    useAI: true,
    forceAI: true,
  },
};

module.exports = {
  detectClaimsHybrid,
  estimateTokens,
  detectionModes,
};
