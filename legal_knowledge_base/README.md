# Legal Knowledge Base & Ingestion Pipeline

## Overview

The `/legal_knowledge_base` directory is the foundation of VeriCore's legal intelligence infrastructure. It contains:

- **Clause definitions** (required, optional, risky)
- **Sample legal documents** for ingestion
- **JSON schemas** for data validation
- **Embeddings** generated during ingestion

## Structure

```
legal_knowledge_base/
├── rent_agreements/
│   ├── required_clauses.json       # Mandatory clauses for rent agreements
│   ├── optional_clauses.json       # Optional/beneficial clauses
│   ├── risky_clauses.json          # Clauses with elevated risk
│   └── sample_agreements/          # Sample PDF/TXT/DOCX files
├── employment_contracts/
│   ├── required_clauses.json
│   ├── optional_clauses.json
│   └── sample_contracts/
├── ndas/
│   ├── required_clauses.json
│   └── sample_ndas/
├── service_agreements/
│   ├── required_clauses.json
│   └── sample_services/
└── schemas/
    ├── legal_document_schema.json   # MongoDB legal_documents schema
    └── verification_schema.json     # MongoDB verification_results schema
```

## Ingestion Pipeline

The ingestion pipeline transforms legal documents into semantic intelligence:

```
PDF/TXT/DOCX Files
        ↓
Text Extraction (textExtractor.js)
        ↓
Semantic Chunking (chunker.js)
        ↓
Embedding Generation (embeddingService.js → embedding-service:8000)
        ↓
Metadata Tagging (clause type, risk level, keywords)
        ↓
MongoDB Storage (legal_embeddings collection)
```

## Running Ingestion

### Prerequisites

1. MongoDB running (default: `mongodb://localhost:27017/vericore`)
2. Embedding service running (default: `http://localhost:8000`)
3. Install dependencies:
   ```bash
   cd backend
   npm ci
   ```

### Execute Ingestion

```bash
cd backend
node scripts/ingest.js
```

Output:
```
[Legal Ingestion] Starting ingestion pipeline...
[Legal Ingestion] Found document types: rent_agreements, employment_contracts, ndas, service_agreements
[Legal Ingestion] Processing document type: rent_agreements
[Legal Ingestion] Extracting text from: sample_agreement_1.pdf
[Legal Ingestion] Generated 12 chunks from sample_agreement_1.pdf
...
[Legal Ingestion] Ingestion complete!
[Legal Ingestion] Total chunks: 156
[Legal Ingestion] Total embeddings stored: 156
```

## Clause Definition Format

### required_clauses.json

```json
{
  "document_type": "rent_agreement",
  "mandatory_clauses": [
    {
      "clause_name": "Parties Clause",
      "keywords": ["landlord", "tenant"],
      "risk_if_missing": "High",
      "description": "Identifies the contracting parties..."
    }
  ]
}
```

### risky_clauses.json

```json
{
  "document_type": "rent_agreement",
  "risky_clauses": [
    {
      "clause_name": "Unilateral Rent Increase",
      "keywords": ["increase", "unilateral"],
      "risk": "High",
      "notes": "Overbroad rent increase clauses..."
    }
  ]
}
```

## Adding New Sample Documents

1. Place anonymized PDF, TXT, or DOCX files in the appropriate `sample_*/` folder
2. Run `node scripts/ingest.js` from `backend/` to extract and embed
3. Embeddings are stored in `legal_embeddings` MongoDB collection

**Example:**
```bash
# Add a rent agreement sample to its configured sample directory, then run from backend/
node scripts/ingest.js
```

## MongoDB Collections

After ingestion, you'll have:

### legal_embeddings

Stores semantic chunks with embeddings:

```js
{
  "_id": ObjectId,
  "document_type": "rent_agreement",
  "chunk_text": "The parties to this agreement are...",
  "embedding": [0.123, 0.456, ...],  // 768-dim vector from all-mpnet-base-v2
  "clause_type": "Parties Clause",
  "source_file": "sample_1.pdf",
  "jurisdiction": "India",
  "risk_level": "low",
  "metadata": {
    "chunk_index": 0,
    "char_length": 234,
    "keywords": ["landlord", "tenant"]
  },
  "created_at": ISODate
}
```

## Services

### textExtractor.js

Extracts text from PDF, TXT, DOCX files.

```js
const { extractTextFromFile } = require("./textExtractor");
const text = await extractTextFromFile("/path/to/document.pdf");
```

### chunker.js

Splits text into semantic chunks with overlap.

```js
const { chunkLegalText } = require("./chunker");
const chunks = chunkLegalText(text, 300, 50);  // 300-char chunks, 50-char overlap
```

### embeddingService.js

Generates embeddings via Sentence Transformers.

```js
const { getEmbedding } = require("./embeddingService");
const embedding = await getEmbedding("Some legal text...");
```

### legalIngestion.js

Orchestrates the full pipeline.

```js
const { ingestLegalDocuments } = require("./legalIngestion");
const result = await ingestLegalDocuments();
```

## Next Steps

After ingestion, build:

1. **Clause Verification Engine** - Compare uploaded document clauses against knowledge base
2. **Legal RAG** - Retrieve similar clauses and precedents for analysis
3. **Risk Scoring** - Aggregate risk flags into an overall risk score
4. **Contradiction Detector** - Find inconsistent terms in the document
5. **Compliance Checker** - Verify against mandatory clause requirements

## Troubleshooting

### Embedding service not responding

```bash
# Ensure embedding service is running
cd embedding-service
python app.py
# Should output: Uvicorn running on http://127.0.0.1:8000
```

### MongoDB connection failed

```bash
# Check MongoDB is running
mongosh  # or mongo in older versions
```

### "No such file or directory" for sample documents

Ensure sample documents exist:
```bash
ls legal_knowledge_base/rent_agreements/sample_agreements/
```

If empty, add test documents before running `node scripts/ingest.js` from `backend/`.

