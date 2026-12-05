import type { LocalGitAnalysis, ProjectRecord } from '../types/project'
import { apiRequest, getApiToken } from './backend'

export async function registerLocalRepository(input: {
  repositoryPath: string
  baseRef?: string
  targetRef?: string
}): Promise<ProjectRecord> {
  if (!getApiToken()) throw new Error('Sign in to track a local repository.')
  return apiRequest<ProjectRecord>('/projects/local-git', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function analyzeLocalRepository(
  projectId: string,
  refs?: { baseRef?: string; targetRef?: string }
): Promise<LocalGitAnalysis> {
  if (!getApiToken()) throw new Error('Sign in to analyze a local repository.')
  return apiRequest<LocalGitAnalysis>(`/projects/${encodeURIComponent(projectId)}/local-git/analyze`, {
    method: 'POST',
    body: JSON.stringify(refs ?? {}),
  })
}

export async function getLocalRepositoryStatus(projectId: string) {
  if (!getApiToken()) throw new Error('Sign in to inspect a local repository.')
  return apiRequest<{
    projectId: string
    repositoryPath: string
    branch: string
    headSha: string
    workingTreeStatus: string[]
    changedFilesCount: number
    recentCommitsSinceBase: Array<{ sha: string; message: string }>
  }>(`/projects/${encodeURIComponent(projectId)}/local-git/status`)
}
