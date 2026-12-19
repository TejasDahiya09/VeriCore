const nlp = require("compromise");
const path = require("path");
const { pathToFileURL } = require("url");
const { createCanvas, DOMMatrix, ImageData, Path2D } = require("@napi-rs/canvas");

let pdfjsModulePromise = null;
let ocrWorkerPromise = null;

function ensureCanvasGlobals() {
  if (!globalThis.DOMMatrix) {
    globalThis.DOMMatrix = DOMMatrix;
  }

  if (!globalThis.ImageData) {
    globalThis.ImageData = ImageData;
  }

  if (!globalThis.Path2D) {
    globalThis.Path2D = Path2D;
  }
}

async function loadPdfJs() {
  ensureCanvasGlobals();

  if (!pdfjsModulePromise) {
    pdfjsModulePromise = import("pdfjs-dist/legacy/build/pdf.mjs");
  }

  return pdfjsModulePromise;
}

async function loadOcrWorker() {
  if (!ocrWorkerPromise) {
    ocrWorkerPromise = (async () => {
      const { createWorker } = require("tesseract.js");
      return createWorker("eng");
    })().catch((err) => {
      ocrWorkerPromise = null;
      throw err;
    });
  }

  return ocrWorkerPromise;
}

function getStandardFontsPath() {
  return pathToFileURL(
    path.join(__dirname, "..", "..", "node_modules", "pdfjs-dist", "standard_fonts") + path.sep,
  ).href;
}

function isPdfJsFontWarning(message = "") {
  const normalized = String(message || "");
  return (
    normalized.includes("Unable to load font data") ||
    normalized.includes("standardFontDataUrl API parameter is provided")
  );
}

async function withSuppressedPdfJsWarnings(task) {
  const originalWarn = console.warn;
  const originalError = console.error;

  const shouldSuppress = (...args) => isPdfJsFontWarning(args.map((value) => String(value)).join(" "));

  console.warn = (...args) => {
    if (!shouldSuppress(...args)) {
      originalWarn(...args);
    }
  };

  console.error = (...args) => {
    if (!shouldSuppress(...args)) {
      originalError(...args);
    }
  };

  try {
    return await task();
  } finally {
    console.warn = originalWarn;
    console.error = originalError;
  }
}

async function extractTextWithPdfJs(inputBuffer, maxPages = 5) {
  return withSuppressedPdfJsWarnings(async () => {
    const pdfjsLib = await loadPdfJs();
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(inputBuffer),
      standardFontDataUrl: getStandardFontsPath(),
    });

    const pdfDocument = await loadingTask.promise;
    const pageLimit = Math.min(pdfDocument.numPages || 0, maxPages);
    const pages = [];

    for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber += 1) {
      const page = await pdfDocument.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item) => item.str)
        .filter(Boolean)
        .join(" ")
        .trim();

      if (pageText) {
        pages.push(pageText);
      }
    }

    if (typeof pdfDocument.destroy === "function") {
      await pdfDocument.destroy();
    }

    return cleanExtractedText(pages.join("\n"));
  });
}

function combineTextSegments(primaryText = "", ocrText = "") {
  const segments = [primaryText, ocrText]
    .map((text) => cleanExtractedText(text || ""))
    .filter(Boolean);

  if (segments.length === 0) {
    return "";
  }

  return cleanExtractedText([...new Set(segments)].join(" "));
}

function looksLikePdfGarbage(text = "") {
  const normalized = String(text || "").toLowerCase();

  if (!normalized) {
    return true;
  }

  const garbageMarkers = ["endstream", "endobj", "xref", "trailer", "startxref", "reportlab pdf library"];
  if (garbageMarkers.some((marker) => normalized.includes(marker))) {
    return true;
  }

  const printableChars = (text.match(/[\x20-\x7E]/g) || []).length;
  const letterChars = (text.match(/[a-z]/gi) || []).length;
  const whitespaceChars = (text.match(/\s/g) || []).length;

  return (
    printableChars / Math.max(1, text.length) < 0.75 ||
    letterChars / Math.max(1, text.length) < 0.35 ||
    whitespaceChars < 5
  );
}

async function extractOcrTextFromPdf(inputBuffer, maxPages = 3) {
  try {
    return withSuppressedPdfJsWarnings(async () => {
      console.log("[PDF Extraction][OCR] Loading PDF renderer...");
      const pdfjsLib = await loadPdfJs();
      console.log("[PDF Extraction][OCR] Opening PDF document...");
      const loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(inputBuffer),
        standardFontDataUrl: getStandardFontsPath(),
      });

      const pdfDocument = await loadingTask.promise;
      console.log(`[PDF Extraction][OCR] PDF opened with ${pdfDocument.numPages || 0} pages`);
      console.log("[PDF Extraction][OCR] Loading OCR worker...");
      const worker = await loadOcrWorker();
      console.log("[PDF Extraction][OCR] OCR worker ready");
      const pageLimit = Math.min(pdfDocument.numPages || 0, maxPages);
      const ocrPages = [];

      for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber += 1) {
        console.log(`[PDF Extraction][OCR] Rendering page ${pageNumber}/${pageLimit}`);
        const page = await pdfDocument.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
        const context = canvas.getContext("2d");

        context.fillStyle = "white";
        context.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: context, viewport }).promise;

        console.log(`[PDF Extraction][OCR] OCR recognition on page ${pageNumber}`);
        const imageBuffer = canvas.toBuffer("image/png");
        const result = await worker.recognize(imageBuffer);
        const pageText = (result?.data?.text || "").trim();
        console.log(`[PDF Extraction][OCR] Page ${pageNumber} yielded ${pageText.length} chars`);

        if (pageText) {
          ocrPages.push(pageText);
        }

        if (typeof page.cleanup === "function") {
          page.cleanup();
        }
      }

      if (typeof pdfDocument.destroy === "function") {
        await pdfDocument.destroy();
      }

      return cleanExtractedText(ocrPages.join(" \n"));
    });
  } catch (err) {
    console.warn(`[PDF Extraction] OCR failed: ${err.message}`);
    return "";
  }
}

// ✅ Advanced PDF text extraction with multiple fallback strategies
// Handles: compressed streams, embedded fonts, character encodings, OCR for scanned PDFs
async function extractTextFromPDF(inputBuffer) {
  if (!inputBuffer || !Buffer.isBuffer(inputBuffer)) {
    throw new Error("extractTextFromPDF requires a Buffer input");
  }

  try {
    // Strategy 1: Primary - Use PDF.js text extraction for normal PDFs.
    let extractedText = "";
    try {
      console.log("[PDF Extraction] Attempting PDF.js text extraction...");
      extractedText = await extractTextWithPdfJs(inputBuffer, 5);

      if (extractedText && extractedText.length > 50 && !looksLikePdfGarbage(extractedText)) {
        console.log(`[PDF Extraction] ✅ PDF.js succeeded: ${extractedText.length} chars`);
        return cleanExtractedText(extractedText);
      }
    } catch (pdfJsErr) {
      console.warn(`[PDF Extraction] PDF.js extraction failed: ${pdfJsErr.message}`);
    }

    // Strategy 2: Fallback - Try regex-based extraction for simple PDFs.
    if (!extractedText || extractedText.length < 50) {
      console.log("[PDF Extraction] Fallback to regex extraction...");
      extractedText = extractTextWithRegex(inputBuffer);

      if (extractedText && extractedText.length > 50) {
        console.log(`[PDF Extraction] ✅ Regex succeeded: ${extractedText.length} chars`);
        extractedText = cleanExtractedText(extractedText);
      }
    }

    // Strategy 3: OCR for scanned or text-poor PDFs.
    const shouldUseOcr = !extractedText || extractedText.length < 200 || looksLikePdfGarbage(extractedText);
    if (shouldUseOcr) {
      console.log("[PDF Extraction] Attempting OCR for scanned PDF...");
      const ocrText = await extractOcrTextFromPdf(inputBuffer, 3);
      if (ocrText && ocrText.length > 0) {
        extractedText = combineTextSegments(looksLikePdfGarbage(extractedText) ? "" : extractedText, ocrText);
        console.log(`[PDF Extraction] ✅ OCR succeeded: ${ocrText.length} chars`);
      }
    }

    if (extractedText && extractedText.length > 0 && !looksLikePdfGarbage(extractedText)) {
      return cleanExtractedText(extractedText);
    }

    if (!extractedText || extractedText.length === 0) {
      throw new Error("No text found in PDF using any extraction method");
    }

    return cleanExtractedText(extractedText);
  } catch (err) {
    throw new Error(`PDF extraction failed: ${err.message}`);
  }
}

// Regex-based extraction for simple PDFs
function extractTextWithRegex(inputBuffer) {
  try {
    const bufferString = inputBuffer.toString("binary");
    
    // Extract text strings from PDF streams (between parentheses)
    const textMatches = bufferString.match(/\(([^)]+)\)/g) || [];
    const extractedText = textMatches
      .map(match => match.slice(1, -1))
      .map(text => {
        // Decode PDF escape sequences
        return text
          .replace(/\\n/g, " ")
          .replace(/\\r/g, " ")
          .replace(/\\t/g, " ")
          .replace(/\\/g, "")
          .trim();
      })
      .filter(text => text.length > 0)
      .join(" ");

    return extractedText;
  } catch (err) {
    console.error("[PDF Extraction] Regex extraction error:", err.message);
    return "";
  }
}

// Clean and normalize extracted text
function cleanExtractedText(text) {
  if (!text || typeof text !== "string") {
    return "";
  }

  return text
    // Remove extra whitespace
    .replace(/\s+/g, " ")
    // Remove control characters
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    // Fix hyphenated word breaks (fix-ed → fixed)
    .replace(/(\w+)-\s+(\w+)/g, "$1$2")
    // Fix punctuation spacing
    .replace(/\s+([.,:!?;])/g, "$1")
    // Fix quote marks
    .replace(/"\s+"/g, " ")
    .trim();
}

function stripDocumentPreamble(text = "") {
  const normalized = cleanExtractedText(text);
  if (!normalized) {
    return "";
  }

  const numberedBoundary = normalized.match(/\b\d+[.)]\s+[A-Z]/);
  if (numberedBoundary && Number.isInteger(numberedBoundary.index) && numberedBoundary.index > 0) {
    return normalized.slice(numberedBoundary.index);
  }

  return normalized;
}

function normalizeClaimCandidate(sentence = "") {
  return cleanExtractedText(sentence)
    .replace(/^(?:it is claimed that\s+)+/i, "")
    .replace(/^(?:it is established that\s+)+/i, "")
    .replace(/^\d+[.)]\s+/, "")
    .replace(/^[-*•]\s+/, "")
    .trim();
}

function isGenericHeaderLike(sentence = "") {
  const normalized = sentence.toLowerCase();
  return (
    normalized.length < 20 ||
    /^(claims?|document|sample|practical|verification|report|summary|upload|testing)\b/.test(normalized) ||
    /\b(this file|this document|use this file|for practical testing|workflow)\b/.test(normalized)
  );
}

function splitIntoSentences(text) {
  if (!text || typeof text !== "string") {
    return [];
  }

  const claimText = stripDocumentPreamble(text)
    .replace(/(^|\s)(\d+[.)])\s+(?=[A-Z])/g, "$1\n$2 ")
    .replace(/\n{2,}/g, "\n");

  const segments = claimText
    .split(/\n+/g)
    .map((segment) => segment.trim())
    .filter(Boolean);

  let sentences = [];

  for (const segment of segments) {
    const preparedSegment = normalizeClaimCandidate(segment);
    if (!preparedSegment || isGenericHeaderLike(preparedSegment)) {
      continue;
    }

    let segmentSentences = nlp(preparedSegment)
      .sentences()
      .out("array")
      .map((sentence) => normalizeClaimCandidate(sentence))
      .filter((sentence) => sentence && !isGenericHeaderLike(sentence));

    if (segmentSentences.length < 1) {
      segmentSentences = preparedSegment
        .split(/[.!?]+/g)
        .map((sentence) => normalizeClaimCandidate(sentence))
        .filter((sentence) => sentence.length > 10 && !isGenericHeaderLike(sentence));
    }

    sentences.push(...segmentSentences);
  }

  return [...new Set(sentences)];
}

function isLikelyClaim(sentence) {
  if (!sentence || typeof sentence !== "string") {
    return false;
  }

  const normalized = normalizeClaimCandidate(sentence).toLowerCase().trim();

  if (!normalized || isGenericHeaderLike(normalized)) {
    return false;
  }

  if (/^\d+[.)]\s+/.test(normalized)) {
    if (/^\d+[.)]\s+(section|generated on|this document is for testing)/.test(normalized)) {
      return false;
    }
    return normalized.length > 12;
  }

  const keywords = [
    "is", "are", "was", "were", "be", "being", "been",
    "must", "should", "can", "cannot", "could", "would", "will",
    "means", "defined", "states", "claims", "causes",
    "reduces", "increases", "prevents", "leads to", "results in",
    "have", "has", "had", "do", "does", "did",
    "makes", "creates", "produces", "affects"
  ];

  return keywords.some((keyword) => normalized.includes(keyword));
}

function extractLikelyClaims(text) {
  const sentences = splitIntoSentences(text);
  return sentences.filter(isLikelyClaim);
}

module.exports = {
  extractTextFromPDF,
  splitIntoSentences,
  isLikelyClaim,
  extractLikelyClaims,
};
