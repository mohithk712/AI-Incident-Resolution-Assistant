"""Unit tests for Phase 5 Root Cause Analysis (RCA) Agent and utilities."""

from __future__ import annotations

from agents.rca_agent import RCAOutput, analyze_root_cause
from utils.rca_utils import build_evidence_list, calculate_confidence_score

SAMPLE_INPUT = {
    "ticket": "VPN not connecting after system update",
    "category": "Network",
    "log_analysis": {
        "errors": [
            "VPN handshake failed: authentication error",
            "Connection timeout: unable to reach VPN server",
        ],
        "critical_issues": [],
        "warnings": ["High memory usage detected: 87%"],
        "top_issue": "VPN handshake failed: authentication error",
    },
    "similar_incidents": [
        {
            "incident_description": "VPN timeout after office hours",
            "root_cause": "VPN authentication service down",
            "resolution": "Restart VPN auth service",
            "category": "Network",
            "similarity_score": 0.91,
        }
    ],
}


def test_confidence_score_calculation() -> None:
    """Verify weighted confidence score formula and High/Medium/Low thresholds."""
    score, label = calculate_confidence_score(
        similar_incidents=SAMPLE_INPUT["similar_incidents"],
        log_analysis=SAMPLE_INPUT["log_analysis"],
        llm_self_confidence=0.90,
    )
    assert 0.0 <= score <= 1.0
    assert score >= 0.70
    assert label in {"High", "Medium"}

    low_score, low_label = calculate_confidence_score([], {"errors": [], "critical_issues": []}, 0.30)
    assert low_score < 0.60
    assert low_label == "Low"


def test_evidence_builder_returns_non_empty_list() -> None:
    """Verify build_evidence_list compiles errors and similar incident entries."""
    evidence = build_evidence_list(
        SAMPLE_INPUT["log_analysis"],
        SAMPLE_INPUT["similar_incidents"],
    )
    assert len(evidence) >= 3
    assert any("VPN handshake failed" in item for item in evidence)
    assert any("0.91" in item for item in evidence)


def test_rca_output_pydantic_schema() -> None:
    """Verify RCAOutput enforces valid schema fields."""
    model = RCAOutput(
        root_cause="VPN authentication service crashed",
        confidence=0.87,
        confidence_label="High",
        evidence=["Log error: VPN handshake failed"],
        reasoning="Matched log errors with historical incident.",
        category="Network",
    )
    assert model.confidence == 0.87
    assert model.category == "Network"


def test_rca_agent_sample_input() -> None:
    """Verify analyze_root_cause returns valid structured dict matching RCAOutput."""
    result = analyze_root_cause(SAMPLE_INPUT, use_llm=False)
    validated = RCAOutput(**result)
    assert validated.category == "Network"
    assert len(validated.evidence) >= 2
    assert 0.0 <= validated.confidence <= 1.0
