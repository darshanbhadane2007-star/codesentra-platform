"""Cloud overlay for loading exported pure-Python random forest artifacts (.json.gz)."""

from __future__ import annotations

import gzip
import json
import math
import struct
import sys as _sys
from functools import lru_cache
from pathlib import Path
from typing import Any

try:
    from .validate import FEATURE_COLUMNS
except ImportError:
    _base_pkg = Path(__file__).resolve().parents[3] / "ml" / "codesentra_ml"
    if _base_pkg.is_dir():
        _pkg_str = str(_base_pkg)
        _ml_root = str(_base_pkg.parent)
        if _ml_root not in _sys.path:
            _sys.path.append(_ml_root)
        _mod = _sys.modules.get(__package__)
        if _mod is not None and hasattr(_mod, "__path__") and _pkg_str not in _mod.__path__:
            _mod.__path__.append(_pkg_str)
    from .validate import FEATURE_COLUMNS  # noqa: F401

ARTIFACT_VERSION = 1

_MODELS_DIR = Path(__file__).resolve().parents[1] / "models"
_DEFAULT_MODEL_PATH = _MODELS_DIR / "rf_model.json"
_DEFAULT_REGRESSION_MODEL_PATH = _MODELS_DIR / "rf_regression_model.json"
_DEFAULT_COVERAGE_MODEL_PATH = _MODELS_DIR / "rf_coverage_model.json"


class ExportedForest:
    """Lightweight tree-ensemble evaluator requiring only the Python standard library."""

    def __init__(self, trees: list[Any], medians: list[float]) -> None:
        self.trees = trees
        self.medians = medians

    def predict_proba(self, rows: list[list[float | None]]) -> list[float]:
        def walk(node: Any, row: list[float]) -> float:
            while isinstance(node, list):
                node = node[2] if row[node[0]] <= node[1] else node[3]
            return node

        results: list[float] = []
        for raw_row in rows:
            row = [
                struct.unpack(
                    "f",
                    struct.pack("f", self.medians[i] if x is None or math.isnan(x) else x),
                )[0]
                for i, x in enumerate(raw_row)
            ]
            results.append(sum(walk(tree, row) for tree in self.trees) / len(self.trees))
        return results


def artifact_exists(path: Path | str) -> bool:
    """Return True when the gzipped cloud artifact exists."""
    return Path(f"{path}.gz").is_file()


@lru_cache(maxsize=4)
def load_model(path: Path | str) -> tuple[ExportedForest, dict[str, Any]]:
    """Load an exported gzipped random forest artifact."""
    with gzip.open(f"{path}.gz", "rt", encoding="utf-8") as fh:
        trees, medians, meta = json.load(fh)
    return ExportedForest(trees, medians), meta
