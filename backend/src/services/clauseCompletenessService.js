const REQUIRED_CLAUSES = [
  {
    name: "Parties",
    importance: "Critical",
    weight: 15,
    patterns: [
      /\bbetween\b/i,
      /\bpart(?:y|ies)\b/i,
      /\bclient\b/i,
      /\bservice\s+provider\b/i,
      /\bcompany\b/i,
    ],
  },
  {
    name: "Scope of Work",
    importance: "Critical",
    weight: 15,
    patterns: [
      /\bscope\s+of\s+work\b/i,
      /\bservices?\b/i,
      /\bdeliverables?\b/i,
      /\bwork\s+order\b/i,
      /\bperform\s+.*\bservices?\b/i,
    ],
  },
  {
    name: "Payment Terms",
    importance: "Critical",
    weight: 15,
    patterns: [
      /\bpayment\b/i,
      /\bpayments?\b/i,
      /\bfees?\b/i,
      /\binvoice\b/i,
      /\bcompensation\b/i,
      /\bremuneration\b/i,
      /\bpay\b/i,
      /\bagrees?\s+to\s+pay\b/i,
      /\bconsideration\b/i,
      /\bsalar(?:y|ies)\b/i,
      /\bmonthly\b/i,
      /\bper\s+month\b/i,
      /\brupees?\b/i,
      /₹\s?\d+/i,
      /\binr\s?\d+/i,
    ],
  },
  {
    name: "Duration",
    importance: "Medium",
    weight: 7,
    patterns: [
      /\bduration\b/i,
      /\bterm\s+of\s+(?:this\s+)?agreement\b/i,
      /\bperiod\s+of\s+\d+\s+(?:day|month|year)s?\b/i,
      /\bvalid\s+(?:for|until)\b/i,
      /\bfrom\s+.+\bto\b/i,
      /\bfor\s+\d+\s+(?:day|month|year)s?\b/i,
      /\b\d+\s+(?:day|month|year)s?\b/i,
    ],
  },
  {
    name: "Competency",
    importance: "Medium",
    weight: 7,
    patterns: [
      /\babove\s+18\b/i,
      /\b18\s+years?\s+of\s+age\b/i,
      /\bsound\s+mind\b/i,
      /\blegally\s+competent\b/i,
      /\bcompetent\s+to\s+(?:enter|contract)\b/i,
      /\bmajority\b/i,
      /\bfree\s+consent\b/i,
    ],
  },
  {
    name: "Termination",
    importance: "High",
    weight: 10,
    patterns: [
      /\bterminat(?:e|ion)\b/i,
      /\bend\s+(?:the\s+)?agreement\b/i,
      /\bcancel\s+(?:the\s+)?agreement\b/i,
      /\bexpiry\b/i,
    ],
  },
  {
    name: "Confidentiality",
    importance: "High",
    weight: 10,
    patterns: [
      /\bconfidential(?:ity)?\b/i,
      /\bnon-disclosure\b/i,
      /\bnda\b/i,
      /\bproprietary\s+information\b/i,
      /\btrade\s+secrets?\b/i,
    ],
  },
  {
    name: "Liability",
    importance: "High",
    weight: 10,
    patterns: [
      /\bliab(?:le|ility)\b/i,
      /\bdamages\b/i,
      /\bindemnit(?:y|ies|ication|ify)\b/i,
      /\blosses\b/i,
      /\bclaims\b/i,
    ],
  },
  {
    name: "Dispute Resolution",
    importance: "High",
    weight: 10,
    patterns: [
      /\bdispute\s+resolution\b/i,
      /\bdisputes?\b/i,
      /\barbitration\b/i,
      /\bmediation\b/i,
      /\bmutual\s+discussion\b/i,
      /\blegal\s+proceedings\b/i,
    ],
  },
  {
    name: "Governing Law",
    importance: "Medium",
    weight: 7,
    patterns: [
      /\bgoverning\s+law\b/i,
      /\bgoverned\s+by\b/i,
      /\bapplicable\s+law\b/i,
      /\blaws?\s+of\s+india\b/i,
      /\bjurisdiction\b/i,
    ],
  },
  {
    name: "Force Majeure",
    importance: "Medium",
    weight: 7,
    patterns: [
      /\bforce\s+majeure\b/i,
      /\bnatural\s+disaster\b/i,
      /\bwar\b/i,
      /\bpandemic\b/i,
      /\bunavoidable\s+circumstances\b/i,
      /\bact\s+of\s+god\b/i,
    ],
  },
];

function normalizeText(input) {
  if (Array.isArray(input)) {
    return input.join("\n");
  }

  return String(input || "");
}

function analyzeClauseCompleteness(documentTextOrClauses) {
  const text = normalizeText(documentTextOrClauses);
  const presentClauses = [];
  const missingClauses = [];
  let presentWeight = 0;
  const totalWeight = REQUIRED_CLAUSES.reduce((sum, clause) => sum + clause.weight, 0);

  for (const clause of REQUIRED_CLAUSES) {
    const present = clause.patterns.some((pattern) => pattern.test(text));
    const item = {
      name: clause.name,
      importance: clause.importance,
    };

    if (present) {
      presentClauses.push(item);
      presentWeight += clause.weight;
    } else {
      missingClauses.push(item);
    }
  }

  return {
    completeness_score: Math.round((presentWeight / totalWeight) * 100),
    present_clauses: presentClauses,
    missing_clauses: missingClauses,
  };
}

function analyzeClaimRecordsCompleteness(claims = []) {
  const text = claims
    .map((claim) => claim?.claim_text || claim?.input_text || "")
    .filter(Boolean)
    .join("\n");

  return analyzeClauseCompleteness(text);
}

module.exports = {
  REQUIRED_CLAUSES,
  analyzeClauseCompleteness,
  analyzeClaimRecordsCompleteness,
};
