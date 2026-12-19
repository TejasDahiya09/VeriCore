const mongoose = require("mongoose");

/**
 * Retrieve top matching legal sections from the existing legal_knowledge collection.
 * The collection is expected to contain documents with at least these fields:
 * - section_number
 * - act_name
 * - title
 * - official_text
 * - citation
 * - embedding
 *
 * This function uses MongoDB Atlas $vectorSearch if available. It falls back to
 * a cosine-like similarity if the collection does not support vector search.
 */
async function retrieveRelevantSections(queryVector, { limit = 5 } = {}) {
  if (!queryVector || !Array.isArray(queryVector)) return [];

  const conn = mongoose.connection;

  // Prefer the explicit collection name `legal_knowledge` to honor the dataset
  const coll = conn.collection("legal_knowledge");

  try {
    // Try Atlas $vectorSearch aggregation
    const pipeline = [
      {
        $vectorSearch: {
          index: "legal_embedding_index",
          path: "embedding",
          queryVector,
          numCandidates: 50,
          limit,
        },
      },
      {
        $project: {
          section_number: 1,
          act_name: 1,
          title: 1,
          official_text: 1,
          citation: 1,
          similarity_score: { $meta: "vectorSearchScore" },
        },
      },
    ];

    const results = await coll.aggregate(pipeline).toArray();

    return results.map((r) => ({
      section_number: r.section_number || r.section || null,
      act_name: r.act_name || r.act || r.act_title || null,
      title: r.title || null,
      official_text: r.official_text || r.text || r.body || "",
      citation: r.citation || r.source || null,
      similarity_score: typeof r.similarity_score === "number" ? r.similarity_score : 0,
    }));
  } catch (err) {
    console.warn("legalRetrievalService: vector search failed, falling back to scan", err.message);

    // Fallback: compute simple dot product against stored embeddings (only for small datasets)
    const docs = await coll.find({}, { projection: { embedding: 1, section_number: 1, act_name: 1, title: 1, official_text: 1, citation: 1 } }).toArray();

    const dot = (a, b) => {
      if (!a || !b || a.length !== b.length) return -1;
      let s = 0;
      for (let i = 0; i < a.length; i++) s += a[i] * b[i];
      return s;
    };

    const scored = docs
      .map((d) => ({
        doc: d,
        score: dot(d.embedding || [], queryVector),
      }))
      .sort((x, y) => y.score - x.score)
      .slice(0, limit)
      .map((s) => ({
        section_number: s.doc.section_number || s.doc.section || null,
        act_name: s.doc.act_name || s.doc.act || null,
        title: s.doc.title || null,
        official_text: s.doc.official_text || s.doc.text || "",
        citation: s.doc.citation || null,
        similarity_score: s.score,
      }));

    return scored;
  }
}

module.exports = {
  retrieveRelevantSections,
};
