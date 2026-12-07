"""Shared sidebar navigation and live session summary component for Streamlit."""

from __future__ import annotations

import streamlit as st


def init_session_state() -> None:
    """Initialize required Streamlit session state keys safely if absent."""
    defaults = {
        "current_ticket": None,
        "current_logs": "",
        "current_report": None,
        "incident_history": [],
    }
    for key, value in defaults.items():
        if key not in st.session_state:
            st.session_state[key] = value


def render_sidebar() -> None:
    """Render shared sidebar with brand mark, navigation guide, and live session status."""
    init_session_state()

    with st.sidebar:
        st.markdown("## 🤖 Incident AI")
        st.caption("LangGraph + FAISS RAG + ML Ops")
        st.divider()

        st.markdown("### Navigation")
        st.page_link("app.py", label="Home & Pipeline", icon="🏠")
        st.page_link("pages/01_submit_ticket.py", label="1. Submit Ticket", icon="🎫")
        st.page_link("pages/02_upload_logs.py", label="2. Upload Logs", icon="📄")
        st.page_link("pages/03_run_analysis.py", label="3. Run Analysis", icon="⚙️")
        st.page_link("pages/04_view_report.py", label="4. View Report", icon="📊")
        st.page_link("pages/05_incident_history.py", label="5. Incident History", icon="🗂️")

        st.divider()
        st.markdown("### Active Session")

        current_ticket = st.session_state.get("current_ticket")
        if current_ticket and isinstance(current_ticket, dict):
            desc = str(current_ticket.get("description", ""))
            short_desc = desc if len(desc) <= 48 else f"{desc[:45]}..."
            st.markdown(f"**Ticket:** {short_desc}")
            st.caption(f"Priority: {current_ticket.get('priority', 'Medium')}")
        else:
            st.caption("No active ticket submitted yet.")

        current_report = st.session_state.get("current_report")
        if current_report and isinstance(current_report, dict):
            status = current_report.get("status", "Unknown")
            report_id = current_report.get("report_id", "")
            if status == "Resolved":
                st.success(f"Last Report ({report_id}): Resolved")
            elif status == "Escalated":
                st.error(f"Last Report ({report_id}): Escalated")
            else:
                st.warning(f"Last Report ({report_id}): {status}")

        st.divider()
        st.caption("Built with LangGraph + LangChain + Streamlit")
