require("dotenv").config();

const axios = require("axios");
const mongoose = require("mongoose");

const KnowledgeFact = require("../src/models/KnowledgeFact");
const DebunkedClaim = require("../src/models/DebunkedClaim");

const EMBEDDING_SERVICE_URL = "http://localhost:8000/embed";

async function getEmbedding(text) {
  try {
    const response = await axios.post(EMBEDDING_SERVICE_URL, { text });
    
    if (!response.data || !Array.isArray(response.data.embedding)) {
      throw new Error("Invalid embedding response format");
    }
    
    return response.data.embedding;
  } catch (error) {
    console.error(`Failed to get embedding for text: "${text.substring(0, 50)}..."`);
    throw error;
  }
}

async function processRecords(Model, textField, collectionName) {
  console.log(`\nProcessing ${collectionName}...`);
  
  const records = await Model.find({ 
    $or: [
      { embedding: { $exists: false } },
      { embedding: { $size: 0 } }
    ]
  });
  
  const total = records.length;
  console.log(`Found ${total} records without embeddings`);
  
  if (total === 0) {
    return 0;
  }
  
  let processed = 0;
  
  for (const record of records) {
    const text = record[textField];
    
    if (!text) {
      console.warn(`Skipping record ${record._id}: missing ${textField}`);
      continue;
    }
    
    const embedding = await getEmbedding(text);
    
    record.embedding = embedding;
    await record.save();
    
    processed++;
    
    if (processed % 10 === 0) {
      console.log(`${processed}/${total} embedded`);
    }
  }
  
  if (processed % 10 !== 0) {
    console.log(`${processed}/${total} embedded`);
  }
  
  return processed;
}

async function generateKnowledgeEmbeddings() {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is not set in environment");
  }
  
  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB");
  
  const factsProcessed = await processRecords(
    KnowledgeFact,
    "fact_text",
    "KnowledgeFacts"
  );
  
  const claimsProcessed = await processRecords(
    DebunkedClaim,
    "claim_text",
    "DebunkedClaims"
  );
  
  console.log("\nEmbedding generation complete");
  console.log(`Total processed: ${factsProcessed + claimsProcessed} embeddings`);
}

generateKnowledgeEmbeddings()
  .catch((error) => {
    console.error("Embedding generation failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await mongoose.connection.close();
      console.log("MongoDB connection closed");
    } catch (error) {
      console.error("Error closing MongoDB connection:", error.message);
    }
  });
