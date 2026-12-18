'use client'
import { useState, useEffect, useCallback } from 'react'

const CHECKLIST_KEY = 'ccar-p-checklist'

function readChecklist(): Record<string, boolean> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(CHECKLIST_KEY)
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {}
  } catch {
    return {}
  }
}

function writeChecklist(state: Record<string, boolean>): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(CHECKLIST_KEY, JSON.stringify(state))
}

export function useChecklist() {
  const [state, setState] = useState<Record<string, boolean>>({})

  useEffect(() => {
    setState(readChecklist())
  }, [])

  const toggle = useCallback((objectiveId: string) => {
    setState(prev => {
      const next = { ...prev, [objectiveId]: !prev[objectiveId] }
      writeChecklist(next)
      return next
    })
  }, [])

  const setChecked = useCallback((objectiveId: string, checked: boolean) => {
    setState(prev => {
      const next = { ...prev, [objectiveId]: checked }
      writeChecklist(next)
      return next
    })
  }, [])

  return { state, toggle, setChecked }
}
