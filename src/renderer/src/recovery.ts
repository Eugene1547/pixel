const revisions = new Map<string, number>()
export function recoveryRevision(id: string): number {
  const revision = (revisions.get(id) ?? 0) + 1
  revisions.set(id, revision)
  return revision
}
export function currentRecoveryRevision(id: string, revision: number): boolean { return revisions.get(id) === revision }
export async function clearSessionRecovery(id: string): Promise<void> {
  await window.desktop?.clearRecovery(id, recoveryRevision(id))
}
