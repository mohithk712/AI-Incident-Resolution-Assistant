"""Unit tests for Phase 2 ML Ticket Classification system."""

from __future__ import annotations

from pathlib import Path

import pytest

from classification.predict import load_artifacts, predict_ticket
from classification.preprocess import preprocess_text
from classification.train import train_and_select_best_model

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = PROJECT_ROOT / "data" / "tickets.csv"
MODELS_DIR = PROJECT_ROOT / "models"


@pytest.fixture(scope="module", autouse=True)
def ensure_trained_model() -> None:
    """Ensure model artifacts exist before running inference tests."""
    if not (MODELS_DIR / "ticket_classifier.pkl").exists():
        train_and_select_best_model(data_path=DATA_PATH, models_dir=MODELS_DIR)


def test_preprocess_text_normal_empty_and_special_chars() -> None:
    """Verify preprocess_text cleans punctuation, case, stopwords, and empty inputs."""
    cleaned = preprocess_text("Cannot connect to VPN!!! Error #404 @ home-office.")
    assert "vpn" in cleaned
    assert "!" not in cleaned
    assert "#" not in cleaned
    assert preprocess_text("") == ""
    assert preprocess_text("   !!! @@@ ###   ") == ""


def test_model_loads_from_disk() -> None:
    """Verify saved ticket_classifier.pkl and tfidf_vectorizer.pkl load cleanly."""
    model, label_encoder, vectorizer = load_artifacts(models_dir=MODELS_DIR)
    assert model is not None
    assert label_encoder is not None
    assert vectorizer is not None
    assert len(label_encoder.classes_) >= 4


def test_predict_returns_valid_category_and_confidence() -> None:
    """Verify predict_ticket returns category string and float confidence in [0, 1]."""
    result = predict_ticket("VPN not working after update", models_dir=MODELS_DIR)
    assert isinstance(result["category"], str) and len(result["category"]) > 0
    assert isinstance(result["confidence"], float)
    assert 0.0 <= result["confidence"] <= 1.0


@pytest.mark.parametrize(
    "description,expected_category",
    [
        ("Cannot connect to VPN after Windows security update", "Network"),
        ("Email not syncing on Outlook desktop client", "Email"),
        ("Laptop screen flickering intermittently on external monitor", "Hardware"),
        ("Unable to login to employee portal due to invalid credentials loop", "Authentication"),
        ("Database queries running extremely slow on reporting cluster", "Database"),
    ],
)
def test_predict_five_known_tickets(description: str, expected_category: str) -> None:
    """Verify classifier predicts expected categories for 5 canonical ticket descriptions."""
    result = predict_ticket(description, models_dir=MODELS_DIR)
    assert result["category"] == expected_category
    assert result["confidence"] > 0.25
