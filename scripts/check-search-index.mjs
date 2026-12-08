#!/usr/bin/env node
/**
 * Stops the build when a page under /app hasn't been decided for Search (SEARCH_PLAN.md §3.3).
 *
 * Every page has to be in the menu (src/layouts/navConfig.ts), or in src/features/search/searchIndex.ts: in
 * EXTRA_PAGES (found by Search, with the words people type) or in NOT_SEARCHABLE (with the reason). Redirects and the
 * not-found page are skipped. It also stops on an entry in searchIndex.ts whose page no longer exists, so the list
 * doesn't fill with pages that are gone.
 *
 * Reads the files as text, so it needs nothing built: `node scripts/check-search-index.mjs`. Runs before every build.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => readFileSync(join(root, path), 'utf8')

const router = read('src/routes/router.tsx')
const start = router.indexOf('path="/app"\n')
const end = router.indexOf('path="/admin/login"')
if (start < 0 || end < 0) {
  console.error('check-search-index: could not find the /app routes in src/routes/router.tsx. Update this script.')
  process.exit(1)
}
const block = router.slice(start, end)

const pages = []
for (const match of block.matchAll(/<Route\b([\s\S]*?)(?:\/>|<\/Route>)/g)) {
  const tag = match[1]
  const path = tag.match(/path="([^"]+)"/)?.[1]
  if (!path || path === '*') continue
  const element = tag.slice(tag.indexOf('element=')).match(/<([A-Z][A-Za-z]+)/)?.[1] ?? ''
  if (element === 'Navigate' || element.endsWith('Redirect')) continue
  pages.push(`/app/${path}`)
}

const pathsIn = (text) => new Set([...text.matchAll(/path: '(\/app[^']*)'/g)].map((m) => m[1]))
const menu = pathsIn(read('src/layouts/navConfig.ts'))
const index = read('src/features/search/searchIndex.ts')
const decided = pathsIn(index)

const missing = pages.filter((page) => !menu.has(page) && !decided.has(page))
const gone = [...decided].filter((path) => !pages.includes(path) && !menu.has(path))

if (missing.length || gone.length) {
  for (const page of missing) {
    console.error(
      `New page ${page} is not in Search. Add it to EXTRA_PAGES in src/features/search/searchIndex.ts (with the words ` +
        `people would type), or to NOT_SEARCHABLE with a reason.`,
    )
  }
  for (const path of gone) {
    console.error(`${path} is in src/features/search/searchIndex.ts, but there is no such page any more. Take it out.`)
  }
  process.exit(1)
}
console.log(`Search index: all ${pages.length} pages decided.`)
