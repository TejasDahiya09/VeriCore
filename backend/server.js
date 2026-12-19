require("dotenv").config();
const app = require("./src/app");
const connectDB = require("./src/config/db");

const PORT = process.env.PORT || 5000;

// Connect to MongoDB (non-blocking - app starts regardless)
connectDB().catch((err) => {
  console.warn(`[Server] MongoDB connection failed, running in limited mode: ${err.message}`);
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
