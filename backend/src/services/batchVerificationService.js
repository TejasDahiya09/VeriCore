const axios = require("axios");

const VERIFY_URL = process.env.VERICORE_VERIFY_URL || "http://localhost:5000/api/verify";
const DEFAULT_TIMEOUT_MS = 90000;
const MAX_CONCURRENT = parseInt(process.env.BATCH_MAX_CONCURRENT || "1", 10);
const RETRIES = parseInt(process.env.BATCH_RETRIES || "2", 10);
const TIMEOUT = parseInt(process.env.BATCH_TIMEOUT_MS || String(DEFAULT_TIMEOUT_MS), 10);
const DELAY_MS = parseInt(process.env.BATCH_DELAY_MS || "0", 10);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getDynamicTimeout(claim) {
  const length = claim.length;
  const sentenceCountHint = Math.max(1, (claim.match(/[\.!?]/g) || []).length + 1);
  const wordCount = Math.max(1, claim.trim().split(/\s+/).length);
  const complexityBoost = Math.min(12000, (wordCount * 180) + (sentenceCountHint * 500));
  return Math.max(TIMEOUT, Math.min(TIMEOUT * 3, TIMEOUT + complexityBoost));
}

// Retries a single verification call with small backoff
async function verifyWithRetry(claim) {
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    const attemptStartedAt = Date.now();
    try {
      if (DELAY_MS > 0) await sleep(DELAY_MS);

      // Calculate dynamic timeout based on claim length
      const dynamicTimeout = getDynamicTimeout(claim);
      console.log(
        `[batchVerification] claim start attempt=${attempt + 1}/${RETRIES + 1} timeout_ms=${dynamicTimeout} text="${claim.substring(0, 120)}"`
      );
      
      const res = await axios.post(
        VERIFY_URL,
        { text: claim },
        { timeout: dynamicTimeout }
      );

      console.log(
        `[batchVerification] claim complete attempt=${attempt + 1}/${RETRIES + 1} elapsed_ms=${Date.now() - attemptStartedAt} text="${claim.substring(0, 120)}"`
      );

      return {
        claim,
        verdict: res.data.verdict,
        verdict_label: res.data.verdict_label,
        confidence: res.data.confidence,
        score: res.data.final_score,
        signals: res.data.signals || {},
        risk: res.data.risk,
        evidence_strength: res.data.evidence_strength,
        legal_match_quality: res.data.legal_match_quality,
        summary: res.data.summary,
        reasons: res.data.reasons || [],
        legal_references: res.data.legal_references || [],
        relevant_laws: res.data.relevant_laws || [],
        legal_reasoning: res.data.legal_reasoning || "",
        plain_english_explanation: res.data.plain_english_explanation || "",
        matched_sections: res.data.matched_sections || [],
        confidence_explanation: res.data.confidence_explanation || "",
        retrieval_explanations: res.data.retrieval_explanations || [],
        risks: res.data.risks || [],
      };
    } catch (err) {
      const elapsedMs = Date.now() - attemptStartedAt;
      const isLast = attempt === RETRIES;
      const errorCode = err.code || err?.cause?.code || "UNKNOWN";
      const statusCode = err.response?.status || "n/a";
      const responseMessage = err.response?.data?.message || "";

      if (statusCode === 429 && attempt < RETRIES) {
        const backoff = 1000 * Math.pow(2, attempt);
        console.warn(
          `[batchVerification] rate limited, backing off ${backoff}ms for claim="${claim.substring(0,60)}"`
        );
        await sleep(backoff);
        continue;
      }

      console.warn(
        `[batchVerification] claim failed attempt=${attempt + 1}/${RETRIES + 1} elapsed_ms=${elapsedMs} claim="${claim.substring(0,60)}" code=${errorCode} status=${statusCode} message=${err.message} ${responseMessage}`
      );

      if (isLast) {
        return {
          claim,
          verdict: "ERROR",
          confidence: 0,
          score: 0,
          error: err.message || errorCode,
          error_code: errorCode,
          status_code: statusCode,
        };
      }

      // Exponential-ish backoff (small)
      const backoff = 200 * Math.pow(2, attempt);
      await sleep(backoff);
    }
  }
}

async function verifyBatch(claims = []) {
  const results = new Array(claims.length);
  let index = 0;

  async function worker(workerId) {
    while (true) {
      const currentIndex = index++;
      if (currentIndex >= claims.length) break;

      const claim = claims[currentIndex];
      console.log(`Worker ${workerId} → Processing [${currentIndex}]`);

      try {
        const result = await verifyWithRetry(claim);
        results[currentIndex] = result;
      } catch (err) {
        results[currentIndex] = {
          claim,
          verdict: "ERROR",
          confidence: 0,
          score: 0,
          error: err.message,
        };
      }
    }
  }

  const concurrency = Math.max(1, Math.min(MAX_CONCURRENT, claims.length));
  const workers = [];
  for (let i = 0; i < concurrency; i++) {
    workers.push(worker(i));
  }

  await Promise.all(workers);

  return results;
}

module.exports = { verifyBatch };
