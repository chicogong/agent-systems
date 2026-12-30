import { existsSync } from 'node:fs'
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { plainLabel, sidebarLabel, renderChapterNavigation, figureTitle, renderFigureDetails, figureExplanation } from './page-metadata.mjs'
import { getSourceStatus } from './source-status.mjs'
import { loadReleaseManifest, resolveDownloadCatalog, describeHomeOfflineEntry } from './release-manifest.mjs'

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repo = path.resolve(process.env.BOOK_CONTENT_ROOT || path.join(site, '..'))
const output = path.join(site, 'content')
const pdfFile = process.env.PUBLIC_PDF_FILE
const pdfName = 'agent-systems-public-preview.pdf'
const markdownFile = process.env.PUBLIC_MARKDOWN_FILE
const analyticsEnabled = process.env.VITE_READER_ANALYTICS === '1'
if ((pdfFile || markdownFile) && process.env.DEPLOY_TARGET !== 'vercel') throw new Error('Public downloads require the reviewed Vercel noindex header configuration')
const origin = process.env.SITE_URL
if (!origin || !/^https:\/\/[^/]+$/.test(origin)) throw new Error('Set SITE_URL to the intended HTTPS origin')
const sourceCommit = execFileSync('git', ['-C', repo, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
if (!/^[a-f0-9]{40}$/.test(sourceCommit)) throw new Error('Book source must have a full Git commit')
function artifactCommit(value) {
  const commit = value || sourceCommit
  if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error('Download source revision must be a full Git commit')
  execFileSync('git', ['-C', repo, 'merge-base', '--is-ancestor', commit, sourceCommit])
  return commit
}
const pdfSourceCommit = pdfFile ? artifactCommit(process.env.PUBLIC_PDF_COMMIT) : null
const markdownSourceCommit = markdownFile ? artifactCommit(process.env.PUBLIC_MARKDOWN_COMMIT) : null
const markdownName = markdownFile ? `agent-systems-md-${markdownSourceCommit.slice(0, 12)}.zip` : null
const sourceStatus = getSourceStatus(repo)
const sourceDirty = sourceStatus.dirty
if (sourceDirty) {
  console.warn('[prepare-public] sourceDirty entries:', JSON.stringify(sourceStatus.lines.slice(0, 20)))
}
if (process.env.SITE_RELEASE === '1' && sourceDirty) throw new Error('SITE_RELEASE requires a clean book source worktree')
const sourceVersion = sourceDirty
  ? `本地未提交稿（基于 ${sourceCommit.slice(0, 12)}，不能仅凭提交号还原）`
  : `提交 ${sourceCommit}`
const sourceVersionMarkdown = sourceDirty
  ? `本地未提交稿，基于 [${sourceCommit.slice(0, 12)}](https://github.com/chicogong/agent-systems/commit/${sourceCommit})；不能仅凭该提交还原本页。`
  : `书稿提交：[${sourceCommit.slice(0, 12)}](https://github.com/chicogong/agent-systems/commit/${sourceCommit})。`

const manifest = (await readFile(path.join(repo, 'book/manifest.txt'), 'utf8')).split(/\r?\n/)
const groups = [{ text: '导读', items: [] }]
let group = groups[0]
const paths = []
for (const line of manifest) {
  const entry = line.trim()
  if (!entry || entry.startsWith('#')) continue
  if (entry.startsWith('@part ')) {
    group = { text: entry.slice(6), items: [] }
    groups.push(group)
    continue
  }
  const source = entry.replace(/^@(front|back)\s+/, '')
  if (!source.endsWith('.md')) throw new Error('Unexpected manifest entry: ' + entry)
  paths.push({ source, group })
}
if (paths.length < 50) throw new Error('Expected a full book, found only ' + paths.length + ' chapters')
const chapterCount = paths.length
const bookPaths = paths.map(({ source, group }) => ({ source, group }))
const bookTitles = new Map(await Promise.all(bookPaths.map(async ({ source }) => {
  const markdown = await readFile(path.join(repo, source), 'utf8')
  const title = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim()
  if (!title) throw new Error(source + ': missing H1')
  return [source, plainLabel(title)]
})))
const bookPosition = new Map(bookPaths.map(({ source, group }, index) => [source, { index, group }]))
const columnsGroup = { text: '前沿专栏 · 架构演进', items: [] }
groups.push(columnsGroup)
for (const source of [
  'docs/columns/README.md',
  'docs/columns/model-plus-harness.md',
  'docs/columns/agent-skills-standard-and-security.md',
  'docs/columns/a2a-and-mcp-protocol-boundaries.md',
  'docs/columns/antigravity-parallel-orchestration.md',
  'docs/columns/antigravity-artifacts-and-knowledge-work.md',
  'docs/columns/claude-code-guardrails-and-memory.md',
  'docs/columns/codex-open-harness-and-entropy.md',
  'docs/columns/deepseek-harness-plugin-architecture.md',
  'docs/columns/cloud-harness-runtime-and-microvm.md',
  'docs/columns/agentic-dev-harness-playbook.md',
  'docs/columns/spec-superpowers-ralph-loop.md',
  'docs/columns/agent-fleet-control-planes.md',
  'docs/columns/agent-supply-chain-and-gateway-security.md',
  'docs/columns/benchmarks-and-trace-evals.md',
  'docs/whats-new.md'
]) if (!bookPosition.has(source)) paths.push({ source, group: columnsGroup })
const supplements = { text: '阅读索引与来源说明', items: [] }
groups.push(supplements)
for (const source of [
  'docs/concepts/README.md',
  'docs/systems/README.md',
  'docs/comparisons/README.md',
  'sources/README.md',
  'sources/jev.md',
  'sources/mcp-skill-tool-lifecycle.md',
  'sources/kimi-code.md',
  'sources/mimo-code.md'
]) if (!bookPosition.has(source)) paths.push({ source, group: supplements })

function route(source) {
  let base = source.replace(/\.md$/, '')
  if (base.startsWith('book/frontmatter/')) base = base.replace('book/frontmatter/', 'front/')
  else if (base.startsWith('book/backmatter/')) base = base.replace('book/backmatter/', 'back/')
  else if (base.startsWith('docs/')) base = base.slice(5)
  base = base.replace(/\/README$/, '')
  return '/' + base
}
const routes = new Map(paths.map(({ source }) => [source, route(source)]))
routes.set('docs/reader-trial.md', '/trial')
const figures = new Set()
const unresolved = new Set()
function resolve(source, target) {
  const [pathname, suffix = ''] = target.split(/(?=[?#])/)
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(source), pathname))
  if (resolved.startsWith('../') || resolved.startsWith('/')) throw new Error(source + ': path escapes repository: ' + target)
  return { resolved, suffix }
}
const figureOwners = new Map()
for (const { source } of [...paths, { source: 'docs/reader-trial.md' }]) {
  const markdown = await readFile(path.join(repo, source), 'utf8')
  for (const match of markdown.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) {
    const resolved = resolve(source, match[1]).resolved
    if (/^figures\/[^/]+\/diagram\.svg$/.test(resolved)) {
      const slug = resolved.split('/')[1]
      if (!figureOwners.has(slug)) figureOwners.set(slug, routes.get(source) || route(source))
    }
  }
}
function rewrite(markdown, source) {
  // In book source, editable/PNG links often share a line with a public text-version
  // link. Drop their whole list item before rewriting so no inert labels survive.
  const withoutPrivateAssets = markdown.split('\n').map((line) => line.split(/\s+·\s+/).filter((item) =>
    !/^\[[^\]]+\]\([^)]*\/figures\/[^/]+\/(?:scene\.excalidraw|preview\.png)\)$/.test(item)
  ).join(' · ')).join('\n')
  return withoutPrivateAssets.replace(/(!?)\[([^\]]+)\]\(([^\s)]+)\)/g, (full, image, label, target) => {
    if (target.startsWith('#')) return full
    if (/^https?:\/\//.test(target)) return full
    if (/^mailto:[^@\s)]+@[^@\s)]+\.[^@\s)]+$/i.test(target)) return full
    if (/^[a-z]+:/i.test(target) || target.startsWith('//')) throw new Error(source + ': unsupported URL scheme ' + target)
    const { resolved, suffix } = resolve(source, target)
    if (image && /^figures\/[^/]+\/diagram\.svg$/.test(resolved)) {
      const slug = resolved.split('/')[1]
      figures.add(slug)
      return '![' + label + '](/assets/figures/' + slug + '/diagram.svg)\n\n<a class="figure-original" href="/assets/figures/' + slug + '/diagram.svg" target="_blank" rel="noopener">查看原尺寸 SVG（可缩放）</a>'
    }
    if (/^figures\/[^/]+\/diagram\.svg$/.test(resolved)) {
      const slug = resolved.split('/')[1]
      figures.add(slug)
      return '[' + label + '](/assets/figures/' + slug + '/diagram.svg)'
    }
    if (/^figures\/[^/]+\/README\.md$/.test(resolved)) {
      const slug = resolved.split('/')[1]
      figures.add(slug)
      const owner = figureOwners.get(slug)
      if (!owner) throw new Error(source + ': no public host page for figure text ' + slug)
      return '[' + label + '](' + owner + '#图的文字说明-' + slug + ')'
    }
    if (/^figures\/[^/]+\/(?:scene\.excalidraw|preview\.png)$/.test(resolved)) return ''
    if (resolved === 'CONTRIBUTING.md') return '[反馈说明](/feedback)'
    if (resolved === 'LICENSE-CONTENT.md') return '[' + label + '](https://creativecommons.org/licenses/by/4.0/)'
    if (resolved === 'LICENSE-CODE') return '[' + label + '](https://opensource.org/license/mit)'
    if (resolved === 'README.md') return '[' + label + '](/)'
    if (routes.has(resolved)) return '[' + label + '](' + routes.get(resolved) + suffix + ')'
    unresolved.add(source + ': ' + target)
    return '[' + label + '](https://github.com/chicogong/agent-systems/blob/main/' + resolved + suffix + ')'
  })
}
function explanation(markdown) {
  return figureExplanation(markdown)
}
function pageDescription(markdown, title) {
  const paragraphs = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').split(/\n\s*\n/)
  for (const paragraph of paragraphs) {
    const text = paragraph.trim()
    if (!text || /^(?:#|>|[-*+] |[0-9]+\. |\||\x60{3}|~~~|<!--|<)/.test(text)) continue
    if (/^\[返回/.test(text) || /^(?:图源|可编辑图源|PNG 预览|SVG 预览)/.test(text)) continue
    const withoutLinks = text.replace(/!?\[[^\]]*\]\([^)]+\)/g, '').replace(/[·｜|,，;；:：\s]/g, '')
    if (!withoutLinks) continue
    const clean = text
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/<[^>]*>/g, '')
      .replace(/[\x60*_~]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    if (clean.length < 20) continue
    const chars = [...clean]
    if (chars.length <= 155) return clean
    const cut = chars.slice(0, 150)
    let end = -1
    for (let i = 100; i < cut.length; i++) if (/[。！？；]/.test(cut[i])) end = i
    return end >= 100 ? cut.slice(0, end + 1).join('') : cut.join('') + '…'
  }
  return title
}
function feedbackMailto(subject, body) {
  return 'mailto:ghr7719@gmail.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body)
}
function chapterNavigation(source) {
  return renderChapterNavigation({ source, bookPaths, bookPosition, bookTitles, route })
}
const columnAudioSource = path.join(site, 'assets', 'audio', 'columns')
const availableColumnAudios = new Set(
  await readdir(columnAudioSource).catch((error) => {
    if (error?.code === 'ENOENT') return []
    throw error
  })
)
const pageDescriptions = new Map()
await rm(output, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 })
await mkdir(path.join(output, 'public', 'assets', 'figures'), { recursive: true })
for (const { source, group } of paths) {
  const original = await readFile(path.join(repo, source), 'utf8')
  const title = plainLabel(original.match(/^#\s+(.+)$/m)?.[1])
  if (!title) throw new Error(source + ': missing H1')
  const link = route(source)
  const destination = path.join(output, link.slice(1) + '.md')
  const description = pageDescription(original, title)
  pageDescriptions.set(link, description)
  group.items.push({ text: sidebarLabel(source, title), link })
  const usedFigures = [...original.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)]
    .map((match) => resolve(source, match[1]).resolved)
    .filter((name) => /^figures\/[^/]+\/diagram\.svg$/.test(name))
    .map((name) => name.split('/')[1])
  let transformed = rewrite(original, source).replace(
    /^[ \t]*<ColumnAudio\b[^>]*\bsrc="\/audio\/columns\/([^"]+)"[^>]*\/>\r?\n?/gm,
    (match, file) => (availableColumnAudios.has(file) ? match : '')
  )
  for (const slug of [...new Set(usedFigures)]) {
    const readme = await readFile(path.join(repo, 'figures', slug, 'README.md'), 'utf8')
    const figTitle = figureTitle(readme, slug)
    const rewrittenExplanation = rewrite(explanation(readme), 'figures/' + slug + '/README.md')
    transformed += '\n\n' + renderFigureDetails({ slug, title: figTitle, explanation: rewrittenExplanation })
  }
  const frontmatter = '---\ndescription: ' + JSON.stringify(description) + '\n---\n\n'
  const feedback = feedbackMailto('《图解 Agent 系统》阅读反馈：' + title, '章节：' + title + '\n页面：' + origin + route(source) + '\n阅读版本：' + sourceVersion + '\n问题或建议：\n相关证据/链接（如有）：\n')
  await mkdir(path.dirname(destination), { recursive: true })
  await writeFile(destination, frontmatter + chapterNavigation(source) + transformed + '\n\n---\n\n在线预览稿：书稿仍在校稿，系统篇以文内固定源码版本为准；静态阅读不等于运行验收。发现错误或有改进建议？[按本章填写邮件](' + feedback + ')，或查看[反馈说明](/feedback)。\n\n' + sourceVersionMarkdown + '\n')
}
{
  const trialSource = 'docs/reader-trial.md'
  const trialOriginal = await readFile(path.join(repo, trialSource), 'utf8')
  const trialTitle = plainLabel(trialOriginal.match(/^#\s+(.+)$/m)?.[1]) || '帮我们试读三篇图解'
  const trialFigures = [...trialOriginal.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)]
    .map((match) => resolve(trialSource, match[1]).resolved)
    .filter((name) => /^figures\/[^/]+\/diagram\.svg$/.test(name))
    .map((name) => name.split('/')[1])
  let trialTransformed = rewrite(trialOriginal, trialSource)
    .replaceAll('https://books.aimake.cc/feedback', '/feedback')
  for (const slug of [...new Set(trialFigures)]) {
    const readme = await readFile(path.join(repo, 'figures', slug, 'README.md'), 'utf8')
    const figTitle = figureTitle(readme, slug)
    const rewrittenExplanation = rewrite(explanation(readme), 'figures/' + slug + '/README.md')
    trialTransformed += '\n\n' + renderFigureDetails({ slug, title: figTitle, explanation: rewrittenExplanation })
  }
  const trialFrontmatter = '---\ndescription: ' + JSON.stringify(pageDescription(trialOriginal, trialTitle)) + '\n---\n\n'
  const trialFeedback = feedbackMailto('《图解 Agent 系统》试读反馈', '选读：A / B / C\n阅读方式：网页\n阅读版本：' + sourceVersion + '\n第一版答案（独立完成）：\n卡住的原句、图中节点或箭头：\n是否请 AI 或他人提示；提示后理解有何变化：\n读完后仍想问的问题：\n')
  await writeFile(path.join(output, 'trial.md'), trialFrontmatter + trialTransformed + '\n\n---\n\n**在线预览稿。** 可直接[按试读模板填写邮件](' + trialFeedback + ')，或查看[阅读反馈说明](/feedback)。\n\n' + sourceVersionMarkdown + '\n')
}
for (const slug of figures) {
  const src = path.join(repo, 'figures', slug, 'diagram.svg')
  await stat(src)
  const dir = path.join(output, 'public', 'assets', 'figures', slug)
  await mkdir(dir, { recursive: true })
  await cp(src, path.join(dir, 'diagram.svg'))
}
const ordered = groups.filter((item) => item.items.length)
const contents = ordered.map((part) => '## ' + part.text + '\n\n' + part.items.map((item) => '- [' + item.text + '](' + item.link + ')').join('\n')).join('\n\n')
await mkdir(path.join(output, 'public', 'assets', 'share'), { recursive: true })
await cp(path.join(site, 'assets', 'book-share.png'), path.join(output, 'public', 'assets', 'share', 'book.png'))
await cp(path.join(repo, 'book', 'assets', 'cover-preview.png'), path.join(output, 'public', 'assets', 'share', 'cover.png'))
await cp(path.join(site, 'assets', 'cover-home.webp'), path.join(output, 'public', 'assets', 'share', 'cover-home.webp'))
if (availableColumnAudios.size > 0) {
  await mkdir(path.join(output, 'public', 'audio', 'columns'), { recursive: true })
  await cp(columnAudioSource, path.join(output, 'public', 'audio', 'columns'), { recursive: true })
}
const indexNowKey = '8d470adea45f876b543ff67d291aa27f'
await writeFile(path.join(output, 'public', `${indexNowKey}.txt`), indexNowKey)
if (existsSync(path.join(site, 'assets', 'favicon.svg'))) {
  await cp(path.join(site, 'assets', 'favicon.svg'), path.join(output, 'public', 'favicon.svg'))
}
for (const assetName of ['apple-touch-icon.png', 'favicon.ico', 'icon-192.png', 'icon-512.png', 'site.webmanifest']) {
  if (existsSync(path.join(site, 'assets', assetName))) {
    await cp(path.join(site, 'assets', assetName), path.join(output, 'public', assetName))
  }
}
const releaseManifest = await loadReleaseManifest(repo)
const localArtifacts = {}
if (pdfFile) {
  const expected = path.join(repo, 'output', 'pdf', pdfName)
  if (path.resolve(pdfFile) !== expected) throw new Error('PUBLIC_PDF_FILE must point to this book build: ' + expected)
  const sha = process.env.PUBLIC_PDF_SHA256
  if (!/^[a-f0-9]{64}$/.test(sha || '')) throw new Error('PUBLIC_PDF_SHA256 must be the reviewed artifact digest')
  const bytes = await readFile(expected)
  const actual = createHash('sha256').update(bytes).digest('hex')
  if (actual !== sha) throw new Error('Reviewed PDF digest does not match PUBLIC_PDF_FILE')
  try {
    execFileSync(process.env.PDF_CHECK_PYTHON || 'python3', [path.join(repo, 'scripts/check_book_pdf.py'), expected, '--public-readiness', '--expected-commit', pdfSourceCommit], { cwd: repo, encoding: 'utf8' })
  } catch (error) {
    throw new Error('PDF public-readiness check failed: ' + (error.stdout || error.stderr || error.message))
  }
  await mkdir(path.join(output, 'public', 'book'), { recursive: true })
  await cp(expected, path.join(output, 'public', 'book', pdfName))
  localArtifacts.pdf = {
    filename: pdfName,
    url: '/book/' + pdfName,
    bytes: bytes.length,
    sha256: actual,
    sourceCommit: pdfSourceCommit
  }
  await writeFile(path.join(output, 'pdf.md'), `---
description: "《图解 Agent 系统》PDF 电子校样的在线预览、下载及版本校验。"
---

# 阅读 PDF 电子校样

**在线预览稿。** 这是与本网站正文同源构建的电子阅读版，仍在校稿，并非 300 PPI 印刷母版。需要检索和引用单篇内容时，建议优先使用[在线章节目录](/)；PDF 适合离线通读。图像可放大查看，但 PDF 尚未制作语义标签，使用辅助技术阅读时请用 HTML 正文。

PDF 书稿版本：[${pdfSourceCommit.slice(0, 12)}](https://github.com/chicogong/agent-systems/commit/${pdfSourceCommit})。站点 ${sourceVersionMarkdown} 两者可以独立更新；PDF 的“关于本版”页、下方 SHA-256 与[发布版本清单（\`version.json\`）](/version.json)是文件版本依据。

[打开或下载 PDF 电子校样](/book/${pdfName}) · [返回在线目录](/) · [提交阅读反馈](/feedback)

<object class="book-pdf-preview" data="/book/${pdfName}" type="application/pdf" aria-label="图解 Agent 系统 PDF 电子校样">
  浏览器无法直接显示 PDF。请使用上方下载链接。
</object>

文件 SHA-256：\`${actual}\`。本电子校样已将内部可用链接改为在线阅读站链接，未包含可编辑图源。源码仓与网站分别发布。\n`)
}
if (markdownFile) {
  const expected = path.join(repo, 'output', 'markdown', 'agent-systems-md.zip')
  if (path.resolve(markdownFile) !== expected) throw new Error('PUBLIC_MARKDOWN_FILE must point to this book build')
  const sha = process.env.PUBLIC_MARKDOWN_SHA256
  if (!/^[a-f0-9]{64}$/.test(sha || '')) throw new Error('PUBLIC_MARKDOWN_SHA256 must be the reviewed archive digest')
  const mdBytes = await readFile(expected)
  const actual = createHash('sha256').update(mdBytes).digest('hex')
  if (actual !== sha) throw new Error('Reviewed Markdown archive digest mismatch')
  execFileSync(process.env.PDF_CHECK_PYTHON || 'python3', [path.join(repo, 'scripts/check_markdown_archive.py'), expected, '--expected-commit', markdownSourceCommit], { cwd: repo })
  await mkdir(path.join(output, 'public', 'book'), { recursive: true })
  await cp(expected, path.join(output, 'public', 'book', markdownName))
  localArtifacts.markdown = {
    filename: markdownName,
    url: '/book/' + markdownName,
    bytes: mdBytes.length,
    sha256: actual,
    sourceCommit: markdownSourceCommit
  }
}

const downloadCatalog = resolveDownloadCatalog(releaseManifest, localArtifacts)
const homeOfflineCopy = describeHomeOfflineEntry(downloadCatalog)

const home = `---
title: "AI Agent 入门教程｜图解 Agent 系统：从运行机制到开源实现"
titleTemplate: false
socialTitle: "《图解 Agent 系统》｜从入门到应用的免费中文图解书"
description: "《图解 Agent 系统》是面向 AI 工程师、架构师与技术产品经理的免费开源中文图解书：用 58 组原创架构图、16 套固定 commit 开源源码与 7 组交互实验，讲清 Agent 循环、上下文与前缀缓存经济学、分层护栏与故障恢复。"
---

<div class="reader-hero">
  <div>
    <p class="reader-eyebrow">免费开源 AI Agent 图解书 · ${figures.size} 张矢量图 · 16 套源码 · 7 组交互实验</p>
    <h1>图解 Agent 系统</h1>
    <p class="reader-lead">拆开循环、上下文、工具边界与故障恢复，看清 Agent 怎样把事做成。</p>
    <p>聊到第 30 轮突然失忆、改开头让缓存账单翻十倍、超时不敢重试——用 58 组原创架构图、16 套固定 commit 开源源码、7 组零依赖交互实验与 14 篇前沿专栏，把 Agent 的工程边界讲清楚。</p>
    <div class="reader-entry-links"><a class="reader-start" href="/concepts/agent-loop">从一张图开始读 →</a><a href="/columns">前沿专栏（14 篇）</a><a href="/downloads">${homeOfflineCopy.heroCta}</a></div>
  </div>
  <picture><source srcset="/assets/share/cover-home.webp" type="image/webp"><img src="/assets/share/cover.png" width="160" height="226" alt="图解 Agent 系统封面" fetchpriority="high" decoding="async"></picture>
</div>

全书共 **${chapterCount} 篇书稿单元**、**${figures.size} 组原创架构图**（含 44 组可二次编辑的 Excalidraw 矢量图与 14 组前沿专栏图，CC BY 4.0 署名即可免费进 PPT）与 **7 组浏览器内单步回放实验**，无需先安装框架或购买 API。源码导读均配「30 秒停靠点」，按需深入即可。

## 按你正在头疼的问题直达

| 常见故障现场 | 先看这一章 | 配套动手 / 源码 |
| --- | --- | --- |
| 长对话聊着聊着把开头约束忘了 | [上下文与记忆](/concepts/context-vs-memory) | [上下文预算实验](/labs/context-budget) · [持久与可见漏斗](/comparisons/persisted-vs-visible) |
| 多步 Agent 账单太贵、首字延迟高 | [前缀缓存与上下文经济学](/concepts/cache-and-cost-economics) | [前缀缓存击穿实验](/labs/prefix-cache) |
| 怕模型乱改文件、越权跑危险命令 | [审批与沙箱](/concepts/approval-vs-sandbox) | [Codex 执行审批](/systems/codex) · [沙箱隔离](/concepts/sandbox-execution) |
| 外部请求超时，重发怕重复提交 | [中断与恢复](/concepts/interruption-recovery) | [回执丢失实验](/labs/remote-effect) · [本地 HTTP 幂等实验](/labs/http-receipt) |
| 想直接参考一套能落地的纯 Python 骨架 | [Agent loop](/concepts/agent-loop) | [Pi 源码导读](/systems/pi) · [${homeOfflineCopy.scaffoldCta}](/downloads) |

## 从你想做的事情开始

<div class="topic-grid">
  <a class="topic-card" href="/concepts/agent-loop"><img src="/assets/figures/agent-loop/diagram.svg" width="200" height="125" alt="从资料到带出处回答的运行循环" loading="lazy"><strong>先用图解吃透核心机制</strong><span>拆清循环、上下文预算、前缀缓存、护栏与故障恢复。</span></a>
  <a class="topic-card" href="/columns"><img src="/assets/figures/col-agent-fleet-control-planes/diagram.svg" width="200" height="125" alt="2026 前沿专栏与架构演进" loading="lazy"><strong>追踪 2026 前沿 Harness 演进</strong><span>14 篇深度专栏：Harness 演进、多 Agent 舰队、供应链安全与私有 Evals。</span></a>
  <a class="topic-card" href="/learning-path"><img src="/assets/figures/pi-architecture/diagram.svg" width="200" height="125" alt="可选深入：Pi 的运行核心与会话外壳" loading="lazy"><strong>按需深入 16 套开源源码</strong><span>固定 commit 定位核心路径，侧边栏源码导读默认折叠按需展开。</span></a>
</div>

## 按你的角色选一条最短路线

- **正在搭建或调优 Agent 的工程师**：沿[阅读路线](/learning-path)通读第一部分核心机制与[前缀缓存经济学](/concepts/cache-and-cost-economics)，再用 7 组零依赖实验验证边界。
- **做技术选型与架构评审的负责人 / 技术 PM**：先读[横向对照](/comparisons/loop-and-stop)与[12 月前沿专栏](/columns)，直接对齐 2026 一线 Harness 的设计取舍与成本账。
- **想读懂一线开源仓库的开发者**：从分层干净的 [Pi](/systems/pi) 或 [Codex](/systems/codex) 切入，首页图解看懂边界后再按需展开源码导读。
- **非研发背景或课堂教学场景**：可直接翻阅附录中的[非技术读者导读与日常实践](/learning-and-practice)与[AI 苏格拉底陪读](/front/reading-guide#和-ai-一起读)。

## 22 秒视频速览本书

<ChapterVideo slug="agent-systems" version="v2" title="为什么 Agent 写 Demo 很惊艳，一上线就失控？" duration="00:22" summary="22 秒看懂《图解 Agent 系统》的 44 组主书手绘矢量图 + 14 组前沿专栏图、16 套开源源码锚点与 7 组交互实验。" />

## 先用一张图建立全局认识

![Agent 的观察、思考、行动与反馈循环](/assets/figures/agent-loop/diagram.svg)

[打开原尺寸 SVG](/assets/figures/agent-loop/diagram.svg) · [阅读图的解释与边界](/concepts/agent-loop)

## 关于作者

本书由 **Chico Gong**（宫浩然，chicogong）撰写并持续维护——实时语音与 AI 系统工程师、独立产品开发者，专注语音 AI、Agent 工程架构、上下文与缓存经济学、分层护栏与评测回归，同时维护 [excalidraw-agent](https://github.com/chicogong/excalidraw-agent) 与 [Aimake](https://aimake.cc/) 开源及产品矩阵。

[完整作者简介](/back/about-author) · [个人主页](https://chico.aimake.cc/) · [技术博客](https://blog.aimake.cc/) · [GitHub](https://github.com/chicogong) · [联系邮箱](mailto:ghr7719@gmail.com)

## 反馈与更正

发现事实错误、图中文字难读或源码链接失效？[查看反馈方式](/feedback)。愿意帮忙检查讲解是否易懂，也可以[任选一篇做简短试读](/trial)。阅读不需要登录；目前不收集站内评论。

## 版本与阅读方式

**在线预览稿。** 系统剖面以篇内固定源码版本为准，不是实时产品排名或运行评测。网页可直接搜索、分享章节；${homeOfflineCopy.homeSentence} 可编辑图源与脚本在[公开源码仓](https://github.com/chicogong/agent-systems)。

${sourceVersionMarkdown} 网页与下载文件可能来自不同批次，各自标明来源版本。

## 全书目录

${contents}

---

原创文字与图：[Chico Gong（宫浩然）](/back/about-author) 与贡献者，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 提供；引用的上游项目、商标和外部材料归各自权利人。网站与[源码仓](https://github.com/chicogong/agent-systems)分别发布。
`
await writeFile(path.join(output, 'index.md'), home)
const generalFeedback = feedbackMailto('《图解 Agent 系统》阅读反馈', '章节或页面：\n阅读版本：' + sourceVersion + '\n问题或建议：\n相关证据/链接（如有）：\n')
await writeFile(path.join(output, 'feedback.md'), `---
description: "《图解 Agent 系统》的勘误、图稿与阅读体验反馈方式。"
---

# 阅读反馈

这本书正在校稿。事实、代码路径、图稿、引用、排版与阅读体验方面的反馈都欢迎；请尽可能指出具体章节或页面，以及你核对过的依据。

${sourceVersionMarkdown} PDF、EPUB 3 与 Markdown 阅读包有各自的导出版本；请报告你实际阅读的版本或日期。

## 反馈方式

[发送反馈邮件](${generalFeedback}) 给 **ghr7719@gmail.com**。每章末尾的“按本章填写邮件”会预填章节、页面地址和本次站点构建版本；如果设备没有配置邮件客户端，也可以复制邮箱地址手动发送。

可公开的问题也可从[GitHub 阅读反馈表单](https://github.com/chicogong/agent-systems/issues/new?template=reading-feedback.yml)提交。请填写章节位置、所读版本与实际现象。也欢迎告诉作者“哪一段突然没看懂”，不必先证明作者写错了。

愿意帮忙试读时，可以[任选一篇图解，换一个例子解释](/trial)。请先写自己的判断，再说明提示或 AI 陪读在哪一步有帮助；无需运行代码。

建议包含：页面链接、原句或图中位置、问题说明，以及可公开引用的上游源码或文档链接。请不要通过邮件发送密钥、私有资料或个人敏感信息。

目前没有站内账户或评论区。${analyticsEnabled ? '本站启用了 Vercel Web Analytics 的无 Cookie 汇总访问统计，用于了解哪些页面和来源更有帮助；不记录站内搜索词、邮件内容、URL 查询参数或片段，不使用跨站广告追踪。[Vercel 的数据与隐私说明](https://vercel.com/docs/analytics/privacy-policy)列明服务商处理的数据。统计不能证明读者已读完或学会。' : '本站没有启用阅读行为统计。'} 可公开复现的勘误也可提交到[GitHub Issues](https://github.com/chicogong/agent-systems/issues)；涉及个人信息的反馈请使用邮件。重要勘误会在后续版本中修正，并在公开更新说明中标明；收到反馈不代表每项建议都会被采纳。
`)

function renderDownloadCard(item, { summary, extraNote = '', pdfPreviewLink = false, pendingHint = '' }) {
  const versionBadge = item.available
    ? (item.releaseTag ? `Release ${item.releaseTag}` : `站点固定版 ${item.sourceCommit.slice(0, 12)}`)
    : (item.status === 'local-only' ? '本版仅本地自建' : '待新版本发布')
  if (item.available) {
    const commitLink = `https://github.com/chicogong/agent-systems/commit/${item.sourceCommit}`
    const targetAttr = item.source === 'github-release' ? ' target="_blank" rel="noopener"' : ''
    const actionLink = `<a class="download-cta" href="${item.url}"${targetAttr}>下载 ${item.filename}</a>`
    const extraPreview = pdfPreviewLink ? ' · <a href="/pdf">打开在线 PDF 预览页</a>' : ''
    return `<div class="download-card">
  <div class="download-card-head">
    <code>${item.filename}</code>
    <span class="downloads-badge">${versionBadge}</span>
  </div>
  <p>${summary}</p>
  <div class="download-card-meta">
    <span>文件大小：<strong>${item.sizeText}</strong>（${item.bytes.toLocaleString('en-US')} B）</span>
    <span>来源提交：<a href="${commitLink}" target="_blank" rel="noopener"><code>${item.sourceCommit.slice(0, 12)}</code></a></span>
  </div>
  <p>${actionLink}${extraPreview}</p>
  <CopySnippet value="${item.sha256}" display="SHA-256: ${item.sha256}" button-label="复制 SHA-256" copied-label="已复制 SHA-256" />
  ${extraNote ? `<p class="downloads-scope">${extraNote}</p>` : ''}
</div>`
  }
  const unavailableHint = item.status === 'local-only'
    ? '当前 Release 未附带该格式资产，请使用下方本地自建命令生成。'
    : pendingHint
  return `<div class="download-card">
  <div class="download-card-head">
    <code>${item.filename}</code>
    <span class="download-status-pill">${versionBadge}</span>
  </div>
  <p>${summary}</p>
  <p>${unavailableHint} <a href="#local-build">查看本地自建命令 →</a></p>
  ${extraNote ? `<p class="downloads-scope">${extraNote}</p>` : ''}
</div>`
}

const releaseBannerLine = downloadCatalog.releaseTag
  ? `<span>当前离线 Release：<a href="${downloadCatalog.releaseUrl}" target="_blank" rel="noopener"><strong>${downloadCatalog.releaseTag}</strong></a></span><span>Release 提交：<a href="https://github.com/chicogong/agent-systems/commit/${downloadCatalog.sourceCommit}" target="_blank" rel="noopener"><code>${downloadCatalog.sourceCommit.slice(0, 12)}</code></a></span><span>站点提交：<a href="https://github.com/chicogong/agent-systems/commit/${sourceCommit}" target="_blank" rel="noopener"><code>${sourceCommit.slice(0, 12)}</code></a></span>${downloadCatalog.releasedAt ? `<span>发布时间：<code>${downloadCatalog.releasedAt}</code></span>` : ''}`
  : `<span>离线包状态：<span class="download-status-pill">待新版本发布</span></span><span>站点书稿提交：<a href="https://github.com/chicogong/agent-systems/commit/${sourceCommit}" target="_blank" rel="noopener"><code>${sourceCommit.slice(0, 12)}</code></a></span>`

const cloneCommand = 'git clone https://github.com/chicogong/agent-systems.git && cd agent-systems'
const mdEpubCommand = 'python3 scripts/build_markdown.py\npython3 scripts/build_epub.py'
const pdfBuildCommand = 'python3 -m pip install -r book/requirements.txt\npython3 scripts/fetch_book_font.py\npython3 scripts/build_book.py \\\n  --public-links \\\n  --output output/pdf/agent-systems-public-preview.pdf'

await writeFile(path.join(output, 'downloads.md'), `---
description: "${downloadCatalog.hasAnyDownload ? '下载《图解 Agent 系统》Markdown/Obsidian 阅读包、EPUB 3 电子书与 PDF 电子预览校样（附 SHA-256 校验），或按命令本地自建与复制 /llms.txt。' : '获取《图解 Agent 系统》Markdown/Obsidian 阅读包、EPUB 3 与 PDF 电子预览校样的版本状态、本地自建命令及 /llms.txt 全书索引。'}"
---

# 下载与离线阅读

**在线预览稿。** 本书完全开源免费，不设订阅墙或留资表单；同一份 Markdown 书稿生成网页、Markdown/Obsidian 阅读包、EPUB 3 电子书与 PDF 电子预览校样。

<div class="downloads-banner">
  <div class="downloads-banner-row">
    ${releaseBannerLine}
    <span>版本清单：<a href="/version.json"><code>/version.json</code></a></span>
  </div>
  <p class="downloads-scope">${downloadCatalog.scopeNote}${sourceDirty ? ' 当前预览基于本地未提交稿。' : ''}</p>
</div>

## 一、直接下载（固定版本）

### Markdown / Obsidian 阅读包（ZIP） {#markdown}

${renderDownloadCard(downloadCatalog.formats.markdown, {
  summary: '含全书 Markdown、图稿 SVG/PNG 与 <code>.excalidraw</code> 源稿、7 组实验及 <code>examples/production-starter/</code>，标准相对链接可在 Obsidian 中选择「打开文件夹作为仓库」直接阅读。',
  pendingHint: '新版本发布并同步到本站后将提供直链与 SHA-256；现在可按下方命令零依赖本地构建。'
})}

### EPUB 3 电子书 {#epub}

${renderDownloadCard(downloadCatalog.formats.epub, {
  summary: '内置封面、EPUB 3 / EPUB 2 双目录与内嵌图稿预览，适合 Apple Books、Kindle、微信读书与 Calibre 重排阅读。',
  pendingHint: '新版本发布并同步到本站后将提供直链与 SHA-256；现在可按下方命令零依赖本地构建。'
})}

### PDF 电子预览校样（非印刷母版） {#pdf}

${renderDownloadCard(downloadCatalog.formats.pdf, {
  summary: '随 <code>v*</code> 里程碑 Tag 附带的公开电子预览校样（<code>--public-links</code>），适合平板离线通读。',
  pendingHint: '新版本发布并同步到本站后将提供直链与 SHA-256；现在可按下方 PDF 构建命令本地生成。',
  extraNote: '声明：该 PDF 为电子预览校样，非 300 PPI 印刷母版，也尚未制作无障碍语义标签；检索或辅助阅读请优先使用网页正文。',
  pdfPreviewLink: Boolean(pdfFile)
})}

完整机器可读版本清单、SHA-256 与资产状态见 [\`/version.json\`](/version.json)；历史发版记录见 [GitHub Releases](https://github.com/chicogong/agent-systems/releases)。

## 二、Git Clone 与本地自建 {#local-build}

不想等待里程碑 Release，或需要针对最新 \`main\` 提交自行打包？克隆仓库后即可直接构建（离线包同样覆盖 73 个主书单元 + 7 组可运行实验，14 篇前沿专栏见网页端）：

1. 克隆公开源码仓：

<CopySnippet value="${cloneCommand}" button-label="复制克隆命令" copied-label="已复制命令" />

2. 零依赖构建 Markdown / Obsidian 阅读包（\`output/markdown/agent-systems-md.zip\`）与 EPUB 3 电子书（\`output/epub/agent-systems.epub\`），仅需 Python 3 标准库：

<CopySnippet :value='${JSON.stringify(mdEpubCommand)}' multiline button-label="复制构建命令" copied-label="已复制命令" />

3. 本地自建公开版 PDF 电子预览校样（需安装 \`book/requirements.txt\` 并下载固定校验的 OFL 字体；电子预览校样，非印刷母版）：

<CopySnippet :value='${JSON.stringify(pdfBuildCommand)}' multiline button-label="复制 PDF 构建命令" copied-label="已复制命令" />

更多打包参数（如 \`--ref <tag|commit>\` 锁定外链版本与校验脚本说明）见仓库内 [\`book/README.md\`](https://github.com/chicogong/agent-systems/blob/main/book/README.md)。

## 三、给 AI 工具的 \`/llms.txt\` 全书索引

想让 Cursor、Claude Code、ChatGPT 或 Perplexity 直接检索全书架构与章节？一键复制下方标准索引地址喂给你的 AI 工具（包含全书 ${chapterCount} 篇书稿单元及前沿专栏的标题、摘要与直达链接）：

<CopySnippet value="${origin}/llms.txt" button-label="一键复制 /llms.txt" copied-label="已复制 /llms.txt" />

也可以直接查看原文：[\`/llms.txt\`](/llms.txt)。

## 在线阅读与反馈

手机阅读、全文检索、单步回放实验与逐章分享优先使用[在线目录](/#全书目录)。发现事实错误、图稿难读或打包问题，请提交[阅读反馈](/feedback)并注明所用版本或提交号。
`)
await writeFile(path.join(output, 'public', 'version.json'), JSON.stringify({
  status: 'preview',
  sourceCommit,
  sourceClean: !sourceDirty,
  releaseTag: downloadCatalog.releaseTag,
  releaseUrl: downloadCatalog.releaseUrl,
  releasedAt: downloadCatalog.releasedAt,
  pdfSha256: downloadCatalog.formats.pdf.sha256,
  pdfSourceCommit: downloadCatalog.formats.pdf.sourceCommit,
  markdownSha256: downloadCatalog.formats.markdown.sha256,
  markdownSourceCommit: downloadCatalog.formats.markdown.sourceCommit,
  epubSha256: downloadCatalog.formats.epub.sha256,
  epubSourceCommit: downloadCatalog.formats.epub.sourceCommit,
  downloads: Object.fromEntries(
    Object.entries(downloadCatalog.formats).map(([key, item]) => [
      key,
      {
        status: item.status,
        filename: item.filename,
        url: item.url,
        bytes: item.bytes,
        sha256: item.sha256,
        sourceCommit: item.sourceCommit
      }
    ])
  ),
  analytics: analyticsEnabled ? 'vercel-aggregate-pageviews' : 'disabled'
}, null, 2) + '\n')
const sidebarGroups = ordered.map((part) => {
  const mainItems = part.items.filter((item) => !item.link.endsWith('/code-walkthrough'))
  const walkthroughItems = part.items.filter((item) => item.link.endsWith('/code-walkthrough'))
  if (!walkthroughItems.length) return part
  return {
    text: part.text,
    items: [
      ...mainItems,
      { text: '源码深入导读（按需展开）', collapsed: true, items: walkthroughItems }
    ]
  }
})
await writeFile(path.join(site, '.vitepress', 'generated-sidebar.json'), JSON.stringify(sidebarGroups, null, 2) + '\n')
const llmsSections = ordered.map((part) => {
  const items = part.items.map((item) => {
    const desc = pageDescriptions.get(item.link)
    return desc && desc !== item.text
      ? `- [${item.text}](${origin}${item.link}): ${desc}`
      : `- [${item.text}](${origin}${item.link})`
  })
  return `## ${part.text}\n\n${items.join('\n')}`
}).join('\n\n')
const llmsTxt = [
  '# 图解 Agent 系统',
  '',
  `> 《图解 Agent 系统》是一本免费中文开源图解技术书（${chapterCount} 篇书稿单元、${figures.size} 组原生矢量架构图、16 套固定 commit 开源系统源码解剖、7 组零依赖交互实验），系统拆解 AI Agent 的运行循环、上下文与前缀缓存经济学、分层护栏与沙箱边界、持久化与异常恢复。正文与图稿采用 CC BY 4.0，代码采用 MIT。`,
  '',
  `版本：${sourceVersion}（详见 ${origin}/version.json）`,
  '',
  '## 核心入口',
  '',
  `- [在线阅读首页](${origin}/): 全书导读、学习入口与按书序排列的完整目录`,
  `- [前沿专栏：架构演进](${origin}/columns): 追踪 2026 年 Model + Harness、自主编码工作流、多 Agent 舰队控制面、供应链安全与私有 Evals 演进`,
  `- [更新雷达（What's New）](${origin}/whats-new): 老读者增量阅读清单与最新架构变化索引`,
  `- [下载与离线阅读](${origin}/downloads): ${homeOfflineCopy.llmsDescription}`,
  `- [三篇图解试读](${origin}/trial): 上下文、MCP 权限与完成证据三道无代码理解自测题`,
  `- [关于作者](${origin}/back/about-author): 作者 Chico Gong（宫浩然，chicogong，实时语音与 AI 系统工程师）简介、个人主页、技术博客与联系方式`,
  `- [版本与校验清单](${origin}/version.json): 当前站点提交号与下载文件 SHA-256`,
  '- [公开源码仓](https://github.com/chicogong/agent-systems): 正文、可编辑 Excalidraw 图源、7 组实验与生产参考脚手架',
  '',
  llmsSections,
  ''
].join('\n')
await writeFile(path.join(output, 'public', 'llms.txt'), llmsTxt)
await writeFile(path.join(output, 'public', 'robots.txt'), [
  'User-agent: *',
  'Allow: /',
  '',
  'User-agent: OAI-SearchBot',
  'Allow: /',
  '',
  'User-agent: Claude-SearchBot',
  'Allow: /',
  '',
  'User-agent: PerplexityBot',
  'Allow: /',
  '',
  'User-agent: ChatGPT-User',
  'Allow: /',
  '',
  'User-agent: Google-Extended',
  'Allow: /',
  '',
  'User-agent: GPTBot',
  'Disallow: /',
  '',
  'User-agent: ClaudeBot',
  'Disallow: /',
  '',
  'User-agent: CCBot',
  'Disallow: /',
  '',
  'Sitemap: ' + origin + '/sitemap.xml',
  ''
].join('\n'))
await writeFile(path.join(output, 'public', 'THIRD-PARTY-NOTICES.txt'), 'Reader and diagram notices\n\nNunito: Copyright 2014 The Nunito Project Authors. SIL Open Font License 1.1.\nhttps://github.com/google/fonts/blob/main/ofl/nunito/OFL.txt\n\nComic Shanns: Copyright 2018 Shannon Miwa. MIT License.\nhttps://github.com/shannpersand/comic-shanns/blob/master/LICENSE\n\n@vercel/analytics 2.0.1: Copyright (c) 2026 Vercel, Inc. MIT License.\nFull license: /licenses/Vercel-Analytics-MIT.txt\n')
await mkdir(path.join(output, 'public', 'licenses'), { recursive: true })
await cp(path.join(site, 'third-party', 'Nunito-OFL.txt'), path.join(output, 'public', 'licenses', 'Nunito-OFL.txt'))
await cp(path.join(site, 'third-party', 'ComicShanns-MIT.txt'), path.join(output, 'public', 'licenses', 'ComicShanns-MIT.txt'))
await cp(path.join(site, 'third-party', 'Vercel-Analytics-MIT.txt'), path.join(output, 'public', 'licenses', 'Vercel-Analytics-MIT.txt'))
console.log('Prepared ' + chapterCount + ' public book chapters, ' + (paths.length - chapterCount) + ' supplementary pages, ' + figures.size + ' SVG figures, ' + unresolved.size + ' non-book references linked to the source repository.')
if (unresolved.size) console.log([...unresolved].slice(0, 25).join('\n'))
