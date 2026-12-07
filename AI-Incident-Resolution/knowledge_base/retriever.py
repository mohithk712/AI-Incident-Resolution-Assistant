"""FAISS retriever and LangChain RetrievalQA chain for historical incident search."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Dict, List

from langchain.chains import RetrievalQA
from langchain_community.vectorstores import FAISS
from langchain_huggingface import HuggingFacePipeline
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer, pipeline

from knowledge_base.kb_utils import (
    EMBEDDING_MODEL_NAME,
    faiss_index_exists,
    get_embeddings_model,
    pretty_print_results,
)

logger = logging.getLogger(__name__)

DEFAULT_INDEX_DIR = Path(__file__).resolve().parent.parent / "vectorstore" / "faiss_index"
DEFAULT_QA_MODEL = "google/flan-t5-base"


def load_faiss_index(
    index_dir: Path = DEFAULT_INDEX_DIR,
    model_name: str = EMBEDDING_MODEL_NAME,
) -> FAISS:
    """Load the persisted FAISS vector store from disk.

    Args:
        index_dir: Directory containing index.faiss and index.pkl.
        model_name: Embedding model used when constructing the index.

    Returns:
        Loaded LangChain FAISS vector store instance.

    Raises:
        FileNotFoundError: If the FAISS index files are missing.
    """
    index_dir = Path(index_dir)
    if not faiss_index_exists(index_dir):
        raise FileNotFoundError(
            f"FAISS index not found at {index_dir}. Run knowledge_base/build_kb.py first."
        )

    embeddings = get_embeddings_model(model_name)
    vectorstore = FAISS.load_local(
        str(index_dir),
        embeddings,
        allow_dangerous_deserialization=True,
    )
    logger.info("Loaded FAISS vector store from %s.", index_dir)
    return vectorstore


def _distance_to_similarity(distance: float) -> float:
    """Convert FAISS L2 distance on unit-normalized vectors into a [0.0, 1.0] score."""
    similarity = max(0.0, min(1.0, 1.0 - (float(distance) / 2.0)))
    return round(similarity, 4)


def retrieve_similar_incidents(
    query: str,
    top_k: int = 5,
    index_dir: Path = DEFAULT_INDEX_DIR,
    model_name: str = EMBEDDING_MODEL_NAME,
) -> List[Dict[str, Any]]:
    """Query FAISS index and return the top-k most similar historical incidents.

    Args:
        query: Natural language ticket or incident description.
        top_k: Number of similar incidents to retrieve (default 5).
        index_dir: Directory path for the FAISS index.
        model_name: Embedding model identifier.

    Returns:
        List of dicts containing incident_description, root_cause, resolution,
        category, and similarity_score.
    """
    if not isinstance(query, str) or not query.strip():
        logger.warning("Empty query passed to retrieve_similar_incidents.")
        return []

    vectorstore = load_faiss_index(index_dir=index_dir, model_name=model_name)
    docs_and_scores = vectorstore.similarity_search_with_score(query, k=top_k)

    results: List[Dict[str, Any]] = []
    for doc, distance in docs_and_scores:
        meta = doc.metadata or {}
        results.append(
            {
                "incident_id": meta.get("incident_id", ""),
                "incident_description": meta.get("incident_description", doc.page_content),
                "root_cause": meta.get("root_cause", ""),
                "resolution": meta.get("resolution", ""),
                "category": meta.get("category", "General"),
                "similarity_score": _distance_to_similarity(distance),
            }
        )

    results.sort(key=lambda item: item["similarity_score"], reverse=True)
    logger.info("Retrieved %d similar incidents for query '%s'.", len(results), query[:60])
    return results


def build_retrieval_qa_chain(
    index_dir: Path = DEFAULT_INDEX_DIR,
    qa_model_name: str = DEFAULT_QA_MODEL,
    top_k: int = 5,
) -> RetrievalQA:
    """Build a free local HuggingFace RetrievalQA chain backed by the FAISS retriever.

    Args:
        index_dir: Path to saved FAISS index.
        qa_model_name: Local HuggingFace seq2seq model (default google/flan-t5-base).
        top_k: Number of documents passed to the QA synthesizer.

    Returns:
        Configured LangChain RetrievalQA chain.
    """
    vectorstore = load_faiss_index(index_dir=index_dir)
    retriever = vectorstore.as_retriever(search_kwargs={"k": top_k})

    logger.info("Loading local HuggingFace QA model: %s", qa_model_name)
    tokenizer = AutoTokenizer.from_pretrained(qa_model_name)
    model = AutoModelForSeq2SeqLM.from_pretrained(qa_model_name)
    hf_pipe = pipeline(
        "text2text-generation",
        model=model,
        tokenizer=tokenizer,
        max_new_tokens=256,
    )
    llm = HuggingFacePipeline(pipeline=hf_pipe)

    qa_chain = RetrievalQA.from_chain_type(
        llm=llm,
        chain_type="stuff",
        retriever=retriever,
        return_source_documents=True,
    )
    logger.info("RetrievalQA chain initialized successfully.")
    return qa_chain


def query_knowledge_base_qa(
    query: str,
    index_dir: Path = DEFAULT_INDEX_DIR,
    qa_model_name: str = DEFAULT_QA_MODEL,
) -> Dict[str, Any]:
    """Run the RetrievalQA chain on a natural language incident query.

    Args:
        query: Natural language incident question.
        index_dir: Directory containing the FAISS index.
        qa_model_name: Local HuggingFace QA model name.

    Returns:
        Dictionary with synthesized 'answer' and 'sources' list.
    """
    qa_chain = build_retrieval_qa_chain(index_dir=index_dir, qa_model_name=qa_model_name)
    response = qa_chain.invoke({"query": query})
    sources = [doc.metadata for doc in response.get("source_documents", [])]
    return {
        "query": query,
        "answer": str(response.get("result", "")).strip(),
        "sources": sources,
    }


def main() -> None:
    """Demonstrate top-5 retrieval and RetrievalQA synthesis for a sample query."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    sample_query = "VPN not working after update"
    results = retrieve_similar_incidents(sample_query, top_k=5)
    pretty_print_results(results)
    qa_output = query_knowledge_base_qa(
        "What is the likely root cause and resolution when VPN stops working after an update?"
    )
    logger.info("RetrievalQA Synthesized Answer: %s", qa_output["answer"])


if __name__ == "__main__":
    main()
