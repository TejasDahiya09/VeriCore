/**
 * Legal Document Ingestion Script
 * Usage: cd backend && node scripts/ingest.js
 * 
 * Loads all legal documents from /legal_knowledge_base,
 * generates embeddings, and stores them in MongoDB.
 */

require("dotenv").config();
const mongoose = require("mongoose");
const { ingestLegalDocuments } = require("../src/services/legalIngestion");

async function main() {
  console.log("[Ingestion] Connecting to MongoDB...");

  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || "mongodb://localhost:27017/vericore";
    await mongoose.connect(mongoUri);
    console.log("[Ingestion] ✅ MongoDB connected");

    // Run ingestion
    const result = await ingestLegalDocuments();

    console.log("[Ingestion] ✅ Success!");
    console.log(result);

    process.exit(0);
  } catch (error) {
    console.error("[Ingestion] ❌ Error:", error.message);
    process.exit(1);
  }
}

main();
