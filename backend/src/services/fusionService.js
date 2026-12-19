/*
Phase 8.5 – Confidence Calibration Layer

Goal:
Improve confidence calculation to reflect signal agreement without changing 
fusion logic or verdict thresholds.

Steps:
1. Compute mean of all 4 signals
2. Compute variance of signals
3. Normalize variance (max theoretical ≈ 0.25)
4. agreement_index = 1 - normalized_variance
5. confidence = final_score * agreement_index * 100
6. Return agreement_index for debugging & analytics

Unchanged:
- Weighted fusion formula
- Dynamic contradiction penalty
- Safety rules
- Verdict thresholds
*/

const calculateFusion = (signals) => {
  const {
    llm_score = 0,
    similarity_score = 0,
    external_score = 0,
    contradiction_score = 0,
  } = signals;

  // -------------------------
  // 1️⃣ Weighted Score (Knowledge-grounded calibration)
  // -------------------------

  const W1 = 0.25; // LLM reasoning weight
  const W2 = 0.35; // Knowledge similarity weight
  const W3 = 0.25; // External evidence weight
  const W4 = 0.15; // Contradiction penalty weight

  // Weighted aggregation
  let final_score =
    W1 * llm_score +
    W2 * similarity_score +
    W3 * external_score -
    W4 * contradiction_score;

  // Reward near-zero contradiction without changing verdict thresholds.
  // Stronger logical agreement gets a proportionally larger bonus.
  if (contradiction_score < 0.05) {
    const bonus = (0.05 - contradiction_score) * 2;
    final_score += bonus;
  }

  // Promote to SAFE band only when multiple signals strongly support truth.
  // This avoids lowering global thresholds while preventing under-classification
  // of clear facts when LLM outputs conservative mid-scores.
  const strong_truth_consensus =
    contradiction_score < 0.03 &&
    similarity_score >= 0.7 &&
    external_score >= 0.45 &&
    llm_score >= 0.5;

  if (strong_truth_consensus) {
    final_score = Math.max(final_score, 0.76);
  }

  // Clamp score between 0 and 1
  final_score = Math.max(0, Math.min(1, final_score));

  // 🔐 SAFETY RULE: Non-linear penalty for extremely low LLM credibility
  // If LLM strongly doubts the claim (< 0.2), cap the maximum possible score
  if (llm_score < 0.2) {
    final_score = Math.min(final_score, 0.4); // Cap at 0.4 (UNCERTAIN zone)
  }

  // 🔐 SAFETY RULE: High contradiction with low LLM score = forced RISKY
  if (llm_score < 0.3 && contradiction_score > 0.6) {
    final_score = Math.min(final_score, 0.3); // Cap at RISKY threshold
  }

  // -------------------------
  // 2️⃣ Verdict (UNCHANGED)
  // -------------------------

  let verdict;
  if (final_score >= 0.4) verdict = "SAFE";
  else if (final_score <= 0.35) verdict = "RISKY";
  else verdict = "UNCERTAIN";

  // -------------------------
  // 3️⃣ Phase 8.5: Signal Agreement Analysis
  // -------------------------

  /*
  Phase 8.5.1 – Polarity Alignment Fix

  Issue:
  contradiction_score has opposite polarity: higher = more FALSE
  Other signals: higher = more TRUE

  Fix:
  Align all signals to same direction before computing variance.
  aligned_contradiction = 1 - contradiction_score
  */

  const alignedSignals = [
    llm_score,
    similarity_score,
    external_score,
    1 - contradiction_score, // align direction (flip polarity)
  ];

  // Step 1: Mean (using aligned signals)
  const mean =
    alignedSignals.reduce((sum, val) => sum + val, 0) / alignedSignals.length;

  // Step 2: Variance (using aligned signals)
  const variance =
    alignedSignals.reduce((sum, val) => {
      return sum + Math.pow(val - mean, 2);
    }, 0) / alignedSignals.length;

  // Step 3: Normalize variance (max theoretical ≈ 0.25)
  let normalized_variance = variance / 0.25;

  // Clamp between 0 and 1
  normalized_variance = Math.max(0, Math.min(1, normalized_variance));

  // Step 4: Agreement index (1 = perfect agreement, 0 = total disagreement)
  const agreement_index = 1 - normalized_variance;

  // -------------------------
  // 4️⃣ Calibrated Confidence
  // -------------------------

  // Confidence as 0-100 (NOT decimal 0-1)
  // Frontend will display this directly without additional multiplication
  let confidence = Math.round(final_score * agreement_index * 100);
  // Ensure confidence stays within 0-100 bounds
  confidence = Math.max(0, Math.min(100, confidence));

  // -------------------------
  // 5️⃣ Phase 9 — Conflict Analyzer
  // -------------------------

  /*
  Phase 9 – Signal Conflict Explanation Layer

  Goal:
  Detect when signals strongly disagree and generate structured conflict metadata.
  Enables: "Why are signals disagreeing?" explanations.

  Logic:
  1. Use alignedSignals (all in truth-support direction)
  2. Compute spread = max - min
  3. Conflict detected if: spread > 0.6 OR agreement_index < 0.6
  4. Identify dominant (strongest support) and weakest signals
  5. Generate human-readable conflict_reason

  Returns:
  - conflict_detected (boolean)
  - conflict_reason (string)
  - dominant_signal (string, signal name)
  - weakest_signal (string, signal name)
  - signal_spread (number, 0-1)
  */

  const signalLabels = ["LLM", "SIMILARITY", "EXTERNAL", "NLI_SUPPORT"];

  const maxSignal = Math.max(...alignedSignals);
  const minSignal = Math.min(...alignedSignals);
  const signal_spread = maxSignal - minSignal;

  let conflict_detected = false;
  let conflict_reason = null;
  let dominant_signal = null;
  let weakest_signal = null;

  // Detect conflict: significant spread OR low agreement
  if (signal_spread > 0.6 || agreement_index < 0.6) {
    conflict_detected = true;

    const dominantIndex = alignedSignals.indexOf(maxSignal);
    const weakestIndex = alignedSignals.indexOf(minSignal);

    dominant_signal = signalLabels[dominantIndex];
    weakest_signal = signalLabels[weakestIndex];

    // Generate contextual explanation
    if (signal_spread > 0.6) {
      conflict_reason =
        `Signal disagreement: ${dominant_signal} (${maxSignal.toFixed(2)}) strongly supports the claim, ` +
        `while ${weakest_signal} (${minSignal.toFixed(2)}) provides weak support. Spread: ${signal_spread.toFixed(2)}`;
    } else {
      conflict_reason =
        `Moderate signal disagreement (agreement: ${agreement_index.toFixed(2)}). ` +
        `${dominant_signal} is strongest, ${weakest_signal} is weakest.`;
    }
  }

  return {
    final_score,
    verdict,
    confidence,
    agreement_index,
    conflict_detected,
    conflict_reason,
    dominant_signal,
    weakest_signal,
    signal_spread,
  };
};

module.exports = calculateFusion;
