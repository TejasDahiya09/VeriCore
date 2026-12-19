const mongoose = require("mongoose");

const legalEmbeddingSchema = new mongoose.Schema(
  {
    document_type: {
      type: String,
      required: true,
      enum: ["rent_agreement", "employment_contract", "nda", "service_agreement"],
    },
    chunk_text: {
      type: String,
      required: true,
    },
    embedding: {
      type: [Number],
      required: true,
    },
    clause_type: String,
    source_file: String,
    jurisdiction: String,
    risk_level: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },
    metadata: {
      chunk_index: Number,
      char_length: Number,
      keywords: [String],
    },
    created_at: {
      type: Date,
      default: Date.now,
    },
  },
  { collection: "legal_embeddings" }
);

// Index for faster semantic search and filtering
legalEmbeddingSchema.index({ document_type: 1, clause_type: 1 });
legalEmbeddingSchema.index({ risk_level: 1 });

const LegalEmbedding = mongoose.model("LegalEmbedding", legalEmbeddingSchema);

module.exports = LegalEmbedding;
