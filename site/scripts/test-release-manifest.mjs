import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  formatBytes,
  validateReleaseManifest,
  loadReleaseManifest,
  resolveDownloadCatalog,
  describeHomeOfflineEntry
} from './release-manifest.mjs'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const GH = 'https://' + 'github.com'

test('committed book/release-manifest.json is valid and resolves cleanly', async () => {
  const manifest = await loadReleaseManifest(repoRoot)
  assert.equal(manifest.schemaVersion, 1)
  assert.equal(manifest.repository, 'chicogong/agent-systems')
  const catalog = resolveDownloadCatalog(manifest)
  assert.equal(typeof catalog.hasAnyDownload, 'boolean')
  assert.ok(catalog.scopeNote.includes('73 个主书单元'))
})

test('published release manifest resolves all three formats with sizes and copy', () => {
  const commit = 'a'.repeat(40)
  const sha = 'b'.repeat(64)
  const manifest = validateReleaseManifest({
    schemaVersion: 1,
    repository: 'chicogong/agent-systems',
    releaseTag: 'v1.1.0',
    releaseUrl: `${GH}/chicogong/agent-systems/releases/tag/v1.1.0`,
    releasedAt: '2026-12-30T08:00:00Z',
    sourceCommit: commit,
    scopeNote: '离线包覆盖 73 个主书单元 + 7 组可运行实验（14 篇前沿专栏见网页端）。',
    formats: {
      markdown: {
        status: 'published',
        label: 'Markdown / Obsidian 阅读包（ZIP）',
        filename: 'agent-systems-md.zip',
        url: `${GH}/chicogong/agent-systems/releases/download/v1.1.0/agent-systems-md.zip`,
        bytes: 4_500_000,
        sha256: sha,
        sourceCommit: commit
      },
      epub: {
        status: 'published',
        label: 'EPUB 3 电子书',
        filename: 'agent-systems.epub',
        url: `${GH}/chicogong/agent-systems/releases/download/v1.1.0/agent-systems.epub`,
        bytes: 2_200_000,
        sha256: sha,
        sourceCommit: commit
      },
      pdf: {
        status: 'published',
        label: 'PDF 电子预览校样（非印刷母版）',
        filename: 'agent-systems-public-preview.pdf',
        url: `${GH}/chicogong/agent-systems/releases/download/v1.1.0/agent-systems-public-preview.pdf`,
        bytes: 12_500_000,
        sha256: sha,
        sourceCommit: commit
      }
    }
  })

  const catalog = resolveDownloadCatalog(manifest)
  assert.equal(catalog.hasAnyDownload, true)
  assert.deepEqual(catalog.availableKeys, ['markdown', 'epub', 'pdf'])
  assert.equal(catalog.formats.pdf.sizeText, formatBytes(12_500_000))
  const copy = describeHomeOfflineEntry(catalog)
  assert.equal(copy.heroCta, '下载离线版（ZIP / EPUB / PDF）')
  assert.match(copy.homeSentence, /v1\.1\.0/)
  assert.match(copy.homeSentence, /EPUB 3/)
})

test('pending manifest avoids promising direct downloads in home copy', () => {
  const manifest = validateReleaseManifest({
    schemaVersion: 1,
    repository: 'chicogong/agent-systems',
    releaseTag: null,
    releaseUrl: null,
    releasedAt: null,
    sourceCommit: null,
    formats: {
      markdown: { status: 'pending', label: 'Markdown', filename: 'agent-systems-md.zip', url: null, bytes: null, sha256: null, sourceCommit: null },
      epub: { status: 'pending', label: 'EPUB 3', filename: 'agent-systems.epub', url: null, bytes: null, sha256: null, sourceCommit: null },
      pdf: { status: 'pending', label: 'PDF', filename: 'agent-systems-public-preview.pdf', url: null, bytes: null, sha256: null, sourceCommit: null }
    }
  })

  const catalog = resolveDownloadCatalog(manifest)
  assert.equal(catalog.hasAnyDownload, false)
  const copy = describeHomeOfflineEntry(catalog)
  assert.equal(copy.heroCta, '离线阅读与本地自建')
  assert.match(copy.homeSentence, /本地自建命令/)
  assert.match(copy.homeSentence, /新版本发布并同步到本站后提供下载/)
})

test('invalid published entry without sha256 is rejected', () => {
  assert.throws(() => validateReleaseManifest({
    schemaVersion: 1,
    repository: 'chicogong/agent-systems',
    releaseTag: 'v1.1.0',
    releaseUrl: `${GH}/chicogong/agent-systems/releases/tag/v1.1.0`,
    releasedAt: '2026-12-30T08:00:00Z',
    sourceCommit: 'a'.repeat(40),
    formats: {
      markdown: { status: 'published', label: 'Markdown', filename: 'agent-systems-md.zip', url: `${GH}/chicogong/agent-systems/releases/download/v1.1.0/agent-systems-md.zip`, bytes: 100, sha256: null, sourceCommit: 'a'.repeat(40) },
      epub: { status: 'local-only', label: 'EPUB', filename: 'agent-systems.epub', url: null, bytes: null, sha256: null, sourceCommit: null },
      pdf: { status: 'local-only', label: 'PDF', filename: 'agent-systems-public-preview.pdf', url: null, bytes: null, sha256: null, sourceCommit: null }
    }
  }), /sha256/)
})
