<p><img src="EDISem3/frontend/public/favicon.svg" width="52" alt="CodeSentra AI logo"></p>

# CodeSentra AI

Compare revisions, inspect changes and choose regression tests. A recommendation is not a test result. This project makes no measured speedup or fault-recall claim.

## Run locally

Use Node 22.12+ or 24 and Python 3.12. In EDISem3/backend install requirements.txt into an isolated Python environment, set a unique JWT_SECRET and run `python -m uvicorn app.main:app --port 8000`. In EDISem3/frontend run `npm ci` then `npm run dev`. Open http://localhost:8443. Git LFS is needed for the original landing video. The desktop backend and cloud overlay have different dependencies and execution policies. See [cloud preparation](EDISem3/cloud/README.md) before deployment.

## Authentication

Email accounts support remembered or tab-only sessions. Google ID tokens are verified server-side. GitHub sign-in needs a configured server-side client ID, secret and callback. Without them GitHub OAuth is disabled. Public URL analysis is independent of linking a private account. Demo data is illustrative.

## Review and run

1. Import a GitHub URL and compare revisions. Reanalyze older projects to populate new fields. The cloud service rejects truncated trees and oversized comparisons instead of treating them as complete. Binary or omitted patches limit hunk counts. Discovery uses filename conventions. Ranking uses batches of 128 and the full changed path list. Review the threshold and overrides.
2. Open File changes for on-demand patches or preview recent commits and open pull requests. Previewing a patch does not replace your saved analysis. Risk observations are not causal model contributions.
3. In Test runs download plan.json and the Python runner. In a trusted clean clone at the exact target SHA use `python codesentra-run.py plan.json sha256:IMAGE_ID`. Supply a locally installed trusted Linux image by full digest with sh, tar, Python/pytest or Vitest on PATH and dependencies already installed. Choose a single framework per plan. Vitest uses file filters. Confirm exact test discovery in its output.
4. The runner streams git archive into an ephemeral non-root Docker container without network, repository mounts or host credentials. It limits memory, CPU, processes and runtime. Use a disposable worker without secrets. Do not run unknown projects on a sensitive host. Interrupt to cancel. Run logs go to the terminal. Import the generated JSON in Test runs. Reports include an imported receipt only while this review and its selection match. Receipts are self-reported and not signed CI evidence.
5. In Risk use `python codesentra-impact.py plan.json > impact.json` in a trusted clone and load the file. This offline tool compares Python ASTs, reports branch-count deltas, and follows static reverse imports over both revisions. Dynamic calls, measured coverage and precise cyclomatic complexity are outside this analysis.
6. In Report export CSV, HTML or JSON, or choose Print and Save as PDF.

## Verification and evaluation

Run npm run typecheck and npm run build. Run the browser checks in frontend/scripts/test-repository-ui.py against a preview with Playwright installed. Run cloud/tests/test_large_review.py with the staged cloud app on PYTHONPATH. Fixtures verify behavior, not savings.

For a controlled benchmark, pin the same base, target, dependencies and hardware for full, seeded random, dependency-only and hybrid runs. Record the complete failing test IDs and selected test IDs. Include analysis time in total elapsed time. Report test reduction as 1 minus selected / total, savings as 1 minus total elapsed / full elapsed and recall as detected failing IDs / all failing IDs. Report undefined denominators as unavailable. See the [five-package mutation pilot](EDISem3/benchmarks/README.md) for sample results and limitations. See also the [full test directory experiment](EDISem3/benchmarks/full-results.txt). Historical defect validation remains open.

The current cloud service stores SQLite snapshots in private Blob storage. It does not dispatch jobs, execute user repositories, or publish merge checks.

CodeSentra AI — Proprietary & Confidential. All rights reserved.

## Cloud checks and persistence

The CodeSentra regression workflow runs on pushes to deploy/cloud and pull requests targeting that branch or main when the workflow is present. It checks the runner with a passing and a failing fixture and runs the backend suite. Download the test and coverage artifacts within seven days. These checks cover this repository. Importing another repository does not install a webhook or authorize execution.

Production uses a versioned, encrypted SQLite snapshot in Supabase with a private PostgreSQL project index. Blob retains archive uploads and the original migration backup. Keep CODESENTRA_DATA_KEY stable. Rotating it without re-encrypting state makes existing data unreadable. CODESENTRA_SYNC_KEY authenticates a scoped RPC through a server-only header. Only its SHA-256 digest belongs in codesentra.sync_access. CODESENTRA_PUBLISHABLE selects the Supabase gateway. Apply the numbered SQL migrations once per database. The cron worker processes report jobs for saved analyses with a resolved commit. Its passed state means report creation succeeded, not that project tests passed. Do not revert to the old Blob build after new writes.

Production GitHub sign-in uses device authorization. The public GitHub client ID is bound to CodeSentra. Keep Device Flow enabled. The app requests read:user and user:email and never asks for a GitHub password or client secret. Approve only codes from your own session at https://github.com/login/device.
