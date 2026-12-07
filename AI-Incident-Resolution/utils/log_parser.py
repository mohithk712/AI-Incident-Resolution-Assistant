"""Log parsing utilities supporting structured and unstructured system log lines."""

from __future__ import annotations

import logging
import re
from typing import Dict, List

logger = logging.getLogger(__name__)

VALID_LEVELS = {"INFO", "WARNING", "ERROR", "CRITICAL"}
LEVEL_ALIASES = {
    "WARN": "WARNING",
    "FATAL": "CRITICAL",
    "CRIT": "CRITICAL",
    "ERR": "ERROR",
}

STRUCTURED_PATTERN = re.compile(
    r"^(?P<timestamp>\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z)?)\s+"
    r"\[?(?P<level>WARNING|WARN|ERROR|ERR|CRITICAL|CRIT|FATAL|INFO)\]?(?:\s*[:\-]|\s+)\s*"
    r"(?P<message>.+)$",
    re.IGNORECASE,
)

UNSTRUCTURED_PATTERN = re.compile(
    r"^\[?(?P<level>WARNING|WARN|ERROR|ERR|CRITICAL|CRIT|FATAL|INFO)\]?\s*[:\-]\s*"
    r"(?P<message>.+)$",
    re.IGNORECASE,
)


def _normalize_level(raw_level: str) -> str:
    """Normalize log level aliases into standard INFO/WARNING/ERROR/CRITICAL names."""
    upper = raw_level.upper().strip()
    return LEVEL_ALIASES.get(upper, upper if upper in VALID_LEVELS else "INFO")


def parse_log_line(line: str, line_number: int = 0) -> Dict[str, str] | None:
    """Parse a single structured or unstructured log line safely.

    Args:
        line: Raw single line of log text.
        line_number: Optional 1-indexed line number for diagnostics.

    Returns:
        Dictionary with 'timestamp', 'log_level', and 'message', or None for blank lines.
    """
    stripped = line.strip()
    if not stripped:
        return None

    structured_match = STRUCTURED_PATTERN.match(stripped)
    if structured_match:
        return {
            "timestamp": structured_match.group("timestamp").strip(),
            "log_level": _normalize_level(structured_match.group("level")),
            "message": structured_match.group("message").strip(),
        }

    unstructured_match = UNSTRUCTURED_PATTERN.match(stripped)
    if unstructured_match:
        return {
            "timestamp": "",
            "log_level": _normalize_level(unstructured_match.group("level")),
            "message": unstructured_match.group("message").strip(),
        }

    # Graceful fallback for malformed lines: infer level from keywords if possible
    upper_line = stripped.upper()
    inferred_level = "INFO"
    for candidate in ("CRITICAL", "FATAL", "ERROR", "WARNING", "WARN"):
        if candidate in upper_line:
            inferred_level = _normalize_level(candidate)
            break

    logger.debug("Parsed malformed log line %d with inferred level %s.", line_number, inferred_level)
    return {
        "timestamp": "",
        "log_level": inferred_level,
        "message": stripped,
    }


def parse_logs(raw_logs: str) -> List[Dict[str, str]]:
    """Parse raw multi-line log text into a list of structured entry dictionaries.

    Args:
        raw_logs: Multi-line string containing raw system/application logs.

    Returns:
        List of dicts each containing 'timestamp', 'log_level', and 'message'.
    """
    if not isinstance(raw_logs, str) or not raw_logs.strip():
        logger.info("Received empty log text; returning empty parsed entry list.")
        return []

    entries: List[Dict[str, str]] = []
    for idx, line in enumerate(raw_logs.splitlines(), start=1):
        try:
            parsed = parse_log_line(line, line_number=idx)
            if parsed is not None:
                entries.append(parsed)
        except Exception as exc:  # pragma: no cover - defensive guard
            logger.warning("Skipping unparseable line %d due to error: %s", idx, exc)

    logger.info("Parsed %d log entries from raw input.", len(entries))
    return entries
