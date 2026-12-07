"""Helper utilities for Solution Recommendation Agent."""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Tuple

logger = logging.getLogger(__name__)


def extract_best_historical_resolution(
    similar_incidents: List[Dict[str, Any]],
) -> Tuple[str, float]:
    """Extract the resolution string from the highest-similarity historical incident.

    Args:
        similar_incidents: List of retrieved similar incident dictionaries.

    Returns:
        Tuple of (resolution string, highest similarity score float). Returns ("", 0.0) if none.
    """
    if not similar_incidents:
        return "", 0.0

    best = max(similar_incidents, key=lambda item: float(item.get("similarity_score", 0.0)))
    resolution = str(best.get("resolution", "")).strip()
    similarity = round(float(best.get("similarity_score", 0.0)), 4)
    logger.info("Extracted best historical resolution with similarity=%.4f", similarity)
    return resolution, similarity


def format_steps(raw_steps: str | List[str]) -> List[str]:
    """Normalize raw LLM step instructions into a clean, consistently numbered step list.

    Args:
        raw_steps: Either a raw multi-line / numbered string or a list of step strings.

    Returns:
        Clean list of step strings prefixed with 'Step N: '.
    """
    if isinstance(raw_steps, list):
        candidates = [str(item).strip() for item in raw_steps if str(item).strip()]
    elif isinstance(raw_steps, str) and raw_steps.strip():
        parts = re.split(r"\r?\n|(?=\bStep\s+\d+\s*[:\.\-])|(?=\b\d+\.\s+)", raw_steps.strip())
        candidates = [part.strip() for part in parts if part.strip()]
    else:
        return []

    formatted: List[str] = []
    for idx, step in enumerate(candidates, start=1):
        cleaned = re.sub(r"^(?:Step\s+\d+\s*[:\.\-]\s*|\d+[\.\)]\s*|[-*]\s*)", "", step, flags=re.IGNORECASE)
        cleaned = cleaned.strip()
        if cleaned:
            formatted.append(f"Step {idx}: {cleaned}")
    return formatted


def build_solution_source_label(top_similarity: float) -> str:
    """Return provenance label describing how much historical evidence grounded the solution.

    Args:
        top_similarity: Highest FAISS similarity score from similar_incidents.

    Returns:
        One of the three standardized source provenance labels.
    """
    if top_similarity >= 0.85:
        return "Historical incident match + LLM reasoning"
    if top_similarity >= 0.60:
        return "Partial historical match + LLM reasoning"
    return "LLM reasoning only"
