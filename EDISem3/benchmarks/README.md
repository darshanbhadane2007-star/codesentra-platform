# Five-package mutation pilot

The [initial run](pilot-results.json) covers 19 upstream test modules from five installed Python distributions. Each clean subset ran before injection of one exception per package in a temporary copy. The full sampled run observed 48 failing cases across 250 collected cases including skips.

| Method | Collected cases | Failing cases recovered |
| --- | ---: | ---: |
| All sampled modules | 250 | 48 |
| Seeded random | 99 | 18 |
| Direct import | 41 | 41 |
| Hybrid | 115 | 45 |

Hybrid missed all three failing mpmath cases by choosing zero files. The UI now defaults to all available ranked files when none clear the threshold. Explicit exclusions still apply. Saved rankings can be incomplete.

Run from this directory with Python 3.12 on Linux and wheels that include upstream tests and scikit_learn.libs. The script copies the packages into temporary storage. Allow several GB of free space.

```sh
python -m pip install pytest==9.2.0 jsonpath-ng==1.18.0 jsonschema==4.26.0 referencing==0.37.0 mpmath==1.3.0 scikit-learn==1.8.0 matplotlib==3.10.8
python pilot.py
```

The script writes guarded-results.json and leaves the original results intact. A fallback entry records an additional execution of the entire sampled subset for an empty hybrid selection. It checks failing test IDs against the full sampled run. Its duration excludes selection.

The experiment trains the project forest on the other four packages using direct imports, function mentions and module names in filenames. Hybrid takes direct matches or scores of at least 0.5. Random matches hybrid file counts with seed 42. This small experimental model differs from the deployed scorer. Timings include pytest startup and selection where applicable, excluding training, setup and checkout. Samples use --noconftest and disable plugin autoload. Optional dependencies can affect skips. These are single runs of selected tests with synthetic faults. They cannot establish speedups, historical regression recall or full-repository coverage.

In the [guarded rerun](guarded-results.json), using the fallback for mpmath and hybrid elsewhere recovered 48 of 48 failing cases across 124 collected cases. The fallback ran all nine sampled mpmath cases. This result assumes the full candidate set is available.

## Full test directory experiment

[GitHub Actions evidence](https://github.com/darshanbhadane2007-star/AI_CODE_CHANGE_REGRESSION/actions/runs/50895423198) and [per-project totals with commit IDs](full-results.txt). Download the workflow artifact for test IDs and timings while retained.

The workflow fetches five release tags, removes Git metadata and runs Python 3.12 with network disabled. It runs pytest on each tests directory with upstream pytest configuration and plugin autoload disabled, excluding skipped cases from counts. Each baseline must be clean. One seeded exception per checkout must produce failures without changing the executed test IDs. Hybrid uses a leave-one-repository-out experimental forest with five source features plus direct imports. Empty selections run the whole directory. Random matches the number of files, not test cases. The scripts measure test process time separately from model time.

The model recovered 713 of 847 failing cases. It missed 124 in ItsDangerous, one in Jinja and nine in Packaging. All five faults triggered at least one selected failure. This is a controlled mutation study with one fault per project. These results do not measure historical bugs or the deployed risk scorer. Do not use selection alone as a merge gate.
