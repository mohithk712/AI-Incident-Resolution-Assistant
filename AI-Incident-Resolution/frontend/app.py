"""Main Streamlit Home page for the AI Incident Resolution Assistant."""

from __future__ import annotations

import sys
from pathlib import Path

import streamlit as st

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from frontend.components.metrics_card import render_metrics_card
from frontend.components.sidebar import init_session_state, render_sidebar

st.set_page_config(
    page_title="AI Incident Resolution Assistant",
    page_icon="🤖",
    layout="wide",
    initial_sidebar_state="expanded",
)


def load_mermaid_diagram() -> str:
    """Read the LangGraph Mermaid workflow diagram from workflows/incident_graph.mmd."""
    mmd_path = PROJECT_ROOT / "workflows" / "incident_graph.mmd"
    if mmd_path.exists():
        return mmd_path.read_text(encoding="utf-8")
    return "graph TD\n  START --> classify_ticket --> generate_final_report --> END"


def main() -> None:
    """Render the Home dashboard with KPIs, LangGraph architecture, and navigation guide."""
    init_session_state()
    render_sidebar()

    st.title("AI Incident Resolution Assistant")
    st.subheader("Powered by LangGraph + RAG + ML")

    history = st.session_state.get("incident_history", [])
    total_analyzed = len(history)
    auto_resolved = sum(1 for item in history if item.get("status") == "Resolved")
    escalated = sum(1 for item in history if item.get("status") == "Escalated")
    avg_confidence = (
        sum(float(item.get("rca_confidence", 0.0)) for item in history) / total_analyzed
        if total_analyzed > 0
        else 0.0
    )

    col1, col2, col3, col4 = st.columns(4)
    with col1:
        render_metrics_card("Total Incidents Analyzed", total_analyzed, color="#3B82F6")
    with col2:
        render_metrics_card("Auto-Resolved", auto_resolved, color="#10B981")
    with col3:
        render_metrics_card("Escalated", escalated, color="#EF4444")
    with col4:
        render_metrics_card("Average Confidence Score", f"{avg_confidence:.0%}", color="#F59E0B")

    st.divider()

    left_col, right_col = st.columns([3, 2])
    with left_col:
        st.markdown("### LangGraph Multi-Agent Orchestration Pipeline")
        mermaid_code = load_mermaid_diagram()
        st.code(mermaid_code, language="mermaid")
        st.caption("Parallel fan-out executes FAISS Retrieval and Log Analysis concurrently before RCA.")

    with right_col:
        st.markdown("### Workflow Guide")
        st.markdown(
            """
            1. **Submit Ticket** — Enter incident description, priority, and optional category override.
            2. **Upload Logs** — Upload `.txt`/`.log` telemetry or paste raw log streams for instant severity preview.
            3. **Run Analysis** — Execute the 7-node LangGraph workflow with live step tracing.
            4. **View Report** — Inspect RCA evidence, confidence bars, actionable steps or escalation routing, and download JSON/PDF.
            5. **Incident History** — Filter, search, and audit past incident runs.
            """
        )
        if st.button("Start New Incident Ticket →", type="primary", use_container_width=True):
            st.switch_page("pages/01_submit_ticket.py")


if __name__ == "__main__":
    main()
