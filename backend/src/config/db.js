const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      // Reduce timeout for faster failure on IP whitelist issues
      serverSelectionTimeoutMS: 5000, // 5 seconds instead of 30
      connectTimeoutMS: 5000,
      retryWrites: true,
      w: "majority",
      maxPoolSize: 10,
      minPoolSize: 2,
    });
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    return true;
  } catch (error) {
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    console.warn(`⚠️  Hint: If using MongoDB Atlas, ensure your IP is whitelisted at https://cloud.mongodb.com/v2/networkAccess`);
    // Don't throw - allow app to start and work with embedded data if DB unavailable
    return false;
  }
};

module.exports = connectDB;
