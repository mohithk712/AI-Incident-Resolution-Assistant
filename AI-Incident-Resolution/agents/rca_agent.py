"""Production Root Cause Analysis (RCA) Agent using LangChain and local HuggingFace LLM."""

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

from utils.rca_utils import build_evidence_list, calculate_confidence_score

logger = logging.getLogger(__name__)

DEFAULT_RCA_LLM = os.getenv("RCA_LLM_MODEL", "google/flan-t5-base")

RCA_PROMPT_TEMPLATE = """You are an expert IT incident analyst performing Root Cause Analysis.

Ticket Description: {ticket}
Category: {category}

Log Errors Detected:
{log_errors}

Top Critical Issue:
{top_issue}

Similar Historical Incidents:
{similar_incidents}

Instructions:
1. Analyze all provided evidence carefully.
2. Reason step by step before concluding.
3. Identify the most likely root cause.
4. Estimate your confidence level between 0.0 and 1.0.
5. List all evidence that supports your conclusion.
6. Respond ONLY in the following JSON format:
{format_instructions}
"""


class RCAOutput(BaseModel):
    """Pydantic schema enforcing structured JSON output from the RCA Agent."""

    root_cause: str = Field(..., description="Most likely technical root cause of the incident")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Calibrated confidence score [0, 1]")
    confidence_label: str = Field(..., description="High, Medium, or Low")
    evidence: List[str] = Field(default_factory=list, description="Supporting evidence items")
    reasoning: str = Field(..., description="Step-by-step analytical reasoning")
    category: str = Field(..., description="Incident category")


def _build_local_llm(model_name: str = DEFAULT_RCA_LLM) -> Any:
    """Instantiate a free local HuggingFace pipeline wrapped for LangChain."""
    from langchain_huggingface import HuggingFacePipeline
    from transformers import AutoModelForCausalLM, AutoModelForSeq2SeqLM, AutoTokenizer, pipeline

    logger.info("Loading local HuggingFace LLM for RCA: %s", model_name)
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


def _format_prompt_inputs(payload: Dict[str, Any]) -> Dict[str, str]:
    """Serialize structured RCA inputs into clean prompt template variables."""
    log_analysis = payload.get("log_analysis", {}) or {}
    errors = list(log_analysis.get("critical_issues", [])) + list(log_analysis.get("errors", []))
    log_errors_str = "\n".join(f"- {err}" for err in errors) if errors else "None detected"

    top_issue = str(log_analysis.get("top_issue", "None detected"))
    similar_incidents = payload.get("similar_incidents", []) or []
    if similar_incidents:
        similar_str = "\n".join(
            f"- {inc.get('incident_description', '')} | Root Cause: {inc.get('root_cause', '')} "
            f"| Resolution: {inc.get('resolution', '')} (similarity: {inc.get('similarity_score', 0.0):.2f})"
            for inc in similar_incidents
        )
    else:
        similar_str = "No similar historical incidents found."

    return {
        "ticket": str(payload.get("ticket", "")),
        "category": str(payload.get("category", "General")),
        "log_errors": log_errors_str,
        "top_issue": top_issue,
        "similar_incidents": similar_str,
    }


def _synthesize_fallback_rca(
    payload: Dict[str, Any],
    evidence: List[str],
) -> RCAOutput:
    """Construct a deterministic structured RCAOutput when local LLM JSON parsing fails."""
    category = str(payload.get("category", "General"))
    log_analysis = payload.get("log_analysis", {}) or {}
    similar_incidents = payload.get("similar_incidents", []) or []
    top_issue = str(log_analysis.get("top_issue", "")).strip()

    if similar_incidents:
        best = max(similar_incidents, key=lambda x: float(x.get("similarity_score", 0.0)))
        top_sim = float(best.get("similarity_score", 0.0))
        root_cause = (
            f"{best.get('root_cause', 'Service failure')} "
            f"(corroborated by observed error: {top_issue or payload.get('ticket', '')})"
        )
        llm_self_conf = min(0.95, max(0.55, top_sim))
        reasoning = (
            f"Matched observed symptoms against historical incident '{best.get('incident_description', '')}' "
            f"with similarity {top_sim:.2f} alongside {len(log_analysis.get('errors', []))} log error(s)."
        )
    else:
        root_cause = (
            f"Unindexed {category} service disruption indicated by: "
            f"{top_issue or payload.get('ticket', 'unknown failure')}"
        )
        llm_self_conf = 0.45
        reasoning = (
            "No close historical incident match was found in the FAISS knowledge base; "
            "root cause inferred solely from ticket context and raw log signals."
        )

    confidence, label = calculate_confidence_score(similar_incidents, log_analysis, llm_self_conf)
    return RCAOutput(
        root_cause=root_cause,
        confidence=confidence,
        confidence_label=label,
        evidence=evidence,
        reasoning=reasoning,
        category=category,
    )


def analyze_root_cause(
    payload: Dict[str, Any],
    llm: Optional[Any] = None,
    use_llm: bool = True,
) -> Dict[str, Any]:
    """Perform structured Root Cause Analysis combining ticket, logs, and similar incidents.

    Args:
        payload: Full input dict with ticket, category, log_analysis, and similar_incidents.
        llm: Optional pre-initialized LangChain LLM instance (useful for testing/injection).
        use_llm: If True, invoke LangChain LLMChain with retry-on-parse-failure.

    Returns:
        Validated RCAOutput serialized as a Python dictionary.
    """
    log_analysis = payload.get("log_analysis", {}) or {}
    similar_incidents = payload.get("similar_incidents", []) or []
    category = str(payload.get("category", "General"))
    evidence = build_evidence_list(log_analysis, similar_incidents)

    parser = PydanticOutputParser(pydantic_object=RCAOutput)
    prompt = PromptTemplate(
        template=RCA_PROMPT_TEMPLATE,
        input_variables=["ticket", "category", "log_errors", "top_issue", "similar_incidents"],
        partial_variables={"format_instructions": parser.get_format_instructions()},
    )

    if use_llm:
        try:
            active_llm = llm or _build_local_llm()
            chain = LLMChain(llm=active_llm, prompt=prompt)
            prompt_vars = _format_prompt_inputs(payload)

            raw_output = chain.run(**prompt_vars)
            parsed: Optional[RCAOutput] = None
            for attempt in range(2):
                try:
                    parsed = parser.parse(raw_output)
                    break
                except (ValidationError, ValueError, json.JSONDecodeError) as parse_err:
                    logger.warning("RCA parse attempt %d failed: %s", attempt + 1, parse_err)
                    if attempt == 0:
                        correction_prompt = PromptTemplate(
                            template=(
                                "Fix the following invalid output into valid JSON matching the schema.\n"
                                "Previous Output:\n{bad_output}\n\n"
                                "Schema:\n{format_instructions}\n"
                                "Respond ONLY with valid JSON:"
                            ),
                            input_variables=["bad_output"],
                            partial_variables={"format_instructions": parser.get_format_instructions()},
                        )
                        retry_chain = LLMChain(llm=active_llm, prompt=correction_prompt)
                        raw_output = retry_chain.run(bad_output=raw_output)

            if parsed is not None:
                calibrated_conf, calibrated_label = calculate_confidence_score(
                    similar_incidents=similar_incidents,
                    log_analysis=log_analysis,
                    llm_self_confidence=parsed.confidence,
                )
                merged_evidence = list(dict.fromkeys(evidence + list(parsed.evidence)))
                validated = RCAOutput(
                    root_cause=parsed.root_cause,
                    confidence=calibrated_conf,
                    confidence_label=calibrated_label,
                    evidence=merged_evidence,
                    reasoning=parsed.reasoning,
                    category=category,
                )
                logger.info(
                    "RCA complete via LLM: confidence=%.4f (%s)",
                    validated.confidence,
                    validated.confidence_label,
                )
                return validated.model_dump()
        except Exception as exc:
            logger.warning("Local LLM invocation failed (%s); falling back to structured synthesizer.", exc)

    fallback = _synthesize_fallback_rca(payload, evidence)
    logger.info("RCA complete via structured synthesizer: confidence=%.4f (%s)", fallback.confidence, fallback.confidence_label)
    return fallback.model_dump()


def _rca_tool_func(input_json: str) -> str:
    """LangChain Tool wrapper accepting JSON string input and returning RCAOutput JSON."""
    payload = json.loads(input_json)
    result = analyze_root_cause(payload)
    return json.dumps(result, indent=2)


rca_tool = Tool(
    name="rca_tool",
    description=(
        "Performs root cause analysis by combining ticket details, log errors, and similar "
        "historical incidents. Returns structured RCA with confidence score and evidence."
    ),
    func=_rca_tool_func,
)


def main() -> None:
    """Run sample Root Cause Analysis and log full RCAOutput JSON."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    sample_input = {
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
    output = analyze_root_cause(sample_input, use_llm=False)
    logger.info("Sample RCA Output:\n%s", json.dumps(output, indent=2))


if __name__ == "__main__":
    main()
