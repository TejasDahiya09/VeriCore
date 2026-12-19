const { callGemini } = require("./llmService");

const USE_GEMINI_SECOND_PASS = process.env.LEGAL_ANALYSIS_SECOND_PASS === "true";

function parseJson(text = "") {
  const cleaned = String(text || "").trim();

  try {
    return JSON.parse(cleaned);
  } catch (err) {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");

    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }

    throw err;
  }
}

function normalizeSection(section = {}) {
  const sectionNumber = section.section_number || section.section || null;
  const act = section.act_name || section.act || section.act_title || "Indian Contract Act, 1872";
  const title = section.title || section.section_title || null;
  const similarity = Number(section.similarity_score ?? section.similarity ?? 0);

  return {
    section_number: sectionNumber,
    title,
    citation: section.citation || (sectionNumber ? `${act}, Section ${sectionNumber}` : act),
    act,
    similarity,
  };
}

function buildFallbackAnalysis({ claim, legalSections, verdict, confidence }) {
  const relevantLaws = legalSections.map(normalizeSection);
  const topLaw = relevantLaws[0];
  const legalLabel = topLaw
    ? `Section ${topLaw.section_number}${topLaw.title ? ` (${topLaw.title})` : ""}`
    : "the retrieved legal context";

  return {
    relevant_laws: relevantLaws,
    legal_reasoning: topLaw
      ? `The claim was evaluated against ${legalLabel}. The retrieved law is the closest statutory match and was used to assess whether the claim is supported, risky, or uncertain under Indian contract law.`
      : "No strong statutory match was retrieved, so the legal reasoning is limited and the verdict should be treated with caution.",
    plain_english_explanation: topLaw
      ? `In simple terms, VeriCore found a related legal rule and compared the claim against that rule before assigning the verdict.`
      : "In simple terms, VeriCore did not find enough matching legal context to give a strong legal explanation.",
    matched_sections: relevantLaws,
    confidence_explanation: `Confidence is ${confidence || "Uncertain"} because the final verdict combines legal retrieval, LLM analysis, external evidence, and contradiction checks.`,
  };
}

function buildFastAnalysis({ claim, legalSections, verdict, confidence, summary = "", reasons = [] }) {
  const fallback = buildFallbackAnalysis({ claim, legalSections, verdict, confidence });
  const topLaw = fallback.relevant_laws[0];
  const lawText = topLaw
    ? `The closest statutory reference is Section ${topLaw.section_number}${topLaw.title ? ` (${topLaw.title})` : ""} of ${topLaw.act}.`
    : "No direct statutory reference was strong enough to dominate the analysis.";
  const reasonText = Array.isArray(reasons) && reasons.length
    ? reasons.slice(0, 3).join(" ")
    : "";

  return {
    ...fallback,
    legal_reasoning: [summary, lawText, reasonText].filter(Boolean).join(" "),
    plain_english_explanation: topLaw
      ? `In simple terms, VeriCore matched this clause with Section ${topLaw.section_number} and used that legal context to decide whether the clause is supported or needs review.`
      : fallback.plain_english_explanation,
    confidence_explanation: `Confidence is ${confidence || "Uncertain"} because VeriCore combined the legal retrieval match, Gemini's contextual assessment, and contradiction checks.`,
  };
}

async function generateLegalAnalysis({
  claim,
  legalSections = [],
  legalContext = "",
  verdict,
  confidence,
  summary = "",
  reasons = [],
}) {
  const fallback = buildFallbackAnalysis({ claim, legalSections, verdict, confidence });

  if (!legalContext || legalSections.length === 0) {
    return fallback;
  }

  if (!USE_GEMINI_SECOND_PASS) {
    return buildFastAnalysis({ claim, legalSections, verdict, confidence, summary, reasons });
  }

  const matchedSections = legalSections.map(normalizeSection);
  const prompt = `
You are VeriCore's explainable Indian legal analysis layer.

Use only the retrieved legal context below. Do not invent sections or citations.
Explain why the claim is supported, contradicted, or uncertain in legal terms.

Claim:
"${claim}"

Current verdict: ${verdict || "Uncertain"}
Current confidence: ${confidence || "Uncertain"}
Existing summary: ${summary || "n/a"}
Existing reasons: ${JSON.stringify(reasons || [])}

Retrieved legal context:
${legalContext}

Retrieved section metadata:
${JSON.stringify(matchedSections)}

Return ONLY valid JSON in this exact shape:
{
  "relevant_laws": [
    {
      "section_number": "string",
      "title": "string",
      "citation": "string",
      "act": "string"
    }
  ],
  "legal_reasoning": "2-5 sentences explaining the legal basis for the verdict.",
  "plain_english_explanation": "A simple explanation for a non-lawyer.",
  "matched_sections": [
    {
      "section_number": "string",
      "title": "string",
      "citation": "string",
      "act": "string",
      "similarity": number
    }
  ],
  "confidence_explanation": "Explain why confidence is High, Medium, Low, or Uncertain."
}
`;

  try {
    const raw = await callGemini(prompt);
    const parsed = parseJson(raw);

    return {
      relevant_laws: Array.isArray(parsed.relevant_laws) && parsed.relevant_laws.length
        ? parsed.relevant_laws
        : fallback.relevant_laws,
      legal_reasoning: parsed.legal_reasoning || fallback.legal_reasoning,
      plain_english_explanation: parsed.plain_english_explanation || fallback.plain_english_explanation,
      matched_sections: Array.isArray(parsed.matched_sections) && parsed.matched_sections.length
        ? parsed.matched_sections
        : fallback.matched_sections,
      confidence_explanation: parsed.confidence_explanation || fallback.confidence_explanation,
    };
  } catch (err) {
    console.warn("[Legal Analysis] Gemini explanation failed, using fallback:", err.message);
    return fallback;
  }
}

module.exports = {
  generateLegalAnalysis,
  normalizeSection,
};
