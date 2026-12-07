"""Reusable metric KPI card component for Streamlit pages."""

from __future__ import annotations

from typing import Optional

import streamlit as st


def render_metrics_card(
    label: str,
    value: str | int | float,
    delta: Optional[str] = None,
    color: str = "#3B82F6",
) -> None:
    """Display a clean dark-themed KPI metric card with optional delta indicator.

    Args:
        label: Metric title displayed above the value.
        value: Primary formatted KPI value.
        delta: Optional change/subtitle delta text.
        color: Accent hex color for the top accent rule.
    """
    st.markdown(
        f"""
        <div style="
            background-color: #111827;
            border: 1px solid #1F2A40;
            border-top: 3px solid {color};
            border-radius: 8px;
            padding: 16px;
            margin-bottom: 8px;
        ">
            <div style="font-size: 0.82rem; color: #94A3B8; margin-bottom: 6px;">{label}</div>
            <div style="font-size: 1.75rem; font-weight: 700; color: #F8FAFC; font-variant-numeric: tabular-nums;">{value}</div>
            {f'<div style="font-size: 0.78rem; color: {color}; margin-top: 4px;">{delta}</div>' if delta else ''}
        </div>
        """,
        unsafe_allow_html=True,
    )
