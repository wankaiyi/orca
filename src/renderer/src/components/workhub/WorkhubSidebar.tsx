import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import {
  ContextEditorModal,
  NewRequirementModal,
  NewSubtaskModal,
  useWorkspaceChoices
} from './WorkhubModals'
import {
  buildMainInitPrompt,
  buildSubtaskInitPrompt,
  STATUS_LABELS,
  WorkhubTreeItem
} from './WorkhubTreeItem'
import { useAppStore } from '@/store/index'
import { appStoreActions } from '@/store/actions'
import { launchAgentInNewTabWithOutcome } from '@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type {
  WorkhubAgent,
  WorkhubRequirement,
  WorkhubSpawnSubtaskEvent,
  WorkhubState,
  WorkhubStatus,
  WorkhubSubtask
} from '../../../../shared/workhub/workhub-types'

export function WorkhubSidebar({ onSelectNode }: { onSelectNode?: () => void }): React.JSX.Element {
  const [whState, setWhState] = useState<WorkhubState>({ version: 1, items: [] })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | WorkhubStatus>('all')
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())

  // Modals
  const [newItemOpen, setNewItemOpen] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newWorktreeId, setNewWorktreeId] = useState('')
  const [newAgent, setNewAgent] = useState<WorkhubAgent>('antigravity')

  const [newSubParent, setNewSubParent] = useState<WorkhubRequirement | null>(null)
  const [newSubTitle, setNewSubTitle] = useState('')
  const [newSubAgent, setNewSubAgent] = useState<WorkhubAgent>('antigravity')

  const [contextNodeId, setContextNodeId] = useState<string | null>(null)
  const [contextText, setContextText] = useState('')
  const [contextSavedTip, setContextSavedTip] = useState(false)

  const workspaceChoices = useWorkspaceChoices()

  const openOrLaunchTab = useCallback(
    async (args: {
      nodeId: string
      worktreeId: string
      hostId?: string | null
      agent: WorkhubAgent
      tabId?: string | null
      initialPrompt?: string
      activate?: boolean
      autoSubmit?: boolean
    }) => {
      const store = useAppStore.getState()
      const shouldActivate = args.activate !== false

      if (shouldActivate) {
        appStoreActions.setActiveWorktree(
          args.worktreeId,
          (args.hostId || undefined) as ExecutionHostId | undefined
        )
        onSelectNode?.()
      }

      const existingTabs = store.unifiedTabsByWorktree?.[args.worktreeId] ?? []
      if (args.tabId) {
        const hit = existingTabs.find((t) => t.id === args.tabId)
        if (hit) {
          if (shouldActivate) {
            store.focusGroup(args.worktreeId, hit.groupId)
            store.activateTab(hit.id, { worktreeId: args.worktreeId })
          }
          return hit.id
        }
      }

      const outcome = launchAgentInNewTabWithOutcome({
        requestId: createNonSecureContextUuid(),
        agent: args.agent,
        worktreeId: args.worktreeId,
        ...(args.hostId ? { workspaceExecutionHostId: args.hostId as ExecutionHostId } : {}),
        requestedSurface: 'chat',
        ...(args.initialPrompt ? { prompt: args.initialPrompt } : {}),
        promptDelivery: args.autoSubmit ? 'auto-submit' : 'draft',
        activate: shouldActivate
      })

      let launchedTabId: string | null = null
      if (outcome && !('refused' in outcome) && outcome.surface.kind !== 'host-published') {
        launchedTabId = outcome.surface.tabId
      }
      if (launchedTabId) {
        await window.api.workhub.updateNode(args.nodeId, { tabId: launchedTabId })
      }
      return launchedTabId
    },
    [onSelectNode]
  )

  useEffect(() => {
    void window.api.workhub.getState().then((s) => setWhState(s))
    const unsubState = window.api.workhub.onStateChanged((s) => setWhState(s))
    const unsubSpawn = window.api.workhub.onSpawnSubtask((ev: WorkhubSpawnSubtaskEvent) => {
      setCollapsed((prev) => {
        const next = new Set(prev)
        next.delete(ev.parentId)
        return next
      })
      const prompt = buildSubtaskInitPrompt(
        ev.parentTitle,
        ev.subtask.title,
        ev.contextFile,
        ev.prompt
      )
      void openOrLaunchTab({
        nodeId: ev.subtask.id,
        worktreeId: ev.subtask.worktreeId,
        hostId: ev.subtask.hostId,
        agent: ev.subtask.agent,
        initialPrompt: prompt,
        activate: false,
        autoSubmit: Boolean(ev.prompt)
      })
      void window.api.workhub.updateNode(ev.subtask.id, { status: 'running' })
    })
    return () => {
      unsubState()
      unsubSpawn()
    }
  }, [openOrLaunchTab])

  const waitingCount = useMemo(() => {
    let n = 0
    for (const item of whState.items) {
      if (item.status === 'waiting') {
        n++
      }
      for (const c of item.children) {
        if (c.status === 'waiting') {
          n++
        }
      }
    }
    return n
  }, [whState])

  const matchesFilter = (status: WorkhubStatus): boolean => filter === 'all' || status === filter

  const handleCreateItem = async (): Promise<void> => {
    const title = newTitle.trim()
    const chosen =
      workspaceChoices.find((w) => w.worktreeId === newWorktreeId) ?? workspaceChoices[0]
    if (!title || !chosen) {
      return
    }
    const created = await window.api.workhub.createItem({
      title,
      worktreeId: chosen.worktreeId,
      worktreeLabel: chosen.label,
      repoName: chosen.repoName,
      worktreePath: chosen.path,
      hostId: chosen.hostId,
      agent: newAgent
    })
    setNewItemOpen(false)
    setNewTitle('')
    setSelectedId(created.id)
    await openOrLaunchTab({
      nodeId: created.id,
      worktreeId: created.worktreeId,
      hostId: created.hostId,
      agent: created.agent,
      initialPrompt: buildMainInitPrompt(created),
      activate: true,
      autoSubmit: false
    })
  }

  const handleCreateSubtask = async (): Promise<void> => {
    if (!newSubParent || !newSubTitle.trim()) {
      return
    }
    const created = await window.api.workhub.createSubtask(newSubParent.id, {
      title: newSubTitle.trim(),
      agent: newSubAgent
    })
    const parent = newSubParent
    setNewSubParent(null)
    setNewSubTitle('')
    setCollapsed((prev) => {
      const next = new Set(prev)
      next.delete(parent.id)
      return next
    })
    setSelectedId(created.id)
    await openOrLaunchTab({
      nodeId: created.id,
      worktreeId: created.worktreeId,
      hostId: created.hostId,
      agent: created.agent,
      initialPrompt: buildSubtaskInitPrompt(parent.title, created.title, parent.contextFile),
      activate: true,
      autoSubmit: false
    })
  }

  const handleOpenContext = async (nodeId: string): Promise<void> => {
    const content = await window.api.workhub.readContext(nodeId)
    setContextNodeId(nodeId)
    setContextText(content)
    setContextSavedTip(false)
  }

  const handleSaveContext = async (): Promise<void> => {
    if (!contextNodeId) {
      return
    }
    await window.api.workhub.writeContext(contextNodeId, contextText)
    setContextSavedTip(true)
    setTimeout(() => setContextSavedTip(false), 1600)
  }

  const cycleStatus = async (nodeId: string, current: WorkhubStatus): Promise<void> => {
    const order: WorkhubStatus[] = ['idle', 'running', 'waiting', 'done']
    const next = order[(order.indexOf(current) + 1) % order.length]
    await window.api.workhub.updateNode(nodeId, { status: next })
  }

  const openRequirement = (item: WorkhubRequirement): void => {
    setSelectedId(item.id)
    void openOrLaunchTab({
      nodeId: item.id,
      worktreeId: item.worktreeId,
      hostId: item.hostId,
      agent: item.agent,
      tabId: item.tabId,
      initialPrompt: buildMainInitPrompt(item),
      activate: true,
      autoSubmit: false
    })
  }

  const openSubtask = (parent: WorkhubRequirement, child: WorkhubSubtask): void => {
    setSelectedId(child.id)
    void openOrLaunchTab({
      nodeId: child.id,
      worktreeId: child.worktreeId,
      hostId: child.hostId,
      agent: child.agent,
      tabId: child.tabId,
      initialPrompt: buildSubtaskInitPrompt(parent.title, child.title, parent.contextFile),
      activate: true,
      autoSubmit: false
    })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col px-2 pb-2">
      {/* Header */}
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="text-xs font-semibold text-muted-foreground">需求 / 任务</span>
        <button
          type="button"
          onClick={() => {
            setNewWorktreeId(workspaceChoices[0]?.worktreeId ?? '')
            setNewItemOpen(true)
          }}
          className="inline-flex items-center gap-1 rounded-md border border-border bg-accent/50 px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-accent"
        >
          <Plus className="h-3 w-3" /> 新建
        </button>
      </div>

      {/* Status filter bar */}
      <div className="mb-2 flex gap-0.5 rounded-md border border-border/70 bg-muted/30 p-0.5 text-[11px]">
        {(['all', 'idle', 'running', 'waiting', 'done'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`flex flex-1 items-center justify-center gap-1 rounded px-1 py-0.5 whitespace-nowrap transition-colors ${
              filter === f
                ? 'bg-background font-medium text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <span>{f === 'all' ? '全部' : STATUS_LABELS[f]}</span>
            {f === 'waiting' && waitingCount > 0 ? (
              <span className="rounded-full bg-amber-400 px-1 text-[9px] font-bold text-black">
                {waitingCount}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* 2-level Tree */}
      <div className="scrollbar-sleek min-h-0 flex-1 space-y-1 overflow-y-auto">
        {whState.items.map((item) => {
          const visibleChildren = item.children.filter((c) => matchesFilter(c.status))
          if (!matchesFilter(item.status) && visibleChildren.length === 0) {
            return null
          }
          const isExpanded = !collapsed.has(item.id)
          return (
            <WorkhubTreeItem
              key={item.id}
              item={item}
              visibleChildren={visibleChildren}
              isExpanded={isExpanded}
              forceExpand={filter !== 'all'}
              selectedId={selectedId}
              onToggleCollapse={(id) => {
                setCollapsed((prev) => {
                  const next = new Set(prev)
                  if (next.has(id)) {
                    next.delete(id)
                  } else {
                    next.add(id)
                  }
                  return next
                })
              }}
              onSelectRequirement={openRequirement}
              onSelectSubtask={openSubtask}
              onCycleStatus={(id, status) => void cycleStatus(id, status)}
              onNewSubtask={(parentItem) => {
                setNewSubParent(parentItem)
                setNewSubAgent(parentItem.agent)
                setNewSubTitle('')
              }}
              onOpenContext={(id) => void handleOpenContext(id)}
              onDeleteNode={(id, label, isParent) => {
                const msg = isParent
                  ? `确定删除需求「${label}」及其子任务索引吗？`
                  : `确定删除子任务「${label}」吗？`
                if (window.confirm(msg)) {
                  void window.api.workhub.deleteNode(id)
                }
              }}
            />
          )
        })}

        {whState.items.length === 0 ? (
          <div className="px-2 py-8 text-center text-xs text-muted-foreground">
            还没有需求/任务，点击右上角「+ 新建」开始。
            <br />
            支持 Orca 已接入的所有本地与远程 SSH 项目。
          </div>
        ) : null}
      </div>

      <NewRequirementModal
        open={newItemOpen}
        title={newTitle}
        worktreeId={newWorktreeId}
        agent={newAgent}
        workspaceChoices={workspaceChoices}
        onTitleChange={setNewTitle}
        onWorktreeChange={setNewWorktreeId}
        onAgentChange={setNewAgent}
        onClose={() => setNewItemOpen(false)}
        onSubmit={() => void handleCreateItem()}
      />
      <NewSubtaskModal
        parent={newSubParent}
        title={newSubTitle}
        agent={newSubAgent}
        onTitleChange={setNewSubTitle}
        onAgentChange={setNewSubAgent}
        onClose={() => setNewSubParent(null)}
        onSubmit={() => void handleCreateSubtask()}
      />
      <ContextEditorModal
        nodeId={contextNodeId}
        text={contextText}
        savedTip={contextSavedTip}
        onTextChange={setContextText}
        onOpenDir={() => {
          if (contextNodeId) {
            void window.api.workhub.openContextDir(contextNodeId)
          }
        }}
        onSave={() => void handleSaveContext()}
        onClose={() => setContextNodeId(null)}
      />
    </div>
  )
}
