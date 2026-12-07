"""LangSmith observability environment configuration and validation."""

from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv

logger = logging.getLogger(__name__)

DEFAULT_PROJECT = "ai-incident-resolution"
DEFAULT_ENDPOINT = "https://api.smith.langchain.com"


def setup_langsmith(env_file: Optional[Path] = None) -> bool:
    """Load environment variables and configure LangSmith automatic tracing.

    Args:
        env_file: Optional explicit path to a .env file. Defaults to project root .env.

    Returns:
        True if LANGCHAIN_API_KEY is present and tracing is enabled, False otherwise.
    """
    if env_file is not None:
        load_dotenv(dotenv_path=Path(env_file))
    else:
        default_env = Path(__file__).resolve().parent.parent / ".env"
        load_dotenv(dotenv_path=default_env if default_env.exists() else None)

    api_key = os.getenv("LANGCHAIN_API_KEY", "").strip()
    if not api_key or api_key in {"your_key_here", "your_langsmith_api_key"}:
        logger.warning(
            "LANGCHAIN_API_KEY is missing or placeholder. LangSmith tracing will remain disabled."
        )
        os.environ["LANGCHAIN_TRACING_V2"] = "false"
        return False

    project = os.getenv("LANGCHAIN_PROJECT", DEFAULT_PROJECT).strip() or DEFAULT_PROJECT
    endpoint = os.getenv("LANGCHAIN_ENDPOINT", DEFAULT_ENDPOINT).strip() or DEFAULT_ENDPOINT

    os.environ["LANGCHAIN_TRACING_V2"] = "true"
    os.environ["LANGCHAIN_API_KEY"] = api_key
    os.environ["LANGCHAIN_PROJECT"] = project
    os.environ["LANGCHAIN_ENDPOINT"] = endpoint

    logger.info(
        "LangSmith tracing enabled for project '%s' (endpoint=%s).",
        project,
        endpoint,
    )
    return True
