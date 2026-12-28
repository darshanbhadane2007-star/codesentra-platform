from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

ProjectSource = Literal["github_oauth", "github_url", "local_upload", "local_git"]
ProjectStatus = Literal["pending", "uploading", "parsing", "ready", "analyzed", "failed"]


class ProjectCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    sourceType: ProjectSource
    repoUrl: str | None = Field(default=None, max_length=500)
    defaultBranch: str | None = Field(default=None, max_length=255)
    baseRef: str = Field(min_length=1, max_length=255)
    targetRef: str = Field(min_length=1, max_length=255)
    language: str = Field(default="TypeScript", max_length=80)
    status: ProjectStatus = "ready"
    filesCount: int = Field(default=0, ge=0, le=10_000_000)
    storagePath: str | None = Field(default=None, max_length=1000)
    metadata: dict[str, Any] = Field(default_factory=dict)

    @field_validator("name")
    @classmethod
    def trim_name(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Project name cannot be blank.")
        return normalized


class ProjectRead(BaseModel):
    id: str
    userId: str
    name: str
    description: str | None = None
    sourceType: ProjectSource
    repoUrl: str | None = None
    defaultBranch: str | None = None
    baseRef: str
    targetRef: str
    language: str
    status: ProjectStatus
    filesCount: int
    storagePath: str | None = None
    createdAt: datetime
    updatedAt: datetime
    metadata: dict[str, Any] = Field(default_factory=dict)


class ProjectUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    defaultBranch: str | None = Field(default=None, min_length=1, max_length=255)
    baseRef: str | None = Field(default=None, min_length=1, max_length=255)
    targetRef: str | None = Field(default=None, min_length=1, max_length=255)

    @field_validator("defaultBranch", "baseRef", "targetRef")
    @classmethod
    def check_branch(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned or cleaned.startswith("-") or ".." in cleaned or any(ord(c) < 32 for c in cleaned):
            raise ValueError("Invalid branch or Git reference.")
        return cleaned


class LocalGitProjectCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    repositoryPath: str = Field(min_length=1, max_length=4096)
    name: str | None = Field(default=None, min_length=1, max_length=160)
    baseRef: str | None = Field(default=None, max_length=255)
    targetRef: str = Field(default="WORKTREE", min_length=1, max_length=255)


class LocalGitAnalysisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    baseRef: str | None = Field(default=None, min_length=1, max_length=255)
    targetRef: str | None = Field(default=None, min_length=1, max_length=255)
