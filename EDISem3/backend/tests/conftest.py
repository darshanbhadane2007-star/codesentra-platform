from pathlib import Path

import pytest
from app.core import security
from app.core.config import settings
from app.db.database import initialize_database


@pytest.fixture(autouse=True)
def _fast_test_password_kdf(monkeypatch: pytest.MonkeyPatch) -> None:
    """Keep production PBKDF2 at 310,000 rounds; use 1,000 only inside pytest for fast runs."""
    monkeypatch.setattr(security, "_PBKDF2_ITERATIONS", 1_000)


@pytest.fixture
def test_storage(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "database_path", tmp_path / "test.sqlite3")
    monkeypatch.setattr(settings, "archive_dir", tmp_path / "archives")
    monkeypatch.setattr(settings, "jwt_secret", "test-only-secret")
    initialize_database()
