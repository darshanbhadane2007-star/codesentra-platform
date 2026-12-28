from fastapi import APIRouter

from app.api.routes import archives, auth, automation, github, health, local_git, ml, projects, settings

api_router = APIRouter(prefix="/api")
api_router.include_router(health.router, tags=["health"])
api_router.include_router(auth.router, prefix="/auth", tags=["authentication"])
api_router.include_router(github.auth_github_router, prefix="/auth/github", tags=["github-oauth"])
api_router.include_router(github.github_router, prefix="/github", tags=["github"])
api_router.include_router(projects.router, prefix="/projects", tags=["projects"])
api_router.include_router(local_git.router, prefix="/projects", tags=["local Git"])
api_router.include_router(archives.router, prefix="/archives", tags=["archives"])
api_router.include_router(ml.router, prefix="/ml", tags=["ml"])
api_router.include_router(automation.router, prefix="/automation", tags=["automation"])
api_router.include_router(settings.router, prefix="/settings", tags=["settings"])
