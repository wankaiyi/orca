import React from 'react'
import { ChevronRight, FileText, Plus, Trash2 } from 'lucide-react'
import type {
  WorkhubAgent,
  WorkhubRequirement,
  WorkhubStatus,
  WorkhubSubtask
} from '../../../../shared/workhub/workhub-types'

export const STATUS_LABELS: Record<WorkhubStatus, string> = {
  idle: '未开始',
  running: '执行中',
  waiting: '待确认',
  done: '已完成'
}

export const STATUS_DOT_CLASS: Record<WorkhubStatus, string> = {
  idle: 'bg-zinc-500',
  running: 'bg-blue-400 animate-pulse',
  waiting: 'bg-amber-400',
  done: 'bg-emerald-400'
}

export const AGENT_SHORT: Record<WorkhubAgent, string> = {
  antigravity: 'agy',
  claude: 'claude',
  codex: 'codex'
}

export function buildMainInitPrompt(req: WorkhubRequirement): string {
  return [
    `[WorkHub 需求主对话上下文]`,
    `需求名称：${req.title}`,
    `需求 ID：${req.id}`,
    `共享上下文文件：${req.contextFile}`,
    `请先读取上述共享上下文文件；完成重要进展或形成决策后同步更新该文件。`,
    `需要拆分并行子任务时，运行终端命令派发到 Orca 左侧二级子任务（使用单引号 heredoc 避免反引号误执行）：`,
    `  workhub-subtask --parent ${req.id} --title "子任务名称" --prompt-stdin <<'EOF'`,
    `  给子任务的清晰指令`,
    `  EOF`,
    `查看子任务状态运行：workhub-subtask --parent ${req.id} --list`
  ].join('\n')
}

export function buildSubtaskInitPrompt(
  parentTitle: string,
  subtaskTitle: string,
  contextFile: string,
  extraPrompt?: string
): string {
  return [
    `[WorkHub 子任务上下文]`,
    `所属需求：${parentTitle}`,
    `当前子任务：${subtaskTitle}`,
    `共享上下文文件：${contextFile}`,
    `请先读取上述共享上下文文件了解背景与既有决策；完成后将关键结论同步写回该文件。`,
    ...(extraPrompt ? ['---', extraPrompt] : [])
  ].join('\n')
}

export function WorkhubTreeItem({
  item,
  visibleChildren,
  isExpanded,
  forceExpand,
  selectedId,
  onToggleCollapse,
  onSelectRequirement,
  onSelectSubtask,
  onCycleStatus,
  onNewSubtask,
  onOpenContext,
  onDeleteNode
}: {
  item: WorkhubRequirement
  visibleChildren: WorkhubSubtask[]
  isExpanded: boolean
  forceExpand: boolean
  selectedId: string | null
  onToggleCollapse: (id: string) => void
  onSelectRequirement: (item: WorkhubRequirement) => void
  onSelectSubtask: (parent: WorkhubRequirement, child: WorkhubSubtask) => void
  onCycleStatus: (id: string, status: WorkhubStatus) => void
  onNewSubtask: (item: WorkhubRequirement) => void
  onOpenContext: (id: string) => void
  onDeleteNode: (id: string, label: string, isParent: boolean) => void
}): React.JSX.Element {
  return (
    <div>
      <div
        onClick={() => onSelectRequirement(item)}
        className={`group flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1.5 text-xs transition-colors ${
          selectedId === item.id
            ? 'bg-accent text-foreground'
            : 'text-foreground/90 hover:bg-accent/50'
        }`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onToggleCollapse(item.id)
          }}
          className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center text-muted-foreground ${
            item.children.length === 0 ? 'pointer-events-none opacity-0' : ''
          }`}
        >
          <ChevronRight
            className={`h-3 w-3 transition-transform ${isExpanded ? 'rotate-90' : ''}`}
          />
        </button>
        <button
          type="button"
          title={`${STATUS_LABELS[item.status]}（点击切换状态）`}
          onClick={(e) => {
            e.stopPropagation()
            onCycleStatus(item.id, item.status)
          }}
          className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT_CLASS[item.status]}`}
        />
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{item.title}</div>
          <div className="truncate text-[10px] text-muted-foreground">
            {item.repoName} · {AGENT_SHORT[item.agent]}
            {item.hostId ? ' · 远程' : ''}
          </div>
        </div>
        <div className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
          <button
            type="button"
            title="新建子任务"
            onClick={(e) => {
              e.stopPropagation()
              onNewSubtask(item)
            }}
            className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
          >
            <Plus className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="查看/编辑共享上下文 context.md"
            onClick={(e) => {
              e.stopPropagation()
              onOpenContext(item.id)
            }}
            className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
          >
            <FileText className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="删除"
            onClick={(e) => {
              e.stopPropagation()
              onDeleteNode(item.id, item.title, true)
            }}
            className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-red-400"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {item.children.length > 0 && (isExpanded || forceExpand) ? (
        <div className="ml-3.5 mt-0.5 space-y-0.5 border-l border-border/60 pl-2">
          {visibleChildren.map((child) => (
            <div
              key={child.id}
              onClick={() => onSelectSubtask(item, child)}
              className={`group flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-xs transition-colors ${
                selectedId === child.id
                  ? 'bg-accent text-foreground'
                  : 'text-foreground/80 hover:bg-accent/50'
              }`}
            >
              <button
                type="button"
                title={`${STATUS_LABELS[child.status]}（点击切换状态）`}
                onClick={(e) => {
                  e.stopPropagation()
                  onCycleStatus(child.id, child.status)
                }}
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT_CLASS[child.status]}`}
              />
              <span className="min-w-0 flex-1 truncate">{child.title}</span>
              <span className="shrink-0 text-[10px] text-muted-foreground">
                {AGENT_SHORT[child.agent]}
              </span>
              <button
                type="button"
                title="删除子任务"
                onClick={(e) => {
                  e.stopPropagation()
                  onDeleteNode(child.id, child.title, false)
                }}
                className="hidden shrink-0 rounded p-0.5 text-muted-foreground hover:text-red-400 group-hover:inline-flex"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
