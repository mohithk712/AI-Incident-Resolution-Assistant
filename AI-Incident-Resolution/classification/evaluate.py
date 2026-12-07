"""Model evaluation, reporting, and comparison utilities for ticket classification."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    precision_recall_fscore_support,
)

logger = logging.getLogger(__name__)


def evaluate_model(
    model_name: str,
    y_true: np.ndarray,
    y_pred: np.ndarray,
    class_names: List[str],
    cv_f1_mean: Optional[float] = None,
    output_dir: Optional[Path] = None,
) -> Dict[str, Any]:
    """Compute and log full classification metrics for a single trained model.

    Args:
        model_name: Human-readable model identifier.
        y_true: Ground-truth encoded labels.
        y_pred: Predicted encoded labels.
        class_names: Ordered category label names.
        cv_f1_mean: Optional 5-fold cross-validation weighted F1 score.
        output_dir: Optional directory to save JSON metrics and confusion matrix.

    Returns:
        Dictionary containing accuracy, weighted precision/recall/f1, confusion matrix,
        and classification report.
    """
    accuracy = float(accuracy_score(y_true, y_pred))
    precision, recall, f1, _ = precision_recall_fscore_support(
        y_true, y_pred, average="weighted", zero_division=0
    )
    labels = list(range(len(class_names)))
    cm = confusion_matrix(y_true, y_pred, labels=labels)
    report_str = classification_report(
        y_true,
        y_pred,
        labels=labels,
        target_names=class_names,
        zero_division=0,
    )
    report_dict = classification_report(
        y_true,
        y_pred,
        labels=labels,
        target_names=class_names,
        output_dict=True,
        zero_division=0,
    )

    metrics: Dict[str, Any] = {
        "model": model_name,
        "accuracy": round(accuracy, 4),
        "precision": round(float(precision), 4),
        "recall": round(float(recall), 4),
        "f1_score": round(float(f1), 4),
        "cv_f1_mean": round(float(cv_f1_mean), 4) if cv_f1_mean is not None else None,
        "confusion_matrix": cm.tolist(),
        "classification_report": report_dict,
    }

    logger.info(
        "%s -> Accuracy: %.4f | Precision: %.4f | Recall: %.4f | F1 (weighted): %.4f",
        model_name,
        metrics["accuracy"],
        metrics["precision"],
        metrics["recall"],
        metrics["f1_score"],
    )
    logger.info("Classification Report (%s):\n%s", model_name, report_str)
    logger.info("Confusion Matrix (%s):\n%s", model_name, cm)

    if output_dir is not None:
        out_path = Path(output_dir)
        out_path.mkdir(parents=True, exist_ok=True)
        safe_name = model_name.lower().replace(" ", "_")
        metrics_file = out_path / f"{safe_name}_metrics.json"
        metrics_file.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
        logger.info("Saved evaluation report for %s to %s", model_name, metrics_file)

    return metrics


def compare_models(
    results: List[Dict[str, Any]],
    output_dir: Optional[Path] = None,
) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    """Build a model comparison table and identify the best model by weighted F1-Score.

    Args:
        results: List of evaluation metric dicts returned by evaluate_model().
        output_dir: Optional directory to save comparison summary CSV.

    Returns:
        Tuple of (sorted comparison DataFrame, best model result dict).

    Raises:
        ValueError: If results list is empty.
    """
    if not results:
        raise ValueError("Cannot compare models: results list is empty.")

    rows = [
        {
            "Model": item["model"],
            "Accuracy": item["accuracy"],
            "Precision": item["precision"],
            "Recall": item["recall"],
            "F1-Score": item["f1_score"],
            "5-Fold CV F1": item.get("cv_f1_mean"),
        }
        for item in results
    ]

    summary_df = (
        pd.DataFrame(rows)
        .sort_values(by=["F1-Score", "Accuracy"], ascending=False)
        .reset_index(drop=True)
    )
    best_model_name = str(summary_df.iloc[0]["Model"])
    best_result = next(item for item in results if item["model"] == best_model_name)

    logger.info("\n=== Model Comparison Summary ===\n%s", summary_df.to_string(index=False))
    logger.info(
        "Best model selected by F1-Score: %s (F1=%.4f, Accuracy=%.4f)",
        best_result["model"],
        best_result["f1_score"],
        best_result["accuracy"],
    )

    if output_dir is not None:
        out_path = Path(output_dir)
        out_path.mkdir(parents=True, exist_ok=True)
        summary_csv = out_path / "model_comparison.csv"
        summary_df.to_csv(summary_csv, index=False)
        logger.info("Saved model comparison table to %s", summary_csv)

    return summary_df, best_result
