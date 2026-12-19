const PDFDocument = require("pdfkit");

function formatValue(value, fallback = "N/A") {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }

  if (typeof value === "number") {
    return Number.isInteger(value) ? String(value) : value.toFixed(3);
  }

  return String(value);
}

function formatConfidence(value) {
  if (value === null || value === undefined || value === "") return "N/A";
  const numeric = Number(value);
  if (Number.isNaN(numeric)) return formatValue(value);
  return `${Math.max(0, Math.min(100, Math.round(numeric)))}%`;
}

function formatScore(value) {
  if (value === null || value === undefined || value === "") return "N/A";
  const numeric = Number(value);
  if (Number.isNaN(numeric)) return formatValue(value);
  return numeric.toFixed(3);
}

function addSectionHeader(doc, title) {
  doc.moveDown(0.8);
  doc.fillColor("#0f172a").fontSize(14).text(title, { underline: true });
  doc.moveDown(0.25);
}

function ensurePageSpace(doc, minSpace = 120) {
  if (doc.y > doc.page.height - minSpace) {
    doc.addPage();
  }
}

function drawMetricCard(doc, x, y, width, title, value, color) {
  doc.save();
  doc.roundedRect(x, y, width, 54, 8).fillAndStroke("#f8fafc", "#cbd5e1");
  doc.fillColor("#64748b").font("Helvetica").fontSize(9).text(title, x + 12, y + 10, {
    width: width - 24,
    align: "left",
  });
  doc.fillColor(color).font("Helvetica-Bold").fontSize(16).text(formatValue(value), x + 12, y + 26, {
    width: width - 24,
    align: "left",
  });
  doc.restore();
}

function drawKeyValueRow(doc, label, value, options = {}) {
  const labelWidth = options.labelWidth || 120;
  const valueColor = options.color || "#111827";
  doc.fillColor("#0f172a").font("Helvetica-Bold").text(`${label}:`, { continued: true, width: labelWidth });
  doc.font("Helvetica").fillColor(valueColor).text(` ${formatValue(value)}`);
}

function drawSignalTable(doc, signals = {}) {
  const rows = [
    ["LLM", formatScore(signals.llm_score)],
    ["Similarity", formatScore(signals.similarity_score)],
    ["External", formatScore(signals.external_score)],
    ["Contradiction", formatScore(signals.contradiction_score)],
  ];

  const startX = 62;
  const rowHeight = 20;
  const col1 = 150;
  const col2 = 110;

  doc.save();
  doc.roundedRect(startX - 6, doc.y - 2, 510, rows.length * rowHeight + 10, 6).fillAndStroke("#f8fafc", "#e2e8f0");
  doc.restore();

  rows.forEach(([label, value], index) => {
    const y = doc.y;
    if (index === 0) {
      doc.moveDown(0.2);
    }
    doc.fillColor("#334155").font("Helvetica-Bold").text(label, startX, y, { width: col1 });
    doc.fillColor("#0f172a").font("Helvetica").text(value, startX + col1, y, { width: col2 });
    doc.y = y + rowHeight;
  });
  doc.moveDown(0.4);
}

function renderPDFContent(doc, data = {}) {
  const summary = data.summary || {};
  const riskyClaims = Array.isArray(data.risky_claims) ? data.risky_claims : [];
  const results = Array.isArray(data.results) ? data.results : [];
  const fileName = data.file_name || "vericore-analysis.pdf";
  const reportDate = data.generated_at ? new Date(data.generated_at) : new Date();

  doc.on("pageAdded", () => {
    doc.fontSize(9).fillColor("#94a3b8").text("VeriCore Report", 40, 22, { align: "right", width: 515 });
    doc.moveDown(0.5);
  });

  doc.font("Helvetica-Bold").fontSize(20).fillColor("#0f172a").text("VeriCore Report", {
    align: "center",
  });
  doc.moveDown(0.25);
  doc.font("Helvetica").fontSize(11).fillColor("#475569").text("AI-Based Document Verification", {
    align: "center",
  });
  doc.moveDown(0.35);
  doc.fontSize(10).fillColor("#64748b").text(`File: ${fileName}`, { align: "center" });
  doc.text(`Date: ${reportDate.toLocaleString()}`, { align: "center" });

  doc.moveDown(0.6);
  doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor("#cbd5e1").stroke();

  addSectionHeader(doc, "Summary");
  const cardWidth = 104;
  const gap = 10;
  const startX = 40;
  const summaryY = doc.y + 4;

  drawMetricCard(doc, startX, summaryY, cardWidth, "Total Claims", summary.total_claims, "#0f172a");
  drawMetricCard(doc, startX + (cardWidth + gap), summaryY, cardWidth, "Safe", summary.safe, "#138a36");
  drawMetricCard(doc, startX + 2 * (cardWidth + gap), summaryY, cardWidth, "Risky", summary.risky, "#c81d25");
  drawMetricCard(doc, startX + 3 * (cardWidth + gap), summaryY, cardWidth, "Uncertain", summary.uncertain, "#b36b00");
  drawMetricCard(doc, startX + 4 * (cardWidth + gap), summaryY, cardWidth, "Errors", summary.errors, "#6b7280");

  doc.y = summaryY + 66;
  doc.fillColor("#334155").font("Helvetica").fontSize(10).text(`Processing Time: ${summary.processing_time_ms != null ? `${summary.processing_time_ms} ms` : "N/A"}`);

  if (riskyClaims.length > 0) {
    addSectionHeader(doc, "Top Risky Claims");

    riskyClaims.forEach((item, index) => {
      ensurePageSpace(doc, 90);
      doc.save();
      doc.roundedRect(40, doc.y - 2, 515, 54, 6).fillAndStroke("#fff1f2", "#fecaca");
      doc.fillColor("#b91c1c").font("Helvetica-Bold").fontSize(10).text(
        `${index + 1}. ${item.claim || "N/A"}`,
        52,
        doc.y + 8,
        { width: 490 }
      );
      doc.fillColor("#7f1d1d").font("Helvetica").text(
        `Verdict: ${formatValue(item.verdict)}    Score: ${formatScore(item.score)}    Confidence: ${formatConfidence(item.confidence)}`,
        52,
        doc.y + 22,
        { width: 490 }
      );
      doc.restore();
      doc.y += 56;
    });
  }

  addSectionHeader(doc, "Detailed Analysis");

  if (results.length === 0) {
    doc.font("Helvetica").fillColor("#475569").text("No claim results available.");
  }

  results.forEach((result, index) => {
    ensurePageSpace(doc, 240);

    doc.save();
    doc.roundedRect(40, doc.y - 2, 515, 212, 8).fillAndStroke("#ffffff", "#e2e8f0");
    doc.restore();

    const blockTop = doc.y + 8;
    doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(11).text(`${index + 1}. Claim`, 52, blockTop, { width: 490 });
    doc.font("Helvetica").fillColor("#111827").fontSize(10).text(formatValue(result.claim), 52, blockTop + 16, { width: 490 });

    const verdict = formatValue(result.verdict);
    const verdictColor = verdict === "SAFE" ? "#138a36" : verdict === "RISKY" ? "#c81d25" : verdict === "UNCERTAIN" ? "#b36b00" : "#6b7280";

    doc.fillColor("#0f172a").font("Helvetica-Bold").text(`Verdict: `, 52, blockTop + 48, { continued: true });
    doc.fillColor(verdictColor).font("Helvetica-Bold").text(verdict);
    drawKeyValueRow(doc, "Confidence", formatConfidence(result.confidence));
    drawKeyValueRow(doc, "Score", formatScore(result.score));

    const signals = result.signals || {};
    doc.fillColor("#0f172a").font("Helvetica-Bold").text("Signals:", 52, doc.y + 4);
    drawSignalTable(doc, signals);

    if (result.error) {
      doc.fillColor("#b91c1c").font("Helvetica-Bold").text(`Error: ${formatValue(result.error)}`, 52, doc.y + 4, { width: 490 });
    }

    doc.y = Math.max(doc.y + 10, blockTop + 186);
  });

  doc.end();
}

function generatePDF(res, data = {}) {
  const doc = new PDFDocument({ margin: 40, size: "A4", bufferPages: true });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", 'attachment; filename="vericore-report.pdf"');

  doc.pipe(res);
  renderPDFContent(doc, data);
}

function generatePDFBuffer(data = {}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4", bufferPages: true });
    const chunks = [];

    doc.on("data", (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });

    doc.on("end", () => {
      resolve(Buffer.concat(chunks));
    });

    doc.on("error", reject);

    renderPDFContent(doc, data);
  });
}

module.exports = { generatePDF, generatePDFBuffer };