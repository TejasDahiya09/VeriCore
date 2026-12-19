const mongoose = require("mongoose");

const verificationSchema = new mongoose.Schema(
  {
    input_text: {
      type: String,
      required: true,
    },

    embedding: {
      type: [Number],
      default: [],
    },

    signals: {
      llm_score: { type: Number },
      similarity_score: { type: Number },
      external_score: { type: Number },
      contradiction_score: { type: Number },
    },

    final_score: {
      type: Number,
    },

    verdict: {
      type: String,
      enum: ["SAFE", "RISKY", "UNCERTAIN"],
    },

    explanation: {
      type: String,
    },

    external_evidence: {
      source: { type: String },
      title: { type: String },
      snippet: { type: String },
      similarity: { type: Number },
      retrieved_at: { type: Date },
    },

    legal_references: {
      type: [Object],
      default: [],
    },

    legal_summary: {
      type: String,
      default: "",
    },

    legal_reasons: {
      type: [String],
      default: [],
    },

    relevant_laws: {
      type: [Object],
      default: [],
    },

    legal_reasoning: {
      type: String,
      default: "",
    },

    plain_english_explanation: {
      type: String,
      default: "",
    },

    matched_sections: {
      type: [Object],
      default: [],
    },

    confidence_explanation: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Verification", verificationSchema);
