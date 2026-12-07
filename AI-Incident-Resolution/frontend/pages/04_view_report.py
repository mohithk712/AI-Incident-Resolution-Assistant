"""Page 5: View full structured Incident Analysis Report with JSON & PDF downloads."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any, Dict

import pandas as pd
import streamlit as st
from fpdf import FPDF

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from frontend.components.sidebar import init_session_state, render_sidebar

st.set_page_config(
    page_title="View Report · AI Incident Resolution Assistant",
    page_icon="🤖",
    layout="wide",
    initial_sidebar_state="expanded",
)


def generate_pdf_bytes(report: Dict[str, Any]) -> bytes:
    """Render a clean downloadable PDF summary of the final incident report."""
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 16)
    pdf.cell(0, 10, "AI Incident Resolution Report", new_x="LMARGIN", new_y="NEXT")

    pdf.set_font("Helvetica", "", 11)
    rows = [
        ("Report ID", str(report.get("report_id", ""))),
        ("Timestamp", str(report.get("timestamp", ""))),
        ("Status", str(report.get("status", ""))),
        ("Category", str(report.get("category", ""))),
        ("RCA Confidence", f"{float(report.get('rca_confidence', 0.0)):.2f} ({report.get('rca_confidence_label', '')})"),
        ("Ticket", str(report.get("ticket", ""))),
        ("Root Cause", str(report.get("root_cause", ""))),
    ]
    for label, val in rows:
        safe_val = val.encode("latin-1", "replace").decode("latin-1")
        pdf.multi_cell(0, 7, f"{label}: {safe_val}")

    if report.get("status") == "Resolved" and report.get("steps"):
        pdf.ln(4)
        pdf.set_font("Helvetica", "B", 12)
        pdf.cell(0, 8, "Resolution Steps", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 10)
        for step in report.get("steps", []):
            safe_step = str(step).encode("latin-1", "replace").decode("latin-1")
            pdf.multi_cell(0, 6, f"- {safe_step}")

    if report.get("status") == "Escalated" and report.get("escalation_details"):
        esc = report["escalation_details"]
        pdf.ln(4)
        pdf.set_font("Helvetica", "B", 12)
        pdf.cell(0, 8, "Escalation Details", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 10)
        pdf.multi_cell(
            0,
            6,
            f"Level: {esc.get('escalation_level')} | Team: {esc.get('assigned_team')} | Priority: {esc.get('priority')}",
        )
        safe_reason = str(esc.get("escalation_reason", "")).encode("latin-1", "replace").decode("latin-1")
        pdf.multi_cell(0, 6, f"Reason: {safe_reason}")

    return bytes(pdf.output())


def main() -> None:
    """Render all 8 structured sections of the Incident Analysis Report."""
    init_session_state()
    render_sidebar()

    st.title("Incident Analysis Report")
    report = st.session_state.get("current_report")

    if not report:
        st.warning("No incident report available yet. Submit a ticket and run analysis first.")
        if st.button("Go to Submit Ticket", type="primary"):
            st.switch_page("pages/01_submit_ticket.py")
        return

    # Section 1: Report Header
    h1, h2, h3 = st.columns([2, 2, 1])
    h1.metric("Report ID", report.get("report_id", "N/A"))
    h2.metric("Timestamp", report.get("timestamp", "N/A"))
    status = report.get("status", "Unknown")
    with h3:
        if status == "Resolved":
            st.success(f"Status: {status}")
        elif status == "Escalated":
            st.error(f"Status: {status}")
        else:
            st.warning(f"Status: {status}")

    st.divider()

    # Section 2: Ticket Summary
    with st.expander("Section 2 · Ticket Summary", expanded=True):
        c1, c2, c3 = st.columns([3, 1, 1])
        c1.markdown(f"**Ticket Description**\n\n{report.get('ticket', '')}")
        c2.metric(
            "Predicted Category",
            report.get("category", "Unknown"),
            delta=f"{float(report.get('classification_confidence', 0.0)):.0%} ML conf",
        )
        c3.metric("Priority", report.get("priority", "High"))

    # Section 3: Log Analysis Summary
    log_summary = report.get("log_summary", {})
    with st.expander("Section 3 · Log Analysis Summary", expanded=True):
        m1, m2, m3 = st.columns(3)
        m1.metric("Total Errors", log_summary.get("total_errors", 0))
        m2.metric("Total Warnings", log_summary.get("total_warnings", 0))
        m3.metric("Critical Issues", len(log_summary.get("critical_issues", [])))

        top_issue = log_summary.get("top_issue", "None detected")
        if log_summary.get("critical_issues") or log_summary.get("total_errors", 0) > 0:
            st.error(f"**Top Issue:** {top_issue}")
        else:
            st.info(f"**Top Issue:** {top_issue}")

        if log_summary.get("errors"):
            with st.expander("Full Error List"):
                for err in log_summary["errors"]:
                    st.markdown(f"- `{err}`")

    # Section 4: Similar Incidents Found
    with st.expander("Section 4 · Similar Historical Incidents (FAISS RAG)", expanded=True):
        similar = report.get("similar_incidents", [])
        if similar:
            df = pd.DataFrame(similar)[
                ["incident_description", "root_cause", "resolution", "similarity_score"]
            ]

            def _score_color(val: float) -> str:
                if val >= 0.85:
                    return "color: #10B981; font-weight: 600;"
                if val >= 0.60:
                    return "color: #F59E0B; font-weight: 600;"
                return "color: #EF4444; font-weight: 600;"

            styled = df.style.map(_score_color, subset=["similarity_score"])
            st.dataframe(styled, use_container_width=True, hide_index=True)
        else:
            st.warning("No similar historical incidents matched in the FAISS index.")

    # Section 5: Root Cause Analysis
    with st.expander("Section 5 · Root Cause Analysis", expanded=True):
        st.info(f"**Identified Root Cause:** {report.get('root_cause', 'N/A')}")
        conf = float(report.get("rca_confidence", 0.0))
        label = report.get("rca_confidence_label", "Low")
        p1, p2 = st.columns([3, 1])
        with p1:
            st.progress(min(1.0, max(0.0, conf)), text=f"RCA Confidence: {conf:.0%}")
        with p2:
            if label == "High":
                st.success(f"Confidence: {label}")
            elif label == "Medium":
                st.warning(f"Confidence: {label}")
            else:
                st.error(f"Confidence: {label}")

        st.markdown("**Supporting Evidence:**")
        for item in report.get("evidence", []):
            st.markdown(f"- {item}")

    # Section 6: Resolution (if Resolved)
    if status == "Resolved":
        with st.expander("Section 6 · Automated Resolution Plan", expanded=True):
            st.success(report.get("solution", ""))
            st.markdown("**Actionable Steps:**")
            for idx, step in enumerate(report.get("steps", []), start=1):
                st.markdown(f"{idx}. {step}")
            st.markdown("**Preventive Measures:**")
            for measure in report.get("preventive_measures", []):
                st.markdown(f"- {measure}")

    # Section 7: Escalation Details (if Escalated)
    if status == "Escalated" and report.get("escalation_details"):
        esc = report["escalation_details"]
        with st.expander("Section 7 · Escalation Details", expanded=True):
            st.warning(
                f"**Escalation Level:** {esc.get('escalation_level')}  |  "
                f"**Assigned Team:** {esc.get('assigned_team')}  |  "
                f"**Priority:** {esc.get('priority')}"
            )
            st.markdown(f"**Escalation Reason:** {esc.get('escalation_reason', '')}")
            st.markdown(f"**Summary:** {esc.get('escalation_summary', '')}")
            st.markdown("**Recommended Actions:**")
            for idx, act in enumerate(esc.get("recommended_actions", []), start=1):
                st.markdown(f"{idx}. {act}")
            with st.expander("Escalation Handoff Artifacts (JSON)"):
                st.json(esc.get("artifacts", {}))

    # Section 8: Download Report
    st.divider()
    d1, d2, d3 = st.columns(3)
    report_id = report.get("report_id", "report")
    with d1:
        st.download_button(
            label="Download JSON Report",
            data=json.dumps(report, indent=2),
            file_name=f"{report_id}.json",
            mime="application/json",
            use_container_width=True,
        )
    with d2:
        st.download_button(
            label="Download PDF Report",
            data=generate_pdf_bytes(report),
            file_name=f"{report_id}.pdf",
            mime="application/pdf",
            use_container_width=True,
        )
    with d3:
        if st.button("Copy Report ID", use_container_width=True):
            st.code(report_id)
            st.toast(f"Report ID {report_id} ready to copy.")


if __name__ == "__main__":
    main()
