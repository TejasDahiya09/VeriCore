const { GoogleGenerativeAI } = require("@google/generative-ai");

// Initialize Google AI (uses GOOGLE_AI_API_KEY from env)
let genAI = null;

function getGoogleModelName() {
  return process.env.GOOGLE_AI_MODEL || process.env.GEMINI_MODEL || "gemini-1.5-flash";
}

function initializeGoogleAI() {
  // Try both variable names for compatibility
  const apiKey = process.env.GOOGLE_AI_API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("[AI Claim Detection] GOOGLE_AI_API_KEY or GEMINI_API_KEY not configured - AI detection will be skipped");
    return null;
  }
  
  try {
    genAI = new GoogleGenerativeAI(apiKey);
    console.log("[AI Claim Detection] ✅ Google Generative AI initialized");
    return genAI;
  } catch (err) {
    console.error("[AI Claim Detection] Failed to initialize Google AI:", err.message);
    return null;
  }
}

// Detect claims using Google Generative AI
async function detectClaimsWithAI(text, maxClaims = 25) {
  if (!text || text.length < 50) {
    console.log("[AI Claim Detection] Text too short, skipping AI detection");
    return null;
  }

  try {
    // Initialize if not done yet
    if (!genAI) {
      genAI = initializeGoogleAI();
      if (!genAI) {
        return null; // Fall back to rule-based
      }
    }

    const model = genAI.getGenerativeModel({ model: getGoogleModelName() });

    const systemPrompt = `You are an expert claim extractor. Your task is to identify all factual claims from the given text.

A claim is a statement that:
- Makes a factual assertion that can be verified
- Contains specific information or data
- Is not a definition, citation, or metadata
- Is not part of introductory/concluding text

Return ONLY valid JSON array (no markdown, no extra text). Each claim should be a simple string.
If no claims found, return empty array: []

Example input: "Water boils at 100 degrees Celsius at sea level. The Great Wall of China is visible from space."
Example output: ["Water boils at 100 degrees Celsius at sea level.", "The Great Wall of China is visible from space."]`;

    const userPrompt = `Extract all factual claims from this text. Return maximum ${maxClaims} claims.

Text: "${text}"

Return ONLY valid JSON array of claim strings:`;

    console.log("[AI Claim Detection] Calling Google Generative AI...");
    const startTime = Date.now();

    const result = await model.generateContent({
      contents: [
        {
          role: "user",
          parts: [
            { text: systemPrompt },
            { text: userPrompt }
          ]
        }
      ]
    });

    const elapsedTime = Date.now() - startTime;
    const responseText = result.response.text();

    // Parse JSON response
    let claims = [];
    try {
      // Extract JSON from response (might have markdown code blocks)
      const jsonMatch = responseText.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        claims = Array.isArray(parsed) ? parsed : [];
      }
    } catch (parseErr) {
      console.warn("[AI Claim Detection] Failed to parse AI response:", parseErr.message);
      console.warn("[AI Claim Detection] Raw response:", responseText.substring(0, 200));
      return [];
    }

    // Validate and clean claims
    claims = claims
      .filter(c => typeof c === "string" && c.length > 10)
      .map(c => c.trim())
      .slice(0, maxClaims);

    console.log(`[AI Claim Detection] ✅ Detected ${claims.length} claims in ${elapsedTime}ms`);

    return claims;
  } catch (err) {
    console.error("[AI Claim Detection] Error:", err.message);
    console.error("[AI Claim Detection] Falling back to rule-based detection");
    return null; // Fall back to rule-based
  }
}

// Refine rule-based candidates with AI for uncertain cases
async function refineClaimsWithAI(candidates, text, maxClaims = 25) {
  if (candidates.length <= 10 || !text) {
    // If few candidates or no text, return as-is
    return candidates;
  }

  if (!genAI) {
    genAI = initializeGoogleAI();
    if (!genAI) {
      return candidates; // Fall back
    }
  }

  try {
    const model = genAI.getGenerativeModel({ model: getGoogleModelName() });

    const candidatesList = candidates.join("\n- ");
    const prompt = `Review these candidate claims and rate their validity as factual claims (0-100).
Return a JSON array with {"claim": "...", "score": 0-100} for each.
Only keep claims scoring 70+ and that can be verified.

Candidates:
- ${candidatesList}

Original context: ${text.substring(0, 300)}...

Return ONLY valid JSON array:`;

    const result = await model.generateContent(prompt);
    const responseText = result.response.text();

    // Parse and filter high-confidence claims
    const jsonMatch = responseText.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      const refined = parsed
        .filter(item => item.score >= 70)
        .map(item => item.claim)
        .slice(0, maxClaims);

      console.log(`[AI Claim Detection] Refined ${candidates.length} → ${refined.length} high-confidence claims`);
      return refined;
    }

    return candidates;
  } catch (err) {
    console.warn("[AI Claim Detection] Refinement failed, using original candidates");
    return candidates;
  }
}

// Cost tracking for monitoring 3-month credits
let apiCallStats = {
  totalCalls: 0,
  totalTokensUsed: 0,
  estimatedCost: 0, // in USD
  startTime: new Date(),
};

function logAPIUsage(tokensUsed = 0) {
  apiCallStats.totalCalls += 1;
  apiCallStats.totalTokensUsed += tokensUsed;
  
  // Google Generative AI pricing: $0.00075 per 1K input tokens, $0.00375 per 1K output tokens
  // Approximate average: 0.001 per 1K tokens
  const estimatedCostPerToken = 0.001 / 1000;
  apiCallStats.estimatedCost = apiCallStats.totalTokensUsed * estimatedCostPerToken;

  if (apiCallStats.totalCalls % 10 === 0) {
    const uptimeDays = (Date.now() - apiCallStats.startTime) / (1000 * 60 * 60 * 24);
    console.log(`[AI Claim Detection] Stats - Calls: ${apiCallStats.totalCalls}, Tokens: ${apiCallStats.totalTokensUsed}, Est. Cost: $${apiCallStats.estimatedCost.toFixed(4)}, Uptime: ${uptimeDays.toFixed(1)}d`);
  }
}

function getAPIStats() {
  return {
    ...apiCallStats,
    uptime: new Date() - apiCallStats.startTime,
  };
}

module.exports = {
  initializeGoogleAI,
  getGoogleModelName,
  detectClaimsWithAI,
  refineClaimsWithAI,
  logAPIUsage,
  getAPIStats,
};
