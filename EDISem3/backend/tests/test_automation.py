from fastapi.testclient import TestClient

from app.main import app


def test_automation_status_requires_auth_and_returns_safe_shape(test_storage: None) -> None:
    with TestClient(app) as client:
        assert client.get("/api/automation/status").status_code == 401

        signup = client.post(
            "/api/auth/signup",
            json={
                "name": "Automation QA",
                "email": "automation-qa@example.com",
                "password": "safe-password-123",
            },
        )
        assert signup.status_code == 201
        headers = {"Authorization": f"Bearer {signup.json()['accessToken']}"}

        resp = client.get("/api/automation/status", headers=headers)
        assert resp.status_code == 200
        body = resp.json()
        assert body["enabled"] is False
        assert body["counts"] == {"queued": 0, "running": 0, "forwarded": 0, "dead_letter": 0}
        assert body["recentDeliveries"] == []
        assert body["recentCiResults"] == []
        assert "codesentra-verified-events" in body["n8nWebhookUrl"]
