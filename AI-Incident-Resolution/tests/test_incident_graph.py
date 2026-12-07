"""Integration tests for Phase 8 LangGraph Workflow Orchestrator."""

from __future__ import annotations

import logging
import time
from pathlib import Path

import pytest

from classification.train import train_and_select_best_model
from knowledge_base.build_kb import build_knowledge_base
from workflows.incident_graph import run_incident_graph

logger = logging.getLogger(__name__)

PROJECT_ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture(scope="module", autouse=True)
def ensure_artifacts() -> None:
    """Ensure classifier artifacts and FAISS index exist for end-to-end graph execution."""
    if not (PROJECT_ROOT / "models" / "ticket_classifier.pkl").exists():
        train_and_select_best_model(
            data_path=PROJECT_ROOT / "data" / "tickets.csv",
            models_dir=PROJECT_ROOT / "models",
        )
    if not (PROJECT_ROOT / "vectorstore" / "faiss_index" / "index.faiss").exists():
        build_knowledge_base(
            csv_path=PROJECT_ROOT / "data" / "incidents.csv",
            index_dir=PROJECT_ROOT / "vectorstore" / "faiss_index",
        )


def test_full_incident_graph_integration() -> None:
    """Run full 7-node LangGraph workflow and validate final_report schema and timing."""
    ticket = "VPN not connecting after system update"
    logs = """
2024-01-15 09:25:01 ERROR Connection timeout: unable to reach VPN server
2024-01-15 09:25:45 ERROR VPN handshake failed: authentication error
2024-01-15 09:27:00 WARNING High memory usage detected: 87%
2024-01-15 09:28:10 CRITICAL System out of memory: OOM killer activated
"""
    started = time.perf_counter()
    report = run_incident_graph(ticket=ticket, logs=logs)
    elapsed = time.perf_counter() - started
    logger.info("Integration test graph completed in %.3fs", elapsed)

    required_keys = {
        "report_id",
        "timestamp",
        "ticket",
        "category",
        "classification_confidence",
        "log_summary",
        "similar_incidents_found",
        "root_cause",
        "rca_confidence",
        "rca_confidence_label",
        "evidence",
        "status",
        "escalation_required",
    }
    assert required_keys.issubset(report.keys())
    assert report["status"] in {"Resolved", "Escalated"}
    assert 0.0 <= float(report["rca_confidence"]) <= 1.0

    if report["status"] == "Resolved":
        assert len(report.get("steps", [])) > 0
        assert report["escalation_required"] is False
    else:
        assert report["escalation_required"] is True
        assert isinstance(report.get("escalation_details"), dict)
        assert len(report["escalation_details"]) > 0
