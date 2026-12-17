import React, { useMemo } from 'react'
import { FolderOpen, X } from 'lucide-react'
import { useAppStore } from '@/store/index'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import { folderWorkspaceToWorktree } from '../../../../shared/folder-workspaces/folder-workspace-worktree'
import type { WorkhubAgent, WorkhubRequirement } from '../../../../shared/workhub/workhub-types'

export type WorkspaceChoice = {
  worktreeId: string
  label: string
  repoName: string
  path: string
  hostId: string | null
}

export function useWorkspaceChoices(): WorkspaceChoice[] {
  const repos = useAppStoreKey('repos')
  const worktreesByRepo = useAppStoreKey('worktreesByRepo')
  const folderWorkspaces = useAppStore(selectFolderWorkspaces)

  return useMemo<WorkspaceChoice[]>(() => {
    const repoMap = new Map(repos.map((r) => [r.id, r]))
    const list: WorkspaceChoice[] = []
    for (const [repoId, wts] of Object.entries(worktreesByRepo ?? {})) {
      const repo = repoMap.get(repoId)
      const repoName = repo?.displayName || repoId
      for (const wt of wts ?? []) {
        list.push({
          worktreeId: wt.id,
          label: wt.displayName || wt.branch || wt.id,
          repoName,
          path: wt.path,
          hostId: wt.hostId ?? null
        })
      }
    }
    for (const fw of folderWorkspaces ?? []) {
      const wt = folderWorkspaceToWorktree(fw)
      list.push({
        worktreeId: wt.id,
        label: wt.displayName || wt.path,
        repoName: '文件夹',
        path: wt.path,
        hostId: wt.hostId ?? null
      })
    }
    return list
  }, [repos, worktreesByRepo, folderWorkspaces])
}

export function NewRequirementModal({
  open,
  title,
  worktreeId,
  agent,
  workspaceChoices,
  onTitleChange,
  onWorktreeChange,
  onAgentChange,
  onClose,
  onSubmit
}: {
  open: boolean
  title: string
  worktreeId: string
  agent: WorkhubAgent
  workspaceChoices: WorkspaceChoice[]
  onTitleChange: (v: string) => void
  onWorktreeChange: (v: string) => void
  onAgentChange: (v: WorkhubAgent) => void
  onClose: () => void
  onSubmit: () => void
}): React.JSX.Element | null {
  if (!open) {
    return null
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs">
      <div className="w-[420px] rounded-xl border border-border bg-popover p-4 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm font-semibold">新建需求 / 任务</span>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block text-muted-foreground">名称</label>
            <input
              autoFocus
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  onSubmit()
                }
              }}
              placeholder="例如：桌面端海外改造、修复登录超时"
              className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-foreground outline-none focus:border-ring"
            />
          </div>
          <div>
            <label className="mb-1 block text-muted-foreground">
              关联 Orca 工作区（本地 / 远程）
            </label>
            <select
              value={worktreeId}
              onChange={(e) => onWorktreeChange(e.target.value)}
              className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-foreground outline-none"
            >
              {workspaceChoices.length === 0 ? (
                <option value="">请先在「项目视图」添加一个本地或远程项目</option>
              ) : (
                workspaceChoices.map((w) => (
                  <option key={w.worktreeId} value={w.worktreeId}>
                    {w.repoName} / {w.label}
                    {w.hostId ? ` (远程: ${w.hostId})` : ''}
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-muted-foreground">默认 Agent</label>
            <select
              value={agent}
              onChange={(e) => onAgentChange(e.target.value as WorkhubAgent)}
              className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-foreground outline-none"
            >
              <option value="antigravity">Antigravity (agy)</option>
              <option value="claude">Claude Code (claude)</option>
              <option value="codex">Codex (codex)</option>
            </select>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-3 py-1 text-xs text-muted-foreground hover:bg-accent"
          >
            取消
          </button>
          <button
            type="button"
            disabled={!title.trim() || workspaceChoices.length === 0}
            onClick={onSubmit}
            className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground disabled:opacity-50"
          >
            创建并打开主对话
          </button>
        </div>
      </div>
    </div>
  )
}

export function NewSubtaskModal({
  parent,
  title,
  agent,
  onTitleChange,
  onAgentChange,
  onClose,
  onSubmit
}: {
  parent: WorkhubRequirement | null
  title: string
  agent: WorkhubAgent
  onTitleChange: (v: string) => void
  onAgentChange: (v: WorkhubAgent) => void
  onClose: () => void
  onSubmit: () => void
}): React.JSX.Element | null {
  if (!parent) {
    return null
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs">
      <div className="w-[400px] rounded-xl border border-border bg-popover p-4 shadow-2xl">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-sm font-semibold">新建子任务</span>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mb-3 text-[11px] text-muted-foreground">所属需求：{parent.title}</div>
        <div className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block text-muted-foreground">子任务名称</label>
            <input
              autoFocus
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  onSubmit()
                }
              }}
              placeholder="例如：后端接口排查、前端样式修复"
              className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-foreground outline-none focus:border-ring"
            />
          </div>
          <div>
            <label className="mb-1 block text-muted-foreground">Agent</label>
            <select
              value={agent}
              onChange={(e) => onAgentChange(e.target.value as WorkhubAgent)}
              className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-foreground outline-none"
            >
              <option value="antigravity">Antigravity (agy)</option>
              <option value="claude">Claude Code (claude)</option>
              <option value="codex">Codex (codex)</option>
            </select>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-3 py-1 text-xs text-muted-foreground hover:bg-accent"
          >
            取消
          </button>
          <button
            type="button"
            disabled={!title.trim()}
            onClick={onSubmit}
            className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground disabled:opacity-50"
          >
            创建并打开
          </button>
        </div>
      </div>
    </div>
  )
}

export function ContextEditorModal({
  nodeId,
  text,
  savedTip,
  onTextChange,
  onOpenDir,
  onSave,
  onClose
}: {
  nodeId: string | null
  text: string
  savedTip: boolean
  onTextChange: (v: string) => void
  onOpenDir: () => void
  onSave: () => void
  onClose: () => void
}): React.JSX.Element | null {
  if (!nodeId) {
    return null
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs">
      <div className="flex h-[560px] w-[620px] flex-col rounded-xl border border-border bg-popover p-4 shadow-2xl">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-semibold">共享上下文 (context.md)</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenDir}
              className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
            >
              <FolderOpen className="h-3 w-3" /> Finder
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <textarea
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          spellCheck={false}
          className="min-h-0 flex-1 resize-none rounded-md border border-border bg-background p-3 font-mono text-xs leading-relaxed text-foreground outline-none"
        />
        <div className="mt-3 flex items-center justify-between">
          <span className="text-[11px] text-muted-foreground">
            {savedTip ? '✓ 已保存' : '父对话与所有子任务共享此文件'}
          </span>
          <button
            type="button"
            onClick={onSave}
            className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground"
          >
            保存
          </button>
        </div>
      </div>
    </div>
  )
}
