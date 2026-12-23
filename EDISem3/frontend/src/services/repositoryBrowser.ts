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
  | { kind: 'file'; path: string; name: string; size: number; sha?: string; text: string | null; message: string }

export interface CompareStatus {
  status: string
  aheadBy: number
  behindBy: number
  totalCommits: number
  mergeBaseSha: string
  conflictHint: boolean
  filesCount: number
}

export interface PullMergeStatus {
  number: number
  title: string
  state: string
  merged: boolean
  mergeable: boolean | null
  mergeableState: string
  changedFiles: number
  additions: number
  deletions: number
  htmlUrl?: string | null
}

export interface CommitFileResult {
  path: string
  branch: string
  commitSha: string
  contentSha: string
  htmlUrl: string
}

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
export function loadCompareStatus(owner: string, repo: string, baseRef: string, headRef: string) {
  const query = new URLSearchParams({ base: baseRef, head: headRef })
  return apiRequest<CompareStatus>(base(owner, repo) + '/compare-status?' + query)
}
export function loadPullMergeStatus(owner: string, repo: string, prNumber: number) {
  return apiRequest<PullMergeStatus>(base(owner, repo) + `/pulls/${prNumber}`)
}
export function commitRepositoryFile(
  owner: string,
  repo: string,
  payload: { path: string; branch: string; content: string; message: string; sha?: string }
) {
  return apiRequest<CommitFileResult>(base(owner, repo) + '/file', {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}
