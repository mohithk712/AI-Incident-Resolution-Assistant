"""Helper utilities for loading, validating, displaying, and saving log analysis outputs."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any, Dict

logger = logging.getLogger(__name__)


def validate_log_file(file_path: Path) -> bool:
    """Validate that a log file exists, is a regular file, and is non-empty.

    Args:
        file_path: Path to the log file on disk.

    Returns:
        True if valid and non-empty, False otherwise.
    """
    path = Path(file_path)
    if not path.exists() or not path.is_file():
        logger.error("Log file does not exist or is not a file: %s", path)
        return False
    if path.stat().st_size == 0:
        logger.error("Log file is empty: %s", path)
        return False
    return True


def load_log_file(file_path: Path) -> str:
    """Read and return raw text contents from a validated log file.

    Args:
        file_path: Path to the .txt or .log file.

    Returns:
        Raw UTF-8 text contents of the log file.

    Raises:
        FileNotFoundError: If file does not exist.
        ValueError: If file is empty.
    """
    path = Path(file_path)
    if not path.exists() or not path.is_file():
        raise FileNotFoundError(f"Log file not found: {path}")

    content = path.read_text(encoding="utf-8", errors="replace")
    if not content.strip():
        raise ValueError(f"Log file is empty: {path}")

    logger.info("Loaded log file %s (%d characters).", path, len(content))
    return content


def pretty_print_log_analysis(analysis: Dict[str, Any]) -> str:
    """Format structured log analysis dictionary as indented JSON and log it.

    Args:
        analysis: Structured JSON dictionary returned by analyze_logs().

    Returns:
        Indented JSON string.
    """
    formatted = json.dumps(analysis, indent=2)
    logger.info("Log Analysis Output:\n%s", formatted)
    return formatted


def save_log_analysis_json(analysis: Dict[str, Any], output_path: Path) -> Path:
    """Persist structured log analysis JSON to disk.

    Args:
        analysis: Structured JSON dictionary from analyze_logs().
        output_path: Destination JSON file path.

    Returns:
        Path object pointing to the saved JSON file.
    """
    path = Path(output_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(analysis, indent=2), encoding="utf-8")
    logger.info("Saved log analysis JSON to %s.", path)
    return path
