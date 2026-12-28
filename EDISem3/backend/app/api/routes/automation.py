import os

import requests
from fastapi import APIRouter, HTTPException

from app.api.dependencies import CurrentUser
from app.repositories.projects import ProjectRepository

router = APIRouter()

GATEWAY_URL = "https://lljfbdodedqjpnyqdxic.supabase.co/functions/v1/codesentra-events"
N8N_WEBHOOK_URL = "https://rdxrusher.app.n8n.cloud/webhook/codesentra-verified-events"
SUMMARY_RPC_URL = "https://lljfbdodedqjpnyqdxic.supabase.co/rest/v1/rpc/codesentra_automation_summary"


def _default_counts(raw: dict | None = None) -> dict[str, int]:
    raw = raw or {}
    return {
        "queued": int(raw.get("queued", 0)),
        "running": int(raw.get("running", 0)),
        "forwarded": int(raw.get("forwarded", 0)),
        "dead_letter": int(raw.get("dead_letter", 0)),
    }


def _user_owned_shas(user_id: str) -> set[str]:
    shas: set[str] = set()
    for proj in ProjectRepository().list_for_user(user_id):
        meta = proj.get("metadata") or {}
        if not isinstance(meta, dict):
            continue
        analysis = meta.get("analysis") if isinstance(meta.get("analysis"), dict) else {}
        for candidate in (analysis.get("resolvedTarget"), meta.get("commitSha"), meta.get("headSha")):
            if isinstance(candidate, str) and len(candidate) >= 7:
                shas.add(candidate.strip().lower())
    return shas


def _matches_user_sha(item: dict, owned_shas: set[str]) -> bool:
    sha = str(item.get("targetSha") or "").strip().lower()
    if not sha or not owned_shas:
        return False
    return sha in owned_shas or any(sha.startswith(o) or o.startswith(sha) for o in owned_shas)


@router.get("/status")
def get_automation_status(user: CurrentUser) -> dict:
    """Return non-sensitive n8n gateway & CI evidence scoped to the authenticated user's projects."""
    publishable = os.getenv("CODESENTRA_PUBLISHABLE", "").strip()
    sync_key = os.getenv("CODESENTRA_SYNC_KEY", "").strip()
    local_test = os.getenv("LOCAL_TEST") == "1" and not os.getenv("VERCEL")

    if local_test or not (publishable and sync_key):
        return {
            "enabled": False,
            "gatewayUrl": GATEWAY_URL,
            "n8nWebhookUrl": N8N_WEBHOOK_URL,
            "counts": _default_counts(),
            "recentDeliveries": [],
            "recentCiResults": [],
            "source": "local",
        }

    owned_shas = _user_owned_shas(user["id"])
    if not owned_shas:
        return {
            "enabled": False,
            "gatewayUrl": GATEWAY_URL,
            "n8nWebhookUrl": N8N_WEBHOOK_URL,
            "counts": _default_counts(),
            "recentDeliveries": [],
            "recentCiResults": [],
            "source": "supabase",
        }

    try:
        resp = requests.post(
            SUMMARY_RPC_URL,
            headers={"apikey": publishable, "x-codesentra-sync": sync_key},
            json={},
            timeout=10,
            allow_redirects=False,
        )
        resp.raise_for_status()
        data = resp.json() or {}
    except requests.RequestException as exc:
        raise HTTPException(status_code=502, detail="Automation status is temporarily unavailable.") from exc

    deliveries = [
        d for d in (data.get("recentDeliveries") or [])
        if isinstance(d, dict) and _matches_user_sha(d, owned_shas)
    ]
    ci_results = [
        r for r in (data.get("recentCiResults") or [])
        if isinstance(r, dict) and _matches_user_sha(r, owned_shas)
    ]
    scoped_counts = _default_counts()
    for d in deliveries:
        st = str(d.get("state") or "")
        if st in scoped_counts:
            scoped_counts[st] += 1

    return {
        "enabled": bool(data.get("enabled", False)) and bool(deliveries or ci_results),
        "gatewayUrl": GATEWAY_URL,
        "n8nWebhookUrl": N8N_WEBHOOK_URL,
        "counts": scoped_counts,
        "recentDeliveries": deliveries,
        "recentCiResults": ci_results,
        "source": "supabase",
    }
