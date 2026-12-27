import test from 'node:test'
import assert from 'node:assert/strict'
import { filterSourceStatusLines } from './source-status.mjs'

test('filterSourceStatusLines ignores untracked .vercel directories and Vercel-injected root vercel.json only on Vercel', () => {
  const sample = [
    '',
    '?? vercel.json',
    '?? .vercel/',
    '?? site/.vercel/',
    '?? .vercel/project.json',
    ' M site/vercel.json',
    '?? book/draft.md',
    '?? .vercelignore',
  ]
  assert.deepEqual(
    filterSourceStatusLines(sample, { isVercelBuild: true }),
    [' M site/vercel.json', '?? book/draft.md', '?? .vercelignore'],
  )
  assert.deepEqual(
    filterSourceStatusLines(sample, { isVercelBuild: false }),
    ['?? vercel.json', ' M site/vercel.json', '?? book/draft.md', '?? .vercelignore'],
  )
})
