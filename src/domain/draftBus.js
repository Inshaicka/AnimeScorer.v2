// Мост между формой оценки и списком: перед облачным бэкапом просим форму
// дописать черновик в localStorage, чтобы не потерять несохранённые оценки.
const listeners = new Set()

export function flushPendingDraft() {
  for (const listener of listeners) listener()
}

export function subscribeDraftFlush(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
