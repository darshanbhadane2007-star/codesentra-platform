"""Read-only local Git inspection and test-file impact analysis."""

from __future__ import annotations

import ast
import os
import posixpath
import re
import subprocess
from pathlib import Path
from typing import Any

from fastapi import HTTPException, status

from app.core.config import settings
from app.repositories.projects import ProjectRepository
from app.schemas.projects import LocalGitProjectCreate, ProjectCreate

WORKTREE_REF = "WORKTREE"
MAX_DISCOVERED_FILES = 30_000
MAX_TEST_FILE_BYTES = 512 * 1024
SKIP_DIRS = {".git", ".venv", "venv", "env", "node_modules", "dist", "build", "target", "__pycache__", ".tox"}
TEST_SUFFIXES = {".py", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".go", ".java", ".kt", ".rs"}
SOURCE_SUFFIXES = TEST_SUFFIXES | {".rb", ".php", ".cs", ".cpp", ".cc", ".c", ".h", ".hpp"}
LANGUAGE_BY_SUFFIX = {
    ".py": "Python", ".js": "JavaScript", ".jsx": "JavaScript", ".mjs": "JavaScript",
    ".cjs": "JavaScript", ".ts": "TypeScript", ".tsx": "TypeScript", ".go": "Go",
    ".java": "Java", ".kt": "Kotlin", ".rs": "Rust", ".rb": "Ruby", ".php": "PHP",
    ".cs": "C#", ".cpp": "C++", ".cc": "C++", ".c": "C", ".h": "C/C++", ".hpp": "C++",
}


def _git(repo: Path, *args: str, timeout: int = 15) -> str:
    env = os.environ.copy()
    env.update({"GIT_TERMINAL_PROMPT": "0", "GIT_OPTIONAL_LOCKS": "0"})
    try:
        result = subprocess.run(
            ["git", "-C", str(repo), *args],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            check=False,
            env=env,
        )
    except (OSError, subprocess.TimeoutExpired) as error:
        raise HTTPException(status_code=400, detail="Could not inspect this local Git repository.") from error
    if result.returncode:
        detail = result.stderr.strip().splitlines()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=detail[-1] if detail else "Git could not resolve the requested repository information.",
        )
    return result.stdout


def _resolve_repo(repository_path: str, allowed_roots: tuple[Path, ...]) -> Path:
    supplied = Path(repository_path).expanduser()
    try:
        resolved = supplied.resolve(strict=True)
    except OSError as error:
        raise HTTPException(status_code=422, detail="The repository path does not exist or is not accessible.") from error
    if not resolved.is_dir():
        raise HTTPException(status_code=422, detail="The repository path must be a directory.")

    if not allowed_roots or not any(_is_within(resolved, root) for root in allowed_roots):
        raise HTTPException(
            status_code=403,
            detail="This repository is outside the configured LOCAL_REPOSITORY_ROOTS folders.",
        )
    root_text = _git(resolved, "rev-parse", "--show-toplevel").strip()
    root = Path(root_text).resolve(strict=True)
    if not any(_is_within(root, allowed) for allowed in allowed_roots):
        raise HTTPException(status_code=403, detail="The Git repository root is outside the allowed folders.")
    return root


def _is_within(path: Path, root: Path) -> bool:
    try:
        path.relative_to(root.resolve())
        return True
    except ValueError:
        return False


def _verify_ref(repo: Path, ref: str, *, allow_worktree: bool = False) -> str:
    if allow_worktree and ref == WORKTREE_REF:
        return WORKTREE_REF
    if not ref or ref.startswith("-") or any(ord(char) < 32 for char in ref):
        raise HTTPException(status_code=422, detail="The Git reference is invalid.")
    resolved = _git(repo, "rev-parse", "--verify", "--end-of-options", f"{ref}^{{commit}}").strip()
    return resolved


def _default_base(repo: Path) -> str:
    env = {
        **os.environ,
        "GIT_TERMINAL_PROMPT": "0",
        "GIT_CONFIG_NOSYSTEM": "1",
    }
    try:
        result = subprocess.run(
            ["git", "-C", str(repo), "rev-parse", "--verify", "HEAD^"],
            capture_output=True,
            text=True,
            check=False,
            timeout=15,
            env=env,
        )
        if result.returncode == 0:
            return "HEAD~1"
    except (OSError, subprocess.TimeoutExpired):
        return "HEAD"
    return "HEAD"


def _repo_file_inventory(repo: Path) -> tuple[int, str]:
    extensions: dict[str, int] = {}
    count = 0
    for root, dirs, files in os.walk(repo, followlinks=False):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS and not d.startswith(".")]
        for filename in files:
            count += 1
            suffix = Path(filename).suffix.lower()
            if suffix in LANGUAGE_BY_SUFFIX:
                extensions[suffix] = extensions.get(suffix, 0) + 1
            if count >= MAX_DISCOVERED_FILES:
                break
        if count >= MAX_DISCOVERED_FILES:
            break
    if not extensions:
        return count, "Unknown"
    suffix = max(extensions, key=extensions.get)
    return count, LANGUAGE_BY_SUFFIX[suffix]


def _is_test_file(relative_path: str) -> bool:
    path = Path(relative_path)
    name = path.name.lower()
    parts = {part.lower() for part in path.parts}
    return (
        path.suffix.lower() in TEST_SUFFIXES
        and (
            "tests" in parts
            or "test" in parts
            or "__tests__" in parts
            or name.startswith("test_")
            or "_test." in name
            or ".test." in name
            or ".spec." in name
        )
    )


def _is_source_file(relative_path: str) -> bool:
    return Path(relative_path).suffix.lower() in SOURCE_SUFFIXES and not _is_test_file(relative_path)


def _changed_files(repo: Path, base_ref: str, target_ref: str) -> list[dict[str, Any]]:
    if target_ref == WORKTREE_REF:
        name_output = _git(repo, "diff", "--name-status", "-z", "--find-renames", "--no-ext-diff", "--no-textconv", base_ref)
        stat_output = _git(repo, "diff", "--numstat", "-z", "--no-ext-diff", "--no-textconv", base_ref)
    else:
        name_output = _git(repo, "diff", "--name-status", "-z", "--find-renames", "--no-ext-diff", "--no-textconv", base_ref, target_ref)
        stat_output = _git(repo, "diff", "--numstat", "-z", "--no-ext-diff", "--no-textconv", base_ref, target_ref)

    changes: dict[str, dict[str, Any]] = {}
    name_parts = [part for part in name_output.split("\0") if part]
    index = 0
    while index < len(name_parts):
        change_status = name_parts[index]
        index += 1
        if change_status.startswith(("R", "C")) and index + 1 < len(name_parts):
            old_path, new_path = name_parts[index], name_parts[index + 1]
            index += 2
            changes[new_path] = {"path": new_path, "status": "renamed", "oldPath": old_path, "additions": 0, "deletions": 0}
        elif index < len(name_parts):
            path = name_parts[index]
            index += 1
            changes[path] = {
                "path": path,
                "status": {"A": "added", "M": "modified", "D": "deleted", "T": "modified"}.get(change_status[:1], "modified"),
                "additions": 0,
                "deletions": 0,
            }

    stat_parts = [part for part in stat_output.split("\0") if part]
    index = 0
    while index < len(stat_parts):
        fields = stat_parts[index].split("\t", 2)
        index += 1
        if len(fields) != 3:
            continue
        added, deleted, path = fields
        if not path and index < len(stat_parts):  # rename/copy record in -z mode
            path = stat_parts[index]
            index += 1
        if path in changes:
            changes[path]["additions"] = 0 if added == "-" else int(added)
            changes[path]["deletions"] = 0 if deleted == "-" else int(deleted)

    if target_ref == WORKTREE_REF:
        untracked = _git(repo, "ls-files", "--others", "--exclude-standard", "-z").split("\0")
        for path in filter(None, untracked):
            if path in changes:
                continue
            absolute = repo / path
            additions = 0
            if absolute.is_file() and not absolute.is_symlink() and absolute.stat().st_size <= 1_000_000:
                try:
                    additions = len(absolute.read_bytes().splitlines())
                except OSError:
                    additions = 0
            changes[path] = {"path": path, "status": "untracked", "additions": additions, "deletions": 0}

    return sorted(changes.values(), key=lambda item: item["path"].lower())


def _imports_from_test(path: Path, relative_path: str) -> set[str]:
    try:
        if path.stat().st_size > MAX_TEST_FILE_BYTES:
            return set()
        text = path.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return set()

    imports: set[str] = set()
    if path.suffix.lower() == ".py":
        try:
            tree = ast.parse(text)
        except SyntaxError:
            return set()
        package_base = posixpath.dirname(relative_path).replace("/", ".")
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                imports.update(alias.name.replace(".", "/") for alias in node.names)
            elif isinstance(node, ast.ImportFrom) and node.module:
                imports.add(node.module.replace(".", "/"))
                if node.level:
                    prefix = package_base.split(".")
                    base = "/".join(prefix[: max(0, len(prefix) - node.level + 1)])
                    imports.add(posixpath.normpath(posixpath.join(base, node.module.replace(".", "/"))))
    else:
        imports.update(re.findall(r"(?:from\s+|import\s*)['\"]([^'\"]+)['\"]", text))
        imports.update(re.findall(r"from\s+['\"]([^'\"]+)['\"]", text))
    return {item.lower().replace("\\", "/").removesuffix(".py") for item in imports}


def _test_candidates(repo: Path, changes: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], int]:
    source_changes = [item for item in changes if _is_source_file(item["path"])]
    changed_modules: list[str] = []
    changed_stems: set[str] = set()
    for item in source_changes:
        path = Path(item["path"])
        module = path.with_suffix("").as_posix().lower()
        if module.startswith("src/"):
            module = module[4:]
        changed_modules.append(module)
        changed_stems.add(path.stem.lower())

    candidates: list[dict[str, Any]] = []
    discovered = 0
    for root, dirs, files in os.walk(repo, followlinks=False):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS and not d.startswith(".")]
        for filename in files:
            relative = (Path(root) / filename).relative_to(repo).as_posix()
            if not _is_test_file(relative):
                continue
            discovered += 1
            test_path = Path(root) / filename
            if test_path.is_symlink():
                continue
            reasons: list[str] = []
            if any(change["path"] == relative for change in changes):
                reasons.append("The test file itself changed.")
            imports = _imports_from_test(test_path, relative)
            direct = []
            for module in changed_modules:
                stem = Path(module).name
                if any(
                    imported == module
                    or imported.endswith("/" + module)
                    or module.endswith("/" + imported)
                    or imported.endswith("/" + stem)
                    for imported in imports
                ):
                    direct.append(module)
            if direct:
                reasons.append("Imports changed module(s): " + ", ".join(sorted(set(direct))[:4]))
            path_stems = {part.lower() for part in Path(relative).parts}
            name_matches = sorted(changed_stems & path_stems)
            if name_matches:
                reasons.append("Test path shares a changed module name: " + ", ".join(name_matches[:4]))
            if not reasons:
                candidates.append({"testId": relative, "score": 0.0, "evidence": ["Discovered by convention"], "impactType": "unmatched"})
            else:
                score = 1.0 if direct or relative in {change["path"] for change in changes} else 0.55
                candidates.append({
                    "testId": relative,
                    "score": score,
                    "evidence": reasons,
                    "impactType": "direct_import" if direct else "path_match",
                })
    candidates.sort(key=lambda item: (-item["score"], item["testId"].lower()))
    return candidates, discovered


class LocalGitService:
    def __init__(
        self,
        projects: ProjectRepository | None = None,
        allowed_roots: tuple[Path, ...] | None = None,
    ) -> None:
        self.projects = projects or ProjectRepository()
        self.allowed_roots = allowed_roots if allowed_roots is not None else settings.local_repository_roots

    def register(self, user_id: str, payload: LocalGitProjectCreate) -> dict[str, Any]:
        repo = _resolve_repo(payload.repositoryPath, self.allowed_roots)
        head_sha = _git(repo, "rev-parse", "HEAD").strip()
        branch = _git(repo, "rev-parse", "--abbrev-ref", "HEAD").strip()
        if branch == "HEAD":
            branch = "detached"
        base_ref = payload.baseRef or _default_base(repo)
        _verify_ref(repo, base_ref)
        target_ref = payload.targetRef or WORKTREE_REF
        _verify_ref(repo, target_ref, allow_worktree=True)
        files_count, language = _repo_file_inventory(repo)

        for project in self.projects.list_for_user(user_id):
            if project["sourceType"] == "local_git" and project.get("storagePath"):
                if Path(project["storagePath"]).resolve() == repo:
                    return project

        project = ProjectCreate(
            name=(payload.name or repo.name).strip(),
            description="Locally tracked Git repository. Source files are inspected read-only on this machine.",
            sourceType="local_git",
            repoUrl=None,
            defaultBranch=branch,
            baseRef=base_ref,
            targetRef=target_ref,
            language=language,
            status="ready",
            filesCount=files_count,
            storagePath=str(repo),
            metadata={"headSha": head_sha, "trackingMode": "local_read_only"},
        )
        return self.projects.create(user_id, project.model_dump())

    def _owned_local_project(self, project_id: str, user_id: str) -> tuple[dict[str, Any], Path]:
        project = self.projects.get_for_user(project_id, user_id)
        if not project:
            raise HTTPException(status_code=404, detail="Project not found.")
        if project["sourceType"] != "local_git" or not project.get("storagePath"):
            raise HTTPException(status_code=422, detail="This project is not a locally tracked Git repository.")
        repo = _resolve_repo(project["storagePath"], self.allowed_roots)
        return project, repo

    def status(self, project_id: str, user_id: str) -> dict[str, Any]:
        project, repo = self._owned_local_project(project_id, user_id)
        branch = _git(repo, "rev-parse", "--abbrev-ref", "HEAD").strip()
        head_sha = _git(repo, "rev-parse", "HEAD").strip()
        status_output = _git(repo, "status", "--short", "--branch", "--untracked-files=normal")
        changes = _changed_files(repo, project["baseRef"], project["targetRef"])
        recent_commits = _git(repo, "log", "--format=%h%x09%s", "-10", f"{project['baseRef']}..HEAD").splitlines()
        return {
            "projectId": project_id,
            "repositoryPath": str(repo),
            "branch": "detached" if branch == "HEAD" else branch,
            "headSha": head_sha,
            "workingTreeStatus": status_output.splitlines(),
            "changedFilesCount": len(changes),
            "recentCommitsSinceBase": [
                {"sha": line.split("\t", 1)[0], "message": line.split("\t", 1)[1] if "\t" in line else ""}
                for line in recent_commits
            ],
        }

    def analyze(
        self,
        project_id: str,
        user_id: str,
        base_ref: str | None = None,
        target_ref: str | None = None,
    ) -> dict[str, Any]:
        project, repo = self._owned_local_project(project_id, user_id)
        base = _verify_ref(repo, base_ref or project["baseRef"])
        target = _verify_ref(repo, target_ref or project["targetRef"], allow_worktree=True)
        changes = _changed_files(repo, base, target)
        candidates, test_files_found = _test_candidates(repo, changes)
        source_changes = [item for item in changes if _is_source_file(item["path"])]
        current_branch = _git(repo, "rev-parse", "--abbrev-ref", "HEAD").strip()
        head_sha = _git(repo, "rev-parse", "HEAD").strip()

        return {
            "projectId": project_id,
            "repository": project["name"],
            "branch": "detached" if current_branch == "HEAD" else current_branch,
            "headSha": head_sha,
            "baseRef": base,
            "targetRef": target,
            "summary": {
                "changedFiles": len(changes),
                "changedSourceFiles": len(source_changes),
                "linesAdded": sum(item["additions"] for item in changes),
                "linesDeleted": sum(item["deletions"] for item in changes),
                "testFilesFound": test_files_found,
                "impactedTestFiles": len(candidates),
            },
            "changedFiles": changes,
            "testCandidates": candidates,
            "analysisMethod": "local_static_import_and_path_analysis",
            "limitations": [
                "Analysis reads local Git metadata and test source files but never executes repository code or tests.",
                "Test candidates are file-level static matches; indirect runtime dependencies are not measured.",
                "The current Random Forest was trained on one Python repository and is not used to make this result authoritative.",
                "Untracked non-ignored files are included only when comparing against WORKTREE.",
            ],
        }
