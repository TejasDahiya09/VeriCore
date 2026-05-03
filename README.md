# VeriCore

VeriCore is a document-verification app with a Node/Express backend, a Python embedding/NLI service, S3 file storage, Supabase metadata, and MongoDB-backed verification data.

## Local Embedding Service

The embedding service lives in `embedding-service/app.py` and runs as a separate FastAPI process.

### Behavior
- Loads `sentence-transformers/all-MiniLM-L6-v2` at startup.
- Uses GPU automatically when `torch.cuda.is_available()` is true.
- Falls back to CPU if CUDA is unavailable or if a CUDA runtime error occurs.
- Loads the NLI model lazily on the first `/nli` request.
- Exposes health and inference endpoints for the backend.

### Endpoints
- `GET /health-gpu` — returns service, device, and GPU availability info.
- `POST /embed` — returns a sentence embedding for the supplied text.
- `POST /nli` — returns entailment / neutral / contradiction probabilities.

### Run locally
From the workspace root:

```powershell
cd embedding-service
& ..\.venv\Scripts\Activate.ps1
pip install fastapi uvicorn sentence-transformers transformers torch pydantic
python app.py
```

If you prefer Uvicorn directly:

```powershell
cd embedding-service
& ..\.venv\Scripts\Activate.ps1
uvicorn app:app --host 0.0.0.0 --port 8000
```

### Backend connection
Set the backend to point at the local service:

```powershell
$env:EMBEDDING_SERVICE_URL="http://127.0.0.1:8000"
```

The backend retries embedding calls and uses configurable timeout/retry settings, so brief service startup delays are tolerated.

## Backend

```powershell
cd backend
npm install
npm start
```

The backend health check is available at `GET /api/health`.

## Notes
- File uploads are buffer-only; the pipeline does not require local temp files.
- Document files are stored in AWS S3.
- Document and report metadata are stored in Supabase.
- Verification data is stored in MongoDB.

## Production

In production, the embedding service should run as its own service/container and be reachable through `EMBEDDING_SERVICE_URL`. The backend should not depend on local disk storage for document processing.
