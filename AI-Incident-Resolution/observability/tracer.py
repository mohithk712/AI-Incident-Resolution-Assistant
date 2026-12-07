"""Custom LangSmith tracer wrapper around the LangGraph incident workflow."""

from __future__ import annotations

import logging
import time
from typing import Any, Dict

from langsmith import traceable
from langsmith.run_helpers import get_current_run_tree

from monitoring.metrics import record_incident_metrics
from observability.langsmith_config import setup_langsmith
from workflows.incident_graph import run_incident_graph

logger = logging.getLogger(__name__)

# Initialize LangSmith env on module import if configured
setup_langsmith()


@traceable(
    name="incident_resolution_workflow",
    run_type="chain",
    tags=["langgraph", "incident-resolution", "multi-agent"],
)
def traced_run_incident_graph(ticket: str, logs: str) -> Dict[str, Any]:
    """Execute the full LangGraph workflow with LangSmith tracing and Prometheus metrics.

    Logs per-run metadata including truncated ticket, final status, RCA confidence,
    total execution time, and retrieved similar incident count.

    Args:
        ticket: Raw incident ticket description string.
        logs: Raw multi-line log string or path to a log file.

    Returns:
        Complete final_report dictionary from run_incident_graph().
    """
    started = time.perf_counter()
    report = run_incident_graph(ticket=ticket, logs=logs)
    elapsed = round(time.perf_counter() - started, 4)

    metadata = {
        "ticket_preview": (ticket or "")[:100],
        "final_status": report.get("status", "Failed"),
        "rca_confidence": float(report.get("rca_confidence", 0.0)),
        "execution_time_seconds": elapsed,
        "similar_incidents_retrieved": int(report.get("similar_incidents_found", 0)),
    }

    run_tree = get_current_run_tree()
    if run_tree is not None:
        run_tree.add_metadata(metadata)

    try:
        record_incident_metrics(report=report, execution_time=elapsed)
    except Exception as exc:  # pragma: no cover - metrics should never break main flow
        logger.warning("Failed to record Prometheus metrics: %s", exc)

    logger.info("Traced incident workflow completed: %s", metadata)
    return report
