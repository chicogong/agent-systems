import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readerRoutes } from './reader-routes.mjs'

for (const pdf of [true, false]) {
  test(`reader deep links and legacy routes with PDF enabled = ${pdf}`, () => {
    const config = readerRoutes(pdf)
    assert.equal(config.cleanUrls, true)
    const destinations = Object.fromEntries(config.redirects.map(r => [r.source, r.destination]))
    assert.equal(destinations['/favicon.ico'], '/favicon.svg')
    assert.equal(destinations['/pdf'], pdf ? undefined : '/downloads')
    assert.ok(config.redirects.every(r => r.permanent === false))
  })
}

test('Git build without downloadable PDF has the same routes as the public artifact', async () => {
  const { readFile } = await import('node:fs/promises')
  const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'))
  assert.deepEqual(config, readerRoutes(false))
})
