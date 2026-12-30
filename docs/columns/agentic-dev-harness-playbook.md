# 把 Coding Agent 用出 5 倍效率：给开发者的 Harness 工程实战手册

> **版本锚点**：2026-12-09（提炼自 Anthropic、Google、OpenAI 三家 2026 年官方文档与工程复盘）
> **前置主书**：如果想先理解底层机制，可回顾 [《Model + Harness 总纲》](./model-plus-harness.md) 与主书第四部分 [《Agent 说“完成”时，哪些证据够用？》](../comparisons/completion-and-evidence.md)。

<ColumnAudio src="/audio/columns/agentic-dev-harness-playbook.mp3" title="本篇音频导读" duration="01:13" summary="1 分钟速览四步 Harness 提效工作法与可以停止做的 5 件事" />

很多工程师每天都在用 Claude Code、Google Antigravity 或 Codex，但实际效果差异很大：有人觉得“也就是个高级自动补全，经常越改越乱”，有人却能稳定做到一天合入 3–5 个高质量 PR（OpenAI 团队在 5 个月零手写代码实验里的均值是每人每天 3.5 个 PR，[OpenAI 架构复盘](https://medium.com/jin-system-architect/harness-engineering-an-architects-deep-dive-into-agent-first-software-development-ba5a39e1a7a6)）。

拉开差距的关键，在于**是否把“单轮聊天习惯”切换成了“Harness 工程工作法”**，而不在 Prompt 写得多长。下面这套四步手册，不绑定特定工具，明天就能在自己的仓库落地。

![开发者 Harness 工程四步提效闭环图](../../figures/col-dev-harness-flywheel/diagram.svg)

## 第一步：把隐性知识“左移”进仓库，但严格控制在 100 行以内

Anthropic 在 [Claude Code 最佳实践](https://www.anthropic.com/engineering/claude-code-best-practices) 里指出，Agent 跑偏最常见的原因之一，是**它缺了那些“光读代码根本看不出来”的信息**（比如部署口径、哪些文件绝不能动、什么算验收通过）。

但反面陷阱同样致命：OpenAI 团队实测过把所有规范塞进一个巨型 `AGENTS.md`，结果既挤占任务上下文又很快腐烂。正确做法是**写一份不超过 100 行的“仓库地图”**（`AGENTS.md` 或 `CLAUDE.md`），详细文档放进 `docs/` 按需加载（[NxCode 梳理](https://www.nxcode.io/resources/news/harness-engineering-complete-guide-ai-agent-codex-2026)、[Google Harness Codelab](https://codelabs.developers.google.com/harness-engineering-antigravity)）。

可以直接套用的极简骨架：

```markdown
# AGENTS.md（控制在 100 行内，只放地图和红线）

## 常用命令（Agent 验收必跑）
- 类型检查：`pnpm typecheck`
- 单测：`pnpm test:unit`
- 构建：`pnpm build`

## 目录地图（按需阅读，不要全量读）
- 架构分层与依赖方向：`docs/architecture.md`
- 接口契约与数据模型：`docs/schemas.md`
- 已知坑点与禁止模式：`docs/pitfalls.md`

## 绝对边界（配合 Hook / Linter 机械执行）
- 禁止修改 `generated/` 与 `.env*`
- 任何业务改动必须附带对应单测，禁止通过删除/放宽旧断言让测试变绿
```

## 第二步：把“口头提醒”换成机械验证闭环

只要你发现自己在聊天框里第二次提醒 Agent 同一个问题（比如“别忘了格式化”“不要跨层 import”“改完前端去浏览器看一眼”），立刻停下来，把它升级成宿主层的机械动作：

1. **写一条报错自带修复指引的 Linter**：这是 OpenAI 团队极聪明的一招——自定义结构检查报错时，**直接把正确改法写进 stderr 错误信息里**。错误信息本身就变成了下一轮给 Agent 的精准上下文，它自己看一眼就能修对（[OpenAI Harness 拆解](https://www.nxcode.io/resources/news/harness-engineering-complete-guide-ai-agent-codex-2026)）。
2. **用 Hook 兜住不可妥协的底线**：`PreToolUse` 拦住越界写文件或高危命令，`PostToolUse` 自动跑 Formatter，`Stop` 之前强跑快速单测（[Claude Code Hooks 官方文档](https://code.claude.com/docs/en/hooks)）。按官方 `.claude/settings.json` schema（事件下嵌套 `hooks` 数组、指定 `"type": "command"`，并通过 stdin JSON 读取 `tool_input.file_path`），可直接运行的最小确定性护栏配置如下：

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "node -e \"const d=JSON.parse(require('fs').readFileSync(0,'utf8'));const p=d.tool_input?.file_path||'';if(/(^|\\/)(\\.env|generated\\/)/.test(p)){console.error('Blocked protected path: '+p);process.exit(2);}\""
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "node -e \"const d=JSON.parse(require('fs').readFileSync(0,'utf8'));const p=d.tool_input?.file_path||'';if(p)require('child_process').execFileSync('npx',['prettier','--write',p],{stdio:'inherit'});\""
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "(pnpm typecheck && pnpm test:unit) 1>&2 || { echo '类型检查或单元测试失败，请修复后再结束。' >&2; exit 2; }"
          }
        ]
      }
    ]
  }
}
```

`Stop` 钩子只有返回退出码 2 才会阻止 Claude Code 结束本轮回复。类型检查或测试失败时通常返回退出码 1，因此这里把失败统一转换成退出码 2，并将失败原因写到标准错误，让 Claude Code 继续修复；两项检查都通过时返回退出码 0。

3. **前端与交互类任务强制过真实浏览器**：单测全绿不证明页面没白屏。在任务指令里明确要求“启动本地服务，用 `/browser` 或 Playwright 跑完主路径，检查控制台零报错并核对桌面与移动端截图”（[Antigravity 验证文档](https://antigravity.google/docs/learn/verification-and-guardrails/)）。

## 第三步：按任务复杂度选对隔离与上下文策略

把所有活都塞进同一个聊天气泡，是最快把强模型用笨的办法。日常开发按下面这张决策表切分就行：

| 任务场景 | 推荐运行模式 | 背后的工程原因 |
| :--- | :--- | :--- |
| 几分钟收尾的局部修 Bug / 改文案 | **单会话 Local 模式** | 切换成本最低，不需要多开分支或子代理 |
| 大范围查调用链、读 20+ 文件做调研 | **只读 Subagent** | 把几十次读文件的噪音锁在子窗口，只把结论带回主会话 |
| 刚改完主逻辑，顺手补单测或查一个旁枝问题 | **Fork / `/btw` 侧边线程** | 共享主会话前缀缓存（Prompt Cache）或不污染主任务思路 |
| 同时推进 2–3 条独立需求或大重构 | **Git Worktree 并行** | 操作系统级目录隔离，各自编译跑测试，互不踩踏 |
| 高风险核心链路改动（支付、权限、数据库迁移） | **独立 `@verifier`（换不同模型）+ 人工审测试 Diff** | 打破单模型同源盲区，防止偷偷放宽断言 |

## 第四步：定期做“熵减”——以及现在可以停止做的 5 件事

当写代码变得几乎免费，代码库最大的敌人会从“写得慢”变成“**熵增（AI slop 堆积、文档过期、命名漂移）**”。OpenAI 团队早期每周五要花 20% 的时间人工清理 AI 产生的垃圾代码，后来把品味写成几条“黄金原则”，交给定时跑的后台重构 Agent 持续提小 PR 清理（每个 PR 人工不到一分钟就能审完，[AIEngg 复盘](https://aiengg.dev/blog/harness-engineering)）。

最后，呼应 [Claude Code 官方文档](https://www.anthropic.com/engineering/claude-code-best-practices) 里“What you can stop doing”的精神，面对 2026 年 12 月的新一代前沿模型，有 **5 个旧习惯可以放心扔掉**：

1. **停止写上千行的巨型规则文件**：超过百行且没人维护的 `AGENTS.md` 只会稀释注意力，改成短地图 + 按需 `SKILL.md`。
2. **停止手把手教强模型每一步怎么思考**：不要把本来模型两步就能想明白的逻辑拆成十步死板提示词，把精力转向**写清楚目标 Spec 和验收标准**。
3. **停止往会话里挂几十个用不上的 MCP 工具**：每个工具的 Schema 都在持续吃上下文和干扰路由，只开当前项目真正需要的最小工具集。
4. **停止只审实现 Diff、不审测试 Diff**：验收时必须先看测试有没有被改弱，再看实现代码。
5. **停止把所有任务都塞进重型多 Agent 框架**：大多数任务单代理 + 好验收器既快又省钱；只有真正遇到上下文溢出或物理并行需求时，再上 Subagent 和 Worktree。

当你把精力从“逐行写实现”挪到 **“维护仓库地图 + 建设验收闭环 + 审查 Artifacts 与测试 Diff”**，工程师的角色就真正完成了从“手写代码的人”到“驾驭 Agent 团队的系统设计者”的跃迁（[Anthropic 2026 Agentic Coding 趋势报告](https://resources.anthropic.com/hubfs/2026%20Agentic%20Coding%20Trends%20Report.pdf)）。

## 一手来源台账

- Anthropic Engineering, [Best practices for Claude Code](https://www.anthropic.com/engineering/claude-code-best-practices) (2026-12-08)、[Claude Code Hooks](https://code.claude.com/docs/en/hooks) & [2026 Agentic Coding Trends Report](https://resources.anthropic.com/hubfs/2026%20Agentic%20Coding%20Trends%20Report.pdf) (2026-01-21)
- OpenAI Engineering, [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/) (2026-02-11)
- Google Developers, [Practical Harness Engineering with Google Antigravity](https://codelabs.developers.google.com/harness-engineering-antigravity) (2026-11-07) & [Verification and guardrails](https://antigravity.google/docs/learn/verification-and-guardrails/)
- 工程复盘与方法论梳理：[AIEngg Harness Engineering](https://aiengg.dev/blog/harness-engineering) (2026-10-23)、[NxCode Harness Guide](https://www.nxcode.io/resources/news/harness-engineering-complete-guide-ai-agent-codex-2026)
