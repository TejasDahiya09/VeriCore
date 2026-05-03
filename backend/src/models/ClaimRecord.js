const mongoose = require("mongoose");

const ClaimRecordSchema = new mongoose.Schema(
  {
    document_id: {
      type: String,
      required: true,
      index: true,
    },
    user_id: {
      type: String,
      default: null,
      index: true,
    },
    file_name: {
      type: String,
      default: null,
    },
    claim_text: {
      type: String,
      required: true,
      index: true,
    },
    claim_key: {
      type: String,
      required: true,
      index: true,
    },
    verdict: {
      type: String,
      default: null,
      index: true,
    },
    confidence: {
      type: Number,
      default: null,
    },
    score: {
      type: Number,
      default: null,
    },
    llm_score: {
      type: Number,
      default: null,
    },
    similarity_score: {
      type: Number,
      default: null,
    },
    external_score: {
      type: Number,
      default: null,
    },
    contradiction_score: {
      type: Number,
      default: null,
    },
    metadata: {
      type: Object,
      default: {},
    },
    created_at: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    collection: "claimrecords",
  }
);

ClaimRecordSchema.index({ document_id: 1, created_at: 1 });
ClaimRecordSchema.index({ claim_key: 1, verdict: 1 });

module.exports = mongoose.model("ClaimRecord", ClaimRecordSchema);
