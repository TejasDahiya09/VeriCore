const express = require("express");
const { uploadFile } = require("../services/s3Service");
const {
  saveFileMetadata,
  listDocumentsForUser,
  getDashboardDataForUser,
  getDocumentForUser,
} = require("../services/supabaseService");
const {
  getClaimRecordsForDocument,
} = require("../services/claimRecordService");
const upload = require("../middleware/upload");
const supabaseAuth = require("../middleware/auth");

const router = express.Router();

function isPdfFile(file) {
  if (!file) {
    return false;
  }

  const mimeType = String(file.mimetype || "").toLowerCase();
  const fileName = String(file.originalname || "").toLowerCase();

  return mimeType === "application/pdf" || fileName.endsWith(".pdf");
}

async function uploadAndSaveMetadata(file, user) {
  const uploadResult = await uploadFile(file.buffer, file.originalname, file.mimetype);

  const dbResult = await saveFileMetadata({
    user_id: user?.id || null,
    file_name: file.originalname,
    file_url: uploadResult.file_url,
    total_claims: 0,
    safe_count: 0,
    risky_count: 0,
    uncertain_count: 0,
    created_at: new Date().toISOString(),
  });

  return {
    uploadResult,
    dbResult,
  };
}

router.post("/upload", supabaseAuth, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded",
      });
    }

    if (!isPdfFile(req.file)) {
      return res.status(400).json({
        success: false,
        message: "Only PDF files are allowed",
      });
    }

    const { uploadResult, dbResult } = await uploadAndSaveMetadata(req.file, req.user);

    return res.status(201).json({
      success: true,
      file_url: uploadResult.file_url,
      db_record: dbResult.record,
    });
  } catch (error) {
    console.error("File upload error:", error);

    return res.status(500).json({
      success: false,
      message: "File upload failed",
      error: error.message,
    });
  }
});

router.get("/documents", supabaseAuth, async (req, res) => {
  try {
    const documents = await listDocumentsForUser(req.user.id, 100);
    return res.json({ success: true, documents });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

router.get("/dashboard", supabaseAuth, async (req, res) => {
  try {
    const data = await getDashboardDataForUser(req.user.id);
    return res.json({ success: true, ...data });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

router.get("/documents/:documentId", supabaseAuth, async (req, res) => {
  try {
    const document = await getDocumentForUser(req.params.documentId, req.user.id);

    if (!document) {
      return res.status(404).json({ success: false, message: "Document not found" });
    }

    const claims = await getClaimRecordsForDocument(req.params.documentId, req.user.id);

    return res.json({ success: true, document, claims });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;