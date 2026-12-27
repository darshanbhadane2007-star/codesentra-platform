import uuid
from pathlib import Path
from typing import Annotated, Literal

from app.api.dependencies import CurrentUser
from app.core.config import settings
from fastapi import APIRouter, File, HTTPException, Query, UploadFile

router = APIRouter()
ALLOWED_SUFFIXES = (".zip", ".tar.gz", ".tgz")
CHUNK_SIZE = 1024 * 1024
_ZIP_MAGIC = (b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08")
_GZIP_MAGIC = b"\x1f\x8b"


def _is_valid_archive_header(filename: str, head: bytes) -> bool:
    lower = filename.lower()
    if lower.endswith(".zip"):
        return head.startswith(_ZIP_MAGIC)
    if lower.endswith((".tar.gz", ".tgz")):
        return head.startswith(_GZIP_MAGIC)
    return False


@router.post("", status_code=201)
async def upload_archive(
    user: CurrentUser,
    file: Annotated[UploadFile, File()],
    project_id: Annotated[str, Query(min_length=1, max_length=100)],
    variant: Annotated[Literal["baseline", "target"], Query()] = "baseline",
) -> dict[str, str | int]:
    filename = Path(file.filename or "archive.zip").name
    if not filename.lower().endswith(ALLOWED_SUFFIXES):
        raise HTTPException(status_code=415, detail="Upload a .zip or .tar.gz project archive.")

    archive_root = settings.archive_dir.resolve()
    safe_user_id = "".join(c if c.isalnum() or c in "_-" else "_" for c in user["id"])
    user_dir = (archive_root / safe_user_id).resolve()
    if not user_dir.is_relative_to(archive_root):
        raise HTTPException(status_code=400, detail="Invalid upload destination.")
    user_dir.mkdir(parents=True, exist_ok=True)
    safe_name = "".join(character if character.isalnum() or character in "._-" else "_" for character in filename)
    safe_project_id = "".join(character if character.isalnum() or character in "_-" else "_" for character in project_id)
    archive_name = f"{safe_project_id}_{variant}_{uuid.uuid4().hex[:8]}_{safe_name}"
    destination = (user_dir / archive_name).resolve()
    if not destination.is_relative_to(user_dir):
        raise HTTPException(status_code=400, detail="Invalid archive filename.")
    total_bytes = 0
    header_checked = False

    try:
        with destination.open("wb") as output:
            while chunk := await file.read(CHUNK_SIZE):
                if not header_checked:
                    if not _is_valid_archive_header(filename, chunk[:8]):
                        raise HTTPException(
                            status_code=415,
                            detail="File content does not match a valid .zip or .tar.gz archive.",
                        )
                    header_checked = True
                total_bytes += len(chunk)
                if total_bytes > settings.max_archive_bytes:
                    raise HTTPException(status_code=413, detail="Archive exceeds the cloud upload limit of 3 MB.")
                output.write(chunk)
        if total_bytes == 0:
            raise HTTPException(status_code=400, detail="Uploaded archive is empty.")
    except Exception:
        destination.unlink(missing_ok=True)
        raise
    finally:
        await file.close()

    from store import active_store
    try:
        active_store.upload("archives/"+safe_user_id+"/"+archive_name,destination.read_bytes())
    finally:
        destination.unlink(missing_ok=True)
    return {"path": (Path(safe_user_id) / archive_name).as_posix(), "sizeBytes": total_bytes, "filename": filename}

