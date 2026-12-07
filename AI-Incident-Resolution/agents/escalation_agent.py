"""Production Escalation Agent with configurable trigger thresholds and LangChain Tool."""

from __future__ import annotations

import json
import logging
import os
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from langchain.chains import LLMChain
from langchain_core.output_parsers import PydanticOutputParser
from langchain_core.prompts import PromptTemplate
from langchain_core.tools import Tool
from pydantic import BaseModel, Field, ValidationError

from utils.escalation_utils import (
    build_escalation_artifacts,
    calculate_priority,
    generate_recommended_actions,
    route_escalation_level,
)

logger = logging.getLogger(__name__)

CONFIDENCE_THRESHOLD: float = float(os.getenv("CONFIDENCE_THRESHOLD", "0.80"))
CRITICAL_ISSUE_AUTO_ESCALATE: bool = True
DEFAULT_ESCALATION_LLM = os.getenv("ESCALATION_LLM_MODEL", "google/flan-t5-base")

ESCALATION_PROMPT_TEMPLATE = """You are an expert IT incident escalation manager.

Incident Ticket: {ticket}
Category: {category}
Root Cause: {root_cause}
Confidence Score: {confidence} ({confidence_label})
Escalation Level: {escalation_level}
Assigned Team: {assigned_team}

Log Errors:
{log_errors}

Evidence:
{evidence}

Instructions:
1. Write a concise escalation summary under 100 words.
2. Explain why automated resolution was insufficient.
3. Tell the assigned team what to investigate first.
4. Respond ONLY in the following JSON format:
{format_instructions}
"""


class EscalationOutput(BaseModel):
    """Pydantic schema enforcing structured JSON output from the Escalation Agent."""

    status: str = Field(..., description="'Escalated' or 'Resolved'")
    escalation_required: bool = Field(..., description="True when human escalation is triggered")
    escalation_reason: str = Field(..., description="Specific trigger condition explanation")
    escalation_level: str = Field(..., description="L1, L2, or L3")
    escalation_summary: str = Field(..., description="Concise summary under 100 words")
    assigned_team: str = Field(..., description="Target engineering team")
    priority: str = Field(..., description="Critical, High, or Medium")
    artifacts: Dict[str, Any] = Field(default_factory=dict, description="Handoff artifacts")
    recommended_actions: List[str] = Field(default_factory=list, description="Immediate next actions")
    timestamp: str = Field(..., description="ISO 8601 UTC timestamp")


def check_escalation_triggers(
    confidence: float,
    confidence_label: str,
    critical_issues: List[str],
    similar_incidents: List[Dict[str, Any]],
    confidence_threshold: float = CONFIDENCE_THRESHOLD,
    critical_auto_escalate: bool = CRITICAL_ISSUE_AUTO_ESCALATE,
) -> Tuple[bool, List[str]]:
    """Evaluate all 4 escalation trigger conditions and return trigger reasons.

    Conditions:
        a. confidence < CONFIDENCE_THRESHOLD
        b. confidence_label == 'Low'
        c. CRITICAL_ISSUE_AUTO_ESCALATE is True and critical_issues is non-empty
        d. similar_incidents list is empty

    Returns:
        Tuple of (should_escalate bool, list of triggered condition explanations).
    """
    reasons: List[str] = []

    if confidence < confidence_threshold:
        reasons.append(
            f"Confidence score of {confidence:.2f} is below the required threshold of {confidence_threshold:.2f}."
        )
    if str(confidence_label).strip().lower() == "low":
        reasons.append("Confidence label is Low, indicating insufficient evidence for automated resolution.")
    if critical_auto_escalate and len(critical_issues) > 0:
        reasons.append(
            f"Detected {len(critical_issues)} CRITICAL log issue(s) requiring mandatory human intervention."
        )
    if len(similar_incidents) == 0:
        reasons.append("No similar historical incidents found in the knowledge base.")

    if reasons:
        logger.info("Escalation triggered due to: %s", " | ".join(reasons))
    else:
        logger.info("No escalation triggers met (confidence=%.2f, label=%s).", confidence, confidence_label)

    return len(reasons) > 0, reasons


def _build_local_llm(model_name: str = DEFAULT_ESCALATION_LLM) -> Any:
    """Instantiate local HuggingFace pipeline for escalation summary generation."""
    from langchain_huggingface import HuggingFacePipeline
    from transformers import AutoModelForCausalLM, AutoModelForSeq2SeqLM, AutoTokenizer, pipeline

    tokenizer = AutoTokenizer.from_pretrained(model_name)
    if "t5" in model_name.lower() or "bart" in model_name.lower():
        model = AutoModelForSeq2SeqLM.from_pretrained(model_name)
        pipe = pipeline("text2text-generation", model=model, tokenizer=tokenizer, max_new_tokens=384)
    else:
        model = AutoModelForCausalLM.from_pretrained(model_name, device_map="auto")
        pipe = pipeline(
            "text-generation",
            model=model,
            tokenizer=tokenizer,
            max_new_tokens=384,
            return_full_text=False,
        )
    return HuggingFacePipeline(pipeline=pipe)


def _trim_under_100_words(text: str) -> str:
    """Ensure escalation summary stays strictly under 100 words."""
    words = text.split()
    if len(words) <= 95:
        return text.strip()
    return " ".join(words[:95]).rstrip(".,;:") + "."


def evaluate_escalation(
    payload: Dict[str, Any],
    llm: Optional[Any] = None,
    use_llm: bool = True,
    confidence_threshold: float = CONFIDENCE_THRESHOLD,
    critical_auto_escalate: bool = CRITICAL_ISSUE_AUTO_ESCALATE,
) -> Dict[str, Any]:
    """Evaluate escalation criteria and produce either a Resolved status or full EscalationOutput.

    Args:
        payload: Full incident context dictionary.
        llm: Optional injected LangChain LLM.
        use_llm: Whether to invoke local HuggingFace LLM for summary refinement.
        confidence_threshold: Override threshold (default 0.80).
        critical_auto_escalate: Override critical auto-escalation flag.

    Returns:
        Dictionary with {"status": "Resolved", "escalation_required": False} when no
        escalation is needed, or a full validated EscalationOutput dict when triggered.
    """
    confidence = float(payload.get("confidence", 0.0))
    confidence_label = str(payload.get("confidence_label", "Low"))
    category = str(payload.get("category", "General"))
    log_analysis = payload.get("log_analysis", {}) or {}
    critical_issues = list(log_analysis.get("critical_issues", []))
    similar_incidents = list(payload.get("similar_incidents", []))

    triggered, reasons = check_escalation_triggers(
        confidence=confidence,
        confidence_label=confidence_label,
        critical_issues=critical_issues,
        similar_incidents=similar_incidents,
        confidence_threshold=confidence_threshold,
        critical_auto_escalate=critical_auto_escalate,
    )

    if not triggered:
        return {"status": "Resolved", "escalation_required": False}

    routing = route_escalation_level(confidence, category, critical_issues)
    escalation_level = routing["escalation_level"]
    assigned_team = routing["assigned_team"]
    priority = calculate_priority(confidence, critical_issues, similar_incidents)
    artifacts = build_escalation_artifacts(payload)
    recommended_actions = generate_recommended_actions(
        escalation_level=escalation_level,
        assigned_team=assigned_team,
        category=category,
        critical_issues=critical_issues,
        confidence=confidence,
    )
    escalation_reason = " ".join(reasons)
    timestamp = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")

    default_summary = _trim_under_100_words(
        f"{payload.get('ticket', 'Incident reported')}. Root cause identified as "
        f"'{payload.get('root_cause', 'unverified failure')}' with {confidence_label.lower()} confidence "
        f"({confidence:.2f}). Automated resolution is not safe because {reasons[0].lower()} "
        f"{assigned_team} ({escalation_level}) should inspect log errors and recent changes first."
    )

    if use_llm:
        parser = PydanticOutputParser(pydantic_object=EscalationOutput)
        prompt = PromptTemplate(
            template=ESCALATION_PROMPT_TEMPLATE,
            input_variables=[
                "ticket",
                "category",
                "root_cause",
                "confidence",
                "confidence_label",
                "escalation_level",
                "assigned_team",
                "log_errors",
                "evidence",
            ],
            partial_variables={"format_instructions": parser.get_format_instructions()},
        )
        try:
            active_llm = llm or _build_local_llm()
            chain = LLMChain(llm=active_llm, prompt=prompt)
            raw_output = chain.run(
                ticket=str(payload.get("ticket", "")),
                category=category,
                root_cause=str(payload.get("root_cause", "")),
                confidence=f"{confidence:.2f}",
                confidence_label=confidence_label,
                escalation_level=escalation_level,
                assigned_team=assigned_team,
                log_errors="\n".join(f"- {e}" for e in artifacts["log_errors"]) or "None",
                evidence="\n".join(f"- {ev}" for ev in artifacts["evidence"]) or "None",
            )

            parsed: Optional[EscalationOutput] = None
            for attempt in range(2):
                try:
                    parsed = parser.parse(raw_output)
                    break
                except (ValidationError, ValueError, json.JSONDecodeError) as parse_err:
                    logger.warning("Escalation parse attempt %d failed: %s", attempt + 1, parse_err)
                    if attempt == 0:
                        retry_prompt = PromptTemplate(
                            template=(
                                "Repair this invalid output into strict JSON matching the schema.\n"
                                "Output:\n{bad_output}\n\nSchema:\n{format_instructions}\nJSON:"
                            ),
                            input_variables=["bad_output"],
                            partial_variables={"format_instructions": parser.get_format_instructions()},
                        )
                        raw_output = LLMChain(llm=active_llm, prompt=retry_prompt).run(bad_output=raw_output)

            if parsed is not None:
                default_summary = _trim_under_100_words(parsed.escalation_summary)
        except Exception as exc:
            logger.warning("Escalation LLM summary failed (%s); using deterministic summary.", exc)

    validated = EscalationOutput(
        status="Escalated",
        escalation_required=True,
        escalation_reason=escalation_reason,
        escalation_level=escalation_level,
        escalation_summary=default_summary,
        assigned_team=assigned_team,
        priority=priority,
        artifacts=artifacts,
        recommended_actions=recommended_actions,
        timestamp=timestamp,
    )
    logger.info(
        "Escalation report generated: level=%s, team=%s, priority=%s",
        validated.escalation_level,
        validated.assigned_team,
        validated.priority,
    )
    return validated.model_dump()


def _escalation_tool_func(input_json: str) -> str:
    """LangChain Tool wrapper accepting JSON string input and returning EscalationOutput JSON."""
    payload = json.loads(input_json)
    result = evaluate_escalation(payload)
    return json.dumps(result, indent=2)


escalation_tool = Tool(
    name="escalation_tool",
    description=(
        "Triggers escalation when incident confidence is below threshold or critical issues "
        "are detected. Determines escalation level, assigned team, priority, and generates "
        "a structured escalation report with artifacts."
    ),
    func=_escalation_tool_func,
)


def main() -> None:
    """Demonstrate both escalated (confidence=0.65) and non-escalated (confidence=0.90) runs."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    escalated_sample = {
        "ticket": "VPN not connecting after system update",
        "category": "Network",
        "log_analysis": {
            "errors": [
                "VPN handshake failed: authentication error",
                "Connection timeout: unable to reach VPN server",
            ],
            "critical_issues": [],
            "warnings": ["High memory usage detected: 87%"],
            "top_issue": "VPN handshake failed: authentication error",
        },
        "root_cause": "VPN authentication service unavailable due to failed update rollout",
        "confidence": 0.65,
        "confidence_label": "Medium",
        "evidence": [
            "Log error: VPN handshake failed: authentication error",
            "Log error: Connection timeout: unable to reach VPN server",
        ],
        "similar_incidents": [
            {
                "incident_description": "VPN timeout after office hours",
                "root_cause": "VPN authentication service down",
                "resolution": "Restart VPN auth service",
                "category": "Network",
                "similarity_score": 0.62,
            }
        ],
        "solution": "Restart VPN auth service and monitor",
        "steps": ["Step 1: SSH into VPN server", "Step 2: Restart vpn-auth service"],
    }
    esc_out = evaluate_escalation(escalated_sample, use_llm=False)
    logger.info("Escalated Case Output:\n%s", json.dumps(esc_out, indent=2))

    resolved_sample = dict(escalated_sample)
    resolved_sample["confidence"] = 0.90
    resolved_sample["confidence_label"] = "High"
    res_out = evaluate_escalation(resolved_sample, use_llm=False)
    logger.info("Non-Escalation Case Output:\n%s", json.dumps(res_out, indent=2))


if __name__ == "__main__":
    main()
