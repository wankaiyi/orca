import React, { useCallback, useState } from 'react'
import { WorkhubSidebar } from './WorkhubSidebar'

const STORAGE_KEY = 'orca_workhub_sidebar_mode'

export function WorkhubSidebarHost({
  onSelectNode,
  children
}: {
  onSelectNode?: () => void
  children: React.ReactNode
}): React.JSX.Element {
  const [workhubMode, setWorkhubMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === 'requirements'
    } catch {
      return false
    }
  })

  const toggleWorkhubMode = useCallback((next: boolean) => {
    setWorkhubMode(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? 'requirements' : 'projects')
    } catch {
      // ignore storage failure
    }
  }, [])

  return (
    <>
      <div className="mx-2 mb-2 flex gap-0.5 rounded-md border border-border/70 bg-muted/30 p-0.5 text-[11px]">
        <button
          type="button"
          onClick={() => toggleWorkhubMode(true)}
          className={`flex-1 rounded py-1 font-medium transition-colors ${
            workhubMode
              ? 'bg-background text-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          需求视图
        </button>
        <button
          type="button"
          onClick={() => toggleWorkhubMode(false)}
          className={`flex-1 rounded py-1 font-medium transition-colors ${
            !workhubMode
              ? 'bg-background text-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          项目视图
        </button>
      </div>
      {workhubMode ? <WorkhubSidebar onSelectNode={onSelectNode} /> : children}
    </>
  )
}
