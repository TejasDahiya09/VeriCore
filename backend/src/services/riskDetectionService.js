const RISK_RULES = [
  {
    category: "One-Sided Termination",
    severity: "High",
    reason: "The clause appears to give termination rights to only one party or allows termination without notice.",
    patterns: [
      /\b(client|company|employer|buyer|customer)\s+may\s+terminate\b/i,
      /\bterminate\s+(?:the\s+agreement\s+)?at\s+any\s+time\b/i,
      /\bwithout\s+(?:prior\s+)?notice\b/i,
      /\bsole\s+discretion\b/i,
    ],
    requiresAny: [
      /\bterminat(?:e|ion)\b/i,
    ],
  },
  {
    category: "Unlimited Liability",
    severity: "High",
    reason: "The clause may expose a party to uncapped or very broad liability.",
    patterns: [
      /\bunlimited\s+liabilit(?:y|ies)\b/i,
      /\ball\s+losses\b/i,
      /\bany\s+damages\b/i,
      /\ball\s+claims\b/i,
      /\bliable\s+for\s+.*\bwithout\s+limit\b/i,
    ],
  },
  {
    category: "Unfair Payment Terms",
    severity: "Medium",
    reason: "The clause may make payment uncertain, discretionary, delayed, or one-sided.",
    patterns: [
      /\bpayment\s+(?:is|shall\s+be|may\s+be)?\s*at\s+(?:the\s+)?(?:sole\s+)?discretion\b/i,
      /\bpayment\s+may\s+be\s+delayed\b/i,
      /\bno\s+payment\s+obligation\b/i,
      /\bwithhold\s+payment\b/i,
      /\bpay(?:ment)?\s+only\s+if\b/i,
      /\bpayment\b.*\bonly\s+if\b/i,
      /\bpayment\b.*\bclient\s+is\s+satisfied\b/i,
      /\bpayment\b.*\bsole\s+discretion\b/i,
    ],
  },
  {
    category: "Confidentiality Risk",
    severity: "Medium",
    reason: "The clause may permit disclosure of confidential information without adequate consent or safeguards.",
    patterns: [
      /\bshare\s+(?:confidential\s+)?information\b/i,
      /\bdisclose\s+(?:confidential\s+)?(?:information|data)\b/i,
      /\bwithout\s+consent\b/i,
      /\bwithout\s+prior\s+(?:written\s+)?consent\b/i,
    ],
    requiresAny: [
      /\bconfidential|information|data|disclos/i,
    ],
  },
  {
    category: "Jurisdiction Risk",
    severity: "Medium",
    reason: "The clause may impose a restrictive or unfavorable forum for disputes.",
    patterns: [
      /\bexclusive\s+jurisdiction\b/i,
      /\bforeign\s+court\b/i,
      /\bbinding\s+venue\b/i,
      /\bgoverned\s+by\s+the\s+laws\s+of\s+(?!india\b)[a-z ]+/i,
    ],
  },
  {
    category: "Penalty Clause",
    severity: "High",
    reason: "The clause may impose a penalty or excessive damages instead of a reasonable pre-estimate of loss.",
    patterns: [
      /\bpenalt(?:y|ies)\b/i,
      /\bliquidated\s+damages\b/i,
      /\bforfeit(?:ure)?\b/i,
      /\b(?:fine|charge)\s+of\b/i,
      /\bexcessive\s+(?:damages|charges)\b/i,
    ],
  },
  {
    category: "Ambiguous Obligation",
    severity: "Medium",
    reason: "The clause uses vague obligation language that may be difficult to enforce or measure.",
    patterns: [
      /\breasonable\s+efforts\b/i,
      /\bbest\s+efforts\b/i,
      /\bas\s+soon\s+as\s+possible\b/i,
      /\bfrom\s+time\s+to\s+time\b/i,
      /\bas\s+required\b/i,
      /\bto\s+the\s+satisfaction\s+of\b/i,
    ],
  },
];

function matchesRule(text, rule) {
  if (rule.category === "Confidentiality Risk" && hasProtectiveConfidentialityLanguage(text)) {
    return false;
  }

  const hasRiskPattern = rule.patterns.some((pattern) => pattern.test(text));
  if (!hasRiskPattern) {
    return false;
  }

  if (!rule.requiresAny) {
    return true;
  }

  return rule.requiresAny.some((pattern) => pattern.test(text));
}

function hasProtectiveConfidentialityLanguage(text) {
  return [
    /\bshall\s+not\s+disclose\b/i,
    /\bmust\s+not\s+disclose\b/i,
    /\bwill\s+not\s+disclose\b/i,
    /\bnot\s+disclose\b.*\bwithout\s+prior\s+written\s+consent\b/i,
    /\bkeep\s+confidential\b/i,
    /\bkeep\s+.*\bprivate\b/i,
    /\bshall\s+keep\s+confidential\s+information\b/i,
  ].some((pattern) => pattern.test(text));
}

function detectClauseRisks(clauseText) {
  const text = String(clauseText || "").trim();
  if (!text) {
    return { risks: [] };
  }

  const risks = RISK_RULES
    .filter((rule) => matchesRule(text, rule))
    .map(({ category, severity, reason }) => ({
      category,
      severity,
      reason,
    }));

  return { risks };
}

module.exports = {
  detectClauseRisks,
  RISK_RULES,
};
