export type WorkhubStatus = 'idle' | 'running' | 'waiting' | 'done'

export type WorkhubAgent = 'antigravity' | 'claude' | 'codex'

export type WorkhubSubtask = {
  id: string
  parentId: string
  title: string
  worktreeId: string
  hostId?: string | null
  agent: WorkhubAgent
  tabId?: string | null
  status: WorkhubStatus
  createdAt: number
  updatedAt: number
}

export type WorkhubRequirement = {
  id: string
  title: string
  worktreeId: string
  worktreeLabel: string
  repoName: string
  worktreePath: string
  hostId?: string | null
  workspaceDir: string
  contextFile: string
  agent: WorkhubAgent
  tabId?: string | null
  status: WorkhubStatus
  createdAt: number
  updatedAt: number
  children: WorkhubSubtask[]
}

export type WorkhubState = {
  version: 1
  items: WorkhubRequirement[]
}

export type WorkhubCreateItemInput = {
  title: string
  worktreeId: string
  worktreeLabel: string
  repoName: string
  worktreePath: string
  hostId?: string | null
  agent: WorkhubAgent
}

export type WorkhubCreateSubtaskInput = {
  title: string
  agent?: WorkhubAgent
  worktreeId?: string
  hostId?: string | null
}

export type WorkhubSpawnSubtaskEvent = {
  parentId: string
  subtask: WorkhubSubtask
  contextFile: string
  parentTitle: string
  prompt: string
}
