require("dotenv").config();
const { GoogleGenerativeAI } = require("@google/generative-ai");

const geminiApiKey = (process.env.GEMINI_API_KEY || "")
  .trim()
  .replace(/^"(.*)"$/, "$1");

if (!geminiApiKey) {
  console.warn("GEMINI_API_KEY is missing. Gemini-dependent features will fail.");
}

const genAI = new GoogleGenerativeAI(geminiApiKey);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const stripCodeFences = (text) => {
  let cleaned = (text || "").trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/```json/g, "").replace(/```/g, "").trim();
  }
  return cleaned;
};

const callGemini = async (prompt) => {
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
  });

  let content = null;
  let lastError = null;

  // Retry transient upstream/network failures to avoid noisy fallback behavior.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = await model.generateContent(prompt);
      const response = await result.response;
      content = response.text();
      break;
    } catch (err) {
      lastError = err;

      const delayMs = 500 * (attempt + 1);
      if (attempt < 2) {
        console.warn(
          `Gemini attempt ${attempt + 1}/3 failed. Retrying in ${delayMs}ms...`
        );
        await sleep(delayMs);
      }
    }
  }

  if (!content) {
    throw lastError || new Error("Gemini returned empty response");
  }

  return stripCodeFences(content);
};

const evaluateWithLLM = async (text) => {
  try {
    const prompt = `
You are an AI verification assistant that evaluates claims for credibility.

Analyze the following claim and provide a nuanced credibility assessment.

Scoring Guidelines for llm_score (0.0-1.0):
- 0.9-1.0: Highly credible, well-established scientific consensus, verifiable facts
- 0.7-0.9: Likely credible, supported by substantial evidence, minor uncertainties
- 0.5-0.7: Moderately credible, mixed evidence, requires context
- 0.3-0.5: Questionable, significant doubts, weak evidence
- 0.1-0.3: Highly doubtful, contradicts established knowledge, lacks evidence
- 0.0-0.1: False/dangerous, directly contradicts scientific consensus

Scoring Guidelines for clarity_score (0.0-1.0):
- 1.0: Crystal clear, unambiguous, specific
- 0.7-0.9: Clear with minor ambiguities
- 0.4-0.7: Somewhat vague, requires interpretation
- 0.0-0.4: Very vague, unclear, poorly defined

Evaluation Criteria:
1. Scientific plausibility
2. Logical consistency
3. Evidence strength
4. Specificity vs. overgeneralization
5. Use of absolute language (red flags: "all", "never", "always", "instantly", "guaranteed")

Return ONLY valid JSON. Do NOT include markdown formatting or explanations outside JSON.

Format:
{
  "llm_score": number (0-1),
  "clarity_score": number (0-1),
  "reasoning": "concise explanation of credibility assessment"
}

Claim to evaluate:
"${text}"
`;

    const cleaned = await callGemini(prompt);

    const parsed = JSON.parse(cleaned);

    return parsed;

  } catch (error) {
    console.error("Gemini LLM Error:", error.message);

    return {
      llm_score: 0.5,
      clarity_score: 0.5,
      reasoning: "Gemini evaluation failed",
    };
  }
};

const isClaimLLM = async (sentence) => {
  const prompt = `
You are a strict classifier.

Determine if the sentence is a factual, verifiable claim.

A claim must:
- assert a fact
- be verifiable as true or false

NOT a claim:
- greetings
- context
- instructions
- vague statements
- document labels/opening descriptors (e.g., "This is a rental agreement.")

Examples:
- "The tenant must pay rent every month." -> YES
- "The sky is blue." -> YES
- "Landlord can evict without notice." -> YES
- "This is a rental agreement." -> NO
- "Please read carefully." -> NO
- "The agreement starts tomorrow." -> NO

Sentence: "${sentence}"

Answer ONLY: YES or NO
`;

  try {
    const response = await callGemini(prompt);
    return /^\s*yes\b/i.test(response);
  } catch (error) {
    console.error("Gemini claim classifier error:", error.message);
    throw error;
  }
};

module.exports = evaluateWithLLM;
module.exports.callGemini = callGemini;
module.exports.isClaimLLM = isClaimLLM;
