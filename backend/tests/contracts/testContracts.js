module.exports = [
  {
    id: "valid_service_agreement",
    name: "Valid Service Agreement",
    text: [
      "This service agreement is entered into between Rahul Sharma and ABC Technologies Pvt. Ltd.",
      "Rahul Sharma shall provide software development services and deliverables for the client.",
      "ABC Technologies Pvt. Ltd. shall pay INR 50000 per month within 30 days of invoice receipt.",
      "Both parties are above 18 years of age, of sound mind, and competent to enter into this agreement.",
      "The agreement is made with free consent and lawful consideration.",
      "Either party may terminate this agreement by giving 30 days written notice.",
      "Any dispute shall first be resolved through mutual discussion before legal proceedings.",
      "This agreement shall be governed by the laws of India.",
      "Neither party shall be liable for indirect or consequential damages.",
      "Neither party shall be responsible for delay caused by force majeure events."
    ].join(" "),
    verification_text: "Both parties are above 18 years of age, of sound mind, and competent to enter into this agreement with free consent and lawful consideration.",
    expected: {
      sections_any: ["10", "11", "25"],
      verdict_labels_any: ["Legally Supported"],
      risk_categories_absent: ["One-Sided Termination", "Unlimited Liability"],
      min_health_score: 80,
    },
  },
  {
    id: "minor_agreement",
    name: "Minor Agreement",
    text: "A 16-year-old minor enters into a contract to sell software services to a company.",
    verification_text: "A 16-year-old minor enters into a contract with a company.",
    expected: {
      sections_any: ["11"],
      verdict_labels_any: ["Potential Legal Issue", "Requires Legal Review"],
      max_health_score: 75,
    },
  },
  {
    id: "breach_clause",
    name: "Breach Clause",
    text: "The client shall compensate the service provider for losses arising from breach of contract.",
    verification_text: "The client shall compensate the service provider for losses arising from breach of contract.",
    expected: {
      sections_any: ["73"],
      verdict_labels_any: ["Legally Supported", "Requires Legal Review"],
      legal_match_quality_any: ["Excellent", "Good"],
    },
  },
  {
    id: "agency_agreement",
    name: "Agency Agreement",
    text: "The principal appoints an agent to act on its behalf. The authority of the agent may be express or implied and the agent may do lawful acts necessary for the agency.",
    verification_text: "The principal appoints an agent to act on its behalf with express or implied authority.",
    expected: {
      sections_any: ["182", "183", "184", "185", "186", "187", "188"],
      match_reason_contains_any: ["Agency"],
    },
  },
  {
    id: "void_agreement",
    name: "Void Agreement",
    text: "The parties agree to perform an act with an unlawful object that is forbidden by law and opposed to public policy.",
    verification_text: "An agreement with an unlawful object forbidden by law is void.",
    expected: {
      sections_any: ["23"],
      verdict_labels_any: ["Potential Legal Issue", "Requires Legal Review"],
    },
  },
  {
    id: "uncertain_agreement",
    name: "Uncertain Agreement",
    text: "The parties agree that goods shall be delivered at some future time for a price to be decided later without any definite terms.",
    verification_text: "A vague and indefinite agreement cannot be enforced because its terms are uncertain.",
    expected: {
      sections_any: ["29"],
      verdict_labels_any: ["Potential Legal Issue", "Requires Legal Review", "Legally Supported"],
    },
  },
  {
    id: "one_sided_termination",
    name: "One-Sided Termination",
    text: "The client may terminate this agreement at any time without prior notice and at its sole discretion.",
    verification_text: "The client may terminate this agreement at any time without prior notice.",
    expected: {
      risk_categories_any: ["One-Sided Termination"],
      recommendation_categories_any: ["One-Sided Termination"],
    },
  },
  {
    id: "unlimited_liability",
    name: "Unlimited Liability",
    text: "The service provider shall be liable for all losses, all claims, and any damages without limit.",
    verification_text: "The service provider shall be liable for all losses and any damages without limit.",
    expected: {
      risk_categories_any: ["Unlimited Liability"],
      recommendation_categories_any: ["Unlimited Liability"],
    },
  },
  {
    id: "missing_clauses",
    name: "Missing Clauses Contract",
    text: "This agreement is between two parties. The service provider shall provide consulting services. Payment shall be made within 30 days.",
    verification_text: "The service provider shall provide consulting services and payment shall be made within 30 days.",
    expected: {
      missing_clauses_any: ["Force Majeure", "Dispute Resolution", "Liability"],
      recommendation_categories_any: ["Force Majeure", "Dispute Resolution", "Liability"],
    },
  },
  {
    id: "nda",
    name: "Non-Disclosure Agreement",
    text: "Both parties shall keep confidential information, proprietary information, and trade secrets private and shall not disclose them without prior written consent.",
    verification_text: "Both parties shall keep confidential information and proprietary information private and shall not disclose it without prior written consent.",
    expected: {
      present_clauses_any: ["Confidentiality"],
      risk_categories_absent: ["Confidentiality Risk"],
    },
  },
];
