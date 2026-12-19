const { callGemini } = require("./llmService");
const { analyzeClaimRecordsCompleteness } = require("./clauseCompletenessService");
const { calculateContractHealth } = require("./contractHealthService");
const { generateDocumentRecommendations } = require("./recommendationService");

function compactText(value, maxLength = 1200) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
}

function formatLaw(reference = {}) {
  const section = reference.section || reference.section_number || "?";
  const act = reference.act || reference.act_name || "Indian Law";
  const title = reference.title ? ` - ${reference.title}` : "";
  return `${act}, Section ${section}${title}`;
}

function collectSources(claims = [], clauseCompleteness = {}, contractHealth = {}) {
  const sources = new Set();

  claims.slice(0, 8).forEach((claim, index) => {
    sources.add(`Claim ${index + 1}`);
    const references = claim.metadata?.legal_references || claim.metadata?.relevant_laws || [];
    references.slice(0, 3).forEach((reference) => sources.add(formatLaw(reference)));
    if (claim.metadata?.risks?.length) sources.add("Risk Analysis");
    if (claim.metadata?.recommendations?.length) sources.add("Recommendations");
  });

  if (clauseCompleteness.missing_clauses?.length || clauseCompleteness.present_clauses?.length) {
    sources.add("Missing Clause Analysis");
  }
  if (Number.isFinite(contractHealth.health_score)) {
    sources.add("Contract Health Score");
  }

  return [...sources].slice(0, 12);
}

function buildContractContext({ document = {}, claims = [], clauseCompleteness, contractHealth, recommendations }) {
  const claimBlocks = claims.map((claim, index) => {
    const metadata = claim.metadata || {};
    const references = metadata.legal_references || metadata.relevant_laws || [];
    const risks = metadata.risks || [];
    const claimRecommendations = metadata.recommendations || [];

    return [
      `Claim ${index + 1}: ${compactText(claim.claim_text, 700)}`,
      `Verdict: ${metadata.verdict_label || claim.verdict || "n/a"}`,
      `Confidence: ${metadata.confidence_label || claim.confidence || claim.score || "n/a"}`,
      `Risk Level: ${metadata.risk || "n/a"}`,
      metadata.summary ? `Summary: ${compactText(metadata.summary, 500)}` : null,
      metadata.legal_reasoning ? `Legal Reasoning: ${compactText(metadata.legal_reasoning, 700)}` : null,
      risks.length ? `Detected Risks: ${risks.map((risk) => `${risk.category} (${risk.severity})`).join("; ")}` : null,
      references.length ? `Legal References: ${references.slice(0, 5).map(formatLaw).join("; ")}` : null,
      claimRecommendations.length ? `Suggested Improvements: ${claimRecommendations.slice(0, 3).map((item) => `${item.category}: ${item.suggested_text}`).join("; ")}` : null,
    ].filter(Boolean).join("\n");
  });

  return [
    `Document: ${document.file_name || "Uploaded contract"}`,
    `Total Claims: ${claims.length}`,
    contractHealth ? `Contract Health: ${contractHealth.health_score}/100 (${contractHealth.grade})` : null,
    clauseCompleteness ? `Completeness: ${clauseCompleteness.completeness_score}%` : null,
    clauseCompleteness?.present_clauses?.length ? `Present Clauses: ${clauseCompleteness.present_clauses.map((item) => item.name).join(", ")}` : null,
    clauseCompleteness?.missing_clauses?.length ? `Missing Clauses: ${clauseCompleteness.missing_clauses.map((item) => item.name).join(", ")}` : null,
    recommendations?.length ? `Document Recommendations: ${recommendations.slice(0, 8).map((item) => `${item.type} - ${item.category}: ${item.suggested_text}`).join("\n")}` : null,
    "Claims and Analysis:",
    claimBlocks.join("\n\n"),
  ].filter(Boolean).join("\n\n");
}

function buildContractChatPrompt({ question, context }) {
  return `
You are VeriCore Contract Assistant.

Answer the user's question using ONLY the uploaded contract analysis context below:
- extracted claims
- legal verification results
- legal references
- risk analysis
- missing clause analysis
- contract health score
- recommendations

Guardrails:
- Do not provide general legal advice outside this document.
- If the answer is not supported by the context, say: "I could not find that in the uploaded contract analysis."
- Keep the answer practical and concise.
- Mention the source areas you used when helpful.
- Do not invent clauses, laws, facts, dates, or obligations.

Uploaded Contract Analysis Context:
${context}

User Question:
${question}

Return a clear answer in plain English.`;
}

async function answerContractQuestion({ document = {}, claims = [], question = "" } = {}) {
  const cleanQuestion = String(question || "").trim();
  if (!cleanQuestion) {
    throw new Error("Question is required");
  }

  const clauseCompleteness = analyzeClaimRecordsCompleteness(claims);
  const contractHealth = calculateContractHealth({
    claims,
    completeness_score: clauseCompleteness.completeness_score,
  });
  const documentRecommendations = generateDocumentRecommendations({
    claims,
    clauseCompleteness,
  });
  const context = buildContractContext({
    document,
    claims,
    clauseCompleteness,
    contractHealth,
    recommendations: documentRecommendations.recommendations,
  });
  const prompt = buildContractChatPrompt({
    question: cleanQuestion,
    context,
  });
  const answer = await callGemini(prompt);

  return {
    answer,
    sources: collectSources(claims, clauseCompleteness, contractHealth),
  };
}

module.exports = {
  answerContractQuestion,
  buildContractContext,
  buildContractChatPrompt,
};
