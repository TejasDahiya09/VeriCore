const mongoose = require("mongoose");

const KnowledgeFactSchema = new mongoose.Schema({
  concept_id: {
    type: String,
    required: true,
  },
  fact_text: {
    type: String,
    required: true,
  },
  domain: {
    type: String,
  },
  style: {
    type: String,
    enum: ["plain", "legal"],
    default: "plain",
  },
  jurisdiction: {
    type: String,
    enum: ["neutral", "india"],
    default: "neutral",
  },
  truth_label: {
    type: String,
    default: "TRUE",
  },
  source: {
    type: String,
  },
  embedding: {
    type: [Number],
    default: [],
  },
  created_at: {
    type: Date,
    default: Date.now,
  },
});

KnowledgeFactSchema.index({ concept_id: 1, style: 1 }, { unique: true });

module.exports = mongoose.model("KnowledgeFact", KnowledgeFactSchema);
