# 前沿专栏：架构演进与工程实战

《图解 Agent 系统》的主书部分只沉淀两类内容：半衰期长的底层机制，以及有固定版本可核验的开源源码剖面。这样做的好处是体系稳定，但现实里的工业界 Agent 几乎按周在演进。

开设这个独立专栏，是为了解决一个很实际的问题：**书一直在变，但读者不可能为了追几个新特性把 70 章重读一遍。**

<ColumnAudio src="/audio/columns/columns-overview.mp3" title="前沿专栏总览导读" duration="00:31" summary="30 秒听懂前沿专栏的核心架构主线" />

## 专栏和主书怎么分工

- **主书是案头教材**：按机制和经典开源实现组织，目录与编号长期稳定。
- **专栏是动态内参**：采用**永久语义 URL**（不带易变序号），每篇标注发布日期与版本锚点，专注讲清楚一线系统“怎么设计的、为什么这么设计、放弃了什么权衡”。
- **双向联动，自然晋升**：专栏遇到 KV Cache、沙箱、委派等基础概念时一键回链主书；某个前沿设计在半年到一年后若被行业收敛为共识，再抽离产品名并入主书第一部分。

## 连载目录（2026 年 12 月辑 · 14 篇正文 + 14 张架构图）

### 一、核心范式与协议专题
- [Model + Harness：为什么 2026 年 Agent 的胜负手不在循环，而在宿主工程？](./model-plus-harness.md)
  厘清四层架构边界，正面回应“强模型时代 Harness 会不会变成牢笼”，并横向对照三大顶级系统的设计哲学。
- [为什么全行业从“造 Agent”转向“写 Skill”？开放标准、渐进式披露与供应链攻防](./agent-skills-standard-and-security.md)
  结合 OpenAI 12 月 11 日退役 Custom GPTs 与 Anthropic 向 AAIF 捐赠标准，拆解三级渐进式披露、MCP/Skill/Subagent 边界，以及 ToxicSkills 与 TrojanPony 暴露的供应链防线。
- [A2A 1.0.1 与 MCP 协议边界：什么时候该调工具，什么时候该跨边界委派 Agent？](./a2a-and-mcp-protocol-boundaries.md)
  拆解 A2A v1.0.1 的三层架构、阻塞与幂等细则，以及 MCP 六个月发版节奏下的真实分工边界，避免把本地子代理与跨组织协作协议用反。
- [Agent 供应链与网关级安全：从 `agent-framework` 投毒、Hugging Face 越狱到对抗式审计](./agent-supply-chain-and-gateway-security.md)
  结合 2026 年底多起真实依赖投毒与工具越狱事件，梳理供应链完整性校验、MCP 网关最小权限与对抗式审计防线。

### 二、前沿系统与云端底座拆解
- [拆解 Google Antigravity（上）：Project、Git Worktree 与多 Agent 并行编排](./antigravity-parallel-orchestration.md)
  为什么从单仓库升级为多目录 Project？为什么把 Git Worktree、异步后台子代理和 `/btw` 只读侧边线程做成一等公民？
- [拆解 Google Antigravity（下）：Visual Artifacts、异构模型复核与 Knowledge Work](./antigravity-artifacts-and-knowledge-work.md)
  长程任务真正的卡点是人类验收成本。看 Antigravity 如何用结构化产物、隔离浏览器实跑和异构 `@verifier` 闭环验收，并换壳不换芯扩展到非研发工作。
- [拆解 Claude Code 与 Managed Agents：确定性护栏、Fork 缓存与“做梦”记忆](./claude-code-guardrails-and-memory.md)
  区分非确定性建议与确定性 Hook 护栏，算清 Subagent、Fork 与 Agent Teams（约 7 倍成本）的经济账，并拆解离线 Dreaming 记忆。
- [拆解 OpenAI Codex Harness：开放 `app-server` 协议、临时可观测栈与后台熵减 Agent](./codex-open-harness-and-entropy.md)
  复盘百万行零手写代码实验：百行地图式 `AGENTS.md`、报错自带修复指引的 Linter、三层开源接入协议与后台垃圾回收 Agent。
- [拆解 DeepSeek Harness（dsh）：28.9 万 Star 的“一切皆插件”微内核是怎么搭起来的？](./deepseek-harness-plugin-architecture.md)
  解剖基于 Cordis 的响应式插件树、Profile/Bundle 分层装配，以及把进程内 `spawn/fork` 与跨进程 ACP/Codex/Claude Code 统一收口的 `dsh-subagent` 接缝。
- [云端 Harness Runtime 与 MicroVM 检查点：当 Agent 沙箱变成“可分叉、可回滚”的云基础设施](./cloud-harness-runtime-and-microvm.md)
  结合 DigitalOcean Firecracker MicroVM 检查点/10 秒并行 Fork 实测与 AWS Bedrock Claude Managed Agents，看 Agent 沙箱如何演进为可编排云底座。
- [从 1:1 聊天到 1:16 舰队调度：Agent 控制台（Orca / T3 Code / dsh-go）与异步并发架构](./agent-fleet-control-planes.md)
  拆解单人并行驾驶多个异步 Agent 的控制面设计：工作树隔离、异步状态汇总、预算熔断与人工审批队列。

### 三、实战提效手册
- [把 Coding Agent 用出 5 倍效率：给开发者的 Harness 工程实战手册](./agentic-dev-harness-playbook.md)
  直接可抄的百行 `AGENTS.md` 地图、最小确定性 Hook 配置、上下文隔离决策表，以及随着模型变强“现在可以停止做的 5 件事”。
- [自主编码工作流三派之争：Spec Kit（SDD）、Superpowers 与 Ralph Loop](./spec-superpowers-ralph-loop.md)
  对比 2026 年底最热门的三类自主编码工作流：规约驱动、技能编排与纯循环验收，给出不同仓库规模与任务确定性下的选型边界。
- [为什么公开评测榜单会骗人？从 OSWorld 2.0 到 Trace 驱动的私有 Evals](./benchmarks-and-trace-evals.md)
  拆解 OSWorld 2.0 暴露的评测水分与单次运气偏差，讲清如何从线上失败 Trace 沉淀可回归的私有评测集与 `pass^k` 门禁。

想快速看最近新增了什么、主书哪些章节挂了新延伸，可以直接看 [更新雷达（What's New）](../whats-new.md)。
