const mongoose = require("mongoose");
const { retrieveRelevantSections } = require("./legalRetrievalService");
const { retrieveKeywordSections } = require("./keywordRetrievalService");
const { getBoostedSections, getLegalBoost } = require("./legalBoostService");
const { getCalibrationSections, applyRetrievalCalibration } = require("./retrievalCalibrationService");

function normalizeSection(section) {
  return String(section || "").trim();
}

function sectionKey(section) {
  return normalizeSection(section.section_number || section.section || section._id);
}

function normalizeScore(value) {
  const score = Number(value);
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(1, score));
}

function mergeSection(existing = {}, incoming = {}) {
  return {
    ...existing,
    ...incoming,
    section_number: incoming.section_number || existing.section_number || incoming.section || existing.section || null,
    act_name: incoming.act_name || existing.act_name || incoming.act || existing.act || null,
    title: incoming.title || existing.title || null,
    official_text: incoming.official_text || existing.official_text || incoming.text || existing.text || "",
    citation: incoming.citation || existing.citation || null,
    similarity_score: Math.max(
      normalizeScore(existing.similarity_score),
      normalizeScore(incoming.similarity_score)
    ),
    keyword_score: Math.max(
      normalizeScore(existing.keyword_score),
      normalizeScore(incoming.keyword_score)
    ),
    title_score: Math.max(
      normalizeScore(existing.title_score),
      normalizeScore(incoming.title_score)
    ),
    matched_keywords: [
      ...new Set([
        ...(existing.matched_keywords || []),
        ...(incoming.matched_keywords || []),
      ]),
    ],
  };
}

async function fetchSectionsByNumber(sectionNumbers = []) {
  const normalizedSections = [...new Set(sectionNumbers.map(normalizeSection).filter(Boolean))];
  if (!normalizedSections.length) {
    return [];
  }

  const coll = mongoose.connection.collection("legal_knowledge");
  const docs = await coll.find(
    { section_number: { $in: normalizedSections } },
    {
      projection: {
        section_number: 1,
        act_name: 1,
        title: 1,
        official_text: 1,
        citation: 1,
      },
    }
  ).toArray();

  return docs.map((doc) => ({
    section_number: doc.section_number || doc.section || null,
    act_name: doc.act_name || doc.act || doc.act_title || null,
    title: doc.title || null,
    official_text: doc.official_text || doc.text || doc.body || "",
    citation: doc.citation || doc.source || null,
  }));
}

function buildMatchReasons(section) {
  const reasons = [];

  if (normalizeScore(section.similarity_score) > 0) {
    reasons.push("Vector semantic match");
  }
  if (normalizeScore(section.keyword_score) > 0) {
    const keywords = section.matched_keywords?.length
      ? `: ${section.matched_keywords.slice(0, 5).join(", ")}`
      : "";
    reasons.push(`Keyword match${keywords}`);
  }
  if (normalizeScore(section.title_score) > 0) {
    reasons.push("Section title match");
  }
  if (section.boost_reasons?.length) {
    reasons.push(...section.boost_reasons);
  }

  return reasons;
}

function rankHybridSections(queryText, sections = []) {
  return sections
    .map((section) => {
      const boost = getLegalBoost(queryText, section.section_number || section.section);
      const vector = normalizeScore(section.similarity_score);
      const keyword = normalizeScore(section.keyword_score);
      const title = normalizeScore(section.title_score);
      const legalBoost = normalizeScore(boost.boost_score);
      const hybridScore = normalizeScore(
        (vector * 0.4) +
        (keyword * 0.3) +
        (title * 0.2) +
        (legalBoost * 0.1)
      );

      const enriched = {
        ...section,
        similarity_score: hybridScore,
        vector_score: vector,
        keyword_score: keyword,
        title_score: title,
        legal_boost_score: legalBoost,
        boost_reasons: boost.boost_reasons,
        hybrid_score: hybridScore,
      };

      return {
        ...enriched,
        match_reasons: buildMatchReasons(enriched),
      };
    })
    .sort((a, b) => b.hybrid_score - a.hybrid_score);
}

async function retrieveHybridSections(queryText, queryVector, { limit = 5 } = {}) {
  if (!queryVector || !Array.isArray(queryVector)) {
    return [];
  }

  try {
    const sectionCandidates = [
      ...getBoostedSections(queryText),
      ...getCalibrationSections(queryText),
    ];

    const [vectorSections, keywordSections, boostedSections] = await Promise.all([
      retrieveRelevantSections(queryVector, { limit: Math.max(limit * 3, 15) }),
      retrieveKeywordSections(queryText, { limit: Math.max(limit * 3, 15) }),
      fetchSectionsByNumber(sectionCandidates),
    ]);

    const merged = new Map();
    for (const section of [...vectorSections, ...keywordSections, ...boostedSections]) {
      const key = sectionKey(section);
      if (!key) continue;
      merged.set(key, mergeSection(merged.get(key), section));
    }

    return applyRetrievalCalibration(
      queryText,
      rankHybridSections(queryText, [...merged.values()])
    ).slice(0, limit);
  } catch (err) {
    console.warn(`[hybridRetrievalService] hybrid retrieval failed, falling back to vector retrieval: ${err.message}`);
    const fallback = await retrieveRelevantSections(queryVector, { limit });
    return fallback.map((section) => ({
      ...section,
      vector_score: normalizeScore(section.similarity_score),
      keyword_score: 0,
      title_score: 0,
      legal_boost_score: 0,
      hybrid_score: normalizeScore(section.similarity_score),
      match_reasons: ["Vector semantic match"],
    }));
  }
}

module.exports = {
  retrieveHybridSections,
  rankHybridSections,
};
