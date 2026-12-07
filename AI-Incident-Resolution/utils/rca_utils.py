"""Helper utilities for Root Cause Analysis confidence calculation and evidence building."""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Tuple

logger = logging.getLogger(__name__)

WEIGHT_TOP_SIMILARITY = 0.40
WEIGHT_KEYWORD_OVERLAP = 0.30
WEIGHT_LLM_CONFIDENCE = 0.30

STOPWORDS = {
    "the", "and", "for", "with", "from", "that", "this", "into", "after", "unable",
    "error", "warning", "critical", "failed", "not", "was", "were", "has", "have",
}


def _tokenize(text: str) -> set[str]:
    """Extract normalized alphanumeric domain keywords from text."""
    tokens = re.findall(r"[a-z0-9]{3,}", text.lower())
    return {tok for tok in tokens if tok not in STOPWORDS}


def compute_keyword_match_ratio(
    log_analysis: Dict[str, Any],
    similar_incidents: List[Dict[str, Any]],
) -> float:
    """Compute normalized keyword overlap ratio between log issues and historical incidents.

    Args:
        log_analysis: Structured log analysis dictionary from log_agent.
        similar_incidents: List of retrieved similar incident dictionaries.

    Returns:
        Normalized overlap score in [0.0, 1.0].
    """
    log_texts: List[str] = (
        list(log_analysis.get("critical_issues", []))
        + list(log_analysis.get("errors", []))
        + list(log_analysis.get("warnings", []))
    )
    if not log_texts or not similar_incidents:
        return 0.0

    log_tokens = _tokenize(" ".join(log_texts))
    if not log_tokens:
        return 0.0

    incident_tokens: set[str] = set()
    for incident in similar_incidents:
        incident_tokens |= _tokenize(
            " ".join(
                [
                    str(incident.get("incident_description", "")),
                    str(incident.get("root_cause", "")),
                    str(incident.get("resolution", "")),
                ]
            )
        )

    matched = log_tokens & incident_tokens
    ratio = len(matched) / max(1, min(len(log_tokens), 8))
    return round(min(1.0, max(0.0, ratio)), 4)


def assign_confidence_label(score: float) -> str:
    """Map numeric confidence score in [0.0, 1.0] to High, Medium, or Low."""
    if score >= 0.80:
        return "High"
    if score >= 0.60:
        return "Medium"
    return "Low"


def calculate_confidence_score(
    similar_incidents: List[Dict[str, Any]],
    log_analysis: Dict[str, Any],
    llm_self_confidence: float,
) -> Tuple[float, str]:
    """Calculate weighted RCA confidence score and categorical label.

    Weights:
        - Top similar incident similarity score: 0.40
        - Matching error keyword overlap between logs and historical incidents: 0.30
        - LLM self-reported confidence: 0.30

    Args:
        similar_incidents: List of retrieved historical incident dicts.
        log_analysis: Structured output from log_agent.
        llm_self_confidence: Confidence float extracted from LLM output.

    Returns:
        Tuple of (normalized confidence float in [0.0, 1.0], confidence label string).
    """
    top_similarity = 0.0
    if similar_incidents:
        top_similarity = max(
            float(inc.get("similarity_score", 0.0)) for inc in similar_incidents
        )
    top_similarity = min(1.0, max(0.0, top_similarity))

    keyword_ratio = compute_keyword_match_ratio(log_analysis, similar_incidents)
    llm_conf = min(1.0, max(0.0, float(llm_self_confidence)))

    weighted_score = (
        WEIGHT_TOP_SIMILARITY * top_similarity
        + WEIGHT_KEYWORD_OVERLAP * keyword_ratio
        + WEIGHT_LLM_CONFIDENCE * llm_conf
    )
    normalized = round(min(1.0, max(0.0, weighted_score)), 4)
    label = assign_confidence_label(normalized)

    logger.info(
        "Calculated RCA confidence: %.4f (%s) [sim=%.2f, kw=%.2f, llm=%.2f]",
        normalized,
        label,
        top_similarity,
        keyword_ratio,
        llm_conf,
    )
    return normalized, label


def build_evidence_list(
    log_analysis: Dict[str, Any],
    similar_incidents: List[Dict[str, Any]],
) -> List[str]:
    """Build a deduplicated list of human-readable evidence strings for RCA.

    Args:
        log_analysis: Structured output from log_agent.
        similar_incidents: Retrieved historical incidents with similarity scores.

    Returns:
        Clean list of evidence strings combining critical issues, errors, top issue,
        and matched historical incidents.
    """
    evidence: List[str] = []
    seen: set[str] = set()

    def _add(item: str) -> None:
        clean = item.strip()
        if clean and clean not in seen:
            seen.add(clean)
            evidence.append(clean)

    for critical in log_analysis.get("critical_issues", []):
        _add(f"Critical log issue: {critical}")

    for err in log_analysis.get("errors", []):
        _add(f"Log error: {err}")

    top_issue = str(log_analysis.get("top_issue", "")).strip()
    if top_issue and top_issue.lower() != "no critical issues detected":
        if not any(top_issue in entry for entry in evidence):
            _add(f"Top log issue: {top_issue}")

    for inc in similar_incidents:
        root_cause = inc.get("root_cause", "Unknown root cause")
        sim = float(inc.get("similarity_score", 0.0))
        _add(f"Similar incident: {root_cause} (similarity: {sim:.2f})")

    if not evidence:
        _add("No direct log errors or historical incident matches found.")

    return evidence
