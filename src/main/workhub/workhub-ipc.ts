import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { ipcMain, shell } from 'electron'
import { sendToAllFullWindows } from '../window/app-window-routing'
import type {
  WorkhubAgent,
  WorkhubCreateItemInput,
  WorkhubCreateSubtaskInput,
  WorkhubRequirement,
  WorkhubSpawnSubtaskEvent
} from '../../shared/workhub/workhub-types'
import { HUB_DIR, WorkhubStore } from './workhub-store'

const API_INFO_FILE = path.join(HUB_DIR, '.orca-api.json')

let registered = false
const store = new WorkhubStore()

function broadcastState(): void {
  sendToAllFullWindows('workhub:stateChanged', store.getState())
}

function normalizeAgent(raw?: string): WorkhubAgent | undefined {
  if (!raw) {
    return undefined
  }
  if (raw === 'agy' || raw === 'antigravity') {
    return 'antigravity'
  }
  if (raw === 'claude' || raw === 'codex') {
    return raw
  }
  return undefined
}

function startLocalSubtaskServer(): void {
  const token = crypto.randomBytes(16).toString('hex')
  const server = http.createServer((req, res) => {
    const reply = (code: number, body: unknown): void => {
      res.writeHead(code, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    if (req.headers['x-workhub-token'] !== token) {
      reply(401, { ok: false, error: 'unauthorized' })
      return
    }
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    if (req.method === 'GET' && url.pathname === '/api/subtasks') {
      const parentId = url.searchParams.get('parentId') || ''
      const found = store.findNode(parentId)
      if (!found) {
        reply(404, { ok: false, error: 'parent not found' })
        return
      }
      const root = found.parent ?? found.node
      reply(200, {
        ok: true,
        parentId: root.id,
        title: root.title,
        contextFile: root.contextFile,
        subtasks: root.children.map((c) => ({
          id: c.id,
          title: c.title,
          agent: c.agent,
          status: c.status,
          tabId: c.tabId ?? null
        }))
      })
      return
    }
    if (req.method === 'POST' && url.pathname === '/api/subtask') {
      let raw = ''
      req.on('data', (chunk) => {
        raw += chunk
      })
      req.on('end', () => {
        try {
          const parsed = JSON.parse(raw || '{}') as {
            parentId?: string
            title?: string
            prompt?: string
            provider?: string
          }
          if (!parsed.parentId || !parsed.title) {
            reply(400, { ok: false, error: 'parentId and title are required' })
            return
          }
          const parentFound = store.findNode(parsed.parentId)
          if (!parentFound) {
            reply(404, { ok: false, error: `parent ${parsed.parentId} not found` })
            return
          }
          const root = parentFound.parent ?? parentFound.node
          const child = store.createSubtask(root.id, {
            title: parsed.title,
            agent: normalizeAgent(parsed.provider)
          })
          broadcastState()
          const eventPayload: WorkhubSpawnSubtaskEvent = {
            parentId: root.id,
            subtask: child,
            contextFile: root.contextFile,
            parentTitle: root.title,
            prompt: (parsed.prompt || '').trim()
          }
          sendToAllFullWindows('workhub:spawnSubtask', eventPayload)
          reply(200, { ok: true, id: child.id, title: child.title, status: child.status })
        } catch (err) {
          reply(500, { ok: false, error: err instanceof Error ? err.message : String(err) })
        }
      })
      return
    }
    reply(404, { ok: false, error: 'not found' })
  })

  server.listen(0, '127.0.0.1', () => {
    const addr = server.address()
    if (addr && typeof addr === 'object') {
      const apiUrl = `http://127.0.0.1:${addr.port}`
      try {
        fs.writeFileSync(API_INFO_FILE, JSON.stringify({ apiUrl, token }, null, 2), 'utf-8')
      } catch {
        // Ignore non-fatal API file write errors
      }
    }
  })
}

export function registerWorkhubHandlers(): void {
  if (registered) {
    return
  }
  registered = true
  startLocalSubtaskServer()

  ipcMain.handle('workhub:getState', () => store.getState())

  ipcMain.handle('workhub:createItem', (_event, input: WorkhubCreateItemInput) => {
    const item = store.createItem(input)
    broadcastState()
    return item
  })

  ipcMain.handle(
    'workhub:createSubtask',
    (_event, parentId: string, input: WorkhubCreateSubtaskInput) => {
      const child = store.createSubtask(parentId, input)
      broadcastState()
      return child
    }
  )

  ipcMain.handle(
    'workhub:updateNode',
    (
      _event,
      nodeId: string,
      patch: Partial<Pick<WorkhubRequirement, 'title' | 'status' | 'agent' | 'tabId'>>
    ) => {
      const updated = store.updateNode(nodeId, patch)
      broadcastState()
      return updated
    }
  )

  ipcMain.handle('workhub:deleteNode', (_event, nodeId: string) => {
    const ok = store.deleteNode(nodeId)
    broadcastState()
    return ok
  })

  ipcMain.handle('workhub:readContext', (_event, nodeId: string) => store.readContext(nodeId))

  ipcMain.handle('workhub:writeContext', (_event, nodeId: string, content: string) => {
    const ok = store.writeContext(nodeId, content)
    broadcastState()
    return ok
  })

  ipcMain.handle('workhub:openContextDir', (_event, nodeId: string) => {
    const found = store.findNode(nodeId)
    if (!found) {
      return false
    }
    const root = found.parent ?? found.node
    if (root.workspaceDir) {
      void shell.openPath(root.workspaceDir)
    }
    return true
  })
}
