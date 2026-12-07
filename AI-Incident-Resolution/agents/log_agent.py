"""Production Log Analysis Agent with LangChain Tool integration."""

from __future__ import annotations

import json
import logging
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List, Union

from langchain_core.tools import Tool

from utils.log_parser import parse_logs
from utils.log_utils import load_log_file, pretty_print_log_analysis

logger = logging.getLogger(__name__)

SEVERITY_ORDER = {"CRITICAL": 0, "ERROR": 1, "WARNING": 2, "INFO": 3}


def _resolve_raw_logs(log_input: Union[str, Path]) -> str:
    """Determine whether log_input is a file path or raw log string and return raw text."""
    if isinstance(log_input, Path):
        return load_log_file(log_input)

    if isinstance(log_input, str):
        candidate = log_input.strip()
        if candidate and "\n" not in candidate and len(candidate) < 512:
            potential_path = Path(candidate)
            if potential_path.exists() and potential_path.is_file():
                return load_log_file(potential_path)
        return log_input

    raise TypeError(f"Unsupported log input type: {type(log_input).__name__}")


def analyze_logs(log_input: Union[str, Path]) -> Dict[str, Any]:
    """Parse system logs, rank issues by severity, and detect recurring errors.

    Args:
        log_input: Either a raw multi-line log string or a file path to a .txt/.log file.

    Returns:
        Structured dictionary containing counts, categorized messages, recurring errors,
        severity-ranked issues, and top_issue.
    """
    raw_text = _resolve_raw_logs(log_input)
    entries = parse_logs(raw_text)

    summary = {"INFO": 0, "WARNING": 0, "ERROR": 0, "CRITICAL": 0}
    errors: List[str] = []
    warnings: List[str] = []
    critical_issues: List[str] = []

    for entry in entries:
        level = entry["log_level"]
        message = entry["message"]
        if level in summary:
            summary[level] += 1
        else:
            summary["INFO"] += 1

        if level == "CRITICAL":
            critical_issues.append(message)
        elif level == "ERROR":
            errors.append(message)
        elif level == "WARNING":
            warnings.append(message)

    error_and_critical = critical_issues + errors
    counts = Counter(error_and_critical)
    recurring_errors = [msg for msg, count in counts.items() if count > 1]

    ranked_candidates = (
        [("CRITICAL", msg) for msg in critical_issues]
        + [("ERROR", msg) for msg in errors]
        + [("WARNING", msg) for msg in warnings]
    )
    ranked_candidates.sort(key=lambda item: SEVERITY_ORDER.get(item[0], 99))

    ranked_issues: List[Dict[str, Any]] = [
        {"rank": idx, "level": level, "message": msg}
        for idx, (level, msg) in enumerate(ranked_candidates, start=1)
    ]

    top_issue = ranked_issues[0]["message"] if ranked_issues else "No critical issues detected"

    result: Dict[str, Any] = {
        "total_entries": len(entries),
        "summary": summary,
        "errors": errors,
        "warnings": warnings,
        "critical_issues": critical_issues,
        "recurring_errors": recurring_errors,
        "ranked_issues": ranked_issues,
        "top_issue": top_issue,
    }

    logger.info(
        "Log analysis complete: total=%d, critical=%d, errors=%d, warnings=%d, recurring=%d",
        result["total_entries"],
        summary["CRITICAL"],
        summary["ERROR"],
        summary["WARNING"],
        len(recurring_errors),
    )
    return result


def _log_analysis_tool_func(log_input: str) -> str:
    """LangChain Tool wrapper entry point returning serialized JSON analysis."""
    analysis = analyze_logs(log_input)
    return json.dumps(analysis, indent=2)


log_analysis_tool = Tool(
    name="log_analysis_tool",
    description=(
        "Parses raw log text or log file, extracts errors, warnings and critical issues, "
        "and returns structured JSON analysis"
    ),
    func=_log_analysis_tool_func,
)


def main() -> None:
    """Run log analysis against data/sample_logs.txt."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    sample_path = Path(__file__).resolve().parent.parent / "data" / "sample_logs.txt"
    result = analyze_logs(sample_path)
    pretty_print_log_analysis(result)


if __name__ == "__main__":
    main()
