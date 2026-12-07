"""Unit tests for Phase 6 Solution Recommendation Agent and utilities."""

from __future__ import annotations

from agents.solution_agent import SolutionOutput, recommend_solution
from utils.solution_utils import (
    build_solution_source_label,
    extract_best_historical_resolution,
    format_steps,
)


def test_extract_best_historical_resolution() -> None:
    """Verify highest similarity incident resolution is extracted accurately."""
    incidents = [
        {"resolution": "Flush DNS cache", "similarity_score": 0.62},
        {"resolution": "Restart VPN auth service", "similarity_score": 0.91},
    ]
    resolution, score = extract_best_historical_resolution(incidents)
    assert resolution == "Restart VPN auth service"
    assert score == 0.91

    empty_res, empty_score = extract_best_historical_resolution([])
    assert empty_res == ""
    assert empty_score == 0.0


def test_format_steps_numbered_and_newline() -> None:
    """Verify format_steps normalizes raw multi-line and numbered strings."""
    raw = "1. SSH into VPN server\n2. Run systemctl restart vpn-auth\n3. Verify status"
    steps = format_steps(raw)
    assert len(steps) == 3
    assert steps[0] == "Step 1: SSH into VPN server"
    assert steps[2] == "Step 3: Verify status"


def test_build_solution_source_label_all_tiers() -> None:
    """Verify all three similarity provenance tiers."""
    assert build_solution_source_label(0.91) == "Historical incident match + LLM reasoning"
    assert build_solution_source_label(0.72) == "Partial historical match + LLM reasoning"
    assert build_solution_source_label(0.45) == "LLM reasoning only"


def test_solution_output_schema_and_agent() -> None:
    """Verify SolutionOutput Pydantic validation and end-to-end recommend_solution()."""
    payload = {
        "ticket": "VPN not connecting after system update",
        "category": "Network",
        "root_cause": "VPN authentication service down",
        "confidence": 0.87,
        "confidence_label": "High",
        "evidence": ["Log error: VPN handshake failed"],
        "similar_incidents": [
            {
                "incident_description": "VPN timeout",
                "root_cause": "VPN auth service down",
                "resolution": "Restart VPN auth service",
                "category": "Network",
                "similarity_score": 0.91,
            }
        ],
    }
    output = recommend_solution(payload, use_llm=False)
    validated = SolutionOutput(**output)
    assert validated.source == "Historical incident match + LLM reasoning"
    assert len(validated.steps) >= 3
    assert len(validated.preventive_measures) >= 3
