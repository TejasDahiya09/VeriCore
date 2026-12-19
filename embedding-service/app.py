from fastapi import FastAPI
from pydantic import BaseModel
from sentence_transformers import SentenceTransformer
from transformers import AutoTokenizer, AutoModelForSequenceClassification
import torch

app = FastAPI()

# Load model at startup (GPU if available)
device = "cuda" if torch.cuda.is_available() else "cpu"
embedding_device = device
model = SentenceTransformer("sentence-transformers/all-mpnet-base-v2", device=device)

print(f"Embedding model loaded on: {device}")

# NLI model (lazy load on first request)
nli_model = None
nli_tokenizer = None
nli_device = device


def move_embedding_model(target_device):
    global model, embedding_device
    model.to(target_device)
    embedding_device = target_device


def move_nli_model(target_device):
    global nli_model, nli_device
    if nli_model is not None:
        nli_model.to(target_device)
    nli_device = target_device


def encode_embedding(text):
    try:
        return model.encode(text)
    except RuntimeError as exc:
        if "CUDA error" in str(exc) and embedding_device == "cuda":
            print("Embedding CUDA error detected, falling back to CPU...")
            move_embedding_model("cpu")
            return model.encode(text)
        raise


def load_nli_model():
    """Load NLI model on first request"""
    global nli_model, nli_tokenizer
    if nli_model is None:
        try:
            # Try DeBERTa first (best performance)
            nli_model_name = "microsoft/deberta-v3-large-mnli"
            nli_tokenizer = AutoTokenizer.from_pretrained(nli_model_name, trust_remote_code=True)
            nli_model = AutoModelForSequenceClassification.from_pretrained(nli_model_name, trust_remote_code=True)
            print(f"✓ DeBERTa-MNLI loaded on {nli_device}")
        except Exception as e1:
            print(f"DeBERTa load failed ({str(e1)[:50]}), trying RoBERTa...")
            try:
                # Fallback to RoBERTa
                nli_model_name = "roberta-large-mnli"
                nli_tokenizer = AutoTokenizer.from_pretrained(nli_model_name, trust_remote_code=True)
                nli_model = AutoModelForSequenceClassification.from_pretrained(nli_model_name, trust_remote_code=True)
                print(f"✓ RoBERTa-MNLI loaded on {nli_device}")
            except Exception as e2:
                print(f"RoBERTa load failed ({str(e2)[:50]}), using XNLI BERT as final fallback...")
                # Final fallback: use bert-base-multilingual-uncased (universal model)
                nli_model_name = "bert-base-multilingual-uncased"
                nli_tokenizer = AutoTokenizer.from_pretrained(nli_model_name, trust_remote_code=True)
                nli_model = AutoModelForSequenceClassification.from_pretrained(
                    "bert-base-multilingual-uncased", trust_remote_code=True
                )
                print(f"✓ BERT-Multilingual loaded on {nli_device} (basic inference mode)")
        
        move_nli_model(nli_device)
        nli_model.eval()



class TextRequest(BaseModel):
    text: str


class NLIRequest(BaseModel):
    premise: str
    hypothesis: str


@app.get("/health-gpu")
def gpu_health():
    cuda_available = torch.cuda.is_available()

    payload = {
        "service": "embedding-service",
        "device": device,
        "cuda_available": cuda_available,
        "gpu_count": torch.cuda.device_count() if cuda_available else 0,
    }

    if cuda_available:
        current_idx = torch.cuda.current_device()
        payload.update(
            {
                "current_gpu_index": current_idx,
                "current_gpu_name": torch.cuda.get_device_name(current_idx),
                "memory_allocated_mb": round(torch.cuda.memory_allocated(current_idx) / (1024 * 1024), 2),
                "memory_reserved_mb": round(torch.cuda.memory_reserved(current_idx) / (1024 * 1024), 2),
            }
        )

    return payload


@app.post("/embed")
def generate_embedding(request: TextRequest):
    try:
        embedding = encode_embedding(request.text)
        return {"embedding": embedding.tolist()}
    except RuntimeError as exc:
        if "CUDA error" in str(exc) and embedding_device == "cuda":
            print("Embedding retry on CPU after CUDA error...")
            move_embedding_model("cpu")
            embedding = model.encode(request.text)
            return {"embedding": embedding.tolist(), "device": "cpu"}
        return {
            "error": str(exc),
        }


@app.post("/nli")
def compute_nli(request: NLIRequest):
    """
    Natural Language Inference endpoint.
    
    Takes premise (evidence, usually Wikipedia summary) and hypothesis (user claim).
    Returns probabilities for: entailment, neutral, contradiction.
    
    Model classification: 0=entailment, 1=neutral, 2=contradiction
    """
    load_nli_model()  # Initialize on first call
    
    if nli_model is None:
        return {
            "error": "NLI model failed to load",
            "entailment": 0.33,
            "neutral": 0.34,
            "contradiction": 0.33
        }
    
    # RoBERTa-MNLI expects: premise + "</s>" token separator + hypothesis
    # This mimics the training format
    premise_hypothesis = f"{request.premise} </s> {request.hypothesis}"
    
    def run_inference(target_device):
        with torch.no_grad():
            inputs = nli_tokenizer(
                premise_hypothesis,
                return_tensors="pt",
                truncation=True,
                max_length=512,
                padding=True
            )
            inputs = {k: v.to(target_device) for k, v in inputs.items()}
            outputs = nli_model(**inputs)
            logits = outputs.logits

        probs = torch.softmax(logits, dim=-1)[0]
        contradiction = float(probs[0].cpu())
        neutral = float(probs[1].cpu())
        entailment = float(probs[2].cpu())

        return {
            "entailment": entailment,
            "neutral": neutral,
            "contradiction": contradiction,
            "premise_length": len(request.premise),
            "hypothesis_length": len(request.hypothesis)
        }
    
    try:
        return run_inference(nli_device)
    except RuntimeError as exc:
        if "CUDA error" in str(exc) and nli_device == "cuda":
            print("NLI retry on CPU after CUDA error...")
            move_nli_model("cpu")
            return run_inference("cpu")
        return {
            "error": str(exc),
            "entailment": 0.33,
            "neutral": 0.34,
            "contradiction": 0.33
        }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, log_level="info")
