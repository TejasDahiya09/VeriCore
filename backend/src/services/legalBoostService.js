const BOOST_RULES = [
  {
    name: "Competence",
    sections: ["11"],
    keywords: ["minor", "adult", "sound mind", "competent", "capacity", "age", "18 years"],
  },
  {
    name: "Consideration",
    sections: ["25"],
    keywords: ["consideration", "lawful consideration", "without consideration"],
  },
  {
    name: "Breach/Damages",
    sections: ["73"],
    keywords: ["breach", "damages", "compensation", "losses", "loss", "default"],
  },
  {
    name: "Agency",
    sections: ["182", "183", "184", "185", "186", "187", "188"],
    keywords: ["agent", "principal", "agency", "representative", "authority"],
  },
  {
    name: "Void Agreements",
    sections: ["23", "24", "25"],
    keywords: ["void", "unlawful", "illegal", "free consent", "lawful object", "consideration"],
  },
  {
    name: "Dispute Resolution",
    sections: ["28"],
    keywords: ["dispute", "arbitration", "legal proceedings", "court", "jurisdiction", "mutual discussion"],
  },
  {
    name: "Uncertainty",
    sections: ["29"],
    keywords: ["uncertain", "ambiguous", "vague", "not certain", "indefinite"],
  },
];

function normalizeSection(section) {
  return String(section || "").trim();
}

function textHasKeyword(text, keyword) {
  const normalized = String(text || "").toLowerCase();
  return normalized.includes(String(keyword || "").toLowerCase());
}

function getLegalBoost(queryText, sectionNumber) {
  const section = normalizeSection(sectionNumber);
  const matchedRules = BOOST_RULES.filter((rule) => (
    rule.sections.includes(section) &&
    rule.keywords.some((keyword) => textHasKeyword(queryText, keyword))
  ));

  if (!matchedRules.length) {
    return {
      boost_score: 0,
      boost_reasons: [],
    };
  }

  return {
    boost_score: 1,
    boost_reasons: matchedRules.map((rule) => `Boosted by ${rule.name} rule`),
  };
}

function getBoostedSections(queryText) {
  const sections = new Set();

  for (const rule of BOOST_RULES) {
    if (rule.keywords.some((keyword) => textHasKeyword(queryText, keyword))) {
      rule.sections.forEach((section) => sections.add(section));
    }
  }

  return [...sections];
}

module.exports = {
  BOOST_RULES,
  getLegalBoost,
  getBoostedSections,
};
