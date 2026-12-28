from fastapi import APIRouter, Response, status

from app.api.dependencies import CurrentUser
from app.repositories.projects import ProjectRepository
from app.schemas.projects import ProjectCreate, ProjectRead, ProjectUpdate
from app.services.projects import ProjectService

router = APIRouter()
service = ProjectService(ProjectRepository())


@router.get("", response_model=list[ProjectRead])
def list_projects(user: CurrentUser) -> list[dict]:
    return service.list_for_user(user["id"])


@router.post("", response_model=ProjectRead, status_code=status.HTTP_201_CREATED)
def create_project(payload: ProjectCreate, user: CurrentUser) -> dict:
    return service.create_for_user(user["id"], payload)


@router.patch("/{project_id}", response_model=ProjectRead)
def update_project(project_id: str, payload: ProjectUpdate, user: CurrentUser) -> dict:
    return service.update_for_user(project_id, user["id"], payload.model_dump(exclude_unset=True))


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: str, user: CurrentUser) -> Response:
    service.delete_for_user(project_id, user["id"])
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{project_id}/analysis")
def saved_analysis(project_id: str, user: CurrentUser):
    from fastapi import HTTPException
    project = ProjectRepository().get_for_user(project_id, user["id"])
    if project and project["metadata"].get("analysis"):
        return project["metadata"]["analysis"]
    raise HTTPException(404, "Analysis unavailable")
