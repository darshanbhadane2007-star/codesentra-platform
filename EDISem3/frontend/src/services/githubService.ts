import type { GitHubBranch, GitHubCommit, GitHubRepository } from '../types/project'
import { apiRequest } from './backend'

const GITHUB_API_BASE = 'https://api.github.com'

/**
 * Extracts owner and repository name from various GitHub URL formats.
 * e.g.,
 * https://github.com/facebook/react
 * https://github.com/facebook/react.git
 * github.com/vercel/next.js
 * vercel/next.js
 */
export function parseGitHubUrl(url: string): { owner: string; repo: string } | null {
  if (!url || typeof url !== 'string') return null
  const clean = url.trim().replace(/\.git$/, '').replace(/\/+$/, '')

  // Matches https://github.com/owner/repo or http://...
  const httpMatch = clean.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)/)
  if (httpMatch && httpMatch[1] && httpMatch[2]) {
    return { owner: httpMatch[1], repo: httpMatch[2] }
  }

  // Matches owner/repo format directly
  const directMatch = clean.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/)
  if (directMatch && directMatch[1] && directMatch[2]) {
    return { owner: directMatch[1], repo: directMatch[2] }
  }

  return null
}

function getAuthHeaders(token?: string): HeadersInit {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github.v3+json',
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  return headers
}

function handleGitHubError(status: number, data: any): string {
  if (status === 404) {
    return 'Repository not found. Please verify the URL or ensure you have access permissions.'
  }
  if (status === 403 && data?.message?.includes('API rate limit')) {
    return 'GitHub API rate limit reached for unauthenticated requests. Please connect a GitHub token or wait a few minutes.'
  }
  if (status === 401) {
    return 'Bad GitHub credentials or expired token. Please re-authenticate.'
  }
  return data?.message || `GitHub API request failed with status code ${status}`
}

/**
 * Fetches public repository metadata from GitHub REST API.
 * Does not require authentication for public repos.
 */
export async function fetchPublicRepository(
  owner: string,
  repo: string,
  token?: string
): Promise<{ success: boolean; data?: GitHubRepository; error?: string }> {
  try {
    const res = await fetch(`${GITHUB_API_BASE}/repos/${owner}/${repo}`, {
      headers: getAuthHeaders(token),
    })

    const json = await res.json()

    if (!res.ok) {
      return { success: false, error: handleGitHubError(res.status, json) }
    }

    const repository: GitHubRepository = {
      id: json.id,
      name: json.name,
      fullName: json.full_name,
      owner: {
        login: json.owner?.login || owner,
        avatarUrl: json.owner?.avatar_url,
        htmlUrl: json.owner?.html_url || `https://github.com/${owner}`,
      },
      description: json.description,
      private: Boolean(json.private),
      htmlUrl: json.html_url,
      defaultBranch: json.default_branch || 'main',
      language: json.language,
      stargazersCount: json.stargazers_count || 0,
      forksCount: json.forks_count || 0,
      updatedAt: json.updated_at,
      sizeKb: json.size || 0,
      openIssuesCount: json.open_issues_count || 0,
    }

    return { success: true, data: repository }
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Network error while contacting GitHub API. Please check your connection.',
    }
  }
}

/**
 * Fetches branches for a repository.
 */
export async function fetchRepositoryBranches(
  owner: string,
  repo: string,
  token?: string
): Promise<{ success: boolean; data?: GitHubBranch[]; error?: string }> {
  try {
    const res = await fetch(`${GITHUB_API_BASE}/repos/${owner}/${repo}/branches?per_page=100`, {
      headers: getAuthHeaders(token),
    })

    const json = await res.json()

    if (!res.ok) {
      return { success: false, error: handleGitHubError(res.status, json) }
    }

    const branches: GitHubBranch[] = (Array.isArray(json) ? json : []).map((b: any) => ({
      name: b.name,
      commitSha: b.commit?.sha || '',
      isProtected: Boolean(b.protected),
    }))

    return { success: true, data: branches }
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to fetch repository branches.' }
  }
}

/**
 * Fetches recent commits for a repository.
 */
export async function fetchRepositoryCommits(
  owner: string,
  repo: string,
  sha?: string,
  token?: string
): Promise<{ success: boolean; data?: GitHubCommit[]; error?: string }> {
  try {
    const query = sha ? `?sha=${encodeURIComponent(sha)}&per_page=20` : '?per_page=20'
    const res = await fetch(`${GITHUB_API_BASE}/repos/${owner}/${repo}/commits${query}`, {
      headers: getAuthHeaders(token),
    })

    const json = await res.json()

    if (!res.ok) {
      return { success: false, error: handleGitHubError(res.status, json) }
    }

    const commits: GitHubCommit[] = (Array.isArray(json) ? json : []).map((c: any) => ({
      sha: c.sha ? c.sha.substring(0, 7) : '',
      message: c.commit?.message?.split('\n')[0] || 'No commit message',
      authorName: c.commit?.author?.name || 'Unknown',
      authorDate: c.commit?.author?.date || '',
    }))

    return { success: true, data: commits }
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to fetch repository commits.' }
  }
}

/**
 * Fetches all accessible repositories for an authenticated user (OAuth/Token).
 */
export async function fetchUserRepositories(
  token: string
): Promise<{ success: boolean; data?: GitHubRepository[]; error?: string }> {
  try {
    const res = await fetch(
      `${GITHUB_API_BASE}/user/repos?sort=updated&per_page=100&affiliation=owner,collaborator,organization_member`,
      {
        headers: getAuthHeaders(token),
      }
    )

    const json = await res.json()

    if (!res.ok) {
      return { success: false, error: handleGitHubError(res.status, json) }
    }

    const repos: GitHubRepository[] = (Array.isArray(json) ? json : []).map((r: any) => ({
      id: r.id,
      name: r.name,
      fullName: r.full_name,
      owner: {
        login: r.owner?.login || '',
        avatarUrl: r.owner?.avatar_url,
        htmlUrl: r.owner?.html_url || '',
      },
      description: r.description,
      private: Boolean(r.private),
      htmlUrl: r.html_url,
      defaultBranch: r.default_branch || 'main',
      language: r.language,
      stargazersCount: r.stargazers_count || 0,
      forksCount: r.forks_count || 0,
      updatedAt: r.updated_at,
      sizeKb: r.size || 0,
      openIssuesCount: r.open_issues_count || 0,
    }))

    return { success: true, data: repos }
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to fetch user repositories.' }
  }
}

// ---------------------------------------------------------------------------
// Backend-managed GitHub OAuth & ML Repository Analysis
// ---------------------------------------------------------------------------

export interface GitHubOAuthStatus {
  connected: boolean
  authorizationAvailable: boolean
  login?: string
  avatarUrl?: string
  scope?: string
  updatedAt?: string | null
  expiresAt?: string | null
  tokenMode?: 'expiring' | 'non-expiring'
  hasRefreshToken?: boolean
  reconnectRequired?: boolean
}

export interface GitHubAnalysisResponse {
  repository: string
  baseRef: string
  targetRef: string
  resolvedBase: string
  resolvedTarget: string
  changedFiles: Array<{ path: string; status: string; additions: number; deletions: number }>
  changedFilesCount: number
  linesAdded: number
  linesDeleted: number
  totalTestsDiscovered: number
  selectedTestsCount: number
  candidateTests: Array<{
    path: string
    language: string
    confidence: number
    reasons: string[]
    mlScore?: number
    mlSelected?: boolean
    mlConfidence?: string
  }>
  defectRisk: {
    modelUsed: string
    riskScore: number
    riskLevel: 'low' | 'medium' | 'high'
    dataLimitations: string[]
  }
  mlSummary: {
    model_used: string
    label_meaning?: string
    data_limitations: string[]
  }
}

async function authorizeGitHub(connect:boolean) {
  try {
    if (!connect && sessionStorage.getItem('codesentra.github.remember') === null) {
      sessionStorage.setItem('codesentra.github.remember', 'true')
    }
  } catch { /* ignore storage restrictions */ }
  const info=await apiRequest<{mode?:string}>('/auth/github/available')
  if(info.mode!=='device'){
    const {authorizeUrl}=await apiRequest<{authorizeUrl:string}>(connect?'/auth/github/login':'/auth/github/signup')
    const parsed = new URL(authorizeUrl)
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'github.com') {
      throw new Error('Unexpected GitHub authorization host.')
    }
    window.location.href=parsed.href
    return
  }
  const auth=await apiRequest<{nonce:string,code:string,interval:number,expires:number}>(
    '/auth/github/device/'+(connect?'connect':'start'),{method:'POST'})
  const modal=document.createElement('dialog')
  modal.style.cssText='margin:auto;background:#ffffff;color:#0f172a;padding:24px;border:1px solid #cbd5e1;border-radius:10px;width:min(400px,92vw);font:14px/1.55 "Geist",system-ui,sans-serif;box-shadow:0 20px 50px rgba(15,23,42,.24)'
  const heading=document.createElement('h2')
  heading.style.cssText='font-size:18px;font-weight:600;margin:0 0 8px'
  heading.textContent='Authorize with GitHub'
  const intro=document.createElement('p')
  intro.style.cssText='color:#475569;margin:0'
  intro.textContent='Enter this one-time code on GitHub. Keep this tab open and return after approval.'
  const codeEl=document.createElement('strong')
  codeEl.style.cssText='display:block;font:600 22px "Geist Mono",ui-monospace,monospace;letter-spacing:2px;margin:16px 0;color:#1d4ed8'
  codeEl.textContent=auth.code
  const link=document.createElement('a')
  link.href='https://github.com/login/device'
  link.target='_blank'
  link.rel='noopener noreferrer'
  link.style.cssText='color:#2563eb;font-weight:500;text-decoration:underline'
  link.textContent='Open GitHub ↗'
  const cancelBtn=document.createElement('button')
  cancelBtn.type='button'
  cancelBtn.style.cssText='float:right;background:#f1f5f9;color:#0f172a;border:1px solid #cbd5e1;border-radius:6px;padding:4px 12px;cursor:pointer'
  cancelBtn.textContent='Cancel'
  cancelBtn.onclick=()=>modal.close()
  const statusEl=document.createElement('p')
  statusEl.setAttribute('role','status')
  statusEl.style.cssText='margin:16px 0 0;color:#64748b;font-size:13px'
  statusEl.textContent='Waiting for approval…'
  modal.append(heading,intro,codeEl,link,cancelBtn,statusEl)
  document.body.append(modal)
  modal.showModal()
  const end=Date.now()+auth.expires*1000
  let wait=auth.interval
  try {
    while(modal.open && Date.now()<end){
      await new Promise(resolve=>setTimeout(resolve,wait*1000))
      if(!modal.open)break
      const result=await apiRequest<{redirect?:string,slow?:boolean}>('/auth/github/device/poll',
        {method:'POST',body:JSON.stringify({nonce:auth.nonce})})
      if(result.slow)wait+=5
      if(result.redirect && modal.open){
        const url=new URL(result.redirect)
        if(url.origin!==location.origin)throw Error('Unexpected sign-in origin.')
        window.location.assign(url.href)
        return
      }
    }
    throw Error(modal.open?'GitHub code expired. Try again.':'GitHub sign-in cancelled.')
  } finally {modal.remove()}
}

export async function startGitHubSignUpOrLogin() { return authorizeGitHub(false) }
export async function startGitHubOAuth() { return authorizeGitHub(true) }

export async function getGitHubOAuthStatus(): Promise<GitHubOAuthStatus> {
  return apiRequest<GitHubOAuthStatus>('/github/status')
}

export async function disconnectGitHubOAuth(): Promise<void> {
  await apiRequest('/github/disconnect', { method: 'DELETE' })
}

export async function fetchBackendGitHubRepos(): Promise<GitHubRepository[]> {
  return apiRequest<GitHubRepository[]>('/github/repos')
}

export async function fetchBackendGitHubBranches(owner: string, repo: string): Promise<GitHubBranch[]> {
  return apiRequest<GitHubBranch[]>(`/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches`)
}

export async function analyzeGitHubRepository(
  owner: string,
  repo: string,
  baseRef: string,
  targetRef: string
): Promise<GitHubAnalysisResponse> {
  return apiRequest<GitHubAnalysisResponse>('/github/analyze', {
    method: 'POST',
    body: JSON.stringify({ owner, repo, baseRef, targetRef }),
  })
}
