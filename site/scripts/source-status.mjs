import { execFileSync } from 'node:child_process'

export function filterSourceStatusLines(lines, { isVercelBuild = false } = {}) {
  return lines.filter((line) => {
    if (!line.trim()) return false
    if (/^\?\? (?:.*\/)?\.vercel(?:\/.*)?$/.test(line)) return false
    if (isVercelBuild && line === '?? vercel.json') return false
    return true
  })
}

export function getSourceStatus(repo, env = process.env) {
  const isVercelBuild = env.VERCEL === '1' || Boolean(env.VERCEL_ENV)
  const raw = execFileSync('git', ['-C', repo, 'status', '--porcelain', '--untracked-files=normal'], { encoding: 'utf8' })
  const lines = filterSourceStatusLines(raw.split(/\r?\n/), { isVercelBuild })
  return {
    dirty: lines.length > 0,
    clean: lines.length === 0,
    lines,
  }
}
