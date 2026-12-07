"""Production Solution Recommendation Agent using two-step RAG + LangChain strategy."""

from __future__ import annotations

import json
import logging
import os
from typing import Any, Dict, List, Optional

from langchain.chains import LLMChain
from langchain_core.output_parsers import PydanticOutputParser
from langchain_core.prompts import PromptTemplate
from langchain_core.tools import Tool
from pydantic import BaseModel, Field, ValidationError

from utils.solution_utils import (
    build_solution_source_label,
    extract_best_historical_resolution,
    format_steps,
)

logger = logging.getLogger(__name__)

DEFAULT_SOLUTION_LLM = os.getenv("SOLUTION_LLM_MODEL", "google/flan-t5-base")
HISTORICAL_MATCH_THRESHOLD = 0.85

SOLUTION_PROMPT_TEMPLATE = """You are an expert IT incident resolution engineer.

Ticket Description: {ticket}
Category: {category}

Identified Root Cause:
{root_cause}

Supporting Evidence:
{evidence}

Historical Resolution (from similar past incident):
{historical_resolution}

Instructions:
1. Based on the root cause and historical resolution, generate a clear solution.
2. Break the solution into numbered actionable steps.
3. Suggest at least 3 preventive measures to avoid recurrence.
4. Explain your reasoning.
5. Respond ONLY in the following JSON format:
{format_instructions}
"""


class SolutionOutput(BaseModel):
    """Pydantic schema enforcing structured JSON output from the Solution Agent."""

    solution: str = Field(..., description="Executive remediation summary")
    steps: List[str] = Field(default_factory=list, description="Actionable numbered remediation steps")
    reasoning: str = Field(..., description="Why this resolution addresses the root cause")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Confidence score carried from RCA")
    confidence_label: str = Field(..., description="High, Medium, or Low")
    source: str = Field(..., description="Provenance label (historical match + LLM reasoning)")
    preventive_measures: List[str] = Field(
        default_factory=list,
        description="At least 3 preventive measures to avoid recurrence",
    )


def _build_local_llm(model_name: str = DEFAULT_SOLUTION_LLM) -> Any:
    """Load free local HuggingFace LLM for LangChain solution generation."""
    from langchain_huggingface import HuggingFacePipeline
    from transformers import AutoModelForCausalLM, AutoModelForSeq2SeqLM, AutoTokenizer, pipeline

    logger.info("Loading local HuggingFace LLM for Solution Agent: %s", model_name)
    tokenizer = AutoTokenizer.from_pretrained(model_name)
    if "t5" in model_name.lower() or "bart" in model_name.lower():
        model = AutoModelForSeq2SeqLM.from_pretrained(model_name)
        pipe = pipeline("text2text-generation", model=model, tokenizer=tokenizer, max_new_tokens=512)
    else:
        model = AutoModelForCausalLM.from_pretrained(model_name, device_map="auto")
        pipe = pipeline(
            "text-generation",
            model=model,
            tokenizer=tokenizer,
            max_new_tokens=512,
            return_full_text=False,
        )
    return HuggingFacePipeline(pipeline=pipe)


def _synthesize_fallback_solution(
    payload: Dict[str, Any],
    historical_resolution: str,
    top_similarity: float,
    source_label: str,
) -> SolutionOutput:
    """Build deterministic high-quality resolution plan when local LLM output is unavailable."""
    category = str(payload.get("category", "General"))
    root_cause = str(payload.get("root_cause", "Identified service disruption"))
    confidence = float(payload.get("confidence", 0.85))
    confidence_label = str(payload.get("confidence_label", "High"))

    if top_similarity >= HISTORICAL_MATCH_THRESHOLD and historical_resolution:
        solution_text = (
            f"Apply verified historical remediation: {historical_resolution}. "
            f"Validate service health and confirm error rates return to baseline."
        )
        raw_steps = [
            f"Connect to the affected {category} service host and capture current service status",
            f"Execute primary remediation: {historical_resolution}",
            "Verify daemon/service health status and inspect fresh application logs for errors",
            "Run end-to-end user connectivity test from an affected client workstation",
            "If errors persist after remediation, roll back the most recent deployment or update package",
        ]
        reasoning = (
            f"Historical incident with {int(round(top_similarity * 100))}% similarity was resolved via "
            f"'{historical_resolution}'. Given the matching root cause ({root_cause}), this remediation "
            f"is recommended with {confidence_label.lower()} confidence."
        )
    else:
        solution_text = (
            f"Isolate the failing {category} component linked to '{root_cause}', apply targeted service "
            f"recovery, and monitor telemetry until error spikes clear."
        )
        raw_steps = [
            f"Inspect active {category} service health and recent configuration changes",
            f"Mitigate immediate root cause: {root_cause}",
            "Restart impacted service gracefully and verify dependency connectivity",
            "Confirm normal operation via synthetic probe and user validation",
        ]
        reasoning = (
            f"Generated remediation directly from identified root cause ({root_cause}) "
            f"and corroborating log evidence."
        )

    preventive_measures = [
        f"Schedule automated {category} synthetic health checks every 5 minutes with alert routing",
        "Add automated pre-flight validation and rollback scripts to the deployment pipeline",
        f"Configure Prometheus alerting thresholds for {category} failure signatures and daemon crashes",
    ]

    return SolutionOutput(
        solution=solution_text,
        steps=format_steps(raw_steps),
        reasoning=reasoning,
        confidence=round(min(1.0, max(0.0, confidence)), 4),
        confidence_label=confidence_label,
        source=source_label,
        preventive_measures=preventive_measures,
    )


def recommend_solution(
    payload: Dict[str, Any],
    llm: Optional[Any] = None,
    use_llm: bool = True,
) -> Dict[str, Any]:
    """Generate a structured, actionable resolution plan using the two-step strategy.

    Step 1: Check similar_incidents for high-confidence historical match (>= 0.85).
    Step 2: Enhance into actionable steps & preventive measures via LangChain LLMChain.

    Args:
        payload: Full input dict containing ticket, category, root_cause, confidence,
            confidence_label, evidence, and similar_incidents.
        llm: Optional injected LangChain LLM for testing.
        use_llm: Whether to call the local HuggingFace LLM.

    Returns:
        Validated SolutionOutput dictionary.
    """
    similar_incidents = payload.get("similar_incidents", []) or []
    historical_resolution, top_similarity = extract_best_historical_resolution(similar_incidents)
    source_label = build_solution_source_label(top_similarity)

    if top_similarity >= HISTORICAL_MATCH_THRESHOLD:
        logger.info(
            "Step 1 Historical Match hit (similarity=%.4f >= %.2f): '%s'",
            top_similarity,
            HISTORICAL_MATCH_THRESHOLD,
            historical_resolution,
        )
    else:
        logger.info(
            "Step 1 top similarity=%.4f below %.2f; relying primarily on LLM enhancement.",
            top_similarity,
            HISTORICAL_MATCH_THRESHOLD,
        )

    parser = PydanticOutputParser(pydantic_object=SolutionOutput)
    prompt = PromptTemplate(
        template=SOLUTION_PROMPT_TEMPLATE,
        input_variables=["ticket", "category", "root_cause", "evidence", "historical_resolution"],
        partial_variables={"format_instructions": parser.get_format_instructions()},
    )

    if use_llm:
        try:
            active_llm = llm or _build_local_llm()
            chain = LLMChain(llm=active_llm, prompt=prompt)
            evidence_list = payload.get("evidence", []) or []
            evidence_str = "\n".join(f"- {item}" for item in evidence_list) or "None provided"

            raw_output = chain.run(
                ticket=str(payload.get("ticket", "")),
                category=str(payload.get("category", "General")),
                root_cause=str(payload.get("root_cause", "")),
                evidence=evidence_str,
                historical_resolution=historical_resolution or "No close historical resolution found",
            )

            parsed: Optional[SolutionOutput] = None
            for attempt in range(2):
                try:
                    parsed = parser.parse(raw_output)
                    break
                except (ValidationError, ValueError, json.JSONDecodeError) as parse_err:
                    logger.warning("Solution parse attempt %d failed: %s", attempt + 1, parse_err)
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
                normalized = SolutionOutput(
                    solution=parsed.solution,
                    steps=format_steps(parsed.steps),
                    reasoning=parsed.reasoning,
                    confidence=round(float(payload.get("confidence", parsed.confidence)), 4),
                    confidence_label=str(payload.get("confidence_label", parsed.confidence_label)),
                    source=source_label,
                    preventive_measures=parsed.preventive_measures
                    if len(parsed.preventive_measures) >= 3
                    else parsed.preventive_measures
                    + [
                        "Add automated synthetic health checks and alerting",
                        "Implement pre-deployment smoke tests and rollback runbooks",
                        "Document remediation steps in the incident knowledge base",
                    ][: 3 - len(parsed.preventive_measures)],
                )
                logger.info("Solution generated via LLM with %d steps.", len(normalized.steps))
                return normalized.model_dump()
        except Exception as exc:
            logger.warning("Solution LLM invocation failed (%s); using structured synthesizer.", exc)

    fallback = _synthesize_fallback_solution(payload, historical_resolution, top_similarity, source_label)
    logger.info("Solution generated with %d steps (%s).", len(fallback.steps), fallback.source)
    return fallback.model_dump()


def _solution_tool_func(input_json: str) -> str:
    """LangChain Tool wrapper accepting JSON string input and returning SolutionOutput JSON."""
    payload = json.loads(input_json)
    result = recommend_solution(payload)
    return json.dumps(result, indent=2)


solution_tool = Tool(
    name="solution_tool",
    description=(
        "Generates a step-by-step resolution plan for an IT incident based on the identified "
        "root cause, supporting evidence, and historical incident matches. Returns structured "
        "solution with preventive measures."
    ),
    func=_solution_tool_func,
)


def main() -> None:
    """Run sample solution recommendation and log SolutionOutput JSON."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    sample_input = {
        "ticket": "VPN not connecting after system update",
        "category": "Network",
        "root_cause": "VPN authentication service is unavailable due to a failed update rollout causing the auth daemon to crash",
        "confidence": 0.87,
        "confidence_label": "High",
        "evidence": [
            "Log error: VPN handshake failed: authentication error",
            "Log error: Connection timeout: unable to reach VPN server",
            "Similar incident: VPN authentication service down (similarity: 0.91)",
        ],
        "similar_incidents": [
            {
                "incident_description": "VPN timeout after office hours",
                "root_cause": "VPN authentication service down",
                "resolution": "Restart VPN auth service",
                "category": "Network",
                "similarity_score": 0.91,
            }
        ],
    }
    output = recommend_solution(sample_input, use_llm=False)
    logger.info("Sample Solution Output:\n%s", json.dumps(output, indent=2))


if __name__ == "__main__":
    main()
