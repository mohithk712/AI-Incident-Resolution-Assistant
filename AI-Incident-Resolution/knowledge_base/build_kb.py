"""Build and persist the LangChain FAISS vector store from historical incidents."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Dict, List

import pandas as pd
from langchain_community.vectorstores import FAISS
from langchain_core.documents import Document

from knowledge_base.kb_utils import (
    EMBEDDING_MODEL_NAME,
    faiss_index_exists,
    get_embeddings_model,
)

logger = logging.getLogger(__name__)

REQUIRED_COLUMNS = {
    "incident_id",
    "incident_description",
    "root_cause",
    "resolution",
    "category",
}


def load_incidents_dataframe(csv_path: Path) -> pd.DataFrame:
    """Load, validate, and deduplicate historical incident records from CSV.

    Args:
        csv_path: Path to incidents.csv file.

    Returns:
        Cleaned DataFrame with a 'combined_text' column ready for embedding.

    Raises:
        FileNotFoundError: If csv_path does not exist.
        ValueError: If required columns are missing or no valid rows remain.
    """
    csv_path = Path(csv_path)
    if not csv_path.exists():
        raise FileNotFoundError(f"Incidents CSV not found at {csv_path}")

    df = pd.read_csv(csv_path)
    missing = REQUIRED_COLUMNS - set(df.columns)
    if missing:
        raise ValueError(f"Missing required columns in {csv_path}: {sorted(missing)}")

    df = df.dropna(subset=list(REQUIRED_COLUMNS)).copy()
    df = df.drop_duplicates(subset=["incident_description", "root_cause"]).reset_index(drop=True)

    if df.empty:
        raise ValueError("Incidents dataset is empty after dropping nulls and duplicates.")

    df["combined_text"] = (
        "Incident: "
        + df["incident_description"].astype(str)
        + ". Root Cause: "
        + df["root_cause"].astype(str)
        + ". Resolution: "
        + df["resolution"].astype(str)
        + "."
    )

    logger.info("Loaded %d cleaned historical incident records from %s.", len(df), csv_path)
    return df


def build_documents(df: pd.DataFrame) -> List[Document]:
    """Convert cleaned incident rows into LangChain Document objects with metadata.

    Args:
        df: DataFrame returned by load_incidents_dataframe().

    Returns:
        List of LangChain Document instances.
    """
    documents: List[Document] = []
    for _, row in df.iterrows():
        documents.append(
            Document(
                page_content=str(row["combined_text"]),
                metadata={
                    "incident_id": str(row["incident_id"]),
                    "incident_description": str(row["incident_description"]),
                    "root_cause": str(row["root_cause"]),
                    "resolution": str(row["resolution"]),
                    "category": str(row["category"]),
                },
            )
        )
    return documents


def build_knowledge_base(
    csv_path: Path,
    index_dir: Path,
    model_name: str = EMBEDDING_MODEL_NAME,
    force_rebuild: bool = False,
) -> Dict[str, object]:
    """Create embeddings with MiniLM-L6-v2 and store them in a local FAISS index.

    Args:
        csv_path: Path to incidents.csv.
        index_dir: Destination folder for vectorstore/faiss_index/.
        model_name: Free local HuggingFace sentence-transformers model.
        force_rebuild: If False and index already exists, skip rebuilding.

    Returns:
        Summary dictionary with record count, embedding dimension, and save path.
    """
    index_dir = Path(index_dir)
    if not force_rebuild and faiss_index_exists(index_dir):
        logger.info("FAISS index already exists at %s; skipping rebuild.", index_dir)
        return {
            "status": "skipped_existing",
            "index_dir": str(index_dir),
            "model_name": model_name,
        }

    df = load_incidents_dataframe(csv_path)
    documents = build_documents(df)

    embeddings = get_embeddings_model(model_name)
    sample_vector = embeddings.embed_query("dimension probe")
    embedding_dim = len(sample_vector)
    logger.info(
        "Initialized HuggingFaceEmbeddings (%s) with embedding dimension: %d.",
        model_name,
        embedding_dim,
    )

    vectorstore = FAISS.from_documents(documents, embeddings)
    index_dir.mkdir(parents=True, exist_ok=True)
    vectorstore.save_local(str(index_dir))
    logger.info(
        "Successfully built and saved FAISS index with %d incidents to %s.",
        len(documents),
        index_dir,
    )

    return {
        "status": "built",
        "records_indexed": len(documents),
        "embedding_dimension": embedding_dim,
        "index_dir": str(index_dir),
        "model_name": model_name,
    }


def main() -> None:
    """Entry point to build the FAISS vector store from data/incidents.csv."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    project_root = Path(__file__).resolve().parent.parent
    summary = build_knowledge_base(
        csv_path=project_root / "data" / "incidents.csv",
        index_dir=project_root / "vectorstore" / "faiss_index",
        force_rebuild=True,
    )
    logger.info("Knowledge base build summary: %s", summary)


if __name__ == "__main__":
    main()
