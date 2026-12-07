"""Data preprocessing and feature engineering for IT ticket classification."""

from __future__ import annotations

import logging
import re
from pathlib import Path
from typing import Optional, Tuple

import joblib
import nltk
import numpy as np
import pandas as pd
from nltk.corpus import stopwords
from nltk.stem import WordNetLemmatizer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import LabelEncoder

logger = logging.getLogger(__name__)

REQUIRED_COLUMNS = {"ticket_id", "ticket_description", "category"}
DEFAULT_STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has",
    "he", "in", "is", "it", "its", "of", "on", "that", "the", "to", "was",
    "were", "will", "with",
}


def _ensure_nltk_resources() -> None:
    """Ensure required NLTK corpora are downloaded without crashing offline."""
    for resource_path, download_name in [
        ("corpora/stopwords", "stopwords"),
        ("corpora/wordnet", "wordnet"),
        ("tokenizers/punkt", "punkt"),
    ]:
        try:
            nltk.data.find(resource_path)
        except LookupError:
            try:
                nltk.download(download_name, quiet=True)
            except Exception as exc:  # pragma: no cover - offline fallback
                logger.warning("Could not download NLTK resource %s: %s", download_name, exc)


def _get_stopwords() -> set[str]:
    """Return English stopwords from NLTK with safe fallback."""
    _ensure_nltk_resources()
    try:
        return set(stopwords.words("english"))
    except LookupError:
        logger.warning("NLTK stopwords unavailable; falling back to built-in set.")
        return DEFAULT_STOPWORDS


def preprocess_text(text: str, use_spacy: bool = False) -> str:
    """Clean, normalize, remove stopwords, and lemmatize a raw ticket string.

    Args:
        text: Raw ticket description text.
        use_spacy: If True, attempt lemmatization with spaCy en_core_web_sm.

    Returns:
        Cleaned, lemmatized whitespace-separated token string.
    """
    if not isinstance(text, str) or not text.strip():
        return ""

    cleaned = text.lower()
    cleaned = re.sub(r"[^a-z0-9\s]", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()

    stop_words = _get_stopwords()

    if use_spacy:
        try:
            import spacy

            nlp = spacy.load("en_core_web_sm", disable=["parser", "ner"])
            doc = nlp(cleaned)
            tokens = [
                token.lemma_
                for token in doc
                if token.text not in stop_words and len(token.text) > 1
            ]
            return " ".join(tokens)
        except Exception as exc:
            logger.warning("spaCy lemmatization unavailable (%s); falling back to NLTK.", exc)

    lemmatizer = WordNetLemmatizer()
    tokens = []
    for token in cleaned.split():
        if token in stop_words or len(token) <= 1:
            continue
        try:
            tokens.append(lemmatizer.lemmatize(token))
        except LookupError:
            tokens.append(token)
    return " ".join(tokens)


def load_and_clean_data(
    csv_path: Path,
    use_spacy: bool = False,
) -> Tuple[pd.DataFrame, LabelEncoder]:
    """Load ticket CSV, clean missing/duplicate rows, normalize text, and encode labels.

    Args:
        csv_path: Path to tickets.csv file.
        use_spacy: Whether to use spaCy for lemmatization.

    Returns:
        Tuple of (cleaned DataFrame with 'cleaned_text' and 'label_encoded', fitted LabelEncoder).

    Raises:
        FileNotFoundError: If csv_path does not exist.
        ValueError: If required columns are missing or dataset is empty after cleaning.
    """
    csv_path = Path(csv_path)
    if not csv_path.exists():
        raise FileNotFoundError(f"Tickets CSV not found at {csv_path}")

    df = pd.read_csv(csv_path)
    missing = REQUIRED_COLUMNS - set(df.columns)
    if missing:
        raise ValueError(f"Missing required columns in {csv_path}: {sorted(missing)}")

    initial_count = len(df)
    df = df.dropna(subset=["ticket_description", "category"]).copy()
    df = df.drop_duplicates(subset=["ticket_description"]).reset_index(drop=True)

    df["cleaned_text"] = df["ticket_description"].astype(str).apply(
        lambda txt: preprocess_text(txt, use_spacy=use_spacy)
    )
    df = df[df["cleaned_text"].str.len() > 0].reset_index(drop=True)

    if df.empty:
        raise ValueError("Dataset is empty after preprocessing.")

    label_encoder = LabelEncoder()
    df["label_encoded"] = label_encoder.fit_transform(df["category"].astype(str))

    logger.info(
        "Loaded %d rows from %s; %d clean rows retained across %d categories.",
        initial_count,
        csv_path,
        len(df),
        len(label_encoder.classes_),
    )
    return df, label_encoder


def build_tfidf_features(
    texts: pd.Series,
    vectorizer_save_path: Optional[Path] = None,
    max_features: int = 5000,
    ngram_range: Tuple[int, int] = (1, 2),
) -> Tuple[np.ndarray, TfidfVectorizer]:
    """Fit a TF-IDF vectorizer on cleaned texts and optionally persist it.

    Args:
        texts: Series of preprocessed text strings.
        vectorizer_save_path: Optional path to save fitted TfidfVectorizer with joblib.
        max_features: Maximum vocabulary size.
        ngram_range: Lower and upper boundary for n-grams.

    Returns:
        Tuple of (dense feature matrix, fitted TfidfVectorizer).
    """
    vectorizer = TfidfVectorizer(
        max_features=max_features,
        ngram_range=ngram_range,
        sublinear_tf=True,
    )
    matrix = vectorizer.fit_transform(texts)
    logger.info(
        "Built TF-IDF matrix with shape %s (vocab=%d).",
        matrix.shape,
        len(vectorizer.vocabulary_),
    )

    if vectorizer_save_path is not None:
        save_path = Path(vectorizer_save_path)
        save_path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(vectorizer, save_path)
        logger.info("Saved TF-IDF vectorizer to %s.", save_path)

    return matrix.toarray(), vectorizer


def build_sentence_embeddings(
    texts: pd.Series,
    model_name: str = "sentence-transformers/all-MiniLM-L6-v2",
) -> np.ndarray:
    """Generate dense sentence embeddings as an alternative feature representation.

    Args:
        texts: Series of ticket text strings.
        model_name: HuggingFace sentence-transformers model identifier.

    Returns:
        2D numpy array of shape (n_samples, embedding_dim).
    """
    from sentence_transformers import SentenceTransformer

    logger.info("Loading sentence-transformers model: %s", model_name)
    model = SentenceTransformer(model_name)
    embeddings = model.encode(texts.tolist(), show_progress_bar=False, normalize_embeddings=True)
    embeddings_arr = np.asarray(embeddings, dtype=np.float32)
    logger.info("Generated sentence embeddings with shape %s.", embeddings_arr.shape)
    return embeddings_arr


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
    base_dir = Path(__file__).resolve().parent.parent
    cleaned_df, encoder = load_and_clean_data(base_dir / "data" / "tickets.csv")
    features, _ = build_tfidf_features(
        cleaned_df["cleaned_text"],
        vectorizer_save_path=base_dir / "models" / "tfidf_vectorizer.pkl",
    )
    logger.info("Preprocessing complete. Feature matrix shape: %s", features.shape)
