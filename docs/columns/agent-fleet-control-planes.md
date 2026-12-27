# 从 1:1 聊天到 1:16 舰队调度：Agent 控制台（Orca / T3 Code / dsh-go）与异步并发架构

> **版本锚点**：2026-12-27（覆盖 OpenAI *The jagged frontier* 12 月数据、`stablyai/orca`、`pingdotgg/t3code`、`ccch1mneyyy/dsh-go`、Cursor/Codex Cloud Agents）
> **前置主书**：如果你对上下文隔离或 Git Worktree 还不熟悉，建议先翻主书 [《委派与交接》](../concepts/delegation-and-handoff.md) 和专栏 [《拆解 Google Antigravity（上）》](./antigravity-parallel-orchestration.md)。

2025 年，绝大多数工程师和 Coding Agent 的协作方式还是 **1:1 串行对话**：开一个终端，发一个指令，盯着屏幕等它改完再发下一句。

到了 2026 年底，这个比例已经被彻底改写。OpenAI 在 11 月发表、12 月更新的内部实测报告 [Research acceleration: The jagged frontier](https://openai.com/index/research-acceleration-jagged-frontier/) 披露了一组罕见的真实生产数据：

- **任务跨度翻倍**：2026 年 3 月到 10 月，相当于人类 2–4 小时工作量的任务自主成功率从 **23% 涨到 46%**，4–8 小时任务从 **13% 涨到 35%**；
- **并发成为常态**：截至 10 月中旬，超过 **2/3** 的研究员日均峰值同时跑 **≥4 个并发 Agent**，超过 **10%** 的人峰值达到 **≥16 个并发 Agent**；
- **能力依然锯齿不均**：监控训练任务成功率高达 **79%**，发起训练降到 **35%**，编写底层推理服务栈代码只有 **25%**；
- **账单与效率并进**：10 月研究员中位数日均 API 标价消耗达到 **$2,400/天**（90 分位 $23,000/天）；随着模型 token 效率提升，10 月下旬至 11 月下旬中位标价支出下降 44%，而实际消耗 token 反增 3%。

当一个人每天要同时照看 4 到 16 个运行在不同仓库、不同主机上的 Agent 时，原来的单窗口 CLI 和 IDE 侧边栏就不够用了——这直接催生了 2026 下半年开源社区增长最猛的新品类：**Agent 舰队控制面（Fleet Control Plane）**。

![从 1:1 终端到 1:16 舰队调度：多 Agent 控制面三层架构](../../figures/col-agent-fleet-control-planes/diagram.svg)

## 为什么单机终端撑不住 4 路以上并发？

同时开 4 个终端标签页跑 Claude Code、Codex 和 DeepSeek Harness，很快会撞上三堵墙：

1. **审批碎片化**：3 号窗口卡在 `Allow bash?` 上空等了 20 分钟，你却在 1 号窗口看 Diff，根本不知道它停了；
2. **设备绑死**：离开工位去吃顿饭或通勤，跑在本地开发机上的长任务无法在手机上放行或追问；
3. **跨 CLI 割裂**：不同项目分别用 Claude Code、Codex、DSH、Antigravity，每个工具的会话历史、配置目录和权限规则各管各的（V2EX 上甚至因此催生了专门统一各 CLI 目录约定的 [`@agent-nota/agents`](https://www.v2ex.com/t/1266623)）。

于是，2026 年 11–12 月 GitHub 上集中爆发了一批“不造新模型、不造新循环，只做统一控制面”的高星开源项目：

- **[`stablyai/orca`](https://github.com/stablyai/orca)**：把桌面端、iOS/Android 手机端、SSH 远端主机和云端 VM 里的 Claude Code、Codex、Grok、Antigravity 收进同一个分屏控制面，直接复用开发者已有订阅，接入 Slack/Linear/GitHub 事件触发，并把记忆存成纯 Markdown（`SOUL.md`、`MEMORY.md`）。
- **[`pingdotgg/t3code`](https://github.com/pingdotgg/t3code)**：聚焦轻量跨端遥控——Agent 依然跑在开发者本地机器上，但可以在任意电脑或手机浏览器里统一查看进度、审批和交互（[跨端实战拆解](https://www.aiposthub.com/en/pingdotgg-t3code-cross-device-coding-agent-remote-control-in-practice-seamlessly-orchestrating-claude-code-and-codex-from-desktop-to-phone-en-e27ba7/)）。
- **[`ccch1mneyyy/dsh-go`](https://github.com/ccch1mneyyy/dsh-go)**：把 DeepSeek Harness、Claude Code、Codex、Antigravity、Gemini CLI、OpenCode、Qwen Code、Pi 等异构 Agent 收进同一移动端与桌面控制面，并引入 **Agent Hive（对等协作室）**——多个 Agent 共享同一任务板，不设固定“老板节点”，按席位分配权限，审批统一进入人类收件箱。

## 三种并发执行拓扑怎么选？

在控制面之下，2026 下半年收敛出三种互补的执行拓扑：

1. **本地 Git Worktree 并行（2–6 路，中短程交互）**：每个 Agent 独占一个 `git worktree` 目录，共享同一 `.git` 对象库但互不踩踏工作区，适合同时推进 2–6 个独立模块改动。优势是零云端冷启动、直接复用本地依赖与订阅；缺点是共享本机端口、数据库和 CPU。
2. **云端异步 VM + PR 交付（长耗时、后台无人值守）**：代表是 Codex Cloud 与 [Cursor Cloud Agents](https://www.simular.ai/articles/cursor-background-agents)。每个任务从 Dockerfile 或快照拉起独立 VM，接入受控凭据与 MCP，跑完后交付带截图、录屏和验证日志的 PR；遇到需要扫码登录或人工确认的卡点时，支持人类远程桌面接管后再交还 Agent。
3. **对等协作室 / 多角色编排（Agent Hive / Gas City）**：代表是 `dsh-go` 的 Agent Hive 和 Steve Yegge 推出的 [Gas Town / Gas City](https://steve-yegge.medium.com/welcome-to-gas-city-57f564bb3607)（用 Dolt/Beads 维护 Git 版本化任务图）。这类方案把人类推上“产品经理 + 调度员”的位置，但协调通信税与调试复杂度显著上升，更适合高度结构化的拆分任务。

## 并发破 4 之后，最先崩的不是模型，是这三件事

很多团队把并发从 1 拉到 8，很快发现吞吐没涨多少，反而返工翻倍。一线复盘里最常踩的三个坑：

1. **同步盯日志会迅速击穿人类注意力**：Andrej Karpathy 在 2026 年提出警示，长期同时开十几路 Agent、靠随机正反馈连轴转 16 小时，极易引发判断力疲劳（[AI psychosis 讨论](https://www.vellum.ai/blog/ai-psychosis-is-real)）。超过 3 路并发后，交互必须从“实时看流式日志”切换为“**统一审批队列 + 里程碑产物（Plan / Diff / 测试回执）异步验收**”。
2. **共享状态并发写会悄悄丢事实**：Anthropic 在 11 月的 [The components of agent memory](https://www.anthropic.com/research/components-of-agent-memory) 合同提取实验中测过：4 个并发 Agent 往同一张共享表写入，最终只保住了 **41/57（72%）** 条事实；改成每个 Agent 独占一个独立文件、事后再汇总，保留率立刻回到 **57/57（100%）**。并发 Agent 必须严格按目录、文件或分支切分写入领地。
3. **锯齿前沿决定了“不能把所有活一视同仁派出去”**：OpenAI 的 79%（监控）vs 25%（底层服务栈）说明，高并发收益最大的是**边界清晰、验收确定的任务**（补测试、修独立模块、跑回归监控）；涉及核心架构边界与底层并发控制的改动，依然需要 1:1 深度人机协作。

> **与主书联动**：关于多 Agent 隔离模式与交接契约，可回看主书第一部分 [委派与交接：切分独立上下文](../concepts/delegation-and-handoff.md)；想看多 Worktree 与异步产物验收的 IDE 实现，可对照专栏 [拆解 Google Antigravity（上）](./antigravity-parallel-orchestration.md)。

## 一手来源台账

- OpenAI, [Research acceleration: The jagged frontier](https://openai.com/index/research-acceleration-jagged-frontier/) (2026-11-18，2026-12 更新)
- OpenAI, [DevDay 2026 Recap](https://openai.com/index/devday-2026-recap/) (2026-09-29) & [Cursor Cloud Agents 指南](https://www.simular.ai/articles/cursor-background-agents) (2026-11-11)
- 开源控制面项目：[`stablyai/orca`](https://github.com/stablyai/orca)、[`pingdotgg/t3code`](https://github.com/pingdotgg/t3code)、[`ccch1mneyyy/dsh-go`](https://github.com/ccch1mneyyy/dsh-go) & [V2EX 跨 CLI 约定讨论](https://www.v2ex.com/t/1266623) (2026-12-21)
- Anthropic, [The components of agent memory](https://www.anthropic.com/research/components-of-agent-memory) (2026-11-06) & Steve Yegge, [Welcome to Gas City](https://steve-yegge.medium.com/welcome-to-gas-city-57f564bb3607) (2026-04-24)
