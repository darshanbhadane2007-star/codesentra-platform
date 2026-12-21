# Cloud verification

Build the frontend with npm ci, npm run typecheck and npm run build. Prepare a clean staging folder using the cloud README. Include the cloud tests and check_release.py in that folder for local checks only. Use trusted model exports. Keep raw training data, credentials, local databases and test fixtures outside the deployment.

Install pytest and httpx alongside requirements.txt in a local Python 3.12 environment. Run `python check_release.py` in staging. The check uses a temporary signing key, disables remote storage and exercises the overlaid routes. The standard backend suite runs separately in EDISem3/backend. Importing the standard backend instead of the overlay skips comparison tests.

A healthy response from /api/health includes snapshot load and schema initialization. An unavailable store returns 503. A conditional write conflict returns 409. Refresh the project list before retrying a write. Match X-Request-ID to request logs. Server-Timing measures handler time including the storage wait. Query strings, bodies and authorization headers are excluded from application timing logs.

## HTTP routes

The following routes are mounted under /api. The deployment serves other paths through the frontend. The local Git API requires a desktop checkout.

```
GET /api/health
POST /api/auth/google
POST /api/auth/signup
POST /api/auth/login
GET /api/auth/me
GET /api/auth/github/available
GET /api/auth/github/signup
GET /api/auth/github/login
GET /api/auth/github/callback
GET /api/github/status
DELETE /api/github/disconnect
GET /api/github/repos
GET /api/github/repos/{owner}/{repo}/branches
POST /api/github/analyze
GET /api/projects
POST /api/projects
DELETE /api/projects/{project_id}
POST /api/archives
POST /api/ml/predict
POST /api/ml/risk

```

Before promotion, load the preview sign-in and registration routes. Compare the asset names with the local output. After release, check production health, anonymous rejection on /api/projects, provider availability, expired sessions and a sample project in an isolated account. Never connect preview tests to production data. Roll back to the prior ready deployment if a regression affects live workflows. Verify the production alias and storage before retrying failed operations.


## Saved GitHub authorization

GitHub OAuth is optional. Public URL imports require no GitHub authorization.
When OAuth is configured on a trusted host, an authenticated user can connect once.
The stable GitHub account ID is linked to the user's CodeSentra account, and
subsequent password/Google/GitHub logins restore its repository authorization.
Matching email addresses alone never authorize account linking. Connections are
saved server-side; newly exchanged tokens are encrypted using a domain-separated
key derived from the server-only signing key. Older pre-upgrade tokens are
replaced with encrypted values on the next successful authorization. If GitHub
revokes a token or the signing key changes, reconnect once; provider errors must
not log the user out of CodeSentra. Disconnect removes repository authorization
but retains the account's GitHub sign-in identity. Signing in through GitHub again
restores authorization. Private repository availability depends on granted scopes.
Never put OAuth secrets in frontend code, GitHub commits, or untrusted hosts.
