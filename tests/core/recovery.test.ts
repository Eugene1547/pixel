import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { RecoveryRepository } from '../../src/main/recovery'
import { createDocument, editablePixels } from '../../src/core/document'
import { deserializeProject, serializeProject } from '../../src/core/project'

let directory: string, repository: RecoveryRepository
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'pixel-recovery-')); repository = new RecoveryRepository(join(directory, 'records')) })
afterEach(async () => { await rm(directory, { recursive: true, force: true }) })
describe('document recovery writes', () => {
  it('does not resurrect a discarded record when older writes finish or arrive late', async () => {
    const bytes = serializeProject(createDocument())
    const writing = repository.write({ id: 'first', path: null, bytes }, 1)
    const clearing = repository.clear('first', 2)
    await Promise.all([writing, clearing])
    await repository.write({ id: 'first', path: null, bytes }, 1)
    expect(await repository.read()).toEqual([])
  })
  it('keeps records independent and only persists the latest revision', async () => {
    const old = createDocument(2, 1, 'Old'), latest = createDocument(2, 1, 'Latest')
    await Promise.all([
      repository.write({ id: 'first', path: null, bytes: serializeProject(old) }, 1),
      repository.write({ id: 'second', path: null, bytes: serializeProject(old) }, 1),
      repository.write({ id: 'first', path: null, bytes: serializeProject(latest) }, 2)
    ])
    const entries = await repository.read()
    expect(entries).toHaveLength(2)
    expect(deserializeProject(entries.find(entry => entry.id === 'first')!.bytes).name).toBe('Latest')
    await repository.clear('first', 3)
    expect((await repository.read()).map(entry => entry.id)).toEqual(['second'])
  })
  it('removes recovery matching the saved file, and retains actual unsaved content after restart', async () => {
    const doc = createDocument(1, 1), path = join(directory, 'saved.pxdoc')
    await writeFile(path, serializeProject(doc))
    await repository.write({ id: 'saved', path, bytes: serializeProject(doc) }, 1)
    editablePixels(doc, doc.frames[0].id, doc.layers[0].id).set([20, 50, 80, 100])
    await repository.write({ id: 'unsaved', path, bytes: serializeProject(doc) }, 1)
    const reopened = new RecoveryRepository(join(directory, 'records')), entries = await reopened.read()
    expect(entries.map(entry => entry.id)).toEqual(['unsaved'])
    expect(entries[0].path).toBe(path)
    expect(deserializeProject(entries[0].bytes).contents).toEqual(doc.contents)
  })
})
