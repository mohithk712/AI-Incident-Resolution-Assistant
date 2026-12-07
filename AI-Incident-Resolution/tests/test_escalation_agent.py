"""Unit tests for Phase 7 Escalation Agent triggers, routing, priority, and actions."""

from __future__ import annotations

from agents.escalation_agent import check_escalation_triggers, evaluate_escalation
from utils.escalation_utils import (
    calculate_priority,
    generate_recommended_actions,
    route_escalation_level,
)


def test_all_four_escalation_triggers() -> None:
    """Verify all 4 trigger conditions fire independently."""
    similar = [{"similarity_score": 0.90}]

    # Trigger A: confidence < 0.80
    trig_a, _ = check_escalation_triggers(0.65, "Medium", [], similar)
    assert trig_a is True

    # Trigger B: confidence_label == Low regardless of numeric score
    trig_b, _ = check_escalation_triggers(0.85, "Low", [], similar)
    assert trig_b is True

    # Trigger C: non-empty critical_issues
    trig_c, _ = check_escalation_triggers(0.92, "High", ["OOM killer activated"], similar)
    assert trig_c is True

    # Trigger D: empty similar_incidents
    trig_d, _ = check_escalation_triggers(0.92, "High", [], [])
    assert trig_d is True


def test_escalation_level_routing_l1_l2_l3() -> None:
    """Verify L1, L2, and L3 team assignments."""
    l1 = route_escalation_level(0.75, "Email", [])
    assert l1 == {"escalation_level": "L1", "assigned_team": "IT Helpdesk"}

    l2_net = route_escalation_level(0.65, "Network", [])
    assert l2_net == {"escalation_level": "L2", "assigned_team": "Network Engineering"}

    l2_db = route_escalation_level(0.62, "Database", [])
    assert l2_db == {"escalation_level": "L2", "assigned_team": "Database Administration"}

    l2_auth = route_escalation_level(0.74, "Authentication", [])
    assert l2_auth == {"escalation_level": "L2", "assigned_team": "Identity and Access Management"}

    l3_low = route_escalation_level(0.42, "Application", [])
    assert l3_low == {"escalation_level": "L3", "assigned_team": "Senior Engineering + Management"}

    l3_crit = route_escalation_level(0.88, "Network", ["OOM killer activated"])
    assert l3_crit["escalation_level"] == "L3"


def test_priority_calculator() -> None:
    """Verify Critical, High, and Medium priority rules."""
    similar = [{"similarity_score": 0.80}]
    assert calculate_priority(0.90, ["OOM killer"], similar) == "Critical"
    assert calculate_priority(0.45, [], similar) == "High"
    assert calculate_priority(0.62, [], similar) == "High"
    assert calculate_priority(0.75, [], similar) == "Medium"
    assert calculate_priority(0.85, [], []) == "High"


def test_recommended_actions_by_category() -> None:
    """Verify category-specific, critical, and low-confidence actions."""
    net_actions = generate_recommended_actions("L2", "Network Engineering", "Network", [], 0.65)
    assert any("network infrastructure" in a.lower() for a in net_actions)

    db_actions = generate_recommended_actions("L2", "Database Administration", "Database", [], 0.65)
    assert any("connection pool" in a.lower() for a in db_actions)

    auth_actions = generate_recommended_actions("L3", "Senior Engineering + Management", "Authentication", ["Kernel panic"], 0.40)
    assert any("ldap" in a.lower() for a in auth_actions)
    assert any("war room" in a.lower() for a in auth_actions)
    assert any("manual log review" in a.lower() for a in auth_actions)


def test_non_escalation_case_returns_resolved() -> None:
    """Verify high-confidence non-critical incident with historical match returns Resolved."""
    payload = {
        "ticket": "VPN not connecting",
        "category": "Network",
        "log_analysis": {"errors": ["VPN timeout"], "critical_issues": []},
        "root_cause": "VPN auth daemon crashed",
        "confidence": 0.90,
        "confidence_label": "High",
        "evidence": ["Log error: VPN timeout"],
        "similar_incidents": [{"similarity_score": 0.91}],
    }
    result = evaluate_escalation(payload, use_llm=False)
    assert result == {"status": "Resolved", "escalation_required": False}
