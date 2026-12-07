"""Helper utilities for Escalation Agent routing, priority, artifacts, and actions."""

from __future__ import annotations

import logging
from typing import Any, Dict, List

logger = logging.getLogger(__name__)

L2_SPECIALIST_TEAMS: Dict[str, str] = {
    "Network": "Network Engineering",
    "Database": "Database Administration",
    "Authentication": "Identity and Access Management",
}


def route_escalation_level(
    confidence: float,
    category: str,
    critical_issues: List[str],
) -> Dict[str, str]:
    """Determine escalation tier (L1/L2/L3) and assigned engineering team.

    Rules:
        - L3: confidence < 0.50 OR critical_issues is non-empty -> Senior Engineering + Management
        - L2: confidence in [0.50, 0.69] OR category in [Network, Database, Authentication]
              -> specialist team by category (default IT Operations)
        - L1: confidence in [0.70, 0.79] AND no critical issues -> IT Helpdesk

    Args:
        confidence: Numeric RCA confidence score.
        category: Incident category string.
        critical_issues: List of CRITICAL log messages.

    Returns:
        Dictionary with keys 'escalation_level' and 'assigned_team'.
    """
    if confidence < 0.50 or len(critical_issues) > 0:
        return {
            "escalation_level": "L3",
            "assigned_team": "Senior Engineering + Management",
        }

    if (0.50 <= confidence < 0.70) or (category in L2_SPECIALIST_TEAMS):
        return {
            "escalation_level": "L2",
            "assigned_team": L2_SPECIALIST_TEAMS.get(category, "IT Operations"),
        }

    return {
        "escalation_level": "L1",
        "assigned_team": "IT Helpdesk",
    }


def calculate_priority(
    confidence: float,
    critical_issues: List[str],
    similar_incidents: List[Dict[str, Any]],
) -> str:
    """Calculate incident escalation priority level.

    Args:
        confidence: Numeric RCA confidence score.
        critical_issues: List of CRITICAL log messages.
        similar_incidents: List of retrieved similar historical incidents.

    Returns:
        Priority label: 'Critical', 'High', or 'Medium'.
    """
    if len(critical_issues) > 0:
        return "Critical"
    if confidence < 0.50:
        return "High"
    if len(similar_incidents) == 0:
        return "High"
    if 0.50 <= confidence < 0.70:
        return "High"
    if 0.70 <= confidence < 0.80:
        return "Medium"
    return "Medium"


def build_escalation_artifacts(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Assemble standardized escalation handoff artifacts dictionary.

    Args:
        payload: Full escalation input payload.

    Returns:
        Clean artifacts dict containing ticket, root cause, logs, evidence,
        attempted solution, and historical match stats.
    """
    log_analysis = payload.get("log_analysis", {}) or {}
    similar_incidents = payload.get("similar_incidents", []) or []
    top_similarity = (
        round(max(float(inc.get("similarity_score", 0.0)) for inc in similar_incidents), 4)
        if similar_incidents
        else 0.0
    )

    return {
        "ticket": str(payload.get("ticket", "")),
        "category": str(payload.get("category", "General")),
        "root_cause": str(payload.get("root_cause", "")),
        "confidence": round(float(payload.get("confidence", 0.0)), 4),
        "confidence_label": str(payload.get("confidence_label", "Low")),
        "log_errors": list(log_analysis.get("errors", [])),
        "evidence": list(payload.get("evidence", [])),
        "attempted_solution": str(payload.get("solution", "")),
        "similar_incidents_found": len(similar_incidents),
        "top_similarity_score": top_similarity,
    }


def generate_recommended_actions(
    escalation_level: str,
    assigned_team: str,
    category: str,
    critical_issues: List[str],
    confidence: float,
) -> List[str]:
    """Generate targeted next-step actions for the receiving escalation team.

    Args:
        escalation_level: L1, L2, or L3.
        assigned_team: Target team name.
        category: Incident category.
        critical_issues: List of CRITICAL log entries.
        confidence: Numeric RCA confidence score.

    Returns:
        Ordered list of recommended engineering actions.
    """
    actions: List[str] = [
        f"Assign to {escalation_level} {assigned_team} immediately",
        "Share full log dump with assigned engineer",
    ]

    if category == "Network":
        actions.append("Check for recent network infrastructure changes")
    elif category == "Database":
        actions.append("Check database connection pool and query logs")
    elif category == "Authentication":
        actions.append("Review recent Active Directory or LDAP changes")

    if len(critical_issues) > 0:
        actions.append("Treat as P1 incident and initiate war room")

    if confidence < 0.50:
        actions.append("Request manual log review from senior engineer")

    return actions
