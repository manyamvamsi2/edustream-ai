import gc
import hashlib
import math
import os
import re

# Global variable to hold the local SentenceTransformer model instance
_embedding_model = None
EMBEDDING_DIM = 384


def _is_low_memory_env() -> bool:
    """Detect constrained cloud environments (e.g., Render 512MB free tier)."""
    if os.getenv("LOW_MEMORY_EMBEDDINGS", "").lower() == "true":
        return True
    if os.getenv("RENDER", "").lower() == "true" and os.getenv("FORCE_LOCAL_TORCH", "").lower() != "true":
        return True
    return False


def _hash_embed_texts(texts: list[str]) -> list[list[float]]:
    """
    Lightweight 384-dim L2-normalized signed feature-hashing embeddings (word + char n-grams).
    Uses < 1 MB RAM so 512 MB cloud containers never OOM-crash during PDF/video indexing.
    """
    vectors: list[list[float]] = []
    for text in texts:
        vec = [0.0] * EMBEDDING_DIM
        words = re.findall(r"\w+", (text or "").lower())
        features = list(words)
        # Word bigrams
        for i in range(len(words) - 1):
            features.append(f"{words[i]}_{words[i + 1]}")
        # Character 4-grams for subword/semantic overlap
        for w in words:
            if len(w) >= 4:
                for i in range(len(w) - 3):
                    features.append(w[i:i + 4])

        for feat in features:
            digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
            idx = int.from_bytes(digest[:4], "little") % EMBEDDING_DIM
            sign = 1.0 if (digest[4] & 1) == 0 else -1.0
            vec[idx] += sign

        norm = math.sqrt(sum(v * v for v in vec))
        if norm > 0:
            vec = [round(v / norm, 6) for v in vec]
        vectors.append(vec)
    return vectors


def get_embedding_model():
    """Lazy-loader for SentenceTransformer when running in full-memory environments."""
    global _embedding_model
    if _embedding_model is None:
        import torch
        from sentence_transformers import SentenceTransformer

        torch.set_num_threads(1)
        print("Loading sentence-transformer model (MiniLM-L6-v2)...")
        _embedding_model = SentenceTransformer("all-MiniLM-L6-v2", device="cpu")
    return _embedding_model


def generate_embeddings(texts: list[str]) -> list[list[float]]:
    """
    Generates 384-dim vector embeddings.
    Uses lightweight feature hashing on 512MB Render containers to prevent OOM crashes,
    and SentenceTransformer (all-MiniLM-L6-v2) in standard environments.
    """
    if not texts:
        return []

    if _is_low_memory_env():
        hf_token = os.getenv("HF_TOKEN", "").strip()
        if hf_token:
            try:
                import httpx
                resp = httpx.post(
                    "https://router.huggingface.co/hf-inference/models/sentence-transformers/all-MiniLM-L6-v2/pipeline/feature-extraction",
                    headers={"Authorization": f"Bearer {hf_token}"},
                    json={"inputs": texts, "options": {"wait_for_model": True}},
                    timeout=30.0,
                )
                if resp.status_code == 200:
                    data = resp.json()
                    if isinstance(data, list) and len(data) == len(texts):
                        return data
            except Exception as hf_err:
                print(f"[EMBEDDINGS] HF API fallback to low-RAM hashing: {hf_err}")

        return _hash_embed_texts(texts)

    try:
        model = get_embedding_model()
        embeddings = model.encode(
            texts,
            batch_size=8,
            show_progress_bar=False,
            convert_to_numpy=True,
        )
        result = embeddings.tolist()
        gc.collect()
        return result
    except Exception as e:
        print(f"[EMBEDDINGS] Local model failed ({e}), falling back to lightweight hashing.")
        return _hash_embed_texts(texts)
