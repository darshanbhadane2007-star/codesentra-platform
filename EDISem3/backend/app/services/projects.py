import json
import re
from typing import Any

from fastapi import HTTPException, status

from app.repositories.projects import ProjectRepository
from app.schemas.projects import ProjectCreate


class ProjectService:
    def __init__(self, projects: ProjectRepository | None = None):
        self.projects = projects or ProjectRepository()

    def list_for_user(self, user_id: str) -> list[dict[str, Any]]:
        return self.projects.list_for_user(user_id)

    def create_for_user(self, user_id: str, payload: ProjectCreate) -> dict[str, Any]:
        if payload.sourceType == "local_git":
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Register local Git repositories through the local Git tracking endpoint.",
            )
        metadata = payload.metadata
        allowed = {"analysis", "githubOwner", "githubRepo", "stars", "commitSha", "prNumber",
                   "baselineArchiveName", "targetArchiveName", "archiveSizeBytes", "targetStoragePath"}
        if set(metadata) - allowed:
            raise HTTPException(422, "Unexpected metadata fields.")
        if len(json.dumps(metadata, ensure_ascii=False).encode()) > 2_500_000:
            raise HTTPException(413, "Analysis metadata exceeds the per-project limit.")
        for path in (payload.storagePath, metadata.get("targetStoragePath")):
            if path is not None and (payload.sourceType != "local_upload" or not isinstance(path, str)
                    or not re.fullmatch(re.escape(user_id) + r"/[A-Za-z0-9_-]+_(baseline|target)_[a-f0-9]{8}_[^/\\]+", path)):
                raise HTTPException(422, "Invalid or foreign archive reference.")
        if payload.repoUrl and not re.fullmatch(r"https://github[.]com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/?",payload.repoUrl):
            raise HTTPException(422, "Expected a GitHub repository URL without credentials.")
        analysis=metadata.get("analysis")
        if analysis is not None:
            if not isinstance(analysis,dict) or payload.sourceType not in ("github_url","github_oauth"):
                raise HTTPException(422, "Invalid analysis metadata.")
            if analysis.get("repository") and (not payload.repoUrl or
                    payload.repoUrl.rstrip("/").removesuffix(".git").lower() != "https://github.com/"+str(analysis["repository"]).lower()):
                raise HTTPException(422, "Analysis repository mismatch.")
            for field in ("changedFiles","candidateTests"):
                rows=analysis.get(field,[])
                if not isinstance(rows,list) or any(not isinstance(row,dict) or not isinstance(row.get("path"),str) for row in rows):
                    raise HTTPException(422, "Invalid file metadata.")
        return self.projects.create(user_id, payload.model_dump())

    def update_for_user(self, project_id: str, user_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        updated = self.projects.update_for_user(project_id, user_id, updates)
        if not updated:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
        return updated

    def delete_for_user(self, project_id: str, user_id: str) -> None:
        if not self.projects.delete_for_user(project_id, user_id):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
