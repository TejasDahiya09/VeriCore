# VeriCore

### AI-Based Document Verification & Claim Risk Scoring System

VeriCore is an AI engineering project for analyzing PDF documents and contract clauses. It extracts candidate claims, retrieves related legal material, combines language-model and inference signals, and presents claim-level findings with citations, risk indicators, completeness analysis, recommendations, and a downloadable report.

> VeriCore is an analytical assistance tool. It does not provide professional legal advice, determine legal rights, or replace review by a qualified lawyer.

## Project Overview

The current application combines a React web client, an Express API, MongoDB Atlas, Supabase, an optional AWS S3 integration, and a local FastAPI service for embeddings and natural language inference. The active legal retrieval path is focused on the Indian Contract Act, 1872. Other contract-type clause templates exist in `legal_knowledge_base/`, but their existence does not mean multi-act legal analysis or contract-type-aware review is fully integrated into the active verification pipeline.

## Key Features

- PDF text extraction with a Tesseract OCR fallback for scanned or text-poor files.
- Rule-based sentence filtering and optional Gemini-assisted claim extraction/refinement.
- 768-dimensional sentence embeddings from `sentence-transformers/all-mpnet-base-v2`.
- MongoDB Atlas vector search and hybrid legal retrieval using vector, keyword, title, boost, and calibration signals.
- Gemini-based contextual legal evaluation and legal/plain-English explanations.
- NLI-based entailment, neutrality, and contradiction signals through a local FastAPI service.
- Multi-signal fusion and user-facing verdict mapping.
- Rule-based clause risk and completeness analysis, a contract health score, and template-based recommendations.
- Document-scoped contract chat with source attribution.
- Dashboard, Analytics, History, Results, Claim Detail, and PDF export pages.
- Supabase authentication and user-scoped document access.
- Optional AWS S3 storage for uploaded documents and generated reports.

## How VeriCore Works

```mermaid
flowchart TD
    A[PDF upload] --> B[PDF.js text extraction]
    B -->|text sparse or scanned| C[Tesseract OCR fallback]
    B --> D[Sentence segmentation and claim filtering]
    C --> D
    D --> E[Batch verification]
    E --> F[768D embedding service]
    F --> G[Hybrid legal retrieval]
    G --> H[Legal context]
    H --> I[Gemini evaluation]
    I --> J[Truth, false, and history diagnostics]
    J --> K{Strong legal fast path?}
    K -->|No| L[External evidence and NLI]
    K -->|Yes| M[Signal assembly]
    L --> M
    M --> N[Fusion and verdict mapping]
    N --> O[Legal analysis, explanations, risk detection]
    O --> P[Mongo claim and verification records]
    P --> Q[Supabase document summary]
    Q --> R[Results, Analytics, Chat, PDF report]
```

## System Architecture

```mermaid
flowchart LR
    U[User] --> FE[React + Vite frontend]
    FE -->|Supabase session token| API[Express API]
    FE <--> AUTH[Supabase Auth]
    API --> M[(MongoDB Atlas)]
    API --> SB[(Supabase Postgres metadata)]
    API -. optional files/reports .-> S3[(AWS S3)]
    API --> EMB[FastAPI embedding/NLI service]
    API --> GEM[Google Gemini API]
    API -. external evidence lookup .-> W[Wikipedia API]
```

The frontend sends a Supabase access token to protected Express routes. MongoDB stores detailed legal knowledge, verification records, claim records, and supporting truth/falsity collections. Supabase Auth manages identity, while Supabase tables store document and report metadata. S3 is configuration-dependent and is used for optional file/report storage.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, Vite 6, React Router 7, Tailwind CSS 4 |
| UI and charts | lucide-react, Motion, Recharts |
| Backend | Node.js, Express 4, Mongoose |
| Identity and metadata | Supabase Auth, Supabase JS client |
| Document processing | PDF.js, `@napi-rs/canvas`, Tesseract.js, `compromise` |
| Embeddings | Sentence Transformers, PyTorch |
| NLI service | FastAPI, Transformers, PyTorch |
| LLM | Google Generative AI SDK; Gemini model configured in `llmService.js` |
| Vector retrieval | MongoDB Atlas Vector Search |
| Reports and object storage | PDFKit, AWS SDK for S3 |

## AI/ML Implementation

### PDF extraction and OCR

`backend/src/services/documentService.js` uses PDF.js for text extraction, a regex-based fallback for simple PDFs, and Tesseract.js OCR for scanned or text-poor PDFs. The current implementation limits primary extraction to five pages and OCR to three pages.

### Claim detection and sentence segmentation

Text is segmented with `compromise` and rule-based claim filters. `hybridClaimDetectionService.js` may use Gemini-assisted extraction/refinement according to the upload configuration. The upload route defaults `CLAIM_DETECTION_MODE` to `premium`, but caps the final list at 25 claims by default.

### Embeddings and retrieval

`embedding-service/app.py` loads `sentence-transformers/all-mpnet-base-v2` and returns embeddings through `POST /embed`. The backend combines Atlas vector retrieval with keyword/title matches, legal topic boosts, and section calibration. The hybrid rank formula in source is 40% vector, 30% keyword, 20% title, and 10% legal boost. This is an engineered ranking score, not a probability of legal correctness.

### Gemini legal evaluation

`llmService.js` calls Gemini for contextual clause evaluation and chat. It retries transient calls and contains fallback behavior. `legalAnalysisService.js` builds legal reasoning and plain-language output; its optional second pass is controlled by `LEGAL_ANALYSIS_SECOND_PASS`.

### NLI and verdict scoring

The FastAPI service lazily loads an NLI model. It tries DeBERTa MNLI, then RoBERTa MNLI, then `bert-base-multilingual-uncased`. That final fallback is not an MNLI-specialized model, so its outputs should be treated cautiously. NLI is one signal, not a legal determination.

The backend can also query Wikipedia summaries as external evidence. Wikipedia is not an authoritative legal source. Strong legal retrieval can take a fast path that skips external evidence/NLI. Fusion combines available signals, and `verdictService.js` maps them to human-facing labels.

### Contract intelligence

Risk detection, completeness, and recommendations are implemented as rules/templates. Contract health combines legal compliance, completeness, risk, and contradiction components. These outputs can miss unusual drafting and should be reviewed by a person.

## Application Modules

| Module | Route | Purpose |
|---|---|---|
| Landing | `/` | Public project entry |
| Sign in / sign up | `/signin`, `/signup` | Supabase authentication |
| Dashboard | `/app` | Executive document and portfolio overview |
| Upload | `/app/upload` | Upload PDF and monitor processing |
| History | `/app/history` | Browse analyzed documents |
| Analytics | `/app/analytics` | Portfolio risk, completeness, and health metrics |
| Results | `/app/results/:id` | Document-level claims, findings, recommendations, and chat |
| Claim Detail | `/app/claim/:id` | Detailed claim reasoning and citations |
| Export | `/app/export/:id` | Generate or store a PDF report |
| Settings | `/app/settings` | User/session and appearance settings |

The source also contains `LegalDocs.jsx`, but it is not registered in the inspected router.

## Repository Structure

```text
backend/
  server.js                 Express server entry
  src/app.js                Middleware and route mounting
  src/routes/               Verification, document, report, integration APIs
  src/services/             Retrieval, verification, contract intelligence, storage
  src/models/               Mongoose models
  scripts/                  Ingestion, embedding, sync and service utilities
  tests/                    E2E and regression runners/data
  tools/                    Retrieval benchmark/report tools
  data/                     Retrieval benchmark dataset
frontend/
  src/Auth/                 Sign in and sign up
  src/app/pages/            Application pages
  src/app/components/       Shared UI components
  src/lib/                  Supabase and backend clients
embedding-service/
  app.py                    FastAPI embedding and NLI service
dataset/                    Curated pilot true/false fact JSON
legal_knowledge_base/       Contract-type clause templates and schemas
tools/                      Root utility scripts
```

## Installation and Setup

### Prerequisites

- Node.js compatible with the project dependencies.
- Python environment compatible with PyTorch, Transformers, FastAPI, and Sentence Transformers.
- MongoDB Atlas database with the collections and vector indexes described below.
- Supabase project with Auth and the configured metadata tables.
- Gemini API key.
- AWS credentials and bucket only if S3 storage is enabled.

### Install JavaScript dependencies

```powershell
cd backend
npm ci
cd ..\frontend
npm ci
```

### Install Python service dependencies

No `requirements.txt` or `pyproject.toml` is currently present. The service imports FastAPI, Uvicorn, Pydantic, Sentence Transformers, Transformers, and PyTorch. Install compatible versions in a virtual environment according to your platform and CUDA setup; do not assume a universal CUDA/PyTorch command.

### Optional legal-template ingestion

The repository includes a separate legacy ingestion script for the document-type templates under `legal_knowledge_base/`. From `backend/`, run `node scripts/ingest.js` after configuring MongoDB and starting the embedding service. This script writes chunk embeddings to MongoDB's `legal_embeddings` collection; it does not seed the active `legal_knowledge` collection used by the Indian Contract Act retrieval route.

### Configure environment

Copy `.env.example` into `backend/.env` and `frontend/.env.local`, then set the values locally. Vite reads frontend variables from the frontend project root. Never commit filled env files.

### Run the services

Terminal 1, embedding/NLI service:

```powershell
cd embedding-service
python app.py
```

Terminal 2, backend:

```powershell
cd backend
npm run dev
```

Terminal 3, frontend:

```powershell
cd frontend
npm run dev
```

Local defaults are frontend `http://127.0.0.1:5173`, backend `http://localhost:5000`, and embedding/NLI `http://localhost:8000`. These are local development addresses, not public demo URLs.

## Environment Variables

See [`.env.example`](.env.example) for variable names and safe placeholders. Key groups:

- Backend: Mongo URI, port, CORS allowlist, upload limit, and batch settings.
- Supabase: project URL, service role key, and configurable table names.
- Gemini: API key and model options used by claim detection.
- Embedding/NLI: service URLs and timeouts/retries.
- AWS: region, access credentials, bucket, and signed URL options.
- Test runners: API URLs, timeouts, max case counts, and chat skip option.
- Frontend: Supabase URL/anon key and backend API base URL.

## API Overview

Express API routes:

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/verify` | Verify one claim; public and rate-limited |
| POST | `/api/verify-document` | Authenticated PDF upload and verification |
| GET | `/api/verify-document/status/:jobId` | Upload progress |
| GET | `/api/documents` | Current user document list |
| GET | `/api/documents/:documentId` | Document plus claim results |
| GET | `/api/claims/:claimId` | Claim detail |
| GET | `/api/dashboard` | Dashboard/analytics data |
| POST | `/api/contracts/:documentId/chat` | Document-scoped assistant |
| POST | `/api/generate-report` | Generate PDF report |
| POST | `/api/store-report` | Generate and store report |
| GET | `/api/integrations/health` | Authenticated integration status |

Other endpoints include `GET /api/health`, `GET /api/sample-upload-test`, and legacy `POST /api/upload`. The embedding service exposes `GET /health-gpu`, `POST /embed`, and `POST /nli`.

## Database and Storage

### MongoDB Atlas

- `legal_knowledge`: legal section text and embeddings queried by the legal retrieval service.
- `claimrecords`: detailed uploaded-document claim results and metadata.
- `verifications`: individual verification records, signals, embeddings, and explanations.
- `knowledgefacts`: true-fact vector collection.
- `debunkedclaims`: false-claim vector collection.
- `legal_embeddings`: a separate typed-clause embedding model/ingestion path exists in source; its integration into the active verification route is not verified.

The legal vector search expects Atlas index `legal_embedding_index`, path `embedding`, 768 dimensions. Additional vector indexes are referenced for the truth, debunked claim, and verification collections.

### Supabase

- Auth manages user identities and access tokens.
- `documents` stores document metadata and summary counts.
- `reports` stores generated report metadata.
- A `claims` table is supported by a service helper, but current detailed claim access uses Mongo `claimrecords`.

### AWS S3

Optional storage for uploaded PDFs and generated reports. When not configured, cloud storage actions may be skipped or fail depending on the route and user choice.

## Testing

The repository contains:

```powershell
node backend/tests/e2e/runE2ETests.js
node backend/tests/regression/runRegressionSuite.js
node backend/tools/retrievalBenchmark.js
```

These runners call the live backend and may perform external AI/model/database operations. Start the required services and configure credentials before running them. No test results are claimed in this README; run the suites against your current environment and record the generated reports.

## Limitations and Future Improvements

- Legal retrieval scope is currently centered on the Indian Contract Act, 1872.
- Contract risk/completeness logic is rule-based and can miss paraphrases or legal nuance.
- Recommendations use templates and are not a substitute for negotiated legal drafting.
- External Wikipedia evidence is general reference material, not authoritative law.
- NLI model fallback behavior may reduce inference quality if preferred models cannot load.
- Processing is request-bound; no durable job queue is present.
- Rate limiting is process-local, not distributed across backend instances.
- Multi-act support, formal legal-content governance, operational metrics, and browser automation can be future work.
- Legal corpus source provenance and Atlas index configuration should be maintained alongside deployments.

## Responsible AI and Legal Disclaimer

VeriCore produces automated analytical outputs that may be incomplete, incorrect, or sensitive to document formatting and wording. A retrieved section is not proof that a clause is legally valid or invalid. Users should verify citations against authoritative sources and consult a qualified legal professional before acting on an analysis. Do not upload confidential or personal contracts to an untrusted deployment.

## Author and Contributions

**Author:** Add your preferred name and profile links before publishing. No author identity or public project URL is inferred here.

Contributions are welcome through issues and pull requests. Please include reproduction steps, environment details with secrets removed, and tests for behavior changes. Do not submit real contracts, credentials, or personally identifiable information.

## License

No license file is currently present. Until the project owner selects and adds a license, the repository should not be presented as open source with granted reuse rights. Choose a license before publishing if you intend to permit reuse.
