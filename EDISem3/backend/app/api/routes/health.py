from fastapi import APIRouter

router = APIRouter()


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "codesentra-api"}


@router.get("/ready")
def ready():
    from app.db.database import get_connection
    with get_connection() as db:
        db.execute("SELECT id FROM users LIMIT 1").fetchone()
    return {"status": "ready"}
