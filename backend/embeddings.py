import gc
from sentence_transformers import SentenceTransformer

# Global variable to hold the model instance
_embedding_model = None


def get_embedding_model():
    """Lazy-loader for the embedding model."""
    global _embedding_model
    if _embedding_model is None:
        try:
            import torch
            torch.set_num_threads(1)
        except Exception:
            pass
        print("Loading sentence-transformer model (MiniLM-L6-v2)...")
        _embedding_model = SentenceTransformer('all-MiniLM-L6-v2', device='cpu')
    return _embedding_model


def generate_embeddings(texts: list[str]) -> list[list[float]]:
    """
    Generates vector embeddings using a local SentenceTransformer model.
    Uses small batch sizes to keep peak memory safe on 512MB cloud containers.
    """
    if not texts:
        return []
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
        raise Exception(f"Failed to generate embeddings: {str(e)}")
