"""Inference module for loading saved ticket classifier and predicting categories."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Dict, Tuple

import joblib
import numpy as np

from classification.preprocess import preprocess_text

logger = logging.getLogger(__name__)

DEFAULT_MODELS_DIR = Path(__file__).resolve().parent.parent / "models"


def load_artifacts(
    models_dir: Path = DEFAULT_MODELS_DIR,
) -> Tuple[Any, Any, Any]:
    """Load saved ticket classifier, label encoder, and TF-IDF vectorizer from disk.

    Args:
        models_dir: Directory containing ticket_classifier.pkl and tfidf_vectorizer.pkl.

    Returns:
        Tuple of (trained estimator, LabelEncoder, fitted TfidfVectorizer).

    Raises:
        FileNotFoundError: If required model artifacts are missing.
    """
    models_dir = Path(models_dir)
    classifier_path = models_dir / "ticket_classifier.pkl"
    vectorizer_path = models_dir / "tfidf_vectorizer.pkl"

    if not classifier_path.exists():
        raise FileNotFoundError(
            f"Classifier artifact not found at {classifier_path}. Run classification/train.py first."
        )
    if not vectorizer_path.exists():
        raise FileNotFoundError(
            f"Vectorizer artifact not found at {vectorizer_path}. Run classification/train.py first."
        )

    artifact = joblib.load(classifier_path)
    vectorizer = joblib.load(vectorizer_path)

    if isinstance(artifact, dict) and "model" in artifact:
        model = artifact["model"]
        label_encoder = artifact["label_encoder"]
    else:
        model = artifact
        label_encoder = None

    logger.info("Loaded classifier and vectorizer from %s", models_dir)
    return model, label_encoder, vectorizer


def predict_ticket(
    ticket_description: str,
    models_dir: Path = DEFAULT_MODELS_DIR,
) -> Dict[str, Any]:
    """Classify a raw IT ticket description and return predicted category and confidence.

    Args:
        ticket_description: Raw ticket text describing the incident.
        models_dir: Path to directory containing serialized model artifacts.

    Returns:
        Dictionary with keys 'category' (str) and 'confidence' (float in [0, 1]).

    Raises:
        ValueError: If ticket_description is empty.
    """
    if not isinstance(ticket_description, str) or not ticket_description.strip():
        raise ValueError("Ticket description must be a non-empty string.")

    model, label_encoder, vectorizer = load_artifacts(models_dir=models_dir)
    cleaned = preprocess_text(ticket_description)
    if not cleaned:
        cleaned = ticket_description.lower().strip()

    features = vectorizer.transform([cleaned]).toarray()

    if hasattr(model, "predict_proba"):
        probabilities = model.predict_proba(features)[0]
        best_idx = int(np.argmax(probabilities))
        confidence = round(float(probabilities[best_idx]), 4)
        pred_encoded = best_idx
    else:
        pred_encoded = int(model.predict(features)[0])
        confidence = 0.85

    if label_encoder is not None:
        category = str(label_encoder.inverse_transform([pred_encoded])[0])
    else:
        category = str(pred_encoded)

    result = {"category": category, "confidence": confidence}
    logger.info("Predicted ticket '%s' -> %s", ticket_description[:60], result)
    return result


def main() -> None:
    """Run sample inference against the saved ticket classification model."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    sample = "VPN not working after update"
    prediction = predict_ticket(sample)
    logger.info("Sample Input: %s | Output: %s", sample, prediction)


if __name__ == "__main__":
    main()
