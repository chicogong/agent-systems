# 拆解 Google Antigravity（下）：Visual Artifacts、异构模型复核与 Knowledge Work

> **版本锚点**：2026-12-09（覆盖 Google Antigravity Artifacts、验证与护栏文档及 `v2.30+` Knowledge Work 界面）
> **前置主书**：建议先读主书第四部分 [《Agent 说“完成”时，哪些证据够用？》](../comparisons/completion-and-evidence.md)。

<ColumnAudio src="/audio/columns/antigravity-artifacts-and-knowledge-work.mp3" title="本篇音频导读" duration="01:11" summary="1 分钟速览 Visual Artifacts、异构复核与 Knowledge Work 双外壳" />

## 当 3 个 Agent 一小时吐出 2,000 行代码，人怎么审得过来？

[上一篇](./antigravity-parallel-orchestration.md)讲了 Antigravity 如何用 Project、Git Worktree 和异步子代理把“产能”拉起来。但只要用过一阵子长程 Coding Agent 就会发现：**瓶颈很快会从“写得慢”转移到“审不动”。**

如果一个 Agent 跑了 40 分钟，在聊天框里刷了 200 条 `read_file` 和 `run_command` 日志，最后告诉你“搞定了”，人类根本不可能把 200 条工具调用翻一遍。Antigravity 下半场的三个核心设计，解决的正是“高自主权之下的信任与验收”问题。

![Antigravity 四层验收漏斗与通用底座双外壳架构图](../../figures/col-antigravity-verification/diagram.svg)

## 设计一：Visual Artifacts，把人机协作从“同步盯过程”改成“异步审产物”

在 [Antigravity Artifacts 文档](https://antigravity.google/docs/artifacts/) 里，Artifact（可视化产物）被定义为 Agent 用来交付进展和沟通思考的结构化载体，而不是聊天记录的附属品。它包括：

- **可交互的实现计划（Implementation Plan）**：在动代码之前先出结构化方案，人在计划阶段就能点评论、做转向（Steering），避免跑偏半小时才返工。
- **多维度代码 Diff**：支持按“全部改动 / 单轮改动 / Commit 树”切换审阅；在 CLI 里跑 `/diff`，光标停在任意一行按 `c` 就能直接把行级反馈挂进下一轮提示词（[验证与护栏文档](https://antigravity.google/docs/learn/verification-and-guardrails/)）。
- **架构图、浏览器录屏与 `/generative_ui` 交互式 HTML 组件**：Agent 跑完前端或端到端流程，不只是贴一段文字报告，而是直接交出操作录屏或可搜索、可交互的 HTML 面板（`v2.35` 后已支持全页 HTML 产物 `Cmd+F` 搜索，[Releasebot 更新记录](https://releasebot.io/updates/google/antigravity)）。

**为什么这么设计？** 同步看工具日志是线性消耗人类注意力的，一旦并行开 3 个任务就很难跟进；而里程碑级的 Artifact 把人机接口压缩成了“读方案 → 审 Diff → 看运行证据”三个异步检查点，人类只在方向和结果上拍板。

## 设计二：分层验证闭环与“异构模型 `@verifier`”

单测全绿，但页面白屏、布局横向溢出，或者更隐蔽的情况：Agent 发现某个旧断言不好过，顺手把断言删弱了让测试变绿。

Antigravity 在 [Verification and guardrails 文档](https://antigravity.google/docs/learn/verification-and-guardrails/) 里把验收设计成四层漏斗：

1. **静态与确定性检查**：类型检查、Linter、单测，速度最快，用来拦截低级错误。
2. **真实运行态与视觉检查（`/browser`）**：启动本地开发服务，用内置浏览器点穿核心流程并直接检查桌面/移动端视口截图，确认控制台零报错且无横向溢出。个人账号的内置浏览器还自带安全护栏：按端口隔离 `localhost`，自动遮蔽登录框和支付框，上传文件和敏感下载需显式授权。
3. **跨模型独立复核（`/swarm` + `@verifier`）**：对高风险改动，可以在 `/swarm` 里配一个独立的 `@verifier`，**并且明确建议把它固定到与干活的 Worker 不同的模型上**。原因很现实：同一个模型往往有相同的盲区，而换一个模型做独立审查，能显著揪出被放宽的测试断言、漏掉的边界条件和顺手多改的无关代码。
4. **分层权限护栏**：桌面端提供 `Request Review` / `Auto` / `Turbo` 三档预设（CLI 对应 `default` / `accept-edits` / `auto` / `plan`），允许用户在“每步严审”和“安全沙箱内自动放行”之间平滑调节。

这套设计最值得借鉴的是一条工程习惯：**验收时把测试 Diff 和实现 Diff 并排审查**，防止 Agent 通过改弱测试来通过检查。在存在 `origin/main` 的 Git 仓库里，下面这段最小检查命令可以标出当前分支自与 `origin/main` 分叉以来，已提交改动中被删除的测试断言（不包括尚未提交的改动）：

```bash
# 检查当前分支相对 origin/main 已提交的改动是否删除了测试断言
git diff --unified=0 origin/main...HEAD -- '*test*' '*spec*' | grep -E '^-.*(assert|expect\(|toBe|toEqual)' || echo 'No assertions removed.'
```

## 设计三：从 Coding 溢出到 Knowledge Work——“换壳不换芯”的架构验证

2026 年 11 月 9 日，Google 为 Antigravity 推出了面向非研发人员的 [Knowledge Work 界面](https://9to5google.com/2026/11/09/google-antigravity-knowledge-work/)。因为 Google 内部已经有数万名销售、法务、财务、产品、设计与运营员工每周都在用它做深度研究、数据分析和写方案。

这件事在架构上非常有教学价值，因为 Google **一行没改底层的 Agent 引擎**（同样访问前沿模型、本地文件夹、Skills、MCP、自定义子代理），只切了一层 UI 壳：

| 区域 | Software Engineering 界面 | Knowledge Work 界面（`v2.30+`） |
| :--- | :--- | :--- |
| **项目与目录** | 提示选 Local 或 New worktree，显示 Git 分支、GitHub 控件和 Open in IDE | 直接在项目文件夹运行，隐藏 Git worktree、GitHub 与 IDE 入口 |
| **会话与进度** | 保留可展开的工具调用组、内联代码 Diff、行数统计、原始命令规则编辑器 | 工作时只显示一行实时进度，完成后自动收起，把注意力完全留给正文回复和 Artifacts |

这恰恰印证了我们主书第一部分反复强调的观点：**好的 Agent 系统底层是一套通用的文件、工具、记忆与护栏运行时；“写代码”只是第一个把这套闭环打磨成熟的垂直场景。** 只要把领域特有的交互噪音（比如 Git 分支、命令行规则）收进可切换的外壳层，同一套 Harness 就能直接服务所有知识工作。

[下一篇](./claude-code-guardrails-and-memory.md)我们把镜头切向另一条同样极具代表性的路线：Anthropic 如何围绕 Claude Code 与 Managed Agents 设计确定性护栏、Fork 缓存经济学，以及 2026 年 11 月新提出的“离线做梦记忆”。

## 一手来源台账

- Google Antigravity Docs, [Artifacts](https://antigravity.google/docs/artifacts/)、[Verification and guardrails](https://antigravity.google/docs/learn/verification-and-guardrails/) & Google Developers [Practical Harness Engineering with Google Antigravity](https://codelabs.developers.google.com/harness-engineering-antigravity) (2026-11-07)
- 9to5Google, [Google Antigravity adds 'Knowledge Work' interface for non-coding work](https://9to5google.com/2026/11/09/google-antigravity-knowledge-work/) (2026-11-09)
- Antigravity 更新记录：[Releasebot (v2.30–v2.37)](https://releasebot.io/updates/google/antigravity)
