import { readerRoutes } from './reader-routes.mjs'
import { getSourceStatus } from './source-status.mjs'
import { loadReleaseManifest, resolveDownloadCatalog, FORMAT_KEYS } from './release-manifest.mjs'
import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(site, '.vitepress', 'dist')
const origin = process.env.SITE_URL
const pdfPublished = Boolean(process.env.PUBLIC_PDF_FILE)
const markdownPublished = Boolean(process.env.PUBLIC_MARKDOWN_FILE)
const pdfPath = 'book/agent-systems-public-preview.pdf'
if (!origin) throw new Error('SITE_URL is required')
const version = JSON.parse(await readFile(path.join(dist, 'version.json'), 'utf8'))
const currentCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: path.join(site, '..'), encoding: 'utf8' }).trim()
const currentClean = getSourceStatus(path.join(site, '..')).clean
if (version.status !== 'preview' || version.sourceCommit !== currentCommit || version.sourceClean !== currentClean) {
  throw new Error('Public version metadata does not match this source checkout')
}
if (process.env.SITE_RELEASE === '1' && !version.sourceClean) throw new Error('Release candidate contains uncommitted source changes')
const repoRoot = path.join(site, '..')
const releaseManifest = await loadReleaseManifest(repoRoot)
const localArtifacts = {}
if (pdfPublished) {
  localArtifacts.pdf = {
    filename: 'agent-systems-public-preview.pdf',
    url: '/' + pdfPath,
    bytes: (await stat(path.join(dist, pdfPath))).size,
    sha256: process.env.PUBLIC_PDF_SHA256,
    sourceCommit: process.env.PUBLIC_PDF_COMMIT || currentCommit
  }
}
if (markdownPublished) {
  const localMdCommit = process.env.PUBLIC_MARKDOWN_COMMIT || currentCommit
  const localMdPath = `book/agent-systems-md-${localMdCommit.slice(0, 12)}.zip`
  localArtifacts.markdown = {
    filename: path.basename(localMdPath),
    url: '/' + localMdPath,
    bytes: (await stat(path.join(dist, localMdPath))).size,
    sha256: process.env.PUBLIC_MARKDOWN_SHA256,
    sourceCommit: localMdCommit
  }
}
const expectedCatalog = resolveDownloadCatalog(releaseManifest, localArtifacts)
if (version.releaseTag !== expectedCatalog.releaseTag) throw new Error('Release tag metadata mismatch')
if (version.pdfSha256 !== expectedCatalog.formats.pdf.sha256) throw new Error('Public PDF version metadata mismatch')
if (version.markdownSha256 !== expectedCatalog.formats.markdown.sha256) throw new Error('Public Markdown version metadata mismatch')
if (version.epubSha256 !== expectedCatalog.formats.epub.sha256) throw new Error('Public EPUB version metadata mismatch')
if (version.pdfSourceCommit !== expectedCatalog.formats.pdf.sourceCommit) throw new Error('PDF source commit mismatch')
if (version.markdownSourceCommit !== expectedCatalog.formats.markdown.sourceCommit) throw new Error('Markdown source commit mismatch')
if (version.epubSourceCommit !== expectedCatalog.formats.epub.sourceCommit) throw new Error('EPUB source commit mismatch')
for (const key of FORMAT_KEYS) {
  const actualEntry = version.downloads?.[key]
  const expectedEntry = expectedCatalog.formats[key]
  if (!actualEntry || actualEntry.status !== expectedEntry.status || actualEntry.url !== expectedEntry.url || actualEntry.sha256 !== expectedEntry.sha256 || actualEntry.bytes !== expectedEntry.bytes) {
    throw new Error(`version.json downloads.${key} does not match release-manifest`)
  }
}
if (version.analytics !== (process.env.VITE_READER_ANALYTICS === '1' ? 'vercel-aggregate-pageviews' : 'disabled')) throw new Error('Analytics disclosure does not match this build')
const markdownPath = markdownPublished ? `book/agent-systems-md-${version.markdownSourceCommit.slice(0, 12)}.zip` : null

if (process.env.DEPLOY_TARGET === 'vercel') {
  const config = readerRoutes(pdfPublished)
  for (const { destination } of config.redirects) {
    const [rawDest, fragment] = destination.split('#')
    const target = rawDest === '/downloads' ? 'downloads.html' : rawDest.slice(1)
    if (!(await stat(path.join(dist, target))).isFile()) throw new Error('Missing redirect target: ' + target)
    if (fragment) {
      const targetHtml = await readFile(path.join(dist, target), 'utf8')
      if (!targetHtml.includes(`id="${fragment}"`)) throw new Error(`Missing redirect fragment #${fragment} in ${target}`)
    }
  }
  if (pdfPublished) {
    config.headers ??= []
    config.headers.push({ source: '/' + pdfPath, headers: [
      { key: 'X-Robots-Tag', value: 'noindex' },
      { key: 'Content-Disposition', value: 'inline; filename="agent-systems-public-preview.pdf"' }
    ] })
  }
  if (markdownPublished) {
    config.headers ??= []
    config.headers.push({ source: '/' + markdownPath, headers: [
      { key: 'X-Robots-Tag', value: 'noindex' },
      { key: 'Content-Disposition', value: 'attachment; filename="' + path.basename(markdownPath) + '"' }
    ] })
  }
  await writeFile(path.join(dist, 'vercel.json'), JSON.stringify(config, null, 2) + '\n')
}
const sidebar = JSON.parse(await readFile(path.join(site, '.vitepress', 'generated-sidebar.json'), 'utf8'))
const expected = ['index.html', 'feedback.html', 'downloads.html', 'trial.html', ...(pdfPublished ? ['pdf.html'] : []), ...sidebar.flatMap((part) => part.items.flatMap((item) => item.items ? item.items.map((sub) => sub.link.slice(1) + '.html') : [item.link.slice(1) + '.html']))]
const chapterCount = (await readFile(path.join(site, '..', 'book', 'manifest.txt'), 'utf8')).split(/\r?\n/).filter((line) => line.trim() && !line.trim().startsWith('#') && !line.trim().startsWith('@part ')).length
const flattenSidebar = (items) => items.flatMap((item) => item.items ? flattenSidebar(item.items) : [item])
const bookItems = sidebar.flatMap((part) => flattenSidebar(part.items)).slice(0, chapterCount)
if (bookItems.length !== chapterCount) throw new Error('Sidebar has fewer book chapters than the manifest')
if (expected.length < 51) throw new Error('Full public reader has too few chapters: ' + expected.length)
const found = []
async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const location = path.join(directory, entry.name)
    if (entry.isDirectory()) await walk(location)
    else if (entry.name.endsWith('.html') && entry.name !== '404.html') found.push(path.relative(dist, location).replaceAll(path.sep, '/'))
  }
}
await walk(dist)
if (found.sort().join('|') !== expected.sort().join('|')) throw new Error(`Public HTML whitelist mismatch: ${found}`)

const allFiles = []
async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const location = path.join(directory, entry.name)
    if (entry.isDirectory()) await collect(location)
    else allFiles.push(location)
  }
}
await collect(dist)
const allowedPng = new Set(['assets/share/book.png', 'assets/share/cover.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'].map((file) => path.join(dist, file)))
if (allFiles.some((file) => file.endsWith('.excalidraw') ||
  (file.endsWith('.png') && !allowedPng.has(file)) ||
  (file.endsWith('.zip') && file !== (markdownPath && path.join(dist, markdownPath))) ||
  (file.endsWith('.pdf') && !(pdfPublished && file === path.join(dist, pdfPath))))) throw new Error('Unexpected source or download file in public output')
for (const [target, source] of [['assets/share/book.png', 'assets/book-share.png'], ['assets/share/cover.png', '../book/assets/cover-preview.png']]) {
  const [published, original] = await Promise.all([readFile(path.join(dist, target)), readFile(path.join(site, source))])
  if (!published.equals(original)) throw new Error(`Share artwork differs from approved source: ${target}`)
}
if (markdownPublished) {
  const digest = createHash('sha256').update(await readFile(path.join(dist, markdownPath))).digest('hex')
  if (digest !== version.markdownSha256) throw new Error('Reading archive digest changed during site build')
}
if (pdfPublished) {
  const bytes = await readFile(path.join(dist, pdfPath))
  const digest = createHash('sha256').update(bytes).digest('hex')
  if (digest !== process.env.PUBLIC_PDF_SHA256) throw new Error('Public PDF digest changed during site build')
  if (process.env.DEPLOY_TARGET === 'vercel') {
    const config = JSON.parse(await readFile(path.join(dist, 'vercel.json'), 'utf8'))
    if (!config.headers?.some((entry) => entry.source === '/' + pdfPath && entry.headers.some((header) => header.key === 'X-Robots-Tag' && header.value === 'noindex'))) throw new Error('PDF noindex response header missing')
  }
}
const text = (await Promise.all(allFiles.filter((file) => /\.(?:html|js|css|json|xml|txt)$/.test(file)).map((file) => readFile(file, 'utf8')))).join('\n')
for (const forbidden of ['href="/assets/figures/scene.excalidraw"', '下载可编辑图源']) {
  if (text.includes(forbidden)) throw new Error(`Public output contains forbidden marker: ${forbidden}`)
}

const pages = new Map(await Promise.all(expected.map(async (file) => [file, await readFile(path.join(dist, file), 'utf8')])))
if (!pages.get('index.html').includes('id="全书目录"')) throw new Error('Home page has no book-order contents anchor')
const downloadsHtml = pages.get('downloads.html')
for (const requiredId of ['id="markdown"', 'id="epub"', 'id="pdf"']) {
  if (!downloadsHtml.includes(requiredId)) throw new Error(`downloads.html missing section anchor ${requiredId}`)
}
for (const requiredPhrase of ['73 个主书单元', '电子预览校样', '/llms.txt']) {
  if (!downloadsHtml.includes(requiredPhrase)) throw new Error(`downloads.html missing expected text: ${requiredPhrase}`)
}
for (const key of FORMAT_KEYS) {
  const item = expectedCatalog.formats[key]
  if (item.available) {
    if (!downloadsHtml.includes(item.url) || !downloadsHtml.includes(item.sha256)) {
      throw new Error(`downloads.html missing published ${key} download link or sha256`)
    }
  }
}
if (!pages.get('index.html').includes('name="msvalidate.01" content="B543FF67D291AA27F8D470ADEA45F876"')) {
  throw new Error('Bing site verification meta tag is missing from the home page')
}
const seenPositions = new Set()
for (const item of bookItems) {
  const file = item.link.slice(1) + '.html'
  const html = pages.get(file)
  const posMatch = html.match(new RegExp(`data-book-position="(\\d+)/${chapterCount}"`))
  if (!posMatch) throw new Error(`${file}: missing book-position navigation`)
  seenPositions.add(Number(posMatch[1]))
  if (!html.includes('aria-label="本书章节导航"') || !html.includes('href="/#全书目录"')) throw new Error(`${file}: inaccessible or missing table-of-contents navigation`)
}
if (seenPositions.size !== chapterCount) throw new Error(`Expected ${chapterCount} unique book positions, found ${seenPositions.size}`)
const anchors = new Map([...pages].map(([file, html]) => [file, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]))]))
const indexPages = new Set(['feedback.html', 'pdf.html', 'downloads.html', 'trial.html', 'concepts.html', 'systems.html', 'comparisons.html', 'sources.html', 'columns.html', 'whats-new.html'])
for (const file of expected) {
  const html = pages.get(file)
  if (!html.includes(version.sourceCommit.slice(0, 12))) throw new Error(`${file}: missing reader-visible source revision`)
  for (const [image] of html.matchAll(/<img\b[^>]*>/g)) {
    if (!/src="\/assets\/figures\/[^/]+\/diagram\.svg"/.test(image)) continue
    for (const attribute of ['width', 'height']) {
      const value = Number(image.match(new RegExp(`\\b${attribute}="([^"]+)"`))?.[1])
      if (!(value > 0 && Number.isFinite(value))) throw new Error(`${file}: figure has no valid ${attribute}`)
    }
    if (!/\balt="[^"]+"/.test(image)) throw new Error(`${file}: figure has no text alternative`)
  }
  // Chinese punctuation next to an emphasis delimiter can make Markdown
  // render literal **. Inspect rendered prose, not code examples or scripts.
  const withoutCode = html.replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/g, '').replace(/<code\b[^>]*>[\s\S]*?<\/code>/g, '')
  for (const [, , block] of withoutCode.matchAll(/<(p|li|h[1-6]|td|th)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    const prose = block.replace(/<[^>]*>/g, '')
    if (prose.includes('**')) throw new Error(`${file}: literal Markdown emphasis in rendered prose: ${prose.slice(0, 100)}`)
  }
  if (html.includes('name="robots" content="noindex')) throw new Error(`${file}: unexpected noindex meta`)
  const pathname = file === 'index.html' ? '/' : `/${file.slice(0, -5)}`
  if (!html.includes(`rel="canonical" href="${origin}${pathname}"`)) throw new Error(`Missing canonical: ${file}`)
  for (const marker of ['property="og:title"', 'property="og:description"', `property="og:url" content="${origin}${pathname}"`, `property="og:image" content="${origin}/assets/share/book.png"`, 'name="twitter:card" content="summary_large_image"', 'type="application/ld+json"']) {
    if (!html.includes(marker)) throw new Error(`${file}: missing social or structured metadata: ${marker}`)
  }
  if (file === 'index.html') {
    for (const marker of ['property="og:title" content="《图解 Agent 系统》｜从入门到应用的免费中文图解书"', 'name="twitter:title" content="《图解 Agent 系统》｜从入门到应用的免费中文图解书"']) {
      if (!html.includes(marker)) throw new Error(`Homepage share title must lead with the book: ${marker}`)
    }
  }
  const structuredData = html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)?.[1]
  if (!structuredData) throw new Error(`${file}: missing JSON-LD payload`)
  const schema = JSON.parse(structuredData)
  const expectedType = file === 'index.html' ? 'Book' : indexPages.has(file) ? 'WebPage' : 'TechArticle'
  if (schema['@type'] !== expectedType || schema.url !== `${origin}${pathname}` || schema.inLanguage !== 'zh-CN') {
    throw new Error(`${file}: structured data does not match the canonical page`)
  }
  if (file !== 'index.html' && file !== 'feedback.html' && !html.includes('在线预览稿')) throw new Error(`Missing editorial status: ${file}`)
  if (file !== 'index.html' && file !== 'feedback.html' && file !== 'pdf.html' && file !== 'downloads.html' && !html.includes('mailto:ghr7719@gmail.com')) throw new Error(`${file}: missing chapter feedback link`)
  if (/图源\s*·\s*PNG 预览|可编辑图源\s*·\s*PNG 预览/.test(html)) throw new Error(`${file}: inert private figure labels leaked into public prose`)
  for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
    if (href.endsWith('.excalidraw')) throw new Error(`${file}: editable source artifact leaked into site ${href}`)
    if (!href.startsWith('/') && !href.startsWith('#')) continue
    const [rawRoute, fragment] = href.split('#')
    const route = rawRoute ? decodeURI(rawRoute.split('?')[0]) : pathname
    const candidate = route === '/' ? 'index.html' : route.match(/\.[a-z0-9]+$/i) ? route.slice(1) : `${route.slice(1)}.html`
    try { await stat(path.join(dist, candidate)) }
    catch { throw new Error(`${file}: broken local link ${href}`) }
    if (fragment && anchors.has(candidate) && !anchors.get(candidate).has(decodeURIComponent(fragment))) {
      throw new Error(`${file}: broken local heading ${href}`)
    }
  }
}
const sitemap = await readFile(path.join(dist, 'sitemap.xml'), 'utf8')
for (const file of expected) {
  const pathname = file === 'index.html' ? '/' : `/${file.slice(0, -5)}`
  if (!sitemap.includes(`${origin}${pathname}`)) throw new Error(`Sitemap missing ${pathname}`)
}
const robots = await readFile(path.join(dist, 'robots.txt'), 'utf8')
if (!robots.includes(`Sitemap: ${origin}/sitemap.xml`)) throw new Error('robots.txt sitemap does not match canonical origin')
for (const rule of [
  'User-agent: OAI-SearchBot\nAllow: /',
  'User-agent: Claude-SearchBot\nAllow: /',
  'User-agent: PerplexityBot\nAllow: /',
  'User-agent: GPTBot\nDisallow: /',
  'User-agent: ClaudeBot\nDisallow: /',
  'User-agent: CCBot\nDisallow: /'
]) {
  if (!robots.includes(rule)) throw new Error(`Expected crawler rule is missing from robots.txt: ${rule}`)
}
const llms = await readFile(path.join(dist, 'llms.txt'), 'utf8')
if (!llms.startsWith('# 图解 Agent 系统\n')) throw new Error('llms.txt missing canonical book header')
for (const item of bookItems) {
  if (!llms.includes(`${origin}${item.link}`)) throw new Error(`llms.txt missing book chapter ${item.link}`)
}
console.log(`Verified ${expected.length} public pages, local links, sitemap, canonical, robots, llms.txt, and artifact whitelist for ${origin}.`)
