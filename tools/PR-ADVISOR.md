# CodeSentra PR advisor

Review the Actions job summary and download the codesentra-plan artifact within seven days. Each run supersedes pending runs for the same PR. The job runs on updates to this feature branch and deploy/cloud and on opened, updated, reopened or ready PRs to deploy/cloud and main when the workflow is present in the PR merge tree. Other repositories do not inherit this workflow.

The job reads Git paths and history. It does not run repository tests, copy source to external AI services, access OAuth secrets or alter required CI. Green means the advisor completed. Keep the full CI suite enabled.

## How to interpret the plan

Changed tests rank first. For other tests, each source-test pair receives 55% binary TF-IDF cosine similarity of path terms plus 45% historical co-change frequency with two extra denominator observations. The best pair determines rank. History is the latest 150 non-merge commits through the merge base, ignoring commits touching over 60 paths. The weights and thresholds are initial heuristics, not calibrated predictions. A previous co-change or similarity of 0.30 qualifies. Two previous co-changes or similarity of 0.60 count as stronger evidence. This is an offline statistical recommender independent of the cloud ML model.

The plan flags sensitive, large, unmatched and low-evidence changes. The summary previews up to 15 priorities and 12 weak links. JSON retains all matches. Paths may reveal project structure. Keep artifacts internal. Discovery uses common naming conventions and can miss custom frameworks, dynamic imports and unrelated filenames. These links are not measured coverage. Plans do not authorize skipping tests or merging.

Run locally in a full Git clone with Python 3.10+ using python3 -I tools/pr_advisor.py origin/main HEAD. Output overwrites codesentra-plan.json in the working directory unless RUNNER_TEMP is set. Run python3 -I tools/check_advisor.py for isolated fixture tests.

Before making this a gate, compare priority lists with failures from full CI on historical PRs and measure missed failures and time to first failure.
