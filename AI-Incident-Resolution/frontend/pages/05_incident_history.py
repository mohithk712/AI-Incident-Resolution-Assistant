"""Page 6: Incident History with filtering, sorting, KPIs, and expandable details."""

from __future__ import annotations

import sys
from datetime import datetime
from pathlib import Path

import pandas as pd
import streamlit as st

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from frontend.components.report_card import render_report_card
from frontend.components.sidebar import init_session_state, render_sidebar

st.set_page_config(
    page_title="Incident History · AI Incident Resolution Assistant",
    page_icon="🤖",
    layout="wide",
    initial_sidebar_state="expanded",
)


def main() -> None:
    """Render filterable historical incident audit table and expandable details."""
    init_session_state()
    render_sidebar()

    st.title("Incident History")
    history = st.session_state.get("incident_history", [])

    if not history:
        st.info("No incident analyses recorded in this session yet.")
        if st.button("Submit First Ticket", type="primary"):
            st.switch_page("pages/01_submit_ticket.py")
        return

    total = len(history)
    resolved_count = sum(1 for r in history if r.get("status") == "Resolved")
    escalated_count = sum(1 for r in history if r.get("status") == "Escalated")
    avg_conf = sum(float(r.get("rca_confidence", 0.0)) for r in history) / total

    k1, k2, k3, k4 = st.columns(4)
    k1.metric("Total Incidents", total)
    k2.metric("Resolved", resolved_count)
    k3.metric("Escalated", escalated_count)
    k4.metric("Average Confidence", f"{avg_conf:.0%}")

    st.divider()

    categories = sorted({str(r.get("category", "General")) for r in history})
    f1, f2, f3 = st.columns(3)
    with f1:
        status_filter = st.selectbox("Filter by Status", ["All", "Resolved", "Escalated", "Failed"])
    with f2:
        category_filter = st.selectbox("Filter by Category", ["All"] + categories)
    with f3:
        date_range = st.date_input("Date Range Filter", value=())

    filtered = []
    for item in history:
        if status_filter != "All" and item.get("status") != status_filter:
            continue
        if category_filter != "All" and item.get("category") != category_filter:
            continue
        if isinstance(date_range, tuple) and len(date_range) == 2:
            ts_str = str(item.get("timestamp", ""))[:10]
            try:
                item_date = datetime.strptime(ts_str, "%Y-%m-%d").date()
                if not (date_range[0] <= item_date <= date_range[1]):
                    continue
            except ValueError:
                pass
        filtered.append(item)

    if not filtered:
        st.warning("No incidents match the selected filters.")
        return

    table_rows = [
        {
            "Report ID": r.get("report_id", ""),
            "Timestamp": r.get("timestamp", ""),
            "Ticket": (str(r.get("ticket", ""))[:65] + "...")
            if len(str(r.get("ticket", ""))) > 65
            else str(r.get("ticket", "")),
            "Category": r.get("category", ""),
            "Status": r.get("status", ""),
            "Confidence Score": round(float(r.get("rca_confidence", 0.0)), 4),
        }
        for r in filtered
    ]
    st.dataframe(pd.DataFrame(table_rows), use_container_width=True, hide_index=True)

    st.markdown("### Inspect Full Report")
    selected_id = st.selectbox(
        "Select a Report ID to inspect full details",
        [r.get("report_id", "") for r in filtered],
    )
    selected_report = next((r for r in filtered if r.get("report_id") == selected_id), None)
    if selected_report:
        render_report_card(selected_report)
        with st.expander("Full Incident Report JSON", expanded=True):
            st.json(selected_report)
        if st.button("Open in Report Viewer"):
            st.session_state["current_report"] = selected_report
            st.switch_page("pages/04_view_report.py")


if __name__ == "__main__":
    main()
