"""Helper utilities for managing and inspecting the FAISS incident knowledge base."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Dict, List

from langchain_community.vectorstores import FAISS
from langchain_core.documents import Document
from langchain_huggingface import HuggingFaceEmbeddings

logger = logging.getLogger(__name__)

EMBEDDING_MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"


def get_embeddings_model(model_name: str = EMBEDDING_MODEL_NAME) -> HuggingFaceEmbeddings:
    """Instantiate free local HuggingFace sentence-transformer embeddings.

    Args:
        model_name: HuggingFace sentence-transformers repository name.

    Returns:
        Configured HuggingFaceEmbeddings instance with normalized vectors.
    """
    return HuggingFaceEmbeddings(
        model_name=model_name,
        model_kwargs={"device": "cpu"},
        encode_kwargs={"normalize_embeddings": True},
    )


def faiss_index_exists(index_dir: Path) -> bool:
    """Check whether both index.faiss and index.pkl exist in the target directory.

    Args:
        index_dir: Directory path where FAISS artifacts are stored.

    Returns:
        True if both FAISS index files are present on disk, False otherwise.
    """
    index_dir = Path(index_dir)
    exists = (index_dir / "index.faiss").exists() and (index_dir / "index.pkl").exists()
    logger.debug("FAISS index exists at %s: %s", index_dir, exists)
    return exists


def add_incidents_to_index(
    index_dir: Path,
    new_incidents: List[Dict[str, str]],
    model_name: str = EMBEDDING_MODEL_NAME,
) -> int:
    """Append new historical incidents to an existing FAISS index and re-save.

    Args:
        index_dir: Path to existing FAISS index directory.
        new_incidents: List of dicts containing incident_id, incident_description,
            root_cause, resolution, and category.
        model_name: Embedding model matching the existing index.

    Returns:
        Number of newly added incident documents.

    Raises:
        FileNotFoundError: If the FAISS index does not exist yet.
        ValueError: If new_incidents is empty or missing required fields.
    """
    index_dir = Path(index_dir)
    if not faiss_index_exists(index_dir):
        raise FileNotFoundError(
            f"FAISS index not found at {index_dir}. Run knowledge_base/build_kb.py first."
        )

    required = {"incident_description", "root_cause", "resolution", "category"}
    if not new_incidents:
        raise ValueError("new_incidents list cannot be empty.")

    documents: List[Document] = []
    for idx, item in enumerate(new_incidents):
        missing = required - set(item.keys())
        if missing:
            raise ValueError(f"Incident at index {idx} missing required keys: {sorted(missing)}")

        combined_text = (
            f"Incident: {item['incident_description']}. "
            f"Root Cause: {item['root_cause']}. "
            f"Resolution: {item['resolution']}."
        )
        documents.append(
            Document(
                page_content=combined_text,
                metadata={
                    "incident_id": item.get("incident_id", f"INC-NEW-{idx + 1}"),
                    "incident_description": item["incident_description"],
                    "root_cause": item["root_cause"],
                    "resolution": item["resolution"],
                    "category": item["category"],
                },
            )
        )

    embeddings = get_embeddings_model(model_name)
    vectorstore = FAISS.load_local(
        str(index_dir),
        embeddings,
        allow_dangerous_deserialization=True,
    )
    vectorstore.add_documents(documents)
    vectorstore.save_local(str(index_dir))
    logger.info("Added %d new incidents and re-saved FAISS index at %s.", len(documents), index_dir)
    return len(documents)


def pretty_print_results(results: List[Dict[str, Any]]) -> str:
    """Format and log retrieved FAISS incidents in a readable report layout.

    Args:
        results: List of similar incident dictionaries returned by retrieve_similar_incidents().

    Returns:
        Formatted multi-line string of the retrieved results.
    """
    if not results:
        message = "No similar historical incidents found."
        logger.info(message)
        return message

    lines = ["=== Top Retrieved Similar Incidents ==="]
    for rank, item in enumerate(results, start=1):
        lines.append(
            f"\n[{rank}] Score: {item.get('similarity_score', 0.0):.4f} | "
            f"Category: {item.get('category', 'Unknown')}\n"
            f"    Description : {item.get('incident_description', '')}\n"
            f"    Root Cause  : {item.get('root_cause', '')}\n"
            f"    Resolution  : {item.get('resolution', '')}"
        )

    formatted = "\n".join(lines)
    logger.info("\n%s", formatted)
    return formatted
