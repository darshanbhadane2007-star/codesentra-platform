# CodeSentra workspace

The only frontend is EDISem3/frontend. Run npm run setup once and npm run dev from the repository root. The landing video and sign-in page remain separate from the signed-in Code view. See EDISem3/frontend/scripts/test-repository-ui.py for login and refresh regression tests.

Production uses the staged frontend and FastAPI overlay together. The Vite root alone cannot serve the API. Direct Vercel Git builds on main are disabled so they cannot replace the full release. Use EDISem3/cloud/README.md and RELEASE.md for staging. Preserve real video and font bytes, exclude Git LFS pointers, and verify /workspace, /login, /api/health and /api/auth/github/available after deployment.
