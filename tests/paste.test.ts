import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listen, type Transfer as DragData } from '../client/web.ts'

const doc = new File(['notes'], 'notes.md')
const png = new File(['pixels'], 'image.png', { type: 'image/png' })
const item = (file: File, entry: { isDirectory: boolean } | null = { isDirectory: false }) => ({
  kind: 'file', getAsFile: () => file,
  webkitGetAsEntry: () => entry,
})

function setup() {
  const drops: File[][] = []
  const listeners = new Set<(event: typeof paste) => void>()
  const state = { online: true, accept: true, focused: true, editor: true, partial: false,
    loseFocus: false, switchHost: false, handled: true, signal: true, success: true }
  class Transfer {
    files: File[] = []
    items = { add: (file: File) => { if (!state.partial) this.files.push(file) } }
    get dropEffect() { return 'none' }
    set dropEffect(_value: string) { /* Electron ignores writes on constructed transfers. */ }
  }
  class Drag {
    type: string
    dataTransfer: DragData
    constructor(type: string, init: { dataTransfer: DragData }) {
      this.type = type
      this.dataTransfer = init.dataTransfer
    }
  }
  const target = {
    disabled: false, readOnly: false, isConnected: true,
    matches: (selector: string) => state.editor && selector === 'textarea[data-composer-input]',
    dispatchEvent: (event: Drag) => {
      if (event.type === 'dragover') {
        if (state.signal) event.dataTransfer.dropEffect = state.accept ? 'copy' : 'none'
        if (state.loseFocus) state.focused = false
        if (state.switchHost) desktop.location.pathname = '/h/other/workspace/test'
        return !state.handled
      }
      if (event.type === 'drop' && state.success) drops.push(Array.from(event.dataTransfer.files))
      return !state.success
    },
  }
  const paste = {
    target, isTrusted: true, cancelable: true, defaultPrevented: false, stopped: false,
    clipboardData: { files: [doc, png], items: [item(doc), item(png)] },
    preventDefault() { this.defaultPrevented = true },
    stopImmediatePropagation() { this.stopped = true },
  }
  const desktop = {
    location: { pathname: '/h/local/workspace/test', protocol: 'paseo:' },
    navigator: { platform: 'MacIntel', userAgent: 'Desktop Electron/44.0' },
    document: {
      get activeElement() { return state.focused ? target : null },
      addEventListener: (_: string, handler: (e: typeof paste) => void) => listeners.add(handler),
      removeEventListener: (_: string, handler: (e: typeof paste) => void) => listeners.delete(handler),
    },
    DataTransfer: Transfer, DragEvent: Drag,
  }
  const install = () => listen(desktop, 'local', state.online)
  // stopImmediatePropagation keeps later listeners from seeing the paste.
  const fire = () => {
    for (const handler of [...listeners]) {
      if (paste.stopped) break
      handler(paste)
    }
  }
  return { state, desktop, target, paste, drops, install, fire, listeners }
}

test('a reload leaves one listener and one drop, cleanup leaves none', () => {
  const x = setup()
  x.install()()
  const off = x.install()
  assert.equal(x.listeners.size, 1)
  x.fire()
  assert.equal(x.drops.length, 1)
  assert.equal(x.drops[0][0], doc)
  assert.equal(x.drops[0][1], png)
  assert.ok(x.paste.defaultPrevented && x.paste.stopped)
  off()
  x.paste.defaultPrevented = false
  x.fire()
  assert.equal(x.drops.length, 1)
  assert.equal(x.listeners.size, 0)
})

test('files with the same name reach the drop as separate files', () => {
  const x = setup()
  const first = new File(['1'], 'report.txt')
  const second = new File(['2'], 'report.txt')
  x.paste.clipboardData = { files: [first, second], items: [item(first), item(second)] }
  x.install()
  x.fire()
  assert.equal(x.drops.length, 1)
  assert.equal(x.drops[0].length, 2)
  assert.equal(x.drops[0][0], first)
  assert.equal(x.drops[0][1], second)
})

test('forwards files when the clipboard items expose no entry', () => {
  const x = setup()
  x.paste.clipboardData.items = [item(doc, null), item(png, null)]
  x.install()
  x.fire()
  assert.deepEqual(x.drops, [[doc, png]])
})

test('forwards files on the new agent screen', () => {
  const x = setup()
  x.desktop.location.pathname = '/new'
  x.install()
  x.fire()
  assert.deepEqual(x.drops, [[doc, png]])
  assert.ok(x.paste.defaultPrevented && x.paste.stopped)
})

test('two hosts on the new agent screen send one drop', async () => {
  const { connect } = await import('../client/web.ts')
  const x = setup()
  x.desktop.location.pathname = '/new'
  const closeOther = connect('other', x.desktop)
  const closeLocal = connect('local', x.desktop)
  try {
    x.fire()
    assert.deepEqual(x.drops, [[doc, png]])
  } finally {
    closeOther()
    closeLocal()
  }
})

test('uses file items when files is empty', () => {
  const x = setup()
  x.paste.clipboardData.files = []
  x.install()
  x.fire()
  assert.deepEqual(x.drops, [[doc, png]])
})

const refuse: Record<string, (x: ReturnType<typeof setup>) => void> = {
  'text or URL': x => { x.paste.clipboardData = { files: [], items: [] } },
  'images only': x => { x.paste.clipboardData = { files: [png], items: [item(png)] } },
  'folder in selection': x => { x.paste.clipboardData.items[1] = item(png, { isDirectory: true }) },
  'missing file': x => { x.paste.clipboardData.files.pop() },
  'incomplete transfer': x => { x.state.partial = true },
  'synthetic paste': x => { x.paste.isTrusted = false },
  'terminal or search': x => { x.state.editor = false },
  'read only': x => { x.target.readOnly = true },
  'disabled': x => { x.target.disabled = true },
  'not focused': x => { x.state.focused = false },
  'removed': x => { x.target.isConnected = false },
  'not cancelable': x => { x.paste.cancelable = false },
  'wrong host': x => { x.desktop.location.pathname = '/h/local-extra/workspace/test' },
  'unknown host': x => { x.desktop.location.pathname = '/' },
  'other screen': x => { x.desktop.location.pathname = '/new/other' },
  'offline': x => { x.state.online = false },
  'web': x => { x.desktop.navigator.userAgent = 'Chrome' },
  'Windows': x => { x.desktop.navigator.platform = 'Win32' },
  'busy': x => { x.state.accept = false },
  'no explicit copy': x => { x.state.signal = false },
  'unhandled dragover': x => { x.state.handled = false },
  'focus changed': x => { x.state.loseFocus = true },
  'host changed': x => { x.state.switchHost = true },
  'drop not consumed': x => { x.state.success = false },
}
for (const [name, change] of Object.entries(refuse)) {
  test('preserves native paste: ' + name, () => {
    const x = setup()
    change(x)
    x.install()
    x.fire()
    assert.equal(x.drops.length, 0)
    assert.equal(x.paste.defaultPrevented, false)
    assert.equal(x.paste.stopped, false)
  })
}

test('two mounted controls on one host share a listener until both unmount', async () => {
  const { connect } = await import('../client/web.ts')
  const x = setup()
  const offA = connect('local', x.desktop)
  const offB = connect('local', x.desktop)
  assert.equal(x.listeners.size, 1)
  offA()
  x.fire()
  assert.equal(x.drops.length, 1)
  offB()
  assert.equal(x.listeners.size, 0)
})

test('failure to construct a transfer leaves the original paste alone', () => {
  const x = setup()
  x.desktop.DataTransfer = class extends x.desktop.DataTransfer {
    constructor() { super(); throw new Error('Unavailable') }
  }
  x.install()
  x.fire()
  assert.equal(x.paste.defaultPrevented, false)
  assert.equal(x.drops.length, 0)
})

test('two online hosts only handle pastes on their own route', async () => {
  const { connect } = await import('../client/web.ts')
  const x = setup()
  const closeOther = connect('other', x.desktop)
  const closeLocal = connect('local', x.desktop)
  try {
    x.fire()
    assert.deepEqual(x.drops, [[doc, png]])
    x.paste.defaultPrevented = x.paste.stopped = false
    x.desktop.location.pathname = '/h/other/workspace/next'
    x.fire()
    assert.equal(x.drops.length, 2)
    closeOther()
    x.paste.defaultPrevented = x.paste.stopped = false
    x.fire()
    assert.equal(x.drops.length, 2)
    assert.equal(x.paste.defaultPrevented, false)
  } finally {
    closeLocal()
  }
  assert.equal(x.listeners.size, 0)
})
