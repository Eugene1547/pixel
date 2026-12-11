import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { RecoveryEntry } from '../shared/types'
import { deserializeProject } from '../core/project'
import { documentsEqual } from '../core/document-equality'

export class RecoveryRepository {
  private queue: Promise<unknown> = Promise.resolve()
  private revisions = new Map<string, number>()
  constructor(private directory: string) {}
  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation)
    this.queue = result.catch(() => {})
    return result
  }
  private accept(id: string, revision: number): boolean {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id) || !Number.isSafeInteger(revision) || revision < 1) throw new Error('Invalid recovery revision')
    if (revision < (this.revisions.get(id) ?? 0)) return false
    this.revisions.set(id, revision)
    return true
  }
  write(entry: Pick<RecoveryEntry, 'id' | 'path' | 'bytes'>, revision: number): Promise<void> {
    if (!this.accept(entry.id, revision)) return Promise.resolve()
    if (entry.path !== null && typeof entry.path !== 'string') throw new Error('Invalid recovery path')
    return this.enqueue(async () => {
      if (this.revisions.get(entry.id) !== revision) return
      await mkdir(this.directory, { recursive: true })
      const path = join(this.directory, `${entry.id}.recovery`), temporary = `${path}.tmp`
      const header = Buffer.from(JSON.stringify({ id: entry.id, path: entry.path, savedAt: Date.now() }) + '\n')
      try {
        await writeFile(temporary, Buffer.concat([header, entry.bytes]))
        if (this.revisions.get(entry.id) === revision) await rename(temporary, path)
      } finally { await rm(temporary, { force: true }) }
    })
  }
  clear(id: string, revision: number): Promise<void> {
    if (!this.accept(id, revision)) return Promise.resolve()
    return this.enqueue(() => rm(join(this.directory, `${id}.recovery`), { force: true }))
  }
  read(): Promise<RecoveryEntry[]> {
    return this.enqueue(async () => {
      let names: string[]
      try { names = await readdir(this.directory) } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
        throw error
      }
      const entries: RecoveryEntry[] = []
      for (const name of names.filter(name => /^[a-zA-Z0-9_-]+\.recovery$/.test(name))) {
        const file = join(this.directory, name)
        if ((await stat(file)).size > 301 * 1024 * 1024) continue
        const data = await readFile(file), end = data.indexOf(10)
        if (end < 0 || end > 16 * 1024) continue
        const metadata = JSON.parse(data.subarray(0, end).toString())
        if (metadata.id !== name.slice(0, -9) || !Number.isFinite(metadata.savedAt) || (metadata.path !== null && typeof metadata.path !== 'string')) continue
        const entry: RecoveryEntry = { ...metadata, bytes: new Uint8Array(data.subarray(end + 1)) }
        if (entry.path) {
          try {
            const saved = deserializeProject(new Uint8Array(await readFile(entry.path)))
            if (documentsEqual(saved, deserializeProject(entry.bytes))) { await rm(file); continue }
          } catch { /* A missing or unreadable original still needs recovery. */ }
        }
        entries.push(entry)
      }
      return entries.sort((a, b) => b.savedAt - a.savedAt)
    })
  }
}
