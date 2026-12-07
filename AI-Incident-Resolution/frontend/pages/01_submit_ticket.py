"""Page 2: Submit Incident Ticket with validation and quick-fill example chips."""

from __future__ import annotations

import sys
from pathlib import Path

import streamlit as st

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from frontend.components.sidebar import init_session_state, render_sidebar

st.set_page_config(
    page_title="Submit Ticket · AI Incident Resolution Assistant",
    page_icon="🤖",
    layout="wide",
    initial_sidebar_state="expanded",
)

EXAMPLE_TICKETS = [
    "VPN not connecting after system update",
    "Database queries slow across reporting dashboards",
    "Cannot login to portal after password rotation",
    "Email not syncing on Outlook desktop client",
]

CATEGORIES = [
    "Auto-Detect",
    "Network",
    "Database",
    "Authentication",
    "Hardware",
    "Email",
    "Application",
]

PRIORITIES = ["Low", "Medium", "High", "Critical"]


def main() -> None:
    """Render the Submit Incident Ticket page."""
    init_session_state()
    render_sidebar()

    st.title("Submit Incident Ticket")
    st.caption("Describe the IT incident below or pick an example ticket for instant testing.")

    if "ticket_draft_text" not in st.session_state:
        existing = st.session_state.get("current_ticket")
        st.session_state["ticket_draft_text"] = existing["description"] if existing else ""

    st.markdown("#### Quick Example Tickets")
    chip_cols = st.columns(len(EXAMPLE_TICKETS))
    for idx, sample_text in enumerate(EXAMPLE_TICKETS):
        with chip_cols[idx]:
            if st.button(sample_text, key=f"example_chip_{idx}", use_container_width=True):
                st.session_state["ticket_draft_text"] = sample_text
                st.rerun()

    st.divider()

    with st.form("submit_ticket_form"):
        description = st.text_area(
            "Ticket Description *",
            value=st.session_state["ticket_draft_text"],
            height=140,
            placeholder="Describe symptoms, affected systems, and recent changes (minimum 10 characters)...",
        )

        col1, col2, col3 = st.columns(3)
        with col1:
            category = st.selectbox("Category (Optional)", CATEGORIES, index=0)
        with col2:
            priority = st.selectbox("Priority", PRIORITIES, index=2)
        with col3:
            submitter = st.text_input("Submitter Name (Optional)", placeholder="e.g., Alex Rivera")

        submitted = st.form_submit_button("Save Incident Ticket", type="primary")

    if submitted:
        cleaned_desc = description.strip()
        if len(cleaned_desc) < 10:
            st.error("Ticket description must be at least 10 characters long.")
        else:
            ticket_record = {
                "description": cleaned_desc,
                "category": category,
                "priority": priority,
                "submitter": submitter.strip() or "Anonymous",
            }
            st.session_state["current_ticket"] = ticket_record
            st.session_state["ticket_draft_text"] = cleaned_desc
            st.success("Incident ticket saved to active session.")

    if st.session_state.get("current_ticket"):
        active = st.session_state["current_ticket"]
        with st.expander("Current Ticket Preview", expanded=True):
            st.json(active)
        if st.button("Proceed to Upload Logs →", type="primary"):
            st.switch_page("pages/02_upload_logs.py")


if __name__ == "__main__":
    main()
