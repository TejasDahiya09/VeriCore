const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");

const verifyRoutes = require("./routes/verifyRoutes");
const documentRoutes = require("./routes/documentRoutes");
const fileRoutes = require("./routes/fileRoutes");
const reportRoutes = require("./routes/reportRoutes");
const integrationRoutes = require("./routes/integrationRoutes");
const { createRateLimiter } = require("./middleware/rateLimit");

const app = express();

const defaultAllowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const corsOrigins = allowedOrigins.length ? allowedOrigins : defaultAllowedOrigins;

app.use(cors({
  origin(origin, callback) {
    if (!origin || corsOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Not allowed by CORS"));
  },
}));
app.use(express.json());

const expensiveApiLimiter = createRateLimiter({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60 * 1000),
  max: Number(process.env.RATE_LIMIT_MAX || 20),
  keyPrefix: "expensive-api",
});

app.use("/api/verify", expensiveApiLimiter, verifyRoutes);
app.use("/api/verify-document", expensiveApiLimiter);
app.use("/api/contracts", expensiveApiLimiter);
app.use("/api/generate-report", expensiveApiLimiter);
app.use("/api/store-report", expensiveApiLimiter);
app.use("/api", documentRoutes);
app.use("/api", fileRoutes);
app.use("/api", reportRoutes);
app.use("/api", integrationRoutes);

// Health Check Route
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "OK",
    message: "VeriCore Backend Running",
    database: {
      connected: mongoose.connection.readyState === 1,
      readyState: mongoose.connection.readyState,
    },
  });
});

app.get("/", (req, res) => {
  res.status(200).json({
    status: "OK",
    message: "VeriCore backend API only",
    frontend: "Run the separate frontend dev server on port 5173.",
  });
});

module.exports = app;
