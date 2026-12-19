const RISK_RECOMMENDATION_TEMPLATES = {
  "One-Sided Termination": {
    type: "Risk Mitigation",
    suggested_text: "Either party may terminate this agreement by providing 30 days written notice to the other party.",
  },
  "Unlimited Liability": {
    type: "Risk Mitigation",
    suggested_text: "Each party's liability should be limited to direct losses and capped at a reasonable amount, except for fraud, willful misconduct, or confidentiality breaches.",
  },
  "Unfair Payment Terms": {
    type: "Risk Mitigation",
    suggested_text: "Payment obligations should specify invoice timelines, due dates, accepted deductions, and consequences for delayed payment.",
  },
  "Confidentiality Risk": {
    type: "Risk Mitigation",
    suggested_text: "Confidential information should not be disclosed without prior written consent, except where required by law.",
  },
  "Jurisdiction Risk": {
    type: "Risk Mitigation",
    suggested_text: "The parties should agree on a clear and mutually acceptable governing law and dispute forum.",
  },
  "Penalty Clause": {
    type: "Risk Mitigation",
    suggested_text: "Replace penalty language with a reasonable pre-estimate of loss or a proportionate liquidated damages clause.",
  },
  "Ambiguous Obligation": {
    type: "Risk Mitigation",
    suggested_text: "Replace vague obligations with measurable duties, timelines, deliverables, and acceptance criteria.",
  },
};

const MISSING_CLAUSE_TEMPLATES = {
  Parties: "Identify each party by full legal name, address, and role under the agreement.",
  "Scope of Work": "Define the services, deliverables, milestones, acceptance criteria, and exclusions.",
  "Payment Terms": "State fees, invoice schedule, payment due dates, taxes, and late-payment consequences.",
  Termination: "Either party may terminate this agreement by providing 30 days written notice, with immediate termination for material breach that remains uncured.",
  Confidentiality: "Both parties shall keep confidential information private and shall not disclose it without prior written consent, except as required by law.",
  Liability: "Neither party shall be liable for indirect or consequential damages, and direct liability should be capped at a reasonable contractual amount.",
  "Dispute Resolution": "The parties shall first attempt amicable resolution before initiating arbitration, mediation, or legal proceedings.",
  "Governing Law": "This agreement shall be governed by the laws of India, subject to the jurisdiction agreed by the parties.",
  "Force Majeure": "Neither party shall be liable for delay or failure caused by events beyond reasonable control, including natural disasters, war, pandemic, or government action.",
};

const LEGAL_IMPROVEMENT_TEMPLATES = {
  "Potential Legal Issue": "Review this clause with counsel and revise it to remove one-sided, vague, unlawful, or unsupported obligations.",
  "Requires Legal Review": "Clarify the clause language and confirm that the legal basis, party obligations, and enforcement mechanism are complete.",
  ERROR: "Re-run verification for this clause before relying on the result.",
};

module.exports = {
  RISK_RECOMMENDATION_TEMPLATES,
  MISSING_CLAUSE_TEMPLATES,
  LEGAL_IMPROVEMENT_TEMPLATES,
};
