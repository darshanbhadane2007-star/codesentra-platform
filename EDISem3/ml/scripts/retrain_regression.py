"""Reproducible regression test-selection model retrainer & benchmark.

Combines one or more CodeSentra CSV datasets (e.g. converted RTP-Torrent,
BugsInPy, Defects4J, Westermo) and optionally a Supabase automation_ci_results
JSON export. Runs 5-fold GroupKFold CV by change_id (zero leakage), compares
RandomForest against a simple heuristic baseline, and writes a versioned model
artifact (plus optional .json.gz cloud export).

Never silently overwrites the live model — pass --promote to copy into
EDISem3/ml/models/rf_regression_model.json.

Usage:
    python EDISem3/ml/scripts/retrain_regression.py \
        --csv EDISem3/ml/data/external/rtptorrent_converted.csv \
        --output EDISem3/ml/models/rf_regression_v2.json \
        --seed 42
"""

from __future__ import annotations

import argparse
import base64
import csv
import gzip
import io
import json
import sys
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ROOT))

from codesentra_ml.validate import FEATURE_COLUMNS, SUPERVISED_LABELS  # noqa: E402


def _parse_float(raw: Any) -> float:
    if raw in (None, "", "NA", "NaN", "null"):
        return float("nan")
    try:
        return float(raw)
    except (TypeError, ValueError):
        return float("nan")


def load_csv_rows(paths: list[Path]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for path in paths:
        if not path.is_file():
            raise FileNotFoundError(f"Training CSV not found: {path}")
        with path.open("r", encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f):
                label = str(r.get("label") or "").strip()
                if label not in SUPERVISED_LABELS:
                    continue
                if r.get("label_source") and r["label_source"] != "regression_test":
                    continue
                rows.append(
                    {
                        "change_id": str(r.get("change_id") or r.get("repo_id") or "unknown"),
                        "features": [_parse_float(r.get(col)) for col in FEATURE_COLUMNS],
                        "y": 1 if label == "relevant" else 0,
                    }
                )
    return rows


def load_ci_json_rows(ci_json_path: Path) -> list[dict[str, Any]]:
    """Load real Supabase automation_ci_results JSON export if provided."""
    if not ci_json_path.is_file():
        raise FileNotFoundError(f"CI JSON export not found: {ci_json_path}")
    payload = json.loads(ci_json_path.read_text(encoding="utf-8"))
    if not isinstance(payload, list):
        raise ValueError("CI JSON export must be a list of automation_ci_results rows.")
    rows: list[dict[str, Any]] = []
    for entry in payload:
        ex = entry.get("execution") if isinstance(entry, dict) else None
        if not isinstance(ex, dict):
            continue
        cases = ex.get("cases") or ex.get("tests") or []
        if not isinstance(cases, list):
            continue
        change_id = str(entry.get("target_sha") or entry.get("delivery_id") or "ci")
        for case in cases:
            if not isinstance(case, dict):
                continue
            outcome = str(case.get("outcome") or case.get("status") or "").lower()
            if outcome not in ("passed", "failed", "error"):
                continue
            rows.append(
                {
                    "change_id": change_id,
                    "features": [
                        _parse_float(case.get(col)) for col in FEATURE_COLUMNS
                    ],
                    "y": 1 if outcome in ("failed", "error") else 0,
                }
            )
    return rows


def train_and_evaluate(
    rows: list[dict[str, Any]],
    output_path: Path,
    seed: int = 42,
    n_splits: int = 5,
    export_gz: Path | None = None,
) -> dict[str, Any]:
    import joblib
    import numpy as np
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.impute import SimpleImputer
    from sklearn.metrics import (
        average_precision_score,
        confusion_matrix,
        f1_score,
        precision_score,
        recall_score,
        roc_auc_score,
    )
    from sklearn.model_selection import GroupKFold
    from sklearn.pipeline import Pipeline

    if len(rows) < 20:
        raise ValueError(f"Need at least 20 labeled rows to train reliably; got {len(rows)}.")

    X = np.array([r["features"] for r in rows], dtype=np.float64)
    y = np.array([r["y"] for r in rows], dtype=np.int32)
    groups = np.array([r["change_id"] for r in rows])
    unique_groups = len(set(groups))
    splits = min(n_splits, unique_groups)
    if splits < 2:
        raise ValueError("Need at least 2 distinct change_id groups for leakage-free GroupKFold.")

    def make_pipe() -> Pipeline:
        return Pipeline(
            [
                ("imputer", SimpleImputer(strategy="median", keep_empty_features=True)),
                (
                    "rf",
                    RandomForestClassifier(
                        n_estimators=160,
                        max_depth=14,
                        min_samples_leaf=4,
                        class_weight="balanced",
                        n_jobs=-1,
                        random_state=seed,
                    ),
                ),
            ]
        )

    gkf = GroupKFold(n_splits=splits)
    oof_probs = np.zeros(len(y), dtype=np.float64)
    for tr_idx, te_idx in gkf.split(X, y, groups):
        pipe = make_pipe()
        pipe.fit(X[tr_idx], y[tr_idx])
        probs = pipe.predict_proba(X[te_idx])
        if probs.shape[1] == 1:
            cls = int(pipe.named_steps["rf"].classes_[0])
            oof_probs[te_idx] = float(cls)
        else:
            idx_pos = list(pipe.named_steps["rf"].classes_).index(1)
            oof_probs[te_idx] = probs[:, idx_pos]

    oof_preds = (oof_probs >= 0.5).astype(int)
    cm = confusion_matrix(y, oof_preds, labels=[0, 1])
    overlap_idx = FEATURE_COLUMNS.index("static_import_overlap_pct")
    base_scores = np.nan_to_num(X[:, overlap_idx], nan=0.0) / 100.0
    base_preds = (base_scores >= 0.5).astype(int)

    has_both = len(set(y)) == 2
    metrics = {
        "rf": {
            "precision": round(float(precision_score(y, oof_preds, zero_division=0)), 4),
            "recall": round(float(recall_score(y, oof_preds, zero_division=0)), 4),
            "f1": round(float(f1_score(y, oof_preds, zero_division=0)), 4),
            "pr_auc": round(float(average_precision_score(y, oof_probs)), 4) if has_both else None,
            "roc_auc": round(float(roc_auc_score(y, oof_probs)), 4) if has_both else None,
            "confusion_matrix": {"tn": int(cm[0, 0]), "fp": int(cm[0, 1]), "fn": int(cm[1, 0]), "tp": int(cm[1, 1])},
        },
        "baseline_overlap_50": {
            "precision": round(float(precision_score(y, base_preds, zero_division=0)), 4),
            "recall": round(float(recall_score(y, base_preds, zero_division=0)), 4),
            "f1": round(float(f1_score(y, base_preds, zero_division=0)), 4),
            "pr_auc": round(float(average_precision_score(y, base_scores)), 4) if has_both else None,
            "roc_auc": round(float(roc_auc_score(y, base_scores)), 4) if has_both else None,
        },
    }

    final_pipe = make_pipe()
    final_pipe.fit(X, y)
    importances = {
        name: round(float(val), 4)
        for name, val in zip(FEATURE_COLUMNS, final_pipe.named_steps["rf"].feature_importances_)
    }

    buf = io.BytesIO()
    joblib.dump(final_pipe, buf, compress=3)
    artifact = {
        "artifact_version": 2,
        "backend": "sklearn_joblib_b64",
        "feature_names": FEATURE_COLUMNS,
        "metadata": {
            "task": "regression_test_selection",
            "seed": seed,
            "total_rows": int(len(y)),
            "unique_changes": int(unique_groups),
            "positive_rate": round(float(y.mean()), 4),
            "split_strategy": f"{splits}-fold GroupKFold by change_id",
            "evaluation": metrics,
            "feature_importances": importances,
        },
        "model_b64": base64.b64encode(buf.getvalue()).decode("ascii"),
    }

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(artifact), encoding="utf-8")

    if export_gz:
        export_gz.parent.mkdir(parents=True, exist_ok=True)
        with gzip.open(export_gz, "wt", encoding="utf-8") as gz:
            json.dump(artifact, gz)

    return artifact["metadata"]


def main() -> None:
    parser = argparse.ArgumentParser(description="Retrain CodeSentra regression model with GroupKFold CV.")
    parser.add_argument("--csv", type=Path, nargs="*", default=[], help="One or more CodeSentra training CSVs.")
    parser.add_argument("--ci-json", type=Path, default=None, help="Optional Supabase automation_ci_results JSON export.")
    parser.add_argument("--output", type=Path, required=True, help="Output versioned model JSON path.")
    parser.add_argument("--export-gz", type=Path, default=None, help="Optional gzipped export path.")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--splits", type=int, default=5)
    args = parser.parse_args()

    rows = load_csv_rows(args.csv)
    if args.ci_json:
        rows.extend(load_ci_json_rows(args.ci_json))

    meta = train_and_evaluate(rows, args.output, seed=args.seed, n_splits=args.splits, export_gz=args.export_gz)
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
