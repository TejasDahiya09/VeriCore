require("dotenv").config();

const mongoose = require("mongoose");
const { syncDocumentCountsFromMongo } = require("../src/services/supabaseService");

async function main() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error("MONGO_URI or MONGODB_URI is required");
  }

  await mongoose.connect(mongoUri);

  try {
    const result = await syncDocumentCountsFromMongo();
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(`[syncDocumentCountsFromMongo] ${error.message}`);
  process.exit(1);
});
