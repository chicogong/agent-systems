import { readFile } from 'node:fs/promises'
import path from 'node:path'

export const FORMAT_KEYS = ['markdown', 'epub', 'pdf']
const VALID_STATUSES = new Set(['published', 'local-only', 'pending'])
const SHA256_RE = /^[a-f0-9]{64}$/
const COMMIT_RE = /^[a-f0-9]{40}$/
const HTTPS_URL_RE = /^https:\/\/[^\s]+$/

export function formatBytes(bytes) {
  if (!Number.isInteger(bytes) || bytes <= 0) return null
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function validateReleaseManifest(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('release-manifest.json must be a JSON object')
  if (raw.schemaVersion !== 1) throw new Error(`Unsupported release-manifest schemaVersion: ${raw.schemaVersion}`)
  if (typeof raw.repository !== 'string' || !raw.repository.includes('/')) {
    throw new Error('release-manifest.json requires a valid repository field')
  }
  const hasRelease = raw.releaseTag !== null
  if (hasRelease) {
    if (typeof raw.releaseTag !== 'string' || !/^v[0-9A-Za-z._-]+$/.test(raw.releaseTag)) {
      throw new Error(`Invalid releaseTag: ${raw.releaseTag}`)
    }
    if (typeof raw.releaseUrl !== 'string' || !HTTPS_URL_RE.test(raw.releaseUrl)) {
      throw new Error(`Invalid releaseUrl for ${raw.releaseTag}`)
    }
    if (typeof raw.sourceCommit !== 'string' || !COMMIT_RE.test(raw.sourceCommit)) {
      throw new Error(`Invalid sourceCommit for ${raw.releaseTag}`)
    }
  } else {
    if (raw.releaseUrl !== null || raw.sourceCommit !== null) {
      throw new Error('releaseUrl and sourceCommit must be null when releaseTag is null')
    }
  }

  if (!raw.formats || typeof raw.formats !== 'object') {
    throw new Error('release-manifest.json missing formats object')
  }

  const formats = {}
  for (const key of FORMAT_KEYS) {
    const entry = raw.formats[key]
    if (!entry || typeof entry !== 'object') throw new Error(`release-manifest.json missing format: ${key}`)
    if (!VALID_STATUSES.has(entry.status)) throw new Error(`Invalid status for ${key}: ${entry.status}`)
    if (typeof entry.filename !== 'string' || !entry.filename) throw new Error(`Missing filename for ${key}`)
    if (entry.status === 'published') {
      if (!hasRelease) throw new Error(`Published format ${key} requires a non-null releaseTag`)
      if (typeof entry.url !== 'string' || !HTTPS_URL_RE.test(entry.url)) {
        throw new Error(`Published format ${key} requires a valid HTTPS url`)
      }
      if (!Number.isInteger(entry.bytes) || entry.bytes <= 0) {
        throw new Error(`Published format ${key} requires positive integer bytes`)
      }
      if (typeof entry.sha256 !== 'string' || !SHA256_RE.test(entry.sha256)) {
        throw new Error(`Published format ${key} requires a 64-char sha256`)
      }
      if (typeof entry.sourceCommit !== 'string' || !COMMIT_RE.test(entry.sourceCommit)) {
        throw new Error(`Published format ${key} requires a 40-char sourceCommit`)
      }
    } else {
      if (entry.url !== null || entry.bytes !== null || entry.sha256 !== null || entry.sourceCommit !== null) {
        throw new Error(`Unpublished format ${key} (${entry.status}) must have null url/bytes/sha256/sourceCommit`)
      }
    }
    formats[key] = { ...entry }
  }

  return {
    schemaVersion: 1,
    repository: raw.repository,
    releaseTag: raw.releaseTag,
    releaseUrl: raw.releaseUrl,
    releasedAt: raw.releasedAt ?? null,
    sourceCommit: raw.sourceCommit,
    scopeNote: typeof raw.scopeNote === 'string' && raw.scopeNote.trim()
      ? raw.scopeNote.trim()
      : '离线包覆盖 73 个主书单元 + 7 组可运行实验（14 篇前沿专栏见网页端）。',
    formats
  }
}

export async function loadReleaseManifest(repoRoot) {
  const filePath = path.join(repoRoot, 'book', 'release-manifest.json')
  const raw = JSON.parse(await readFile(filePath, 'utf8'))
  return validateReleaseManifest(raw)
}

export function resolveDownloadCatalog(manifest, localArtifacts = {}) {
  const formats = {}
  for (const key of FORMAT_KEYS) {
    const local = localArtifacts[key]
    if (local) {
      formats[key] = {
        key,
        status: 'published',
        available: true,
        source: 'site-bundle',
        label: manifest.formats[key].label,
        filename: local.filename,
        url: local.url,
        bytes: local.bytes,
        sizeText: formatBytes(local.bytes),
        sha256: local.sha256,
        sourceCommit: local.sourceCommit,
        releaseTag: null,
        releaseUrl: null
      }
      continue
    }
    const entry = manifest.formats[key]
    const available = entry.status === 'published'
    formats[key] = {
      key,
      status: entry.status,
      available,
      source: available ? 'github-release' : entry.status,
      label: entry.label,
      filename: entry.filename,
      url: entry.url,
      bytes: entry.bytes,
      sizeText: available ? formatBytes(entry.bytes) : null,
      sha256: entry.sha256,
      sourceCommit: entry.sourceCommit,
      releaseTag: available ? manifest.releaseTag : null,
      releaseUrl: available ? manifest.releaseUrl : null
    }
  }

  const availableKeys = FORMAT_KEYS.filter((key) => formats[key].available)
  return {
    repository: manifest.repository,
    releaseTag: manifest.releaseTag,
    releaseUrl: manifest.releaseUrl,
    releasedAt: manifest.releasedAt,
    sourceCommit: manifest.sourceCommit,
    scopeNote: manifest.scopeNote,
    formats,
    availableKeys,
    hasAnyDownload: availableKeys.length > 0
  }
}

export function describeHomeOfflineEntry(catalog) {
  const labels = {
    markdown: 'Markdown / Obsidian 阅读包',
    epub: 'EPUB 3 电子书',
    pdf: 'PDF 电子预览校样'
  }
  const availableNames = catalog.availableKeys.map((key) => labels[key])
  if (availableNames.length === 0) {
    return {
      heroCta: '离线阅读与本地自建',
      scaffoldCta: '离线阅读与本地构建',
      homeSentence: '[离线阅读与下载页](/downloads)提供 Markdown / Obsidian 阅读包、EPUB 3 与 PDF 电子预览校样的版本状态、本地自建命令及 `/llms.txt` 索引（里程碑 Release 发布后将自动提供直链下载）。',
      llmsDescription: '离线阅读说明、Markdown/Obsidian ZIP 与 EPUB 3 / PDF 本地自建命令及 /llms.txt 入口'
    }
  }
  const shortTags = { markdown: 'ZIP', epub: 'EPUB', pdf: 'PDF' }
  const shortList = catalog.availableKeys.map((key) => shortTags[key]).join(' / ')
  const releasePrefix = catalog.releaseTag ? `当前 ${catalog.releaseTag} Release ` : '当前版本'
  return {
    heroCta: `下载离线版（${shortList}）`,
    scaffoldCta: '下载离线包与脚手架',
    homeSentence: `[离线阅读与下载页](/downloads)已提供${releasePrefix}的 ${availableNames.join('、')}直接下载与 SHA-256 校验，并附本地自建命令与 \`/llms.txt\` 索引。`,
    llmsDescription: `提供 ${availableNames.join('、')}直接下载（含 SHA-256 校验）、本地自建命令与 /llms.txt 入口`
  }
}
