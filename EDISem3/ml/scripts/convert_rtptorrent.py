"""Convert RTP-Torrent CI test execution CSVs into CodeSentra ML schema.

Strictly leakage-free: for each test within a repository, prior_* features
(prior_test_runs, prior_test_failures, prior_test_failure_rate,
prior_test_duration_ms) are computed ONLY from earlier builds/jobs.

Usage:
    python EDISem3/ml/scripts/convert_rtptorrent.py \
        --input path/to/rtp_torrent_project.csv \
        --repo-id owner/repo \
        --output EDISem3/ml/data/external/rtptorrent_converted.csv
"""

from __future__ import annotations

import argparse
import csv
from collections import defaultdict
from pathlib import Path

OUT_COLUMNS = [
    "repo_id",
    "change_id",
    "test_id",
    "changed_files_count",
    "lines_added",
    "lines_deleted",
    "base_coverage_overlap_pct",
    "dependency_distance",
    "prior_test_runs",
    "prior_test_failures",
    "prior_test_failure_rate",
    "prior_test_duration_ms",
    "static_import_overlap_pct",
    "test_name_match_score",
    "test_path_depth",
    "changed_file_is_init",
    "label",
    "label_source",
]


def _to_float(val: str | None, default: float = 0.0) -> float:
    try:
        return float(val) if val not in (None, "", "NA", "NaN") else default
    except ValueError:
        return default


def _to_int(val: str | None, default: int = 0) -> int:
    return int(round(_to_float(val, float(default))))


def convert_csv(input_path: Path, output_path: Path, repo_id: str) -> int:
    if not input_path.is_file():
        raise FileNotFoundError(f"RTP-Torrent CSV not found: {input_path}")

    # Load and preserve chronological order by travisJobId / build_id
    with input_path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        rows = list(reader)

    if not rows:
        raise ValueError(f"Input CSV is empty: {input_path}")

    # Sort deterministically by job/build id so history never leaks future builds
    def sort_key(r: dict[str, str]) -> tuple[int, str]:
        jid = r.get("travisJobId") or r.get("build_id") or r.get("job_id") or "0"
        return (_to_int(jid, 0), r.get("testName") or r.get("test_id") or "")

    rows.sort(key=sort_key)

    history: dict[str, dict[str, float]] = defaultdict(
        lambda: {"runs": 0.0, "failures": 0.0, "dur_sum": 0.0}
    )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    written = 0
    with output_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=OUT_COLUMNS)
        writer.writeheader()

        for r in rows:
            change_id = str(r.get("travisJobId") or r.get("build_id") or r.get("job_id") or "").strip()
            test_id = str(r.get("testName") or r.get("test_id") or "").strip()
            if not change_id or not test_id:
                continue

            failures = _to_int(r.get("failures"), 0) + _to_int(r.get("errors"), 0)
            duration_ms = _to_float(r.get("duration"), 0.0) * 1000.0
            failed = failures > 0

            h = history[test_id]
            prior_runs = int(h["runs"])
            prior_failures = int(h["failures"])
            prior_rate = (prior_failures / prior_runs) if prior_runs > 0 else ""
            prior_dur = round(h["dur_sum"] / prior_runs, 2) if prior_runs > 0 else ""
            depth = test_id.count("/") + test_id.count(".")

            writer.writerow(
                {
                    "repo_id": repo_id,
                    "change_id": f"{repo_id}@{change_id}",
                    "test_id": test_id,
                    "changed_files_count": "",
                    "lines_added": "",
                    "lines_deleted": "",
                    "base_coverage_overlap_pct": "",
                    "dependency_distance": "",
                    "prior_test_runs": prior_runs,
                    "prior_test_failures": prior_failures,
                    "prior_test_failure_rate": f"{prior_rate:.4f}" if prior_rate != "" else "",
                    "prior_test_duration_ms": prior_dur,
                    "static_import_overlap_pct": "",
                    "test_name_match_score": "",
                    "test_path_depth": depth,
                    "changed_file_is_init": 0,
                    "label": "relevant" if failed else "not_relevant",
                    "label_source": "regression_test",
                }
            )
            written += 1

            # Update history ONLY after emitting the row (zero leakage)
            h["runs"] += 1.0
            h["failures"] += 1.0 if failed else 0.0
            h["dur_sum"] += duration_ms

    return written


def main() -> None:
    parser = argparse.ArgumentParser(description="Convert RTP-Torrent CSV to CodeSentra ML schema.")
    parser.add_argument("--input", type=Path, required=True, help="Path to RTP-Torrent CSV file.")
    parser.add_argument("--output", type=Path, required=True, help="Output CSV path.")
    parser.add_argument("--repo-id", required=True, help="Repository identifier (e.g. owner/repo).")
    args = parser.parse_args()
    count = convert_csv(args.input, args.output, args.repo_id)
    print(f"Wrote {count} leakage-free rows to {args.output}")


if __name__ == "__main__":
    main()
