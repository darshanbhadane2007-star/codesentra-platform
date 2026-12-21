import { apiRequest } from './backend'

export interface RepositorySummary {
  name: string
  fullName: string
  description: string
  private: boolean
  defaultBranch: string
  language: string
  stars: number
  forks: number
  openIssues: number
  updatedAt: string
  topics: string[]
}
export interface RepositoryEntry { name: string; path: string; type: string; size: number }
export type RepositoryContent =
  | { kind: 'directory'; path: string; entries: RepositoryEntry[] }
  | { kind: 'file'; path: string; name: string; size: number; text: string | null; message: string }

export function repositoryCoordinates(url?: string) {
  // Only use the GitHub repository associated with the saved project.
  if (!url) return null
  const match = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/?$/.exec(url)
  return match && !['.', '..'].includes(match[1]) && !['.', '..'].includes(match[2]) ? { owner: match[1], repo: match[2] } : null
}
function base(owner: string, repo: string) {
  return `/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`
}
export function loadRepositorySummary(owner: string, repo: string) {
  return apiRequest<RepositorySummary>(base(owner, repo) + '/summary')
}
export function browseRepository(owner: string, repo: string, ref: string, path: string) {
  const query = new URLSearchParams({ref,path})
  return apiRequest<RepositoryContent>(base(owner, repo) + '/browse?' + query)
}
