/*
Create a service that:
1. Accepts claim text and its embedding
2. Calls Wikipedia search API to get top 3 results
3. Fetches summaries for those 3 pages
4. Calls local embedding microservice (http://localhost:8000/embed) for each summary
5. Computes cosine similarity between claim embedding and summary embedding
6. Returns the highest similarity result as:

{
  external_score: Number,
  evidence: {
    source: "Wikipedia",
    title: String,
    snippet: String,
    similarity: Number,
    retrieved_at: Date
  }
}

Handle errors safely and return external_score = 0 if anything fails.
*/

const axios = require("axios");

const EXTERNAL_EVIDENCE_RESULT_LIMIT = Math.max(
  1,
  Math.min(3, parseInt(process.env.EXTERNAL_EVIDENCE_RESULT_LIMIT || "1", 10))
);
const EXTERNAL_EVIDENCE_TIMEOUT_MS = parseInt(process.env.EXTERNAL_EVIDENCE_TIMEOUT_MS || "3500", 10);

// Simple cosine similarity
function cosineSimilarity(vecA, vecB) {
  const dot = vecA.reduce((sum, val, i) => sum + val * vecB[i], 0);
  const normA = Math.sqrt(vecA.reduce((sum, val) => sum + val * val, 0));
  const normB = Math.sqrt(vecB.reduce((sum, val) => sum + val * val, 0));
  return dot / (normA * normB);
}

async function getExternalEvidence(claimText, claimEmbedding) {
  try {
    const stopWords = new Set(["is", "the", "of", "and", "a", "an", "to", "in"]);

    const claimWords = claimText
      .toLowerCase()
      .split(/\s+/)
      .map((word) => word.replace(/[^a-z0-9]/g, ""))
      .filter((word) => word && !stopWords.has(word));

    // Request helper with simple retry/backoff for transient 429s
    async function requestWithRetry(config, attempts = 3, backoffMs = 250) {
      let lastErr = null;
      for (let i = 0; i < attempts; i++) {
        try {
          return await axios(config);
        } catch (err) {
          lastErr = err;
          const status = err?.response?.status;
          // Retry on 429 or 5xx
          if (status === 429 || (status >= 500 && status < 600)) {
            const wait = backoffMs * Math.pow(2, i);
            await new Promise((resolve) => setTimeout(resolve, wait));
            continue;
          }
          throw err;
        }
      }
      throw lastErr;
    }

    // 1️⃣ Wikipedia search
    const searchRes = await requestWithRetry({
      method: 'get',
      url: 'https://en.wikipedia.org/w/api.php',
      params: {
        action: 'query',
        list: 'search',
        srsearch: claimText,
        format: 'json',
        srlimit: EXTERNAL_EVIDENCE_RESULT_LIMIT,
      },
      headers: { 'User-Agent': 'VeriCore/1.0 (Educational Project)' },
      timeout: EXTERNAL_EVIDENCE_TIMEOUT_MS,
    });

    const searchResults = searchRes.data.query.search;

    if (!searchResults || searchResults.length === 0) {
      return { external_score: 0, evidence: null };
    }

    let bestMatch = {
      similarity: 0,
      title: "",
      snippet: "",
    };

    // 2️⃣ Loop top 3 results
    for (let result of searchResults) {
      const title = result.title;

      // Fetch summary
      const summaryRes = await requestWithRetry({
        method: 'get',
        url: `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
        headers: { 'User-Agent': 'VeriCore/1.0 (Educational Project)' },
        timeout: EXTERNAL_EVIDENCE_TIMEOUT_MS,
      });

      const summaryText = summaryRes.data.extract;

      if (!summaryText) continue;

      // 3️⃣ Embed summary
      let summaryEmbedding = null;
      try {
        const embedRes = await requestWithRetry({
          method: 'post',
          url: 'http://localhost:8000/embed',
          data: { text: summaryText },
          timeout: 5000,
        }, 2, 200);

        summaryEmbedding = embedRes?.data?.embedding || null;
      } catch (embedErr) {
        console.warn('[ExternalEvidence] Embed service failed:', embedErr.message);
        continue; // skip this summary if embedding failed
      }
      // 4️⃣ Compute similarity
      if (!Array.isArray(summaryEmbedding) || summaryEmbedding.length === 0) {
        continue;
      }

      const similarity = cosineSimilarity(claimEmbedding, summaryEmbedding);

      // 5️⃣ Keyword overlap boost for clear factual matches
      const summaryLower = summaryText.toLowerCase();
      const keywordMatch = claimWords.length
        ? claimWords.filter((word) => summaryLower.includes(word)).length /
          claimWords.length
        : 0;

      const boostedSimilarity = Math.min(similarity + keywordMatch * 0.1, 1);

      if (boostedSimilarity > bestMatch.similarity) {
        bestMatch = {
          similarity: boostedSimilarity,
          title,
          snippet: summaryText.substring(0, 500),
        };
      }
    }

    return {
      external_score: bestMatch.similarity,
      evidence: {
        source: "Wikipedia",
        title: bestMatch.title,
        snippet: bestMatch.snippet,
        similarity: bestMatch.similarity,
        retrieved_at: new Date(),
      },
    };
  } catch (error) {
    console.error("External Evidence Error:", error.message);
    return { external_score: 0, evidence: null };
  }
}

module.exports = { getExternalEvidence };
