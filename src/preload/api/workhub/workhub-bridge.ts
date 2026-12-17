import { ipcRenderer } from 'electron'
import type {
  WorkhubCreateItemInput,
  WorkhubCreateSubtaskInput,
  WorkhubRequirement,
  WorkhubSpawnSubtaskEvent,
  WorkhubState,
  WorkhubSubtask
} from '../../../shared/workhub/workhub-types'

export type WorkhubApi = {
  getState: () => Promise<WorkhubState>
  createItem: (input: WorkhubCreateItemInput) => Promise<WorkhubRequirement>
  createSubtask: (parentId: string, input: WorkhubCreateSubtaskInput) => Promise<WorkhubSubtask>
  updateNode: (
    nodeId: string,
    patch: Partial<Pick<WorkhubRequirement, 'title' | 'status' | 'agent' | 'tabId'>>
  ) => Promise<WorkhubRequirement | WorkhubSubtask | null>
  deleteNode: (nodeId: string) => Promise<boolean>
  readContext: (nodeId: string) => Promise<string>
  writeContext: (nodeId: string, content: string) => Promise<boolean>
  openContextDir: (nodeId: string) => Promise<boolean>
  onStateChanged: (cb: (state: WorkhubState) => void) => () => void
  onSpawnSubtask: (cb: (payload: WorkhubSpawnSubtaskEvent) => void) => () => void
}

export const workhubApi: WorkhubApi = {
  getState: () => ipcRenderer.invoke('workhub:getState'),
  createItem: (input) => ipcRenderer.invoke('workhub:createItem', input),
  createSubtask: (parentId, input) => ipcRenderer.invoke('workhub:createSubtask', parentId, input),
  updateNode: (nodeId, patch) => ipcRenderer.invoke('workhub:updateNode', nodeId, patch),
  deleteNode: (nodeId) => ipcRenderer.invoke('workhub:deleteNode', nodeId),
  readContext: (nodeId) => ipcRenderer.invoke('workhub:readContext', nodeId),
  writeContext: (nodeId, content) => ipcRenderer.invoke('workhub:writeContext', nodeId, content),
  openContextDir: (nodeId) => ipcRenderer.invoke('workhub:openContextDir', nodeId),
  onStateChanged: (cb) => {
    const listener = (_event: Electron.IpcRendererEvent, state: WorkhubState): void => cb(state)
    ipcRenderer.on('workhub:stateChanged', listener)
    return () => ipcRenderer.removeListener('workhub:stateChanged', listener)
  },
  onSpawnSubtask: (cb) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: WorkhubSpawnSubtaskEvent): void =>
      cb(payload)
    ipcRenderer.on('workhub:spawnSubtask', listener)
    return () => ipcRenderer.removeListener('workhub:spawnSubtask', listener)
  }
}
