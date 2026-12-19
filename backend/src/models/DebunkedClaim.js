const mongoose = require("mongoose");

const DebunkedClaimSchema = new mongoose.Schema({
  concept_id: {
    type: String,
    required: true,
  },
  claim_text: {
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
    default: "FALSE",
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

DebunkedClaimSchema.index({ concept_id: 1, style: 1 }, { unique: true });

module.exports = mongoose.model("DebunkedClaim", DebunkedClaimSchema);
