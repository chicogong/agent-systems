import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repo = path.resolve(site, '..')
const output = path.join(site, 'content')
const sourceBase = 'https://github.com/chicogong/agent-systems/blob/main/'
const remoteMain = execFileSync('git', ['rev-parse', 'origin/main'], { cwd: repo, encoding: 'utf8' }).trim()
const checkedFallbacks = new Set()

// This list selects a small reading sample; every chapter body comes from its source file.
const pages = [
  ['README.md', 'index.md'],
  ['docs/concepts/agent-loop.md', 'concepts/agent-loop.md'],
  ['docs/concepts/context-vs-memory.md', 'concepts/context-vs-memory.md'],
  ['docs/concepts/approval-vs-sandbox.md', 'concepts/approval-vs-sandbox.md'],
  ['docs/systems/pi/README.md', 'systems/pi.md'],
  ['docs/systems/codex/README.md', 'systems/codex.md'],
  ['docs/systems/letta/README.md', 'systems/letta.md'],
  ['docs/comparisons/persisted-vs-visible.md', 'comparisons/persisted-vs-visible.md']
]
const routes = new Map(pages)
const assetExtensions = /\.(?:svg|png|jpe?g|webp|excalidraw)$/i

function rewriteTarget(target, source) {
  if (/^(?:[a-z]+:|#|\/\/)/i.test(target)) return target
  const [pathname, suffix = ''] = target.split(/(?=[?#])/)
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(source), pathname))
  if (resolved.startsWith('../') || path.posix.isAbsolute(resolved) || !existsSync(path.join(repo, resolved))) {
    throw new Error(`${source}: missing repository target ${target}`)
  }
  if (assetExtensions.test(resolved)) return `/assets/${resolved}${suffix}`
  const selected = routes.get(resolved)
  if (selected) return `/${selected.replace(/(?:index)?\.md$/, '')}${suffix}`
  if (!checkedFallbacks.has(resolved)) {
    // A local-only HEAD may not exist on GitHub. Only send readers to files
    // known to exist on the fetched origin/main tree.
    try { execFileSync('git', ['cat-file', '-e', `origin/main:${resolved}`], { cwd: repo, stdio: 'ignore' }) }
    catch { throw new Error(`${source}: ${resolved} is absent from origin/main (${remoteMain.slice(0, 12)})`) }
    checkedFallbacks.add(resolved)
  }
  return `${sourceBase}${resolved}${suffix}`
}

function transform(markdown, source) {
  // Only Markdown destinations and the one HTML cover image in README need remapping.
  return markdown
    .replace(/(!?\[[^\]]*\]\()([^\s)]+)(\))/g, (_, start, target, end) => `${start}${rewriteTarget(target, source)}${end}`)
    .replace(/(\bsrc=")([^"]+)(")/g, (_, start, target, end) => `${start}${rewriteTarget(target, source)}${end}`)
}

await rm(output, { recursive: true, force: true })
await mkdir(path.join(output, 'public', 'assets'), { recursive: true })
for (const [source, destination] of pages) {
  const input = await readFile(path.join(repo, source), 'utf8')
  const target = path.join(output, destination)
  await mkdir(path.dirname(target), { recursive: true })
  let generated = transform(input, source)
  if (destination === 'index.md') {
    const notice = '> 本地小样只收录 8 页。样本外章节跳转至 GitHub 私有源稿，需要仓库权限；正式公开站须收录完整章节或使用另行确定的规范地址。'
    generated = generated.replace(/^(#[^\n]+\n)/, `$1\n${notice}\n`)
  }
  await writeFile(target, generated)
}
await cp(path.join(repo, 'figures'), path.join(output, 'public', 'assets', 'figures'), {
  recursive: true,
  filter: (src) => src === path.join(repo, 'figures') || !path.extname(src) || assetExtensions.test(src)
})
await mkdir(path.join(output, 'public', 'assets', 'book', 'assets'), { recursive: true })
await cp(path.join(repo, 'book/assets/cover-preview.png'), path.join(output, 'public', 'assets', 'book', 'assets', 'cover-preview.png'))
await mkdir(path.join(output, 'public', 'assets', 'share'), { recursive: true })
if (existsSync(path.join(site, 'assets', 'book-share.png'))) {
  await cp(path.join(site, 'assets', 'book-share.png'), path.join(output, 'public', 'assets', 'share', 'book.png'))
}
if (existsSync(path.join(repo, 'book/assets/cover-preview.png'))) {
  await cp(path.join(repo, 'book/assets/cover-preview.png'), path.join(output, 'public', 'assets', 'share', 'cover.png'))
}
const indexNowKey = '8d470adea45f876b543ff67d291aa27f'
await writeFile(path.join(output, 'public', `${indexNowKey}.txt`), indexNowKey)
if (existsSync(path.join(site, 'assets', 'favicon.svg'))) {
  await cp(path.join(site, 'assets', 'favicon.svg'), path.join(output, 'public', 'favicon.svg'))
}
const bookOrigin = (process.env.SITE_URL || "https://books.aimake.cc").replace(/\/$/, "")
await writeFile(
  path.join(output, "public", "robots.txt"),
  `User-agent: *\nAllow: /\n\nSitemap: ${bookOrigin}/sitemap.xml\n`
)
await writeFile(
  path.join(output, "public", "llms.txt"),
  [
    "# 图解 Agent 系统 (Illustrated Agent Systems)",
    "",
    "> 面向机制解剖与工程落地的免费中文图解开源书。由 Chico Gong 编写，通过原创矢量架构图、源码机制拆解与交互实验台，讲透 AI Agent 的循环、上下文、记忆、工具边界、审批沙箱与故障恢复。",
    "",
    `- 官方网站: ${bookOrigin}/`,
    "- 开源仓库: github.com/chicogong/agent-systems",
    "- 作者与生态: chico.aimake.cc · blog.aimake.cc · products.aimake.cc",
    "",
    "## 核心入口",
    `- [开始阅读](${bookOrigin}/): 全书导览与章节结构`,
    `- [学习与应用](${bookOrigin}/learning-and-practice): 按角色与目标选择阅读路径`,
    `- [核心机制：Agent 循环](${bookOrigin}/concepts/agent-loop): 理解模型、工具与状态如何闭环`,
    `- [核心机制：上下文与记忆](${bookOrigin}/concepts/context-vs-memory): 持久状态与模型可见上下文的边界`,
    `- [核心机制：审批与沙箱](${bookOrigin}/concepts/approval-vs-sandbox): 安全边界与人工确认门禁`,
    `- [开源项目拆解](${bookOrigin}/systems): 拆解 16+ 工业级开源 Agent 框架（含 Pi、Codex、Letta 等）`,
    `- [架构横向对照](${bookOrigin}/comparisons/loop-and-stop): 对比不同系统的循环控制与持久化取舍`,
    `- [前沿专栏](${bookOrigin}/columns): 持续更新的工程专题与深度观察`,
    `- [离线阅读与下载](${bookOrigin}/downloads): 离线包与试读资源`,
    ""
  ].join("\n")
)
console.log(`Prepared ${pages.length} pages; checked ${checkedFallbacks.size} sample-external paths on origin/main ${remoteMain.slice(0, 12)}.`)
