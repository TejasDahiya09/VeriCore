const { isLikelyClaim } = require("./documentService");
const { isClaimLLM } = require("./llmService");

function isContextDescriptor(sentence) {
  const normalized = sentence.toLowerCase().trim();
  return /^this is\s+(a|an|the)\s+(rental\s+)?(agreement|contract|document)\b/.test(normalized);
}

function isNumberedClaim(sentence) {
  const normalized = sentence.toLowerCase().trim();

  if (!/^\d+[.)]\s+/.test(normalized)) {
    return false;
  }

  if (normalized.length < 12) {
    return false;
  }

  if (/^\d+[.)]\s+(section|generated on|this document is for testing)/.test(normalized)) {
    return false;
  }

  return true;
}

function fallbackClaimHeuristic(sentence) {
  const normalized = sentence.toLowerCase().trim();

  // Context/opening patterns often look claim-like but are not actionable claims.
  if (/^this is\s+(a|an|the)\b/.test(normalized)) {
    return false;
  }

  return (
    sentence.length > 10 &&
    !normalized.startsWith("please") &&
    !normalized.includes("read")
  );
}

async function detectClaims(sentences = []) {
  const claims = [];

  for (const sentence of sentences) {
    if (!isLikelyClaim(sentence)) {
      continue;
    }

    if (isNumberedClaim(sentence)) {
      if (!isContextDescriptor(sentence)) {
        claims.push(sentence);
      }
      continue;
    }

    let isClaim = false;

    try {
      isClaim = await isClaimLLM(sentence);
    } catch (err) {
      console.warn("LLM failed, using fallback:", err.message);
      isClaim = fallbackClaimHeuristic(sentence);
    }

    if (isClaim && !isContextDescriptor(sentence)) {
      claims.push(sentence);
    }
  }

  return claims;
}

module.exports = { detectClaims };
