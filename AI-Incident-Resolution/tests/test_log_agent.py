"""Unit tests for Phase 4 Log Analysis Agent and Log Parser."""

from __future__ import annotations

from agents.log_agent import analyze_logs
from utils.log_parser import parse_logs


SAMPLE_STRUCTURED = """2024-01-15 09:23:11 INFO  Application started successfully
2024-01-15 09:24:33 WARNING  High memory usage detected: 87%
2024-01-15 09:25:01 ERROR  Connection timeout: unable to reach database server
2024-01-15 09:25:45 ERROR  VPN handshake failed: authentication error
2024-01-15 09:28:10 CRITICAL  System out of memory: OOM killer activated
"""


def test_parse_logs_structured_unstructured_and_empty() -> None:
    """Verify parse_logs handles structured, unstructured, malformed, and empty inputs."""
    structured = parse_logs(SAMPLE_STRUCTURED)
    assert len(structured) == 5
    assert structured[0]["log_level"] == "INFO"
    assert structured[0]["timestamp"] == "2024-01-15 09:23:11"

    unstructured = parse_logs("ERROR: Disk quota exceeded\nWARNING: Cache miss spike")
    assert len(unstructured) == 2
    assert unstructured[0]["log_level"] == "ERROR"
    assert unstructured[0]["message"] == "Disk quota exceeded"
    assert unstructured[1]["log_level"] == "WARNING"

    assert parse_logs("") == []


def test_analyze_logs_required_json_keys() -> None:
    """Verify analyze_logs returns all 8 required top-level schema keys."""
    result = analyze_logs(SAMPLE_STRUCTURED)
    expected_keys = {
        "total_entries",
        "summary",
        "errors",
        "warnings",
        "critical_issues",
        "recurring_errors",
        "ranked_issues",
        "top_issue",
    }
    assert expected_keys.issubset(result.keys())
    assert result["total_entries"] == 5


def test_error_extraction_and_critical_detection() -> None:
    """Verify all ERROR lines and CRITICAL issues are captured and ranked highest."""
    result = analyze_logs(SAMPLE_STRUCTURED)
    assert len(result["errors"]) == 2
    assert "Connection timeout: unable to reach database server" in result["errors"]
    assert len(result["critical_issues"]) == 1
    assert result["top_issue"] == "System out of memory: OOM killer activated"
    assert result["ranked_issues"][0]["level"] == "CRITICAL"


def test_recurring_error_detection() -> None:
    """Verify duplicate error messages are flagged in recurring_errors."""
    dup_logs = """2024-01-15 09:25:01 ERROR  VPN handshake failed: authentication error
2024-01-15 09:25:15 ERROR  VPN handshake failed: authentication error
2024-01-15 09:25:30 ERROR  DNS lookup failed
"""
    result = analyze_logs(dup_logs)
    assert result["recurring_errors"] == ["VPN handshake failed: authentication error"]
