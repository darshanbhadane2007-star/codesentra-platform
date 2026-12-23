# Security Policy

## Reporting a Vulnerability

Do **not** open a public GitHub issue for security vulnerabilities.

Please report suspected vulnerabilities privately to the repository maintainer via GitHub Security Advisories (under the repository **Security → Advisories** tab) with:

- Affected endpoint, file, or workflow
- Steps to reproduce or minimal proof of concept
- Expected vs. actual behavior and impact

## Supported Scope

- Hosted web application & API: `https://codesentra-darshan.vercel.app`
- Repository source: `EDISem3/frontend`, `EDISem3/backend`, `EDISem3/cloud`, `EDISem3/ml`

## Security Architecture Notes

- Analyzed repository code is **never executed** inside Vercel serverless functions or Supabase. Test execution runs only inside **GitHub Actions runners** or the user's local non-root, network-disabled Docker container (`codesentra-run.py`).
- GitHub user access tokens are sealed with Fernet encryption at rest and never sent to the browser.
- Detailed threat model, secrets handling, attack surface, and checklist live in `security/`:
  - `security/threat-model.md`
  - `security/secrets.md`
  - `security/attack-surface.md`
  - `security/security-checklist.md`
