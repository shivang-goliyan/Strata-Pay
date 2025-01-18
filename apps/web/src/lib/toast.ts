type ToastVariant = 'default' | 'success' | 'error'

export type Toast = { id: number; message: string; variant: ToastVariant }

type Listener = (toasts: Toast[]) => void

let nextId = 0
let toasts: Toast[] = []
const listeners = new Set<Listener>()

function emit() {
  const snapshot = [...toasts]
  listeners.forEach(fn => fn(snapshot))
}

export function toast(message: string, variant: ToastVariant = 'default') {
  const tid = ++nextId
  toasts = [...toasts, { id: tid, message, variant }]
  emit()
  setTimeout(() => {
    toasts = toasts.filter(t => t.id !== tid)
    emit()
  }, 3500)
}

export function subscribe(fn: Listener): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
