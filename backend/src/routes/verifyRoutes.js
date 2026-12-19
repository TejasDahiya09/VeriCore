const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");

const Verification = require("../models/Verification");
const KnowledgeFact = require("../models/KnowledgeFact");
const DebunkedClaim = require("../models/DebunkedClaim");
const calculateFusion = require("../services/fusionService");
const evaluateWithLLM = require("../services/llmService");
const { callGemini } = require("../services/llmService");
const { retrieveHybridSections } = require("../services/hybridRetrievalService");
const { buildLegalContext } = require("../services/legalContextBuilder");
const { buildHumanVerdict } = require("../services/verdictService");
const { generateLegalAnalysis } = require("../services/legalAnalysisService");
const { getEmbedding } = require("../services/embeddingService");
const { getExternalEvidence } = require("../services/externalEvidenceService");
const { computeNLI } = require("../services/nliService");
const { detectClauseRisks } = require("../services/riskDetectionService");
const { buildRetrievalExplanations } = require("../services/explanationService");

const LEGAL_FAST_PATH_ENABLED = process.env.LEGAL_FAST_PATH !== "false";

function topLegalSupportScore(sections = []) {
  if (!Array.isArray(sections) || sections.length === 0) return 0;
  return Math.max(
    ...sections.map((section) => Number(section.hybrid_score ?? section.similarity_score ?? section.similarity ?? 0) || 0)
  );
}

function buildLegalEvidence(sections = [], score = 0) {
  const top = sections[0] || {};
  return {
    source: "VeriCore Legal Knowledge Base",
    title: top.title || `Section ${top.section_number || top.section || "?"}`,
    snippet: String(top.official_text || top.text || top.title || "").slice(0, 500),
    similarity: score,
    retrieved_at: new Date(),
    legal_fast_path: true,
  };
}

router.post("/", async (req, res) => {
  const verifyStartedAt = Date.now();
  const logVerifyStage = (stage, extra = "") => {
    const suffix = extra ? ` ${extra}` : "";
    console.log(`${stage} elapsed_ms=${Date.now() - verifyStartedAt}${suffix}`);
  };

  try {
    const { text } = req.body;

    if (!text) {
      return res.status(400).json({ message: "Text is required" });
    }

    logVerifyStage("[VERIFY START]", `text="${text.substring(0, 120)}"`);

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        message: "Database is not connected",
        database_readyState: mongoose.connection.readyState,
      });
    }

    const embedding = await getEmbedding(text);

    if (!embedding) {
      return res.status(500).json({ message: "Embedding failed" });
    }

    console.log("Embedding length:", embedding.length);

    // 1️⃣ Legal Retrieval: find matching legal sections for the claim
    const legalSections = await retrieveHybridSections(text, embedding, { limit: 5 });
    console.log(`[LEGAL RETRIEVAL] found ${legalSections.length} sections`);
    logVerifyStage("[LEGAL RETRIEVAL COMPLETE]", `sections=${legalSections.length}`);

    // 2️⃣ Build context for Gemini using retrieved legal sections
    const legalContext = buildLegalContext(legalSections);

    // 3️⃣ LLM Evaluation (Gemini) with legal context; keep evaluateWithLLM as a fallback
    let llmResult;
    try {
      const prompt = `\nYou are a legal verification assistant focused on Indian law.\nUse the provided Relevant Law context to evaluate the following clause. If the clause matches statutory provisions, identify the matching sections and explain why. Return ONLY valid JSON.\n\nContext:\n${legalContext}\n\nClaim: "${text}"\n\nReturn format (JSON): {"llm_score": number(0-1), "clarity_score": number(0-1), "reasoning": string, "summary": string, "reasons": [string], "legal_references": [{"section":"...","act":"...","similarity":number}] }\n`;

      const raw = await callGemini(prompt);
      try {
        llmResult = JSON.parse(raw);
      } catch (parseErr) {
        console.warn("Gemini returned non-JSON; falling back to evaluateWithLLM", parseErr.message);
        llmResult = await evaluateWithLLM(text);
      }
    } catch (err) {
      console.warn("Gemini contextual evaluation failed, falling back:", err.message);
      llmResult = await evaluateWithLLM(text);
    }
    logVerifyStage(
      "[GEMINI COMPLETE]",
      `fallback=${llmResult.reasoning === "Gemini evaluation failed"}`
    );

    // 2️⃣ Knowledge-grounded similarity (truth - false + history diagnostics)
    const truthResults = await KnowledgeFact.aggregate([
      {
        $vectorSearch: {
          index: "knowledge_vector_index",
          path: "embedding",
          queryVector: embedding,
          numCandidates: 50,
          limit: 1
        }
      },
      {
        $project: {
          similarityScore: { $meta: "vectorSearchScore" }
        }
      }
    ]);
    const truth_similarity = truthResults.length
      ? truthResults[0].similarityScore
      : 0;

    const falseResults = await DebunkedClaim.aggregate([
      {
        $vectorSearch: {
          index: "debunked_vector_index",
          path: "embedding",
          queryVector: embedding,
          numCandidates: 50,
          limit: 1
        }
      },
      {
        $project: {
          similarityScore: { $meta: "vectorSearchScore" }
        }
      }
    ]);
    const false_similarity = falseResults.length
      ? falseResults[0].similarityScore
      : 0;

    const historyResults = await Verification.aggregate([
      {
        $vectorSearch: {
          index: "embedding_index",
          path: "embedding",
          queryVector: embedding,
          numCandidates: 50,
          limit: 1
        }
      },
      {
        $project: {
          similarityScore: { $meta: "vectorSearchScore" }
        }
      }
    ]);
    const history_similarity = historyResults.length
      ? historyResults[0].similarityScore
      : 0;

    let base_similarity =
      (truth_similarity * 0.7) +
      ((1 - false_similarity) * 0.3);

    console.log("SIMILARITY ENGINE (base)");
    console.log("truth:", truth_similarity.toFixed(4));
    console.log("false:", false_similarity.toFixed(4));
    console.log("history:", history_similarity.toFixed(4));
    console.log("base:", base_similarity.toFixed(4));

    // Apply NLI gating to similarity
    let similarity_score = base_similarity;
    let nli_gated = false;

    const topLegalScore = topLegalSupportScore(legalSections);
    const useLegalFastPath = LEGAL_FAST_PATH_ENABLED && topLegalScore >= 0.7 && legalSections.length > 0;
    let external_score = 0;
    let evidence = null;

    if (useLegalFastPath) {
      external_score = Math.max(0.6, Math.min(1, topLegalScore));
      evidence = buildLegalEvidence(legalSections, external_score);
      console.log(`[EXTERNAL EVIDENCE] legal fast path score=${external_score.toFixed(4)}`);
    } else {
      const externalEvidence = await getExternalEvidence(text, embedding);
      external_score = externalEvidence.external_score;
      evidence = externalEvidence.evidence;
      console.log(`[EXTERNAL EVIDENCE] Score: ${external_score.toFixed(4)}`);
    }

    // 4️⃣ Contradiction Score via NLI (RoBERTa-MNLI on GPU)
    let contradiction_score = 0;
    if (useLegalFastPath) {
      contradiction_score = 0.05;
      console.log(`[NLI] skipped for strong legal match; contradiction=${contradiction_score.toFixed(4)}`);
    } else if (evidence && evidence.snippet) {
      // Get NLI probabilities: known-good premise vs. user claim
      // If Wikipedia article is about a debunked topic (e.g., "Flat Earth"),
      // NLI service will use reference premise instead of snippet
      const nliResult = await computeNLI(text, evidence.title, evidence.snippet);
      contradiction_score = nliResult.contradiction || 0;
      console.log(`[NLI] Contradiction score: ${contradiction_score.toFixed(4)}`);
    } else {
      console.log(`[NLI] No evidence snippet available for contradiction check`);
      contradiction_score = 0; // Neutral if no evidence
    }

    // NLI stabilization: if claim strongly matches debunked knowledge,
    // enforce a contradiction floor to reduce weak-evidence false negatives.
    if (false_similarity > 0.7) {
      const strongTruthSupport =
        truth_similarity >= 0.9 &&
        llmResult.llm_score >= 0.9 &&
        external_score >= 0.6;

      if (strongTruthSupport) {
        contradiction_score = Math.max(contradiction_score, 0.1);
        similarity_score = Math.max(similarity_score, 0.75);
        console.log(
          `[NLI STABILIZATION] strong truth support detected -> similarity boosted to ${similarity_score.toFixed(4)}, contradiction capped at ${contradiction_score.toFixed(4)}`
        );
      } else {
        contradiction_score = Math.max(contradiction_score, 0.6);
        console.log(
          `[NLI STABILIZATION] false_similarity=${false_similarity.toFixed(4)} -> contradiction floor applied: ${contradiction_score.toFixed(4)}`
        );
      }
    }

    // Extra boost for extremely strong consensus facts that still face a high false-similarity signal.
    // This is intentionally narrow: it only applies when all truth-oriented signals are very strong.
    if (
      truth_similarity >= 0.9 &&
      external_score >= 0.75 &&
      llmResult.llm_score >= 0.9
    ) {
      similarity_score = Math.max(similarity_score, 0.8);
      contradiction_score = Math.min(contradiction_score, 0.05);
      console.log(
        `[TRUTH OVERRIDE] strong consensus -> similarity ${similarity_score.toFixed(4)}, contradiction ${contradiction_score.toFixed(4)}`
      );
    }

    if (contradiction_score > 0.5) {
      similarity_score = base_similarity * (1 - contradiction_score);
      nli_gated = true;
      console.log(`[NLI GATING] Applied: ${base_similarity.toFixed(4)} -> ${similarity_score.toFixed(4)}`);
    }

    // Similarity noise control: dampen similarity when truth/false margins are too close.
    if (Math.abs(truth_similarity - false_similarity) < 0.05) {
      similarity_score *= 0.85;
      console.log(
        `[SIMILARITY DAMPEN] Applied (|truth-false| < 0.05): ${similarity_score.toFixed(4)}`
      );
    }

    similarity_score = Math.max(0, Math.min(1, similarity_score));
    console.log(`[SIMILARITY FINAL] ${similarity_score.toFixed(4)} (gated: ${nli_gated})`);

    // LLM reliability fallback: replace neutral fallback scores with signal-aware fallback.
    const llm_fallback_used = llmResult.reasoning === "Gemini evaluation failed";
    let llm_score = llmResult.llm_score;
    if (llm_fallback_used) {
      if (contradiction_score > 0.6) {
        llm_score = 0.2;
      } else if (external_score > 0.7) {
        llm_score = 0.8;
      } else {
        llm_score = 0.5;
      }
      console.log(`[LLM FALLBACK] Applied signal-aware score: ${llm_score.toFixed(2)}`);
    }

    // 5️⃣ All Signals (Now all REAL: LLM + Similarity + External + NLI)
    const signals = {
      llm_score,
      similarity_score: similarity_score,
      external_score: external_score,
      contradiction_score: contradiction_score, // Now REAL (was mocked before)
    };

    // 6️⃣ Fusion Calculation
    const fusionResult = calculateFusion(signals);
    logVerifyStage("[FUSION COMPLETE]", `final_score=${fusionResult.final_score}`);

    // 7️⃣ Build a human-friendly verdict mapping using the final_score and legal matches
    const legalMatches = legalSections.length ? legalSections : (llmResult.legal_references || []);
    const humanVerdict = buildHumanVerdict({
      final_score: fusionResult.final_score,
      fusion_verdict: fusionResult.verdict,
      legalMatches,
      signals,
      text,
    });
    const retrievalExplanations = buildRetrievalExplanations(legalMatches);
    const formattedLegalReferences = legalMatches.map((r, index) => ({
      section: r.section_number || r.section || null,
      act: r.act_name || r.act || r.act_title || null,
      title: r.title || null,
      citation: r.citation || null,
      similarity: r.similarity || r.similarity_score || 0,
      hybrid_score: r.hybrid_score || r.similarity_score || 0,
      match_reasons: Array.isArray(r.match_reasons) ? r.match_reasons : [],
      explanation: retrievalExplanations[index] || null,
    }));
    const legalAnalysis = await generateLegalAnalysis({
      claim: text,
      legalSections: legalSections.length ? legalSections : legalMatches,
      legalContext,
      verdict: humanVerdict.verdict_label || humanVerdict.verdict,
      confidence: humanVerdict.confidence,
      summary: llmResult.summary || llmResult.reasoning || "",
      reasons: llmResult.reasons || [],
    });

    const riskAnalysis = detectClauseRisks(text);

    // 8️⃣ Save with Embedding + External Evidence + NLI Metrics
    const newVerification = await Verification.create({
      input_text: text,
      embedding: embedding,
      signals,
      final_score: fusionResult.final_score,
      verdict: fusionResult.verdict,
      explanation: legalAnalysis.legal_reasoning || llmResult.reasoning || llmResult.summary || "",
      external_evidence: evidence,
      legal_references: formattedLegalReferences,
      legal_summary: llmResult.summary || "",
      legal_reasons: llmResult.reasons || [],
      relevant_laws: legalAnalysis.relevant_laws,
      legal_reasoning: legalAnalysis.legal_reasoning,
      plain_english_explanation: legalAnalysis.plain_english_explanation,
      matched_sections: legalAnalysis.matched_sections,
      confidence_explanation: legalAnalysis.confidence_explanation,
      retrieval_explanations: retrievalExplanations,
    });
    logVerifyStage("[SAVE COMPLETE]", `verification_id=${newVerification._id}`);

    res.status(201).json({
      id: newVerification._id,
      input_text: newVerification.input_text,
      final_score: fusionResult.final_score,
      verdict: humanVerdict.verdict,
      verdict_label: humanVerdict.verdict_label,
      confidence: humanVerdict.confidence,
      risk: humanVerdict.risk,
      evidence_strength: humanVerdict.evidence_strength,
      legal_match_quality: humanVerdict.legal_match_quality,
      summary: newVerification.legal_summary || llmResult.summary || llmResult.reasoning || "",
      reasons: newVerification.legal_reasons || llmResult.reasons || [],
      legal_references: formattedLegalReferences,
      relevant_laws: legalAnalysis.relevant_laws,
      legal_reasoning: legalAnalysis.legal_reasoning,
      plain_english_explanation: legalAnalysis.plain_english_explanation,
      matched_sections: legalAnalysis.matched_sections,
      confidence_explanation: legalAnalysis.confidence_explanation,
      retrieval_explanations: retrievalExplanations,
      risks: riskAnalysis.risks,
      knowledge_similarity: {
        truth_match: truth_similarity,
        false_match: false_similarity,
        history_match: history_similarity,
        base_similarity: base_similarity,
        final_score: similarity_score,
        nli_gated: nli_gated,
      },
      confidence_raw: fusionResult.confidence,
      agreement_index: fusionResult.agreement_index,
      conflict_detected: fusionResult.conflict_detected,
      conflict_reason: fusionResult.conflict_reason,
      dominant_signal: fusionResult.dominant_signal,
      weakest_signal: fusionResult.weakest_signal,
      signal_spread: fusionResult.signal_spread,
      signals,
      llm_fallback_used,
      clarity_score: llmResult.clarity_score,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
