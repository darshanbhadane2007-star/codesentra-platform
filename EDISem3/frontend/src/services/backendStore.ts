import type { ProjectRecord } from '../types/project'
import { apiRequest, getApiToken } from './backend'

// Historical cache mixed accounts. Never restore or persist project data in it.
try { localStorage.removeItem('codesentra.imported_projects') } catch { /* Storage unavailable */ }

export async function saveProjectRecord(
  payload: Omit<ProjectRecord, 'id' | 'createdAt' | 'updatedAt'>
): Promise<{ success: boolean; data?: ProjectRecord; error?: string }> {
  try {
    if (getApiToken()) {
      const { userId: _userId, ...record } = payload
      return { success: true, data: await apiRequest<ProjectRecord>('/projects', { method: 'POST', body: JSON.stringify(record) }) }
    }
    return {success:false,error:'Sign in to save a project.'}
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Could not save project.' }
  }
}

export async function listProjectRecords(
  userId: string
): Promise<{ success: boolean; data: ProjectRecord[]; error?: string; isLocalFallback: boolean }> {
  try {
    if (getApiToken()) {
      return { success: true, data: await apiRequest<ProjectRecord[]>('/projects'), isLocalFallback: false }
    }
    return {success:false,data:[],error:'Sign in to load projects.',isLocalFallback:false}
  } catch (error) {
    return {
      success: false,
      data: [],
      error: error instanceof Error ? error.message : 'Could not load projects.',
      isLocalFallback: false,
    }
  }
}

export async function deleteProjectRecord(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    if (getApiToken() && !id.startsWith('local_')) {
      await apiRequest<void>(`/projects/${encodeURIComponent(id)}`, { method: 'DELETE' })
    }
    else return {success:false,error:'Sign in to delete a saved project.'}
    return { success: true }
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Could not delete project.' }
  }
}

export async function uploadProjectArchive(
  file: File,
  _userId: string,
  projectId: string,
  variant: 'baseline' | 'target' = 'baseline'
): Promise<{ success: boolean; path?: string; error?: string; isLocalFallback: boolean }> {
  if (!getApiToken()) {
    return {success:false,error:'Sign in to upload archives.',isLocalFallback:false}
  }
  const form = new FormData()
  form.append('file', file)
  try {
    const result = await apiRequest<{ path: string }>(
      `/archives?project_id=${encodeURIComponent(projectId)}&variant=${variant}`,
      { method: 'POST', body: form }
    )
    return { success: true, path: result.path, isLocalFallback: false }
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Archive upload failed.', isLocalFallback: false }
  }
}
