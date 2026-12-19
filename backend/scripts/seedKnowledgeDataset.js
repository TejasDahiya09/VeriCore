require("dotenv").config();

const mongoose = require("mongoose");
const { s3Client, awsBucket } = require("../src/config/integrations");
const { GetObjectCommand } = require("@aws-sdk/client-s3");

const KnowledgeFact = require("../src/models/KnowledgeFact");
const DebunkedClaim = require("../src/models/DebunkedClaim");

async function loadDatasetFromS3(key) {
  if (!s3Client || !awsBucket) {
    throw new Error("S3 is not configured for seeding. Set S3 env vars or provide another source.");
  }

  const cmd = new GetObjectCommand({ Bucket: awsBucket, Key: key });
  const resp = await s3Client.send(cmd);
  const chunks = [];
  for await (const chunk of resp.Body) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  const raw = Buffer.concat(chunks).toString("utf8");
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error(`Dataset at ${key} is not an array`);
  return parsed;
}

function makeKey(record) {
  return `${record.concept_id}::${record.style}`;
}

function dedupeInputRecords(records) {
  const seen = new Set();
  const unique = [];

  for (const record of records) {
    const key = makeKey(record);
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    unique.push(record);
  }

  return unique;
}

async function insertSkippingDuplicates(Model, records) {
  const existing = await Model.find({}, { concept_id: 1, style: 1, _id: 0 }).lean();
  const existingKeys = new Set(existing.map(makeKey));

  const toInsert = [];
  for (const record of records) {
    const key = makeKey(record);
    if (existingKeys.has(key)) {
      continue;
    }

    existingKeys.add(key);
    toInsert.push(record);
  }

  if (!toInsert.length) {
    return 0;
  }

  const inserted = await Model.insertMany(toInsert, { ordered: false });
  return inserted.length;
}

async function seedKnowledgeDataset() {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is not set in environment.");
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB");

  let knowledgeFactsRaw;
  let debunkedClaimsRaw;

  // Two supported modes: S3 seeding or HTTP/inline. Default: S3 keys provided via env.
  if (String(process.env.SEED_SOURCE || "s3").toLowerCase() === "s3") {
    const kKey = process.env.SEED_KNOWLEDGE_KEY || "dataset/knowledge_facts_pilot_80.json";
    const dKey = process.env.SEED_DEBUNKED_KEY || "dataset/debunked_claims_pilot_80.json";
    knowledgeFactsRaw = await loadDatasetFromS3(kKey);
    debunkedClaimsRaw = await loadDatasetFromS3(dKey);
  } else {
    throw new Error("Unsupported SEED_SOURCE. Set SEED_SOURCE=s3 and provide SEED_KNOWLEDGE_KEY/SEED_DEBUNKED_KEY.");
  }

  const knowledgeFacts = dedupeInputRecords(knowledgeFactsRaw);
  const debunkedClaims = dedupeInputRecords(debunkedClaimsRaw);

  const insertedFacts = await insertSkippingDuplicates(KnowledgeFact, knowledgeFacts);
  console.log(`Inserted ${insertedFacts} knowledge facts`);

  const insertedDebunked = await insertSkippingDuplicates(DebunkedClaim, debunkedClaims);
  console.log(`Inserted ${insertedDebunked} debunked claims`);

  console.log("Dataset seeding complete");
}

seedKnowledgeDataset()
  .catch((error) => {
    console.error("Dataset seeding failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await mongoose.connection.close();
      console.log("MongoDB connection closed");
    } catch (error) {
      console.error("Error while closing MongoDB connection:", error.message);
    }
  });
