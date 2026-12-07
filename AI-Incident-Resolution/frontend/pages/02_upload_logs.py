"""Page 3: Upload or Paste System Logs with real-time severity preview."""

from __future__ import annotations

import sys
from pathlib import Path

import streamlit as st

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from agents.log_agent import analyze_logs
from frontend.components.sidebar import init_session_state, render_sidebar

st.set_page_config(
    page_title="Upload Logs · AI Incident Resolution Assistant",
    page_icon="🤖",
    layout="wide",
    initial_sidebar_state="expanded",
)

SAMPLE_LOG_PATH = PROJECT_ROOT / "data" / "sample_logs.txt"


def load_sample_logs() -> str:
    """Return sample log contents from data/sample_logs.txt."""
    if SAMPLE_LOG_PATH.exists():
        return SAMPLE_LOG_PATH.read_text(encoding="utf-8")
    return (
        "2024-01-15 09:25:01 ERROR  Connection timeout: unable to reach VPN server\n"
        "2024-01-15 09:25:45 ERROR  VPN handshake failed: authentication error\n"
        "2024-01-15 09:27:00 WARNING  High memory usage detected: 87%\n"
        "2024-01-15 09:28:10 CRITICAL  System out of memory: OOM killer activated\n"
    )


def main() -> None:
    """Render the Upload System Logs page."""
    init_session_state()
    render_sidebar()

    st.title("Upload System Logs")
    st.caption("Attach a .txt/.log file or paste raw system logs to enrich root cause analysis.")

    btn_col, _ = st.columns([1, 3])
    with btn_col:
        if st.button("Load Sample Logs", use_container_width=True):
            st.session_state["current_logs"] = load_sample_logs()
            st.rerun()

    tab_upload, tab_paste = st.tabs(["Upload Log File (.txt / .log)", "Paste Raw Logs"])

    with tab_upload:
        uploaded_file = st.file_uploader("Select log file", type=["txt", "log"])
        if uploaded_file is not None:
            content = uploaded_file.read().decode("utf-8", errors="replace")
            st.session_state["current_logs"] = content
            st.success(f"Loaded '{uploaded_file.name}' ({len(content.splitlines())} lines).")

    with tab_paste:
        pasted = st.text_area(
            "Raw Log Stream",
            value=st.session_state.get("current_logs", ""),
            height=220,
            placeholder="2024-01-15 09:25:01 ERROR Connection timeout: unable to reach VPN server",
        )
        if st.button("Apply Pasted Logs"):
            st.session_state["current_logs"] = pasted
            st.success("Raw logs stored in active session.")

    current_logs = st.session_state.get("current_logs", "")

    if current_logs.strip():
        analysis = analyze_logs(current_logs)
        summary = analysis["summary"]

        c1, c2, c3, c4 = st.columns(4)
        c1.metric("Total Lines", len(current_logs.splitlines()))
        c2.metric("ERROR Count", summary["ERROR"])
        c3.metric("WARNING Count", summary["WARNING"])
        c4.metric("CRITICAL Count", summary["CRITICAL"])

        if summary["CRITICAL"] > 0:
            st.error(
                f"Critical alert: {summary['CRITICAL']} CRITICAL log entries detected! "
                f"Top issue: {analysis['top_issue']}"
            )

        preview_lines = "\n".join(current_logs.splitlines()[:20])
        with st.expander("Raw Log Preview (First 20 Lines)", expanded=True):
            st.code(preview_lines, language="log")
    else:
        st.warning("No logs provided yet. You may still proceed with empty logs, though RCA confidence may be lower.")

    if st.button("Proceed to Analysis →", type="primary"):
        st.switch_page("pages/03_run_analysis.py")


if __name__ == "__main__":
    main()
