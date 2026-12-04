import { deleteAllDrafts } from '@/features/drafts/draftStore'
import { stopOutbox } from '@/features/outbox/outboxStore'
import { setVisitorDemoMark } from '@/features/tryDemo/tryDemoApi'

/**
 * Takes a visitor demo off this browser: the demo bar's mark, and every on-device copy of the demo company's data
 * (outbox, drafts, catalogue, cache). Used when the visitor ends their demo, and when they make their own company
 * from it (TRY_THE_DEMO_PLAN.md, version 3).
 */
export async function clearFromThisBrowser(clientId: string): Promise<void> {
  setVisitorDemoMark(null)
  await Promise.all([stopOutbox({ deleteData: true }), deleteAllDrafts()]).catch(() => undefined)
  try {
    const databases = (await indexedDB.databases?.()) ?? []
    for (const database of databases) {
      if (database.name?.includes(clientId)) indexedDB.deleteDatabase(database.name)
    }
  } catch {
    // Browsers without databases(): the copies are deleted with the session on sign-out.
  }
}
