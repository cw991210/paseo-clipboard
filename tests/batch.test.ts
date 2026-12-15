import { test } from 'node:test'
import assert from 'node:assert/strict'
import { selectBatch } from '../client/batch.ts'

const first = new File(['1'], 'same.txt')
const second = new File(['2'], 'same.txt')
const unicode = new File(['3'], '두 번째.md')
const pdf = new File(['4'], 'report.pdf', { type: 'application/pdf' })
const png = new File(['5'], 'plot.png', { type: 'image/png' })

test('preserves each file, including equal basenames and Unicode', () => {
  const group = [first, second, unicode]
  const selected = selectBatch(group, false)
  assert.deepEqual(selected, group)
  group.forEach((file, i) => assert.equal(selected?.[i], file))
})
test('keeps a mixed selection together', () => {
  assert.deepEqual(selectBatch([png, pdf], false), [png, pdf])
})
test('leaves image-only pastes to Paseo', () => {
  assert.equal(selectBatch([png], false), null)
  assert.equal(selectBatch([png, new File([], 'photo.HEIC')], false), null)
  assert.equal(selectBatch([new File([], 'a', { type: 'IMAGE/JPG; charset=utf-8' })], false), null)
})
test('rejects empty and incomplete batches', () => {
  assert.equal(selectBatch([pdf], true), null)
  assert.equal(selectBatch([], false), null)
})
