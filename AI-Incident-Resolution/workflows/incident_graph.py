"""Production LangGraph Workflow Orchestrator for the AI Incident Resolution Assistant."""

from __future__ import annotations

import json
import logging
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, TypedDict

from langgraph.graph import END, START, StateGraph

from agents.escalation_agent import CONFIDENCE_THRESHOLD, evaluate_escalation
from agents.log_agent import analyze_logs
from agents.rca_agent import analyze_root_cause
from agents.solution_agent import recommend_solution
from classification.predict import predict_ticket
from knowledge_base.retriever import retrieve_similar_incidents

logger = logging.getLogger(__name__)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
MERMAID_PATH = Path(__file__).resolve().parent / "incident_graph.mmd"

MERMAID_DIAGRAM = """graph TD
    START([START]) --> classify_ticket[classify_ticket\\nML Classifier]
    classify_ticket --> retrieve_incidents[retrieve_incidents\\nFAISS RAG Search]
    classify_ticket --> analyze_logs[analyze_logs\\nLog Analysis Agent]
    retrieve_incidents --> generate_rca[generate_rca\\nRoot Cause Analysis Agent]
    analyze_logs --> generate_rca
    generate_rca -->|confidence >= 0.80 & no CRITICAL| solution_agent[solution_agent\\nSolution Recommendation Agent]
    generate_rca -->|confidence < 0.80 or CRITICAL| escalation_agent[escalation_agent\\nEscalation Agent]
    solution_agent --> generate_final_report[generate_final_report\\nIncident Report Builder]
    escalation_agent --> generate_final_report
    generate_final_report --> END([END])
"""


class IncidentState(TypedDict, total=False):
    """Typed LangGraph state flowing across all 7 incident resolution nodes."""

    # Input fields
    ticket: str
    logs: str

    # Classification fields
    category: str
    classification_confidence: float

    # Knowledge base fields
    similar_incidents: List[Dict[str, Any]]

    # Log analysis fields
    log_analysis: Dict[str, Any]

    # RCA fields
    root_cause: str
    rca_confidence: float
    rca_confidence_label: str
    evidence: List[str]

    # Solution fields
    solution: str
    steps: List[str]
    preventive_measures: List[str]

    # Escalation fields
    escalation_required: bool
    escalation_output: Dict[str, Any]

    # Final output fields
    final_report: Dict[str, Any]
    status: str
    error: str
    faiss_query_time: float


def _empty_log_analysis() -> Dict[str, Any]:
    """Return safe empty log analysis structure for non-fatal fallbacks."""
    return {
        "total_entries": 0,
        "summary": {"INFO": 0, "WARNING": 0, "ERROR": 0, "CRITICAL": 0},
        "errors": [],
        "warnings": [],
        "critical_issues": [],
        "recurring_errors": [],
        "ranked_issues": [],
        "top_issue": "No critical issues detected",
    }


def classify_ticket_node(state: IncidentState) -> Dict[str, Any]:
    """Node 1: Classify raw ticket description with the trained ML classifier."""
    logger.info("Entering node: classify_ticket")
    try:
        ticket = state.get("ticket", "")
        prediction = predict_ticket(ticket, models_dir=PROJECT_ROOT / "models")
        category = str(prediction["category"])
        confidence = float(prediction["confidence"])
        logger.info("Ticket classified as %s with confidence %.4f", category, confidence)
        return {
            "category": category,
            "classification_confidence": confidence,
        }
    except Exception as exc:
        logger.exception("Fatal error in classify_ticket: %s", exc)
        return {"error": f"classify_ticket failed: {exc}", "status": "Failed"}


def retrieve_incidents_node(state: IncidentState) -> Dict[str, Any]:
    """Node 2 (Parallel): Query FAISS vector store for top-5 similar historical incidents."""
    logger.info("Entering node: retrieve_incidents")
    if state.get("status") == "Failed":
        return {"similar_incidents": []}
    started = time.perf_counter()
    try:
        similar = retrieve_similar_incidents(
            query=state.get("ticket", ""),
            top_k=5,
            index_dir=PROJECT_ROOT / "vectorstore" / "faiss_index",
        )
        elapsed = round(time.perf_counter() - started, 4)
        logger.info("Retrieved %d similar incidents from knowledge base in %.3fs", len(similar), elapsed)
        return {"similar_incidents": similar, "faiss_query_time": elapsed}
    except Exception as exc:
        logger.warning("Non-fatal error in retrieve_incidents: %s", exc)
        return {"similar_incidents": [], "faiss_query_time": round(time.perf_counter() - started, 4)}


def analyze_logs_node(state: IncidentState) -> Dict[str, Any]:
    """Node 3 (Parallel): Parse and rank raw logs using the Log Analysis Agent."""
    logger.info("Entering node: analyze_logs")
    if state.get("status") == "Failed":
        return {"log_analysis": _empty_log_analysis()}
    try:
        raw_logs = state.get("logs", "")
        analysis = analyze_logs(raw_logs) if raw_logs else _empty_log_analysis()
        logger.info(
            "Log analysis complete. Found %d errors, %d warnings",
            len(analysis.get("errors", [])),
            len(analysis.get("warnings", [])),
        )
        return {"log_analysis": analysis}
    except Exception as exc:
        logger.warning("Non-fatal error in analyze_logs: %s", exc)
        return {"log_analysis": _empty_log_analysis()}


def generate_rca_node(state: IncidentState) -> Dict[str, Any]:
    """Node 4: Synthesize Root Cause Analysis after parallel KB + Log nodes complete."""
    logger.info("Entering node: generate_rca")
    if state.get("status") == "Failed":
        return {}
    try:
        rca_input = {
            "ticket": state.get("ticket", ""),
            "category": state.get("category", "General"),
            "log_analysis": state.get("log_analysis", _empty_log_analysis()),
            "similar_incidents": state.get("similar_incidents", []),
        }
        rca_output = analyze_root_cause(rca_input, use_llm=False)
        logger.info(
            "RCA complete. Root cause: %s. Confidence: %.4f",
            rca_output["root_cause"],
            rca_output["confidence"],
        )
        return {
            "root_cause": rca_output["root_cause"],
            "rca_confidence": float(rca_output["confidence"]),
            "rca_confidence_label": str(rca_output["confidence_label"]),
            "evidence": list(rca_output.get("evidence", [])),
        }
    except Exception as exc:
        logger.exception("Fatal error in generate_rca: %s", exc)
        return {"error": f"generate_rca failed: {exc}", "status": "Failed"}


def confidence_router(state: IncidentState) -> str:
    """Conditional router directing flow to solution_agent, escalation_agent, or report."""
    if state.get("status") == "Failed":
        return "generate_final_report"

    confidence = float(state.get("rca_confidence", 0.0))
    critical_issues = state.get("log_analysis", {}).get("critical_issues", [])
    similar_incidents = state.get("similar_incidents", [])

    if confidence >= CONFIDENCE_THRESHOLD and not critical_issues and len(similar_incidents) > 0:
        logger.info("Routing to solution_agent (confidence=%.4f >= %.2f)", confidence, CONFIDENCE_THRESHOLD)
        return "solution_agent"

    logger.info(
        "Routing to escalation_agent (confidence=%.4f, critical_issues=%d, similar=%d)",
        confidence,
        len(critical_issues),
        len(similar_incidents),
    )
    return "escalation_agent"


def solution_agent_node(state: IncidentState) -> Dict[str, Any]:
    """Node 5: Generate step-by-step resolution and preventive measures."""
    logger.info("Entering node: solution_agent")
    try:
        sol_input = {
            "ticket": state.get("ticket", ""),
            "category": state.get("category", "General"),
            "root_cause": state.get("root_cause", ""),
            "confidence": state.get("rca_confidence", 0.0),
            "confidence_label": state.get("rca_confidence_label", "High"),
            "evidence": state.get("evidence", []),
            "similar_incidents": state.get("similar_incidents", []),
        }
        sol_output = recommend_solution(sol_input, use_llm=False)
        logger.info("Solution generated with %d steps", len(sol_output.get("steps", [])))
        return {
            "solution": sol_output["solution"],
            "steps": list(sol_output.get("steps", [])),
            "preventive_measures": list(sol_output.get("preventive_measures", [])),
            "escalation_required": False,
            "status": "Resolved",
        }
    except Exception as exc:
        logger.exception("Fatal error in solution_agent: %s", exc)
        return {"error": f"solution_agent failed: {exc}", "status": "Failed"}


def escalation_agent_node(state: IncidentState) -> Dict[str, Any]:
    """Node 6: Trigger human escalation with routing, priority, and handoff artifacts."""
    logger.info("Entering node: escalation_agent")
    try:
        esc_input = {
            "ticket": state.get("ticket", ""),
            "category": state.get("category", "General"),
            "log_analysis": state.get("log_analysis", _empty_log_analysis()),
            "root_cause": state.get("root_cause", ""),
            "confidence": state.get("rca_confidence", 0.0),
            "confidence_label": state.get("rca_confidence_label", "Low"),
            "evidence": state.get("evidence", []),
            "similar_incidents": state.get("similar_incidents", []),
            "solution": state.get("solution", ""),
            "steps": state.get("steps", []),
        }
        esc_output = evaluate_escalation(esc_input, use_llm=False)
        logger.info(
            "Escalation triggered. Level: %s. Team: %s",
            esc_output.get("escalation_level", "L2"),
            esc_output.get("assigned_team", "IT Operations"),
        )
        return {
            "escalation_required": True,
            "escalation_output": esc_output,
            "status": "Escalated",
        }
    except Exception as exc:
        logger.exception("Fatal error in escalation_agent: %s", exc)
        return {"error": f"escalation_agent failed: {exc}", "status": "Failed"}


def generate_final_report_node(state: IncidentState) -> Dict[str, Any]:
    """Node 7: Assemble the final structured incident report gracefully."""
    logger.info("Entering node: generate_final_report")
    log_analysis = state.get("log_analysis") or _empty_log_analysis()
    similar_incidents = state.get("similar_incidents") or []
    escalation_required = bool(state.get("escalation_required", False))

    status = state.get("status")
    if not status:
        status = "Escalated" if escalation_required else "Resolved"

    report: Dict[str, Any] = {
        "report_id": f"RPT-{uuid.uuid4().hex[:8].upper()}",
        "timestamp": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "ticket": state.get("ticket", ""),
        "category": state.get("category", "Unknown"),
        "classification_confidence": round(float(state.get("classification_confidence", 0.0)), 4),
        "log_summary": {
            "total_errors": len(log_analysis.get("errors", [])),
            "total_warnings": len(log_analysis.get("warnings", [])),
            "critical_issues": list(log_analysis.get("critical_issues", [])),
            "top_issue": log_analysis.get("top_issue", "No critical issues detected"),
            "errors": list(log_analysis.get("errors", [])),
        },
        "similar_incidents_found": len(similar_incidents),
        "similar_incidents": similar_incidents,
        "root_cause": state.get("root_cause", ""),
        "rca_confidence": round(float(state.get("rca_confidence", 0.0)), 4),
        "rca_confidence_label": state.get("rca_confidence_label", "Low"),
        "evidence": list(state.get("evidence", [])),
        "solution": state.get("solution", ""),
        "steps": list(state.get("steps", [])),
        "preventive_measures": list(state.get("preventive_measures", [])),
        "status": status,
        "escalation_required": escalation_required,
        "escalation_details": state.get("escalation_output") if escalation_required else None,
        "error": state.get("error", ""),
        "faiss_query_time": state.get("faiss_query_time", 0.0),
    }

    logger.info("Final report generated (%s). Status: %s", report["report_id"], status)
    return {"final_report": report, "status": status}


def save_mermaid_diagram(output_path: Path = MERMAID_PATH) -> Path:
    """Save the LangGraph Mermaid workflow diagram to workflows/incident_graph.mmd."""
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(MERMAID_DIAGRAM, encoding="utf-8")
    logger.info("Saved Mermaid diagram to %s", output_path)
    return output_path


def build_incident_graph() -> Any:
    """Construct and compile the 7-node parallel + conditional LangGraph StateGraph."""
    graph = StateGraph(IncidentState)

    graph.add_node("classify_ticket", classify_ticket_node)
    graph.add_node("retrieve_incidents", retrieve_incidents_node)
    graph.add_node("analyze_logs", analyze_logs_node)
    graph.add_node("generate_rca", generate_rca_node)
    graph.add_node("solution_agent", solution_agent_node)
    graph.add_node("escalation_agent", escalation_agent_node)
    graph.add_node("generate_final_report", generate_final_report_node)

    # Sequential entry into parallel fan-out
    graph.add_edge(START, "classify_ticket")
    graph.add_edge("classify_ticket", "retrieve_incidents")
    graph.add_edge("classify_ticket", "analyze_logs")

    # Fan-in synchronization before RCA
    graph.add_edge("retrieve_incidents", "generate_rca")
    graph.add_edge("analyze_logs", "generate_rca")

    # Conditional branch based on RCA confidence & critical issues
    graph.add_conditional_edges(
        "generate_rca",
        confidence_router,
        {
            "solution_agent": "solution_agent",
            "escalation_agent": "escalation_agent",
            "generate_final_report": "generate_final_report",
        },
    )

    graph.add_edge("solution_agent", "generate_final_report")
    graph.add_edge("escalation_agent", "generate_final_report")
    graph.add_edge("generate_final_report", END)

    return graph.compile()


incident_graph = build_incident_graph()


def run_incident_graph(ticket: str, logs: str) -> Dict[str, Any]:
    """Run the full 7-node LangGraph incident resolution workflow.

    Args:
        ticket: Raw incident ticket description string.
        logs: Raw multi-line log string or path to a log file.

    Returns:
        Complete final_report dictionary generated by Node 7.
    """
    started = time.perf_counter()
    initial_state: IncidentState = {
        "ticket": ticket,
        "logs": logs,
        "similar_incidents": [],
        "evidence": [],
        "steps": [],
        "preventive_measures": [],
        "escalation_required": False,
        "error": "",
    }
    final_state = incident_graph.invoke(initial_state)
    elapsed = round(time.perf_counter() - started, 4)

    final_report = final_state.get("final_report", {})
    final_report["execution_time_seconds"] = elapsed
    logger.info(
        "Full LangGraph incident workflow completed in %.3fs (status=%s).",
        elapsed,
        final_report.get("status", "Unknown"),
    )
    return final_report


if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    save_mermaid_diagram()

    sample_ticket = "VPN not connecting after system update"
    sample_logs = """
2024-01-15 09:25:01 ERROR Connection timeout: unable to reach VPN server
2024-01-15 09:25:45 ERROR VPN handshake failed: authentication error
2024-01-15 09:27:00 WARNING High memory usage detected: 87%
2024-01-15 09:28:10 CRITICAL System out of memory: OOM killer activated
"""
    report = run_incident_graph(sample_ticket, sample_logs)
    logger.info("Final Incident Report JSON:\n%s", json.dumps(report, indent=2))
    logger.info("Total Execution Time: %.3fs", report.get("execution_time_seconds", 0.0))
