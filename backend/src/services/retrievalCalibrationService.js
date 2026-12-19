const CALIBRATION_RULES = [
  {
    name: "Valid Contract Formation",
    sections: ["10"],
    boost: 0.35,
    patterns: [
      /\bfree consent\b/i,
      /\blawful consideration\b/i,
      /\bvalid contract\b/i,
      /\benforceable by law\b/i,
    ],
    reduce: [
      { sections: ["23", "24", "25"], penalty: 0.12 },
    ],
  },
  {
    name: "Competency and Sound Mind",
    sections: ["11", "12"],
    boost: 0.28,
    patterns: [
      /\bminor\b/i,
      /\bmajority\b/i,
      /\badult\b/i,
      /\bcompetent\b/i,
      /\bsound mind\b/i,
      /\babove 18\b/i,
      /\b18 years\b/i,
    ],
  },
  {
    name: "Unlawful Object",
    sections: ["23"],
    boost: 0.32,
    patterns: [
      /\bunlawful object\b/i,
      /\bpublic policy\b/i,
      /\bforbidden by law\b/i,
      /\blawful object\b/i,
    ],
    reduce: [
      { sections: ["24"], penalty: 0.1 },
    ],
  },
  {
    name: "Without Consideration",
    sections: ["25"],
    boost: 0.45,
    patterns: [
      /\bwithout consideration\b/i,
      /\bno consideration\b/i,
      /\bconsideration necessary\b/i,
      /\bpromise\b.*\bwithout\b.*\bconsideration\b/i,
      /\bwithout\b.*\blawful consideration\b/i,
      /\bconsideration\b.*\bnot\s+be\s+enforceable\b/i,
      /\bnot\s+be\s+enforceable\b.*\bconsideration\b/i,
    ],
  },
  {
    name: "Agency Definition",
    sections: ["182"],
    boost: 0.36,
    patterns: [
      /\bprincipal\b.*\bagent\b/i,
      /\bagent\b.*\bprincipal\b/i,
      /\bappoint(?:ed)?\s+(?:another\s+person\s+as\s+)?agent\b/i,
      /\bagency relationship\b/i,
      /\bact for a principal\b/i,
    ],
  },
  {
    name: "Who May Employ Agent",
    sections: ["183"],
    boost: 0.42,
    patterns: [
      /\bemploy\s+(?:an?\s+)?agent\b/i,
      /\bmay\s+employ\s+(?:an?\s+)?agent\b/i,
      /\bperson\s+may\s+employ\s+(?:an?\s+)?agent\b/i,
      /\bprincipal\s+may\s+employ\b/i,
    ],
    reduce: [
      { sections: ["11"], penalty: 0.18 },
      { sections: ["182"], penalty: 0.1 },
    ],
  },
  {
    name: "Who May Be Agent",
    sections: ["184"],
    boost: 0.4,
    patterns: [
      /\bagent\b.*\bsound mind\b/i,
      /\bsound mind\b.*\bagent\b/i,
      /\bagent\b.*\bmajority\b/i,
      /\bmajority age\b/i,
      /\bagent\b.*\bminor\b/i,
      /\bagent\b.*\badult\b/i,
      /\bresponsible to the principal\b/i,
    ],
    reduce: [
      { sections: ["182"], penalty: 0.18 },
      { sections: ["11"], penalty: 0.1 },
    ],
  },
  {
    name: "Sub-Agent Delegation",
    sections: ["190"],
    boost: 0.55,
    patterns: [
      /\bappoint(?:ed)?\s+sub-?agent\b/i,
      /\bsub-?agent\s+may\s+be\s+appointed\b/i,
      /\bdelegate\b/i,
      /\bcannot\s+delegate\b/i,
      /\bcircumstances\b.*\bsub-?agent\b/i,
    ],
    reduce: [
      { sections: ["191", "192", "193"], penalty: 0.16 },
    ],
  },
  {
    name: "Sub-Agent Definition",
    sections: ["191"],
    boost: 0.5,
    patterns: [
      /\bwho\s+is\s+(?:a\s+)?sub-?agent\b/i,
      /\bsub-?agent\s+(?:is|means|defined)\b/i,
      /\bemployed\s+by\s+(?:an?\s+)?agent\b/i,
      /\bacting\s+under\s+(?:his|the agent'?s)\s+control\b/i,
    ],
    reduce: [
      { sections: ["190", "192", "193"], penalty: 0.12 },
    ],
  },
  {
    name: "Sub-Agent Representation",
    sections: ["192"],
    boost: 0.5,
    patterns: [
      /\brepresent(?:ed|ation)\b.*\bsub-?agent\b/i,
      /\bprincipal\s+.*\brepresented\b/i,
      /\bproperly\s+appointed\s+sub-?agent\b/i,
    ],
    reduce: [
      { sections: ["190", "191", "193"], penalty: 0.12 },
    ],
  },
  {
    name: "Improper Sub-Agent Responsibility",
    sections: ["193"],
    boost: 0.5,
    patterns: [
      /\bwithout authority\b.*\bsub-?agent\b/i,
      /\bsub-?agent\b.*\bwithout authority\b/i,
      /\bresponsib(?:le|ility)\b.*\bsub-?agent\b/i,
      /\bliab(?:le|ility)\b.*\bsub-?agent\b/i,
    ],
    reduce: [
      { sections: ["190", "191", "192"], penalty: 0.12 },
    ],
  },
  {
    name: "Substituted Agent Rules",
    sections: ["194", "195"],
    boost: 0.42,
    patterns: [
      /\bsubstituted agent\b/i,
      /\bnaming another person\b/i,
      /\bname another person\b/i,
      /\banother person to act for the principal\b/i,
      /\buse discretion\b.*\bsubstituted agent\b/i,
    ],
  },
  {
    name: "Naming Substituted Agent",
    sections: ["194"],
    boost: 0.5,
    patterns: [
      /\bname\s+another\s+person\b/i,
      /\bnaming\s+another\s+person\b/i,
      /\banother\s+person\s+to\s+act\s+for\s+the\s+principal\b/i,
      /\bbusiness\s+of\s+agency\b/i,
      /\bduly\s+appointed\s+by\s+(?:an?\s+)?agent\b/i,
    ],
    reduce: [
      { sections: ["182"], penalty: 0.2 },
      { sections: ["195"], penalty: 0.08 },
    ],
  },
  {
    name: "Substituted Agent Duty",
    sections: ["195"],
    boost: 0.48,
    patterns: [
      /\buse discretion\b/i,
      /\bdiscretion\s+when\s+naming\b/i,
      /\bselect(?:ing)?\s+(?:a\s+)?substituted agent\b/i,
      /\bduty\b.*\bsubstituted agent\b/i,
    ],
    reduce: [
      { sections: ["182"], penalty: 0.18 },
      { sections: ["194"], penalty: 0.08 },
    ],
  },
  {
    name: "Uncertain Commercial Terms",
    sections: ["29"],
    boost: 0.55,
    patterns: [
      /\bprice\b.*\bdecided later\b/i,
      /\bdelivery date\b.*\bdecided later\b/i,
      /\bwithout\s+(?:any\s+)?definite\s+(?:standard|terms?)\b/i,
      /\bterms?\b.*\buncertain\b/i,
      /\bto be decided later\b/i,
    ],
    reduce: [
      { sections: ["34", "35", "38", "51", "149"], penalty: 0.18 },
    ],
  },
  {
    name: "Ambiguous Obligation",
    sections: ["29"],
    boost: 0.5,
    patterns: [
      /\breasonable efforts\b/i,
      /\bbest efforts\b/i,
      /\bas soon as possible\b/i,
      /\bas required\b/i,
      /\bfrom time to time\b/i,
      /\bto the satisfaction of\b/i,
    ],
    reduce: [
      { sections: ["37", "46", "56", "73", "214"], penalty: 0.14 },
    ],
  },
  {
    name: "Confidential Disclosure Lawfulness",
    sections: ["10", "23"],
    boost: 0.35,
    patterns: [
      /\bdisclose\b.*\bconfidential\b/i,
      /\bconfidential\b.*\bwithout\s+(?:prior\s+)?(?:written\s+)?consent\b/i,
      /\bproprietary information\b.*\bdisclose\b/i,
    ],
  },
];

function normalizeSection(section) {
  return String(section || "").trim();
}

function normalizeScore(score) {
  const value = Number(score);
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function matchesRule(queryText, rule) {
  return rule.patterns.some((pattern) => pattern.test(queryText));
}

function getCalibrationSections(queryText) {
  const sections = new Set();

  for (const rule of CALIBRATION_RULES) {
    if (matchesRule(queryText, rule)) {
      rule.sections.forEach((section) => sections.add(section));
    }
  }

  return [...sections];
}

function getCalibrationAdjustment(queryText, sectionNumber) {
  const section = normalizeSection(sectionNumber);
  let boost = 0;
  let penalty = 0;
  const reasons = [];

  for (const rule of CALIBRATION_RULES) {
    if (!matchesRule(queryText, rule)) {
      continue;
    }

    if (rule.sections.includes(section)) {
      boost += rule.boost;
      reasons.push(`Calibration boost: ${rule.name}`);
    }

    for (const reduction of rule.reduce || []) {
      if (reduction.sections.includes(section)) {
        penalty += reduction.penalty;
        reasons.push(`Calibration reduction: ${rule.name}`);
      }
    }
  }

  return {
    calibration_boost: Math.min(0.6, boost),
    calibration_penalty: Math.min(0.4, penalty),
    calibration_reasons: reasons,
  };
}

function applyRetrievalCalibration(queryText, sections = []) {
  return sections
    .map((section) => {
      const adjustment = getCalibrationAdjustment(queryText, section.section_number || section.section);
      const baseScore = normalizeScore(section.hybrid_score ?? section.similarity_score);
      const calibratedScore = normalizeScore(
        baseScore + adjustment.calibration_boost - adjustment.calibration_penalty
      );

      return {
        ...section,
        pre_calibration_score: baseScore,
        calibration_boost: adjustment.calibration_boost,
        calibration_penalty: adjustment.calibration_penalty,
        hybrid_score: calibratedScore,
        similarity_score: calibratedScore,
        match_reasons: [
          ...(section.match_reasons || []),
          ...adjustment.calibration_reasons,
        ],
      };
    })
    .sort((a, b) => b.hybrid_score - a.hybrid_score);
}

module.exports = {
  CALIBRATION_RULES,
  getCalibrationSections,
  getCalibrationAdjustment,
  applyRetrievalCalibration,
};
