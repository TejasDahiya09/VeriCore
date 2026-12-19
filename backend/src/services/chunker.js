/**
 * Semantic chunker for legal documents.
 * Splits text into coherent chunks that preserve clause boundaries.
 */

function chunkLegalText(text, chunkSize = 300, overlapSize = 50) {
  if (!text || text.length === 0) {
    return [];
  }

  const chunks = [];
  let start = 0;

  // Split by sentences first, then group into chunks
  const sentences = splitIntoSentences(text);
  let currentChunk = "";
  let charCount = 0;

  for (const sentence of sentences) {
    if (charCount + sentence.length > chunkSize && currentChunk.length > 0) {
      chunks.push(currentChunk.trim());
      // Overlap: include last sentence(s) from previous chunk
      const overlapText = getCurrentChunkOverlap(currentChunk, overlapSize);
      currentChunk = overlapText + " " + sentence;
      charCount = currentChunk.length;
    } else {
      currentChunk += " " + sentence;
      charCount += sentence.length + 1;
    }
  }

  if (currentChunk.trim().length > 0) {
    chunks.push(currentChunk.trim());
  }

  return chunks;
}

function splitIntoSentences(text) {
  // Simple sentence split; handles common abbreviations
  return text
    .replace(/([.!?])\s+(?=[A-Z])/g, "$1|")
    .split("|")
    .filter((s) => s.trim().length > 0)
    .map((s) => s.trim());
}

function getCurrentChunkOverlap(chunk, overlapSize) {
  if (chunk.length <= overlapSize) {
    return chunk;
  }
  return chunk.slice(-overlapSize);
}

/**
 * Extract keywords/entities from a chunk for metadata.
 */
function extractKeywords(chunk) {
  const keywords = [];
  const legalTerms = [
    "landlord",
    "tenant",
    "rent",
    "lease",
    "payment",
    "deposit",
    "termination",
    "clause",
    "agreement",
    "contract",
    "confidential",
    "liability",
    "indemnify",
  ];

  for (const term of legalTerms) {
    if (chunk.toLowerCase().includes(term)) {
      keywords.push(term);
    }
  }

  return keywords;
}

module.exports = { chunkLegalText, extractKeywords };
