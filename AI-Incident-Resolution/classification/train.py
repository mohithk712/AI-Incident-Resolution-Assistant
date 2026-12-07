"""Model training, hyperparameter tuning, comparison, and artifact persistence."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Dict, Tuple

import joblib
import numpy as np
from lightgbm import LGBMClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from xgboost import XGBClassifier

from classification.evaluate import compare_models, evaluate_model
from classification.preprocess import (
    build_sentence_embeddings,
    build_tfidf_features,
    load_and_clean_data,
)

logger = logging.getLogger(__name__)


def train_and_select_best_model(
    data_path: Path,
    models_dir: Path,
    feature_mode: str = "tfidf",
    random_state: int = 42,
) -> Dict[str, Any]:
    """Train XGBoost, Random Forest, and LightGBM classifiers and persist the winner.

    Args:
        data_path: Path to tickets.csv dataset.
        models_dir: Output directory for serialized model and vectorizer artifacts.
        feature_mode: Either 'tfidf' (default) or 'embeddings'.
        random_state: Random seed for reproducibility.

    Returns:
        Dictionary summarizing trained models, comparison table, and saved artifact paths.
    """
    data_path = Path(data_path)
    models_dir = Path(models_dir)
    models_dir.mkdir(parents=True, exist_ok=True)

    df, label_encoder = load_and_clean_data(data_path)
    y = df["label_encoded"].to_numpy()
    class_names = label_encoder.classes_.tolist()

    vectorizer_path = models_dir / "tfidf_vectorizer.pkl"
    if feature_mode == "embeddings":
        X = build_sentence_embeddings(df["ticket_description"])
    else:
        X, _ = build_tfidf_features(
            df["cleaned_text"],
            vectorizer_save_path=vectorizer_path,
        )

    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.20,
        random_state=random_state,
        stratify=y,
    )
    logger.info("Train/Test split complete: train=%d, test=%d", len(X_train), len(X_test))

    min_class_samples = int(np.bincount(y_train).min())
    cv_splits = max(2, min(5, min_class_samples))
    cv = StratifiedKFold(n_splits=cv_splits, shuffle=True, random_state=random_state)

    trained_models: Dict[str, Any] = {}
    evaluation_results = []

    # 1. XGBoost Classifier with GridSearchCV hyperparameter tuning
    logger.info("Training XGBoost Classifier with %d-fold GridSearchCV...", cv_splits)
    xgb_base = XGBClassifier(
        objective="multi:softprob",
        num_class=len(class_names),
        eval_metric="mlogloss",
        random_state=random_state,
        n_jobs=-1,
    )
    xgb_param_grid = {
        "n_estimators": [100, 200],
        "max_depth": [3, 6],
        "learning_rate": [0.05, 0.1],
    }
    xgb_grid = GridSearchCV(
        estimator=xgb_base,
        param_grid=xgb_param_grid,
        scoring="f1_weighted",
        cv=cv,
        n_jobs=-1,
    )
    xgb_grid.fit(X_train, y_train)
    best_xgb = xgb_grid.best_estimator_
    logger.info("XGBoost best params: %s (CV F1=%.4f)", xgb_grid.best_params_, xgb_grid.best_score_)
    trained_models["XGBoost Classifier"] = best_xgb
    evaluation_results.append(
        evaluate_model(
            model_name="XGBoost Classifier",
            y_true=y_test,
            y_pred=best_xgb.predict(X_test),
            class_names=class_names,
            cv_f1_mean=float(xgb_grid.best_score_),
            output_dir=models_dir / "metrics",
        )
    )

    # 2. Random Forest Classifier with 5-fold CV
    logger.info("Training Random Forest Classifier with %d-fold CV...", cv_splits)
    rf_grid = GridSearchCV(
        estimator=RandomForestClassifier(random_state=random_state, n_jobs=-1),
        param_grid={"n_estimators": [150, 300], "max_depth": [None, 12]},
        scoring="f1_weighted",
        cv=cv,
        n_jobs=-1,
    )
    rf_grid.fit(X_train, y_train)
    best_rf = rf_grid.best_estimator_
    logger.info("Random Forest best params: %s (CV F1=%.4f)", rf_grid.best_params_, rf_grid.best_score_)
    trained_models["Random Forest Classifier"] = best_rf
    evaluation_results.append(
        evaluate_model(
            model_name="Random Forest Classifier",
            y_true=y_test,
            y_pred=best_rf.predict(X_test),
            class_names=class_names,
            cv_f1_mean=float(rf_grid.best_score_),
            output_dir=models_dir / "metrics",
        )
    )

    # 3. LightGBM Classifier with 5-fold CV
    logger.info("Training LightGBM Classifier with %d-fold CV...", cv_splits)
    lgbm_grid = GridSearchCV(
        estimator=LGBMClassifier(
            objective="multiclass",
            num_class=len(class_names),
            random_state=random_state,
            verbose=-1,
        ),
        param_grid={"n_estimators": [100, 200], "learning_rate": [0.05, 0.1]},
        scoring="f1_weighted",
        cv=cv,
        n_jobs=-1,
    )
    lgbm_grid.fit(X_train, y_train)
    best_lgbm = lgbm_grid.best_estimator_
    logger.info("LightGBM best params: %s (CV F1=%.4f)", lgbm_grid.best_params_, lgbm_grid.best_score_)
    trained_models["LightGBM Classifier"] = best_lgbm
    evaluation_results.append(
        evaluate_model(
            model_name="LightGBM Classifier",
            y_true=y_test,
            y_pred=best_lgbm.predict(X_test),
            class_names=class_names,
            cv_f1_mean=float(lgbm_grid.best_score_),
            output_dir=models_dir / "metrics",
        )
    )

    summary_df, best_result = compare_models(
        evaluation_results,
        output_dir=models_dir / "metrics",
    )
    best_model_name = best_result["model"]
    best_estimator = trained_models[best_model_name]

    model_artifact: Dict[str, Any] = {
        "model": best_estimator,
        "label_encoder": label_encoder,
        "model_name": best_model_name,
        "f1_score": best_result["f1_score"],
        "classes": class_names,
    }
    classifier_path = models_dir / "ticket_classifier.pkl"
    joblib.dump(model_artifact, classifier_path)
    logger.info("Saved best classifier (%s) to %s", best_model_name, classifier_path)

    return {
        "best_model_name": best_model_name,
        "best_metrics": best_result,
        "comparison_table": summary_df.to_dict(orient="records"),
        "classifier_path": str(classifier_path),
        "vectorizer_path": str(vectorizer_path),
    }


def main() -> Tuple[str, float]:
    """Entry point for training the ML ticket classification pipeline."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    project_root = Path(__file__).resolve().parent.parent
    result = train_and_select_best_model(
        data_path=project_root / "data" / "tickets.csv",
        models_dir=project_root / "models",
    )
    return result["best_model_name"], float(result["best_metrics"]["f1_score"])


if __name__ == "__main__":
    main()
