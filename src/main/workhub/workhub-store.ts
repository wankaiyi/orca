import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type {
  WorkhubCreateItemInput,
  WorkhubCreateSubtaskInput,
  WorkhubRequirement,
  WorkhubState,
  WorkhubSubtask
} from '../../shared/workhub/workhub-types'

const HUB_DIR = path.join(os.homedir(), 'work-hub')
const WORKSPACES_DIR = path.join(HUB_DIR, 'workspaces')
const STATE_FILE = path.join(HUB_DIR, 'orca-workhub.json')

function ensureDirs(): void {
  fs.mkdirSync(HUB_DIR, { recursive: true })
  fs.mkdirSync(WORKSPACES_DIR, { recursive: true })
}

function slugify(str: string): string {
  return (
    (str || 'untitled')
      .trim()
      .replace(/[\\/:*?"<>|\s]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32) || 'untitled'
  )
}

function genId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`
}

export class WorkhubStore {
  private state: WorkhubState

  constructor() {
    ensureDirs()
    this.state = this.load()
  }

  private load(): WorkhubState {
    if (!fs.existsSync(STATE_FILE)) {
      const init: WorkhubState = { version: 1, items: [] }
      this.write(init)
      return init
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8')) as Partial<WorkhubState>
      return {
        version: 1,
        items: Array.isArray(parsed.items) ? parsed.items : []
      }
    } catch {
      return { version: 1, items: [] }
    }
  }

  private write(data: WorkhubState): void {
    ensureDirs()
    const tmp = `${STATE_FILE}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8')
    fs.renameSync(tmp, STATE_FILE)
  }

  save(): void {
    this.write(this.state)
  }

  getState(): WorkhubState {
    return this.state
  }

  createItem(input: WorkhubCreateItemInput): WorkhubRequirement {
    const id = genId('req')
    const cleanTitle = (input.title || '未命名事项').trim()
    const wsName = `${id}-${slugify(cleanTitle)}`
    const workspaceDir = path.join(WORKSPACES_DIR, wsName)
    const contextFile = path.join(workspaceDir, 'context.md')

    fs.mkdirSync(workspaceDir, { recursive: true })
    const today = new Date().toISOString().slice(0, 10)
    const initialContext = [
      `# ${cleanTitle}`,
      '',
      `> 创建时间：${today}`,
      `> 项目：${input.repoName} / ${input.worktreeLabel}`,
      `> 路径：${input.worktreePath || '（未指定）'}`,
      input.hostId ? `> 远程主机：${input.hostId}` : null,
      '',
      '## 背景与目标',
      '',
      '## 关键决策',
      '',
      '## 子任务与进展',
      ''
    ]
      .filter((line) => line !== null)
      .join('\n')
    fs.writeFileSync(contextFile, initialContext, 'utf-8')

    const now = Date.now()
    const item: WorkhubRequirement = {
      id,
      title: cleanTitle,
      worktreeId: input.worktreeId,
      worktreeLabel: input.worktreeLabel,
      repoName: input.repoName,
      worktreePath: input.worktreePath,
      hostId: input.hostId ?? null,
      workspaceDir,
      contextFile,
      agent: input.agent || 'antigravity',
      tabId: null,
      status: 'idle',
      createdAt: now,
      updatedAt: now,
      children: []
    }
    this.state.items.unshift(item)
    this.save()
    return item
  }

  createSubtask(parentId: string, input: WorkhubCreateSubtaskInput): WorkhubSubtask {
    const parent = this.state.items.find((item) => item.id === parentId)
    if (!parent) {
      throw new Error(`找不到父级需求: ${parentId}`)
    }
    const now = Date.now()
    const child: WorkhubSubtask = {
      id: genId('sub'),
      parentId,
      title: (input.title || '未命名子任务').trim(),
      worktreeId: input.worktreeId || parent.worktreeId,
      hostId: input.hostId !== undefined ? input.hostId : parent.hostId,
      agent: input.agent || parent.agent,
      tabId: null,
      status: 'idle',
      createdAt: now,
      updatedAt: now
    }
    parent.children.push(child)
    parent.updatedAt = now
    this.save()
    return child
  }

  findNode(
    nodeId: string
  ):
    | { node: WorkhubRequirement; parent: null; isSubtask: false }
    | { node: WorkhubSubtask; parent: WorkhubRequirement; isSubtask: true }
    | null {
    for (const item of this.state.items) {
      if (item.id === nodeId) {
        return { node: item, parent: null, isSubtask: false }
      }
      for (const child of item.children) {
        if (child.id === nodeId) {
          return { node: child, parent: item, isSubtask: true }
        }
      }
    }
    return null
  }

  updateNode(
    nodeId: string,
    patch: Partial<Pick<WorkhubRequirement, 'title' | 'status' | 'agent' | 'tabId'>>
  ): WorkhubRequirement | WorkhubSubtask | null {
    const found = this.findNode(nodeId)
    if (!found) {
      return null
    }
    Object.assign(found.node, patch, { updatedAt: Date.now() })
    if (found.parent) {
      found.parent.updatedAt = Date.now()
    }
    this.save()
    return found.node
  }

  deleteNode(nodeId: string): boolean {
    const idx = this.state.items.findIndex((item) => item.id === nodeId)
    if (idx !== -1) {
      this.state.items.splice(idx, 1)
      this.save()
      return true
    }
    for (const item of this.state.items) {
      const cidx = item.children.findIndex((child) => child.id === nodeId)
      if (cidx !== -1) {
        item.children.splice(cidx, 1)
        item.updatedAt = Date.now()
        this.save()
        return true
      }
    }
    return false
  }

  readContext(nodeId: string): string {
    const found = this.findNode(nodeId)
    if (!found) {
      return ''
    }
    const root = found.parent ?? found.node
    if (!root.contextFile || !fs.existsSync(root.contextFile)) {
      return ''
    }
    return fs.readFileSync(root.contextFile, 'utf-8')
  }

  writeContext(nodeId: string, content: string): boolean {
    const found = this.findNode(nodeId)
    if (!found) {
      return false
    }
    const root = found.parent ?? found.node
    fs.mkdirSync(path.dirname(root.contextFile), { recursive: true })
    fs.writeFileSync(root.contextFile, content, 'utf-8')
    root.updatedAt = Date.now()
    this.save()
    return true
  }
}

export { HUB_DIR }
