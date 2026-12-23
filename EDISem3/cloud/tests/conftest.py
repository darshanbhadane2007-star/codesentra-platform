"""Configure pytest for the cloud overlay without modifying source files."""
import os
import secrets
import sys
from pathlib import Path

CLOUD_ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = CLOUD_ROOT.parent / "backend"
ML_ROOT = CLOUD_ROOT.parent / "ml"

# Default safe test environment so cloud runtime tests run out of the box.
os.environ.setdefault("LOCAL_TEST", "1")
os.environ.setdefault("JWT_SECRET", secrets.token_urlsafe(48))
os.environ.setdefault("GITHUB_CLIENT_ID", "Ov23lix1OuFBZVCyjhaq")

for path in (str(CLOUD_ROOT), str(BACKEND_ROOT), str(ML_ROOT)):
    if path not in sys.path:
        sys.path.insert(0, path)

# Mirror the Vercel staging overlay: prefer EDISem3/cloud/app over EDISem3/backend/app
# while inheriting shared modules from EDISem3/backend/app.
import app  # noqa: E402
import app.api  # noqa: E402
import app.api.routes  # noqa: E402
import app.services  # noqa: E402

for pkg, sub in (
    (app, ""),
    (app.api, "api"),
    (app.api.routes, "api/routes"),
    (app.services, "services"),
):
    overlay_dir = str(CLOUD_ROOT / "app" / sub) if sub else str(CLOUD_ROOT / "app")
    backend_dir = str(BACKEND_ROOT / "app" / sub) if sub else str(BACKEND_ROOT / "app")
    pkg.__path__ = [p for p in (overlay_dir, backend_dir) if Path(p).is_dir()]

# Same overlay for codesentra_ml: prefer cloud pure-Python overrides over base ml.
import codesentra_ml  # noqa: E402

codesentra_ml.__path__ = [
    p
    for p in (
        str(CLOUD_ROOT / "ml" / "codesentra_ml"),
        str(ML_ROOT / "codesentra_ml"),
    )
    if Path(p).is_dir()
]
