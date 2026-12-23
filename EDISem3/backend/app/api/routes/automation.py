import os

import requests
from fastapi import APIRouter, HTTPException

from app.api.dependencies import CurrentUser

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


@router.get("/status")
def get_automation_status(_user: CurrentUser) -> dict:
    """Return non-sensitive n8n gateway & CI evidence status for the signed-in workspace."""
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

    return {
        "enabled": bool(data.get("enabled", False)),
        "gatewayUrl": GATEWAY_URL,
        "n8nWebhookUrl": N8N_WEBHOOK_URL,
        "counts": _default_counts(data.get("counts")),
        "recentDeliveries": data.get("recentDeliveries") or [],
        "recentCiResults": data.get("recentCiResults") or [],
        "source": "supabase",
    }
