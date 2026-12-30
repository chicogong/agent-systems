# 拆解 Google Antigravity（上）：Project、Git Worktree 与多 Agent 并行编排

> **版本锚点**：2026-12-09（基于 Google Antigravity 官方文档、I/O 2026 深度博客及 2026 年 11–12 月更新至 `v2.37+`）
> **前置主书**：建议先读主书第一部分 [《委派与交接》](../concepts/delegation-and-handoff.md) 与 [《审批、沙箱与工作目录》](../concepts/approval-vs-sandbox.md)。

<ColumnAudio src="/audio/columns/antigravity-parallel-orchestration.mp3" title="本篇音频导读" duration="01:09" summary="1 分钟速览 Project、Git Worktree 与异步多 Agent 并行编排" />

## 当开发者不再只开一个 Agent 时，旧 IDE 交互为什么会崩？

2025 年大家用 AI 写代码，习惯的交互还是“人在编辑器里写，侧边栏开一个聊天框打下手”。到了 2026 年，模型单次自主工作时长拉长到几十分钟甚至几小时，开发者很快撞上了一堵新墙：**如果你同时派 3 个 Agent 去改一个仓库（一个修登录 Bug、一个补重构、一个写集成测试），传统单窗口、单工作目录的交互会立刻失控。**

具体会出三类事故：文件互相覆盖导致 Git 状态一团糟；一个 `npm install` 或测试命令卡住十几分钟，整条对话就冻住了；你想顺手问个小问题，又怕插话打断正在跑的长任务或污染当前上下文。

Google Antigravity 在 2026 年的演进（从 2026 年 5 月 19 日 I/O 2.0 独立桌面端、`agy` CLI、SDK，到 2026 年 11–12 月连续发布的 Project 模型、动态多模型编排和并行新界面），正是围绕这三个瓶颈重新设计了一套 **多 Agent 调度台架构**（[Google Antigravity 文档](https://antigravity.google/docs/overview/)、[Antigravity 12 月更新](https://releasebot.io/updates/google/antigravity)）。

![Google Antigravity 多 Agent 并行编排与 Worktree 隔离架构图](../../figures/col-antigravity-worktree/diagram.svg)

## 设计一：为什么从 Workspace 升级成 Project？

早期很多 Coding Agent 都默认“一个会话 = 一个本地 Git 仓库”。但真实工程很少这么规整：前端和后端在两个相邻仓库、接口契约在第三个目录、测试环境跑在远程 Linux SSH 机器上。

Antigravity 把底层组织单元从单目录 Workspace 升级成了 **Project**（[Projects 文档](https://antigravity.google/docs/projects/)）：

- **跨多目录与远程主机**：一个 Project 可以同时挂接多个本地目录、Git 仓库，甚至通过 SSH 直接挂载远端 Linux 主机上的代码与工作树。
- **配置与权限分层继承**：Skills、MCP 和 Hooks 可以全局复用，而具体某个项目的目录边界、审批策略和环境变量则收敛在 Project 级别，避免“为了方便把全局权限开太大”。

**为什么这么设计？** 因为权限边界必须和真实协作单元对齐。如果宿主只认单个文件夹，开发者为了跨仓改接口，往往被迫把整个 `$HOME` 目录放开给 Agent，爆炸半径瞬间失控；把多目录封装进 Project 后，最小权限原则才真正落得下去。

## 设计二：为什么把 Git Worktree 隔离做成一等公民？

在 Antigravity 里新建任务时，如果目标目录是 Git 仓库，界面会直接让你选两种模式（[Projects 文档](https://antigravity.google/docs/projects/)、[12 月并行新界面](https://pasqualepillitteri.it/en/news/39297/antigravity-new-ui-parallel-agents)）：

- **Local mode**：直接在当前工作目录改文件，适合几分钟能收尾的交互式小改动。
- **New worktree mode**：立刻为这条任务拉出一条独立的 Git worktree（独立检出目录 + 独立分支），或者直接丢给云端 Agent 跑。

**为什么不用简单的“应用内文件锁”或“内存虚拟文件系统”？** 因为 Coding Agent 不是只调 `write_file`，它还要跑真实的 `git status`、编译缓存、单测进程和本地开发服务器。只有操作系统层面的独立目录（Git worktree），才能在不复制整个 `.git` 历史的前提下，让多个 Agent 和你本人同时在同一份代码库上各自编译、各自跑测试，互不踩踏。在任意已有提交的 Git 仓库中，你可以用下面这组命令立即复现这套并行隔离流程。创建工作树时，优先使用 `origin/main`，没有它就使用本地 `main`，两者都没有则使用当前提交 `HEAD`：

```bash
# 为并行 Agent 创建独立的目录与分支（不改动当前工作区）
if git show-ref --verify --quiet refs/remotes/origin/main; then
  base=origin/main
elif git show-ref --verify --quiet refs/heads/main; then
  base=main
else
  base=HEAD
fi
git worktree add -b feat/login-fix /tmp/wt-login-fix "$base"
# 查看独立工作树的当前分支和文件状态
git -C /tmp/wt-login-fix status -sb
# 合并 feat/login-fix 后，在原仓库中删除临时工作树和已合并的本地分支
git worktree remove /tmp/wt-login-fix && git worktree prune && git branch -d feat/login-fix
```

## 设计三：异步后台任务 + 动态 Subagents，怎么做到不卡死主循环？

很多早期 Agent 框架把工具调用和子代理做成同步阻塞：主循环发一个 `run_tests` 或派一个子代理，在它跑完前的 5 分钟里，主对话完全阻塞，用户既不能追问也不能派发其他任务。

Antigravity 在 2.0 之后把 **异步任务管理** 和 **动态 Subagents** 做进了 Harness 核心原语（[Antigravity I/O 2026 深度拆解](https://antigravity.google/blog/google-io-2026-feature-deep-dive/)）：

1. **长耗时操作后台化**：像依赖安装、长测试、多步子代理任务会被卸载到后台进程，主循环立刻把控制权交还给用户。
2. **消息拦截与实时流式回传**：后台任务挂载一个拦截消息客户端，实时把子代理的进度日志流式写回主进度条，并定期轮询状态，等全部子代理收口后再汇总。
3. **三种子代理形态与权限收敛**：除了内置角色和克隆主会话的通用子代理，主 Agent 还可以在运行时按需动态注册子代理目标；所有子代理继承主 Agent 的安全边界，**只拿到完成当前子任务所需的权限，绝不越权放大**。
4. **重启自动断点续跑**：从 `v2.35.1` 开始，如果桌面端重启或升级打断了活跃任务，重新打开后会自动恢复上下文继续跑，不再因为客户端更新白白丢掉跑了半小时的进度（[Antigravity 更新日志](https://releasebot.io/updates/google/antigravity)）。

## 设计四：动态多模型编排 + `/btw` 只读侧边线程

2026 年 11–12 月 Antigravity 连续上了几个非常克制、但直击开发体验的细节设计：

- **同一工作流里按轮次混用模型与推理深度**：在 `v2.31`–`v2.35` 中，Antigravity 引入了 **Dynamic Workflows 与 Orchestrator**，把擅长复杂架构规划的强模型（如 Gemini 4 Carbon）和高速执行的编码模型（如 Gemini 4 Hydrogen / 3.8 Flash，支持 4 档推理深度）动态配合，甚至允许在**一轮对话运行中途切换下一轮使用的模型**（[Releasebot 更新记录](https://releasebot.io/updates/google/antigravity)）。
- **`/btw` 多轮只读侧边线程**：主 Agent 正在吭哧吭哧改重构时，你想顺便查一下另一个模块怎么实现，以前要么等它跑完，要么硬插嘴打断它的思路。`v2.32` 加入的多轮 `/btw` 标签页（以及 12 月新界面里的停靠侧边线程）**自带只读工具权限，可以任选模型随时提问，完全不打断、也不污染主任务的上下文窗口**（[Releasebot 更新记录](https://releasebot.io/updates/google/antigravity)、[12 月并行新界面](https://pasqualepillitteri.it/en/news/39297/antigravity-new-ui-parallel-agents)）。

这其实是一条很值得所有 Agent 开发者偷师的原则：**把“查资料/临时发问”和“改状态/推进主任务”在交互和上下文层面分开**，既保护了主会话的缓存与注意力，又让人类在等待长任务时能无缝并行思考。

## 开放底座：想把这套能力搬进自己的系统？

Antigravity 没有把这套 Harness 锁死在自家桌面 App 里，而是同步开放了 [Antigravity SDK](https://cloud.google.com/blog/topics/developers-practitioners/power-agent-hubs-or-custom-harnesses-with-the-antigravity-sdk)，把四个核心积木直接做成可复用的 Python 模块：

1. **基于文件系统的 `SKILL.md` 动态加载**（不需要自己维护内存注册表）；
2. **开箱即用的受限内置文件/工作区工具**，配合声明式安全策略把操作锁死在授权目录内；
3. **标准 MCP 服务接入与插件生态**；
4. **生命周期钩子与 WebSocket 遥测广播**，方便企业自己接审计台和实时监控面板。

[下一篇](./antigravity-artifacts-and-knowledge-work.md)我们继续拆 Antigravity 最具启发性的另一半：**当多个 Agent 并行干完活之后，人类怎么低成本验收？以及它为什么能一行不动底层引擎，直接从写代码溢出到通用知识工作？**

## 一手来源台账

- Google Antigravity Docs, [Choose your Antigravity (Overview)](https://antigravity.google/docs/overview/) & [Projects](https://antigravity.google/docs/projects/)
- Google Antigravity Blog, [Subagents, hooks, scheduled tasks, agent management, voice, and much more](https://antigravity.google/blog/google-io-2026-feature-deep-dive/) (2026-05-19)
- Google Cloud Blog, [Power agent hubs or custom harnesses with the Antigravity SDK](https://cloud.google.com/blog/topics/developers-practitioners/power-agent-hubs-or-custom-harnesses-with-the-antigravity-sdk) (2026-09-08)
- Antigravity 2026 年 11–12 月迭代记录：[Releasebot 更新汇总](https://releasebot.io/updates/google/antigravity)、[Antigravity 并行新界面报道](https://pasqualepillitteri.it/en/news/39297/antigravity-new-ui-parallel-agents) (2026-12-04)
