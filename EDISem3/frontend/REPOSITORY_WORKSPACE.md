# CodeSentra AI repository workspace

The post-sign-in workspace uses the submitted angular S mark, CodeSentra AI
wordmark, and Mona Sans variable font (SIL OFL license under public/licenses).
The original login layout remains intact; only the brand assets and name changed.
The workspace has an independent jade-and-charcoal style, horizontal navigation,
comparison metrics, repository file explorer, README preview and project summary.

The Code view uses the saved project's GitHub URL and the analyzed revision.
Repository metadata and files are obtained from authenticated API routes
`/api/github/repos/{owner}/{repo}/summary` and
`/api/github/repos/{owner}/{repo}/browse?ref=...&path=...`.
These are read-only. Public repositories don't require a GitHub token;
private repository access depends on the linked account and its granted scopes.
No personal access token is requested by the UI. No GitHub secrets are included.
Files are decoded only if they are UTF-8 text of at most 128 KiB. Source and
README content are rendered as text, never injected as HTML. When the provider
is unavailable, the workspace clearly labels the saved changed-file snapshot.
Demo and local archive projects use their saved change data, not fabricated
live repository details.

Navigation connects to the existing comparison, impact, dependency, test
selection, risk, report and import workflows. Actual GitHub issue, pull request,
action and release pages are opened on GitHub rather than faked inside the app.
The app does not treat an analysis as an executed test suite.

## Verification
- `npm ci && npm run typecheck && npm run build`
- From backend: `python -m pytest -q tests/test_repository_browser.py tests/test_github_flow.py tests/test_google.py`
- Optional browser check: run `npm run preview -- --port 4173`, install Python
  Playwright and Chromium, then run `python scripts/test-repository-ui.py`.
  This browser check uses isolated mock API data and never writes to GitHub.

## Workspace UI effects

Vite and TypeScript resolve @ to src. Tailwind v4 starts at src/index.css. The shadcn CLI reads components.json, so generated UI and imports use src/components/ui and src/lib/utils.ts consistently. Run npm ci in EDISem3/frontend. To add a new component use npx shadcn@latest add followed by its component name. No initialization or provider wrapper is needed.

BorderBeam wraps the current comparison and the selected import source. The colorful input example lives in src/components/ui/border-beam/demo.tsx. The button example lives in src/components/ui/demo.tsx. The production header uses ShinyButton with its existing navigation callback. Its CSS uses local typography and scoped keyframes. The workspace lazy-loads both pages and supports reduced motion. Only the demo uses placeholder input text.
