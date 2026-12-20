import { selectBatch } from './batch.ts'

// The plugin SDK also runs on native clients. Keep the web surface local.
interface FileItem {
  kind: string
  getAsFile(): File | null
  webkitGetAsEntry?(): { isDirectory: boolean } | null
}
export interface Transfer {
  dropEffect: string
  files: ArrayLike<File>
  items: { add(file: File): unknown }
}
interface Editor {
  disabled: boolean
  readOnly: boolean
  isConnected: boolean
  matches(selector: string): boolean
  dispatchEvent(event: unknown): boolean
}
interface Paste {
  target: unknown
  isTrusted: boolean
  cancelable: boolean
  defaultPrevented: boolean
  clipboardData: { files: ArrayLike<File>; items: ArrayLike<FileItem> } | null
  preventDefault(): void
  stopImmediatePropagation(): void
}
interface Desktop {
  location: { pathname: string; protocol: string }
  navigator: { platform: string; userAgent: string }
  document: {
    activeElement: unknown
    addEventListener(name: string, fn: (e: Paste) => void, capture: boolean): void
    removeEventListener(name: string, fn: (e: Paste) => void, capture: boolean): void
  }
  DataTransfer: new () => Transfer
  DragEvent: new (type: string, init: { dataTransfer: Transfer; bubbles: boolean; cancelable: boolean }) => unknown
}
declare const window: Desktop

function collect(data: NonNullable<Paste['clipboardData']>) {
  const items = Array.from(data.items).filter(item => item.kind === 'file')
  if (items.some(item => item.webkitGetAsEntry?.()?.isDirectory)) return null
  const files = Array.from(data.files)
  if (!files.length) {
    for (const item of items) {
      const file = item.getAsFile()
      if (!file) return null
      files.push(file)
    }
  }
  return selectBatch(files, items.length > 0 && files.length !== items.length)
}

function forward(desktop: Desktop, host: string, event: Paste) {
  if (!event.isTrusted || !event.cancelable || event.defaultPrevented) return
  const target = event.target as Editor | null
  const route = desktop.location.pathname
  // The new agent screen has no host in its path; its composer and drop zone
  // follow the host selected there.
  if (!host || (route !== '/new' && !route.startsWith(`/h/${encodeURIComponent(host)}/workspace/`))) return
  if (!target?.matches?.('textarea[data-composer-input]')) return
  const ready = () => desktop.document.activeElement === target && target.isConnected &&
    !target.disabled && !target.readOnly && desktop.location.pathname === route
  if (!ready() || !event.clipboardData) return
  const files = collect(event.clipboardData)
  if (!files) return

  const transfer = new desktop.DataTransfer()
  for (const file of files) transfer.items.add(file)
  if (transfer.files.length !== files.length) return

  // Electron 44 ignores dropEffect assignments on constructed DataTransfers.
  // Observe the host's actual decision on this probe alone. Cancellation by
  // itself is insufficient: Paseo also cancels dragover when uploads are busy.
  let decision: string | undefined
  Object.defineProperty(transfer, 'dropEffect', {
    configurable: true,
    get: () => decision ?? 'none',
    set: (value: string) => { decision = value },
  })
  const dispatch = (type: string) => !target.dispatchEvent(new desktop.DragEvent(type, {
    dataTransfer: transfer, bubbles: true, cancelable: true,
  }))
  if (!dispatch('dragover') || decision !== 'copy' || !ready()) return
  Reflect.deleteProperty(transfer, 'dropEffect')
  if (!dispatch('drop')) return
  event.preventDefault()
  event.stopImmediatePropagation()
}

export function listen(desktop: Desktop, host: string, online: boolean) {
  const disabled = () => {}
  if (!online || desktop.location.protocol !== 'paseo:' ||
      !desktop.navigator.platform.startsWith('Mac') ||
      !desktop.navigator.userAgent.includes('Electron/')) return disabled
  const onPaste = (event: Paste) => {
    try {
      forward(desktop, host, event)
    } catch {
      // An unsupported clipboard or host must leave ordinary paste available.
    }
  }
  desktop.document.addEventListener('paste', onPaste, true)
  return () => desktop.document.removeEventListener('paste', onPaste, true)
}

const hosts = new Map<string, { users: number; dispose: () => void }>()

// Composer controls can mount twice (toolbar and overflow). Share the listener.
export function connect(host: string, desktop: Desktop = window) {
  let entry = hosts.get(host)
  if (!entry) {
    entry = { users: 0, dispose: listen(desktop, host, true) }
    hosts.set(host, entry)
  }
  entry.users++
  return () => {
    if (--entry.users === 0) {
      entry.dispose()
      hosts.delete(host)
    }
  }
}
