<p align="center"><img src="EDISem3/frontend/public/favicon.svg" width="64" alt="CodeSentra AI"></p>

# CodeSentra AI

**Code change impact analysis and regression test selection**

CodeSentra compares two Git revisions and helps reviewers decide which tests to run first. It shows changed files, explains test recommendations and keeps the test plan separate from execution results.

[Open CodeSentra](https://codesentra-darshan.vercel.app) · [Sign in](https://codesentra-darshan.vercel.app/login) · [Workspace](https://codesentra-darshan.vercel.app/workspace) · [CI runs](https://github.com/darshanbhadane2007-star/AI_CODE_CHANGE_REGRESSION/actions) · [Benchmarks](EDISem3/benchmarks/README.md)

## Review a change

1. **Open Code.** Sign in to browse a saved repository or choose **Import project** to add one. Select the base and target revisions.
2. **Inspect changes.** Open **File changes** to review patches. Previewing a commit or pull request leaves the saved comparison intact.
3. **Review risk.** Check the changed files, line counts and model information. A risk score helps prioritize review. It cannot establish the cause of a defect.
4. **Choose tests.** In **Test plan**, adjust the minimum score and review manual overrides. Compare the number of discovered files with the number scored. Reanalyze older projects if fields are missing.
5. **Verify and share.** Open **Prepare run**, download a plan and import the execution receipt when available. Export the **Report** as JSON, CSV or HTML, or use Print to save a PDF.

Test discovery uses filename conventions. The cloud service rejects truncated repository trees and oversized comparisons. Binary files and omitted patches can limit the reported change counts.

## What runs automatically?

| Workflow | Trigger | Evidence |
| --- | --- | --- |
| [PR advisor](.github/workflows/codesentra-advisor.yml) | Pull requests targeting `main` or `deploy/cloud`, plus configured branch pushes | Ranked test files, reasons, uncertainty warnings and backend execution results |
| [Regression checks](.github/workflows/codesentra-verify.yml) | Pull requests, pushes to `deploy/cloud` or manual dispatch | Runner fixtures, backend tests, cloud checks, JUnit and coverage files |
| [Sign-in checks](.github/workflows/codesentra-auth.yml) | Backend, frontend, cloud or sign-in workflow changes pushed to `deploy/cloud` | Authentication configuration and regression checks |

These workflows protect **this repository**. Importing another repository does not install a webhook, grant private access or run its code on the hosted service.

### How the advisor decides

The [ranker](tools/pr_advisor.py) uses file-path similarity and up to 150 earlier non-merge commits to find tests that changed alongside the edited code. It prioritizes modified tests and flags weak matches, sensitive changes and large comparisons.

The [execution step](tools/verify_plan.py) also uses measured test coverage when a saved map matches the exact comparison base. It runs prioritized Python backend tests first, then the remaining backend suite in a network-isolated Docker container. Successful runs on `deploy/cloud` save coverage links for later comparisons.

Open the GitHub Actions run and download the artifacts within seven days.

- **codesentra-plan** contains the revisions, changed paths, recommendations and reasons.
- **codesentra-execution** contains case outcomes, JUnit results and failure hints. Successful runs also produce a coverage map.

A missed failure is a failing case outside the priority set. When the suite has no failures, failure recall is unavailable. Diagnostic hints use rules and require review.

## Run locally

Use Git, Git LFS for the original video, Python 3.12 and Node.js 22.12+ or 24. Docker is required for isolated test execution. The following PowerShell commands start from the repository root.

### 1. Start the FastAPI backend

```powershell
git lfs pull
Set-Location EDISem3/backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt requests
$env:JWT_SECRET = .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

The generated key lasts for this terminal session. Generating a new key invalidates previous local sessions. Keep persistent keys outside source control. Check [local API health](http://127.0.0.1:8000/api/health).

### 2. Start the frontend

Open a second PowerShell terminal at the repository root.

```powershell
npm run setup
npm run dev
```

Open [localhost:8443](http://localhost:8443). Vite proxies API requests to port 8000. The root scripts delegate to **EDISem3/frontend**, the only frontend source tree.

### 3. Verify changes

| Check | Command or instructions |
| --- | --- |
| TypeScript and production build | Run `npm run typecheck` and `npm run build` from the root. |
| Advisor fixtures | Run `python -I tools/check_advisor.py` from the root. |
| Backend | In the backend environment install `pytest` and `httpx>=0.27,<0.29`, then run `python -m pytest -q tests` from `EDISem3/backend`. |
| Browser | Run `npm run preview --prefix EDISem3/frontend -- --port 4173` after building. Follow the [Playwright checks](EDISem3/frontend/scripts/test-repository-ui.py) for login, refresh, navigation and report export. These use simulated sessions. |
| Cloud overlay | Follow the [release checks](EDISem3/cloud/RELEASE.md) against a staged cloud build. |

## Run an imported project's test plan

Download `plan.json` and the [Python runner](EDISem3/frontend/public/codesentra-run.py) from **Test runs**. Use a trusted, clean clone at the exact target commit on a disposable worker without credentials. Supply a locally installed Linux image with the project dependencies, shell, tar and either pytest or Vitest. Replace the placeholder with the image's full 64-character hexadecimal ID.

```sh
python codesentra-run.py plan.json sha256:IMAGE_ID
```

The runner streams tracked files into a temporary non-root container without network access or a repository mount. Use one framework per plan. Vitest uses file filters, so check which tests it discovered. Import the resulting JSON under **Test runs**. The receipt is self-reported and applies only while the selected files and review match.

For Python impact analysis, use the [impact tool](EDISem3/frontend/public/codesentra-impact.py) in a clone containing both revisions.

```sh
python codesentra-impact.py plan.json > impact.json
```

Load the output in **Change risk**. The tool compares Python syntax trees and follows static reverse imports. It cannot resolve every dynamic call.

## Architecture

| Component | Implementation |
| --- | --- |
| [Workspace](EDISem3/frontend) | React, TypeScript, Vite, Tailwind CSS and Mona Sans |
| [API](EDISem3/backend) | FastAPI, project records, repository browsing and comparisons |
| [ML](EDISem3/ml) | Feature processing, regression ranking and risk estimation |
| [Cloud overlay](EDISem3/cloud) | Hosted API, persistence and report jobs |
| [Automation](tools) | Git history analysis, pytest prioritization and execution reporting |

## Authentication and deployment

Production supports email sessions, server-verified Google ID tokens and GitHub device authorization. Only approve a code you initiated at [github.com/login/device](https://github.com/login/device). The hosted GitHub flow requests `read:user`, `user:email`, and `repo` so connected repositories, pull requests, issues, diffs and workflow runs are accessible right inside CodeSentra. Cloud archive uploads are limited to **3 MB** (Vercel serverless payload cap); use **GitHub Connect** or **Public GitHub URL** for larger repositories. Local OAuth configuration is separate — copy `EDISem3/backend/.env.example` to `EDISem3/backend/.env`.

To start both services locally on Windows, run `.\start-local.ps1` from the repository root, or use `docker compose up --build` for the containerized API.

**Release the frontend and API together.** Direct Vercel Git deployments from `main` are disabled because a root-only Vite build omits the API. Follow the [workspace notes](WORKSPACE.md), [cloud staging guide](EDISem3/cloud/README.md) and [release checks](EDISem3/cloud/RELEASE.md). Verify the video and fonts contain real media bytes. After deployment, check [login](https://codesentra-darshan.vercel.app/login), [workspace](https://codesentra-darshan.vercel.app/workspace), [API health](https://codesentra-darshan.vercel.app/api/health) and [GitHub availability](https://codesentra-darshan.vercel.app/api/auth/github/available).

Production stores versioned, encrypted SQLite snapshots in Supabase with a private PostgreSQL project index. Blob storage retains archive uploads and the original migration backup. Apply [numbered migrations](EDISem3/cloud/migrations) once per database.

- Keep `CODESENTRA_DATA_KEY` stable. Re-encrypt stored data before rotating it.
- Keep `CODESENTRA_SYNC_KEY` server-side. Store only its SHA-256 digest in `codesentra.sync_access`. `CODESENTRA_PUBLISHABLE` selects the Supabase gateway.
- A completed report job confirms report creation only. Do not restore the old Blob build over newer writes.

## Evaluation

The [five-package mutation pilot](EDISem3/benchmarks/README.md) and [full test directory experiment](EDISem3/benchmarks/full-results.txt) document controlled experiments. Historical defect validation remains open. To compare approaches, hold revisions, dependencies and hardware constant. Record failing case IDs and include analysis overhead in elapsed time.

| Metric | Calculation |
| --- | --- |
| Test reduction | 1 − selected tests / total tests |
| Time saved | 1 − total elapsed time / full-suite elapsed time |
| Failure recall | Prioritized failing cases / all failing cases |

Report a metric as unavailable when its denominator is zero.

---

CodeSentra AI — Proprietary & Confidential. All rights reserved.
