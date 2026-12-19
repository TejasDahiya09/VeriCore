const fs = require("fs");
const path = require("path");
const pdfParse = require("pdf-parse");
const axios = require("axios");

/**
 * Extract text from PDFs, TXT, or DOCX files.
 * @param {string} filePath - Path to the legal document
 * @returns {Promise<string>} Extracted text
 */
async function extractTextFromFile(filePath) {
  try {
    const ext = path.extname(filePath).toLowerCase();

    if (ext === ".pdf") {
      return await extractFromPDF(filePath);
    } else if (ext === ".txt") {
      return fs.readFileSync(filePath, "utf-8");
    } else if (ext === ".docx") {
      // DOCX extraction: parse as ZIP and extract text.xml
      return await extractFromDOCX(filePath);
    } else {
      throw new Error(`Unsupported file type: ${ext}`);
    }
  } catch (error) {
    console.error(`[Text Extractor] Error extracting from ${filePath}: ${error.message}`);
    throw error;
  }
}

async function extractFromPDF(filePath) {
  const dataBuffer = fs.readFileSync(filePath);
  const data = await pdfParse(dataBuffer);
  return data.text || "";
}

async function extractFromDOCX(filePath) {
  // Simple DOCX extraction by reading document.xml
  const AdmZip = require("adm-zip");
  const zip = new AdmZip(filePath);
  const xml = zip.readAsText("word/document.xml");
  // Simple regex to extract text (non-robust but functional)
  const text = xml.replace(/<[^>]*>/g, "").replace(/&[a-z]+;/g, " ");
  return text;
}

module.exports = { extractTextFromFile };
