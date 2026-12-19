const multer = require("multer");

// Use memory storage to avoid any local filesystem persistence
const storage = multer.memoryStorage();

const limits = {
  fileSize: Number(process.env.MAX_UPLOAD_SIZE_BYTES || 50 * 1024 * 1024),
};

module.exports = multer({ storage, limits });
