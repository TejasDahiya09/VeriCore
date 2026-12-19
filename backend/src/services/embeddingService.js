const axios = require("axios");

const EMBEDDING_URL = process.env.EMBEDDING_SERVICE_URL || "http://localhost:8000";
const EMBED_ENDPOINT = `${EMBEDDING_URL.replace(/\/$/, "")}/embed`;
const EMBED_TIMEOUT = Number(process.env.EMBEDDING_TIMEOUT_MS || 15000);
const EMBED_RETRIES = Number(process.env.EMBEDDING_RETRIES || 3);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getEmbedding(text) {
  for (let attempt = 0; attempt < EMBED_RETRIES; attempt++) {
    try {
      const res = await axios.post(
        EMBED_ENDPOINT,
        { text },
        { timeout: EMBED_TIMEOUT }
      );

      if (res && res.data && Array.isArray(res.data.embedding)) {
        return res.data.embedding;
      }

      console.warn(`[Embedding] Unexpected response structure (attempt ${attempt + 1})`);
    } catch (err) {
      const status = err.response?.status || "n/a";
      console.warn(`[Embedding] attempt ${attempt + 1}/${EMBED_RETRIES} failed (status=${status}) ${err.message}`);
      if (attempt + 1 < EMBED_RETRIES) {
        await sleep(200 * Math.pow(2, attempt));
        continue;
      }
    }
  }

  console.error("Embedding Service Error: all attempts failed");
  return null;
}

module.exports = { getEmbedding };
