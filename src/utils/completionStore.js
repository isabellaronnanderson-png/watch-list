import { useSyncExternalStore } from 'react'

// Holds the "Finished" popup that is currently open (or null). A tab opens it
// with the item and an onSave callback; <CompletionModal /> (mounted once in
// App) shows it and calls onSave({ rating, completedAt }) when she presses Save.
//
// mode 'complete': just marked done. Closing the popup keeps it done, dated today.
// mode 'edit': changing an existing diary entry. Closing it changes nothing.

let current = null
const listeners = new Set()

function emit() {
  listeners.forEach((l) => l())
}

export function openCompletion(payload) {
  current = { mode: 'complete', ...payload }
  emit()
}

export function closeCompletion() {
  current = null
  emit()
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useCompletion() {
  return useSyncExternalStore(subscribe, () => current)
}
