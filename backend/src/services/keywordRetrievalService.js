const mongoose = require("mongoose");

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "in",
  "into", "is", "it", "of", "on", "or", "shall", "the", "this", "to",
  "with", "within", "without", "may", "any", "all", "under", "between",
]);

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .match(/[a-z0-9]+/g)
    ?.filter((token) => token.length >= 3 && !STOP_WORDS.has(token))
    .slice(0, 24) || [];
}

function countMatches(text, tokens) {
  const normalized = String(text || "").toLowerCase();
  return tokens.reduce((count, token) => count + (normalized.includes(token) ? 1 : 0), 0);
}

function scoreDocument(doc, tokens) {
  const titleMatches = countMatches(doc.title, tokens);
  const sectionMatches = countMatches(doc.section_number || doc.section, tokens);
  const textMatches = countMatches(doc.official_text || doc.text || doc.body, tokens);
  const totalMatches = titleMatches + sectionMatches + textMatches;
  const keywordScore = tokens.length ? Math.min(1, totalMatches / Math.max(4, tokens.length)) : 0;
  const title_score = tokens.length ? Math.min(1, titleMatches / Math.max(1, Math.min(3, tokens.length))) : 0;

  return {
    keyword_score: keywordScore,
    title_score,
    matched_keywords: tokens.filter((token) => (
      String(doc.title || "").toLowerCase().includes(token) ||
      String(doc.official_text || doc.text || doc.body || "").toLowerCase().includes(token)
    )),
  };
}

async function retrieveKeywordSections(queryText, { limit = 20 } = {}) {
  const tokens = tokenize(queryText);
  if (!tokens.length) {
    return [];
  }

  const coll = mongoose.connection.collection("legal_knowledge");
  const searchTokens = tokens.slice(0, 10);
  const regexes = searchTokens.map((token) => new RegExp(escapeRegex(token), "i"));

  const docs = await coll.find(
    {
      $or: [
        { title: { $in: regexes } },
        { section_number: { $in: regexes } },
        { official_text: { $in: regexes } },
      ],
    },
    {
      projection: {
        section_number: 1,
        act_name: 1,
        title: 1,
        official_text: 1,
        citation: 1,
      },
      limit: limit * 4,
    }
  ).toArray();

  return docs
    .map((doc) => {
      const scores = scoreDocument(doc, tokens);
      return {
        section_number: doc.section_number || doc.section || null,
        act_name: doc.act_name || doc.act || doc.act_title || null,
        title: doc.title || null,
        official_text: doc.official_text || doc.text || doc.body || "",
        citation: doc.citation || doc.source || null,
        ...scores,
      };
    })
    .filter((doc) => doc.keyword_score > 0)
    .sort((a, b) => b.keyword_score - a.keyword_score || b.title_score - a.title_score)
    .slice(0, limit);
}

module.exports = {
  retrieveKeywordSections,
  tokenize,
};
