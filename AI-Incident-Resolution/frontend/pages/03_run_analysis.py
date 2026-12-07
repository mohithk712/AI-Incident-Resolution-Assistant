"""Page 4: Execute the 7-node LangGraph Incident Resolution Workflow with live progress."""

from __future__ import annotations

import sys
import time
import traceback
from pathlib import Path

import streamlit as st

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from frontend.components.sidebar import init_session_state, render_sidebar
from observability.tracer import traced_run_incident_graph

st.set_page_config(
    page_title="Run Analysis · AI Incident Resolution Assistant",
    page_icon="🤖",
    layout="wide",
    initial_sidebar_state="expanded",
)

PIPELINE_STEPS = [
    (15, "Step 1: Classifying ticket..."),
    (35, "Step 2: Retrieving similar incidents..."),
    (50, "Step 3: Analyzing logs..."),
    (70, "Step 4: Generating root cause analysis..."),
    (85, "Step 5: Generating solution / checking escalation..."),
    (100, "Step 6: Building final report..."),
]


def main() -> None:
    """Render the Run Analysis page and invoke traced_run_incident_graph()."""
    init_session_state()
    render_sidebar()

    st.title("Running Incident Analysis")

    current_ticket = st.session_state.get("current_ticket")
    if not current_ticket or not current_ticket.get("description"):
        st.error("Please submit a ticket first before running incident analysis.")
        if st.button("Go to Submit Ticket", type="primary"):
            st.switch_page("pages/01_submit_ticket.py")
        return

    st.info(f"**Active Ticket:** {current_ticket['description']}")
    logs_text = st.session_state.get("current_logs", "")
    st.caption(f"Attached logs: {len(logs_text.splitlines())} line(s)")

    if st.button("Execute LangGraph Pipeline", type="primary"):
        progress_bar = st.progress(0)
        status_placeholder = st.empty()

        try:
            for pct, label in PIPELINE_STEPS[:-1]:
                with st.spinner(label):
                    status_placeholder.info(label)
                    progress_bar.progress(pct)
                    time.sleep(0.15)

            with st.spinner(PIPELINE_STEPS[-1][1]):
                status_placeholder.info(PIPELINE_STEPS[-1][1])
                report = traced_run_incident_graph(
                    ticket=current_ticket["description"],
                    logs=logs_text,
                )
                report["priority"] = current_ticket.get("priority", "High")
                progress_bar.progress(100)

            st.session_state["current_report"] = report
            st.session_state["incident_history"].insert(0, report)

            status_placeholder.empty()
            st.success(
                f"Analysis complete ({report.get('report_id')}) · Status: {report.get('status')} "
                f"· Execution time: {report.get('execution_time_seconds', 0.0):.2f}s"
            )
            if st.button("View Full Report →", type="primary"):
                st.switch_page("pages/04_view_report.py")

        except Exception as exc:
            st.error(f"Workflow execution failed: {exc}")
            with st.expander("Full Stack Trace"):
                st.code(traceback.format_exc(), language="python")

    elif st.session_state.get("current_report"):
        st.success("A completed report is available in session state.")
        if st.button("View Full Report →"):
            st.switch_page("pages/04_view_report.py")


if __name__ == "__main__":
    main()
