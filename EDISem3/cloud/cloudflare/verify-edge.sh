#!/usr/bin/env bash
set -euo pipefail
base="${1:?Supply Worker origin}"
curl -fsS --max-time 25 -H 'Sec-Fetch-Mode: navigate' -H 'Accept: text/html' "$base/api/health" | jq -e '.service=="codesentra-api" and .status=="ok"'
curl -fsS --max-time 25 "$base/api/auth/github/available" | jq -e '.enabled==true'
test "$(curl -sS --max-time 25 -o /dev/null -w '%{http_code}' "$base/api/projects")" = 401
curl -fsS --max-time 25 -H 'Sec-Fetch-Mode: navigate' "$base/workspace" | grep -qi '<!doctype html'
