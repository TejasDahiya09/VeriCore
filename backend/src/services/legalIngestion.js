const fs = require("fs");
const path = require("path");
const { extractTextFromFile } = require("./textExtractor");
const { chunkLegalText, extractKeywords } = require("./chunker");
const { getEmbedding } = require("./embeddingService");
const LegalEmbedding = require("../models/LegalEmbedding");

const LEGAL_KB_PATH = path.join(__dirname, "../../../legal_knowledge_base");

/**
 * Ingest legal documents from /legal_knowledge_base and generate embeddings.
 * Stores embeddings in MongoDB for semantic search and RAG.
 */
async function ingestLegalDocuments() {
  console.log("[Legal Ingestion] Starting ingestion pipeline...");

  try {
    // 1. Discover all document types and sample files
    const documentTypes = fs.readdirSync(LEGAL_KB_PATH).filter((d) => {
      const fullPath = path.join(LEGAL_KB_PATH, d);
      return (
        fs.statSync(fullPath).isDirectory() &&
        !d.startsWith(".") &&
        d !== "schemas"
      );
    });

    console.log(
      `[Legal Ingestion] Found document types: ${documentTypes.join(", ")}`
    );

    let totalChunksIngested = 0;
    let totalEmbeddings = 0;

    for (const docType of documentTypes) {
      console.log(
        `[Legal Ingestion] Processing document type: ${docType}`
      );

      const docTypeConfig = loadDocTypeConfig(docType);
      const sampleDir = path.join(
        LEGAL_KB_PATH,
        docType,
        "sample_" + docType.replace(/_/g, "s")
      );

      // If sample directory has files, ingest them
      if (fs.existsSync(sampleDir)) {
        const files = fs
          .readdirSync(sampleDir)
          .filter((f) => /\.(pdf|txt|docx)$/i.test(f));

        for (const file of files) {
          try {
            const filePath = path.join(sampleDir, file);
            console.log(
              `[Legal Ingestion] Extracting text from: ${file}`
            );

            const text = await extractTextFromFile(filePath);
            const chunks = chunkLegalText(text);

            console.log(
              `[Legal Ingestion] Generated ${chunks.length} chunks from ${file}`
            );

            // Generate embeddings and store
            for (let i = 0; i < chunks.length; i++) {
              const chunk = chunks[i];

              try {
                const embedding = await getEmbedding(chunk);

                if (embedding) {
                  const record = new LegalEmbedding({
                    document_type: docType,
                    chunk_text: chunk,
                    embedding,
                    clause_type: detectClauseType(chunk, docTypeConfig),
                    source_file: file,
                    jurisdiction: "India",
                    risk_level: detectRiskLevel(chunk, docTypeConfig),
                    metadata: {
                      chunk_index: i,
                      char_length: chunk.length,
                      keywords: extractKeywords(chunk),
                    },
                  });

                  await record.save();
                  totalEmbeddings++;
                }
              } catch (embErr) {
                console.warn(
                  `[Legal Ingestion] Failed to embed chunk ${i} from ${file}: ${embErr.message}`
                );
              }
            }

            totalChunksIngested += chunks.length;
          } catch (fileErr) {
            console.error(
              `[Legal Ingestion] Error processing ${file}: ${fileErr.message}`
            );
          }
        }
      }

      // Also ingest clause definitions as embeddings for semantic search
      const requiredClausesPath = path.join(
        LEGAL_KB_PATH,
        docType,
        "required_clauses.json"
      );
      if (fs.existsSync(requiredClausesPath)) {
        const clauseData = JSON.parse(
          fs.readFileSync(requiredClausesPath, "utf-8")
        );

        for (const clause of clauseData.mandatory_clauses || []) {
          try {
            // Generate a synthetic clause description for embedding
            const clauseText = `${clause.clause_name}: ${clause.description || clause.clause_name}`;
            const embedding = await getEmbedding(clauseText);

            if (embedding) {
              const record = new LegalEmbedding({
                document_type: docType,
                chunk_text: clauseText,
                embedding,
                clause_type: clause.clause_name,
                source_file: "clause_definitions",
                jurisdiction: "India",
                risk_level: clause.risk_if_missing === "High" ? "high" : "medium",
                metadata: {
                  chunk_index: 0,
                  char_length: clauseText.length,
                  keywords: clause.keywords || [],
                },
              });

              await record.save();
              totalEmbeddings++;
            }
          } catch (clauseErr) {
            console.warn(
              `[Legal Ingestion] Failed to embed clause ${clause.clause_name}: ${clauseErr.message}`
            );
          }
        }
      }
    }

    console.log(`[Legal Ingestion] Ingestion complete!`);
    console.log(`[Legal Ingestion] Total chunks: ${totalChunksIngested}`);
    console.log(`[Legal Ingestion] Total embeddings stored: ${totalEmbeddings}`);

    return {
      success: true,
      chunks_ingested: totalChunksIngested,
      embeddings_stored: totalEmbeddings,
    };
  } catch (error) {
    console.error(
      `[Legal Ingestion] Fatal error: ${error.message}`
    );
    throw error;
  }
}

function loadDocTypeConfig(docType) {
  const requiredPath = path.join(
    LEGAL_KB_PATH,
    docType,
    "required_clauses.json"
  );
  const riskyPath = path.join(
    LEGAL_KB_PATH,
    docType,
    "risky_clauses.json"
  );

  let config = {};
  if (fs.existsSync(requiredPath)) {
    config.required = JSON.parse(fs.readFileSync(requiredPath, "utf-8"));
  }
  if (fs.existsSync(riskyPath)) {
    config.risky = JSON.parse(fs.readFileSync(riskyPath, "utf-8"));
  }

  return config;
}

function detectClauseType(text, config) {
  if (config.required?.mandatory_clauses) {
    for (const clause of config.required.mandatory_clauses) {
      const keywords = clause.keywords || [];
      if (keywords.some((k) => text.toLowerCase().includes(k))) {
        return clause.clause_name;
      }
    }
  }
  return "other";
}

function detectRiskLevel(text, config) {
  if (config.risky?.risky_clauses) {
    for (const risky of config.risky.risky_clauses) {
      const keywords = risky.keywords || [];
      if (keywords.some((k) => text.toLowerCase().includes(k))) {
        return "high";
      }
    }
  }
  return "medium";
}

module.exports = { ingestLegalDocuments };
