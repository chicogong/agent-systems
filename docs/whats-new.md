# 更新雷达（What's New）

如果你已经读过《图解 Agent 系统》的主体章节，不需要重翻整本目录。这里按时间倒序记录每次实质性更新，方便你按需点读。

## 2026 年 12 月 27 日：新增 4 篇年底前沿专栏与 3 处主书时效性刷新

- **自主编码工作流选型**：[自主编码工作流三派之争：Spec Kit（SDD）、Superpowers 与 Ralph Loop](./columns/spec-superpowers-ralph-loop.md)（对比规约驱动、技能编排与纯循环验收三条路线及落地边界）
- **多 Agent 舰队控制面**：[从 1:1 聊天到 1:16 舰队调度：Agent 控制台（Orca / T3 Code / dsh-go）与异步并发架构](./columns/agent-fleet-control-planes.md)（工作树隔离、异步状态汇总与人工审批队列）
- **供应链与网关安全**：[Agent 供应链与网关级安全：从 `agent-framework` 投毒、Hugging Face 越狱到对抗式审计](./columns/agent-supply-chain-and-gateway-security.md)（依赖校验、MCP 网关最小权限与对抗式审计）
- **私有评测与 Trace 回归**：[为什么公开评测榜单会骗人？从 OSWorld 2.0 到 Trace 驱动的私有 Evals](./columns/benchmarks-and-trace-evals.md)（拆解榜单水分，落地线上 Trace 驱动的私有回归评测）
- **已有章节 2026 年底刷新**：同步补充 MCP `2026-07-28` 无状态协议与 AAIF 十项目合流、`OSWorld-Verified` vs `OSWorld 2.0` 评测差异，以及 Claude Managed Agents 12 月 Async Tools / Resumable Messages 与 Anthropic LAB 共享表实验结论。

## 2026 年 12 月 10 日：扩充 4 篇深度专栏（Skills 攻防 / DeepSeek dsh / 云端 MicroVM / A2A vs MCP）

- **Skills 标准与供应链安全**：[为什么全行业从“造 Agent”转向“写 Skill”？开放标准、渐进式披露与供应链攻防](./columns/agent-skills-standard-and-security.md)（结合 12 月 11 日 OpenAI 退役 Custom GPTs、AAIF 捐赠及 TrojanPony 实网攻击链）
- **开源微内核拆解**：[拆解 DeepSeek Harness（dsh）：28.9 万 Star 的“一切皆插件”微内核](./columns/deepseek-harness-plugin-architecture.md)（Cordis 插件树、Profile/Bundle 分层装配与 `dsh-subagent` 统一委派接缝）
- **云端基础设施底座**：[云端 Harness Runtime 与 MicroVM 检查点](./columns/cloud-harness-runtime-and-microvm.md)（DigitalOcean Firecracker 10.6 秒并行 Fork 实测、AWS Bedrock Managed Agents 与 Terraform IaC）
- **跨边界协议分工**：[A2A 1.0.1 与 MCP 协议边界](./columns/a2a-and-mcp-protocol-boundaries.md)（三层规范、阻塞与 `messageId` 幂等细则、工程选型三条红线）

## 2026 年 12 月 9 日：上线「前沿专栏」首发辑（6 篇正文 + 6 张架构图）

本次更新正式推出独立专栏，采用永久语义 URL，系统拆解 2026 年下半年工业界从 Agent Loop 转向 **Harness Engineering（宿主工程）** 的三大一线体系（Claude Code `v2.1.340`、Google Antigravity `v2.37+`、OpenAI Codex）：

- **核心范式总纲**：[Model + Harness：为什么 2026 年 Agent 的胜负手不在循环，而在宿主工程？](./columns/model-plus-harness.md)
- **Google Antigravity 上下篇**：[Project、Git Worktree 与多 Agent 并行编排](./columns/antigravity-parallel-orchestration.md) 与 [Visual Artifacts、异构模型复核与 Knowledge Work](./columns/antigravity-artifacts-and-knowledge-work.md)
- **Claude Code 深度篇**：[确定性护栏、Fork 缓存与“做梦”记忆](./columns/claude-code-guardrails-and-memory.md)
- **OpenAI Codex 深度篇**：[开放 `app-server` 协议、临时可观测栈与后台熵减 Agent](./columns/codex-open-harness-and-entropy.md)
- **开发者提效实战手册**：[把 Coding Agent 用出 5 倍效率：Harness 工程实战手册](./columns/agentic-dev-harness-playbook.md)（附百行 `AGENTS.md` 与最小 Hook 配置模板）

### 按主书主题延伸阅读（主书原有结构与书序不变）

如果你正在读主书的以下主题，可以直接跳到对应前沿专栏看 2026 年一线系统的最新演化：

- 第一部分《模型、Harness、CLI、Skill 与 MCP》 → [Model + Harness 核心范式](./columns/model-plus-harness.md)
- 第一部分《前缀缓存（KV Cache）与上下文经济学》 → [Claude Code 确定性护栏与 Fork 缓存](./columns/claude-code-guardrails-and-memory.md)
- 第一部分《委派与交接：切分独立上下文》 → [Antigravity 多 Agent 并行编排](./columns/antigravity-parallel-orchestration.md)、[Claude Code 派发成本对比](./columns/claude-code-guardrails-and-memory.md)
- 第二部分《Codex：把「批不批」与「关在哪个笼子里跑」彻底拆开》 → [Codex 开放协议与后台熵减](./columns/codex-open-harness-and-entropy.md)
- 第三部分《Letta Code / Hermes / Mem0》 → [Claude Code 离线“做梦”记忆对比](./columns/claude-code-guardrails-and-memory.md)
- 第四部分《Claude Code 与 Codex》 → [Model + Harness](./columns/model-plus-harness.md)、[Claude Code 深度篇](./columns/claude-code-guardrails-and-memory.md)、[Codex 深度篇](./columns/codex-open-harness-and-entropy.md)
- 第一部分《分层护栏与安全边界》 → [Agent 供应链与网关级安全](./columns/agent-supply-chain-and-gateway-security.md)
- 第一部分《委派与交接：切分独立上下文》 → [多 Agent 舰队控制面与异步并发](./columns/agent-fleet-control-planes.md)
- 第四部分《观察、测试与评测》 → [公榜陷阱与 Trace 驱动的私有 Evals](./columns/benchmarks-and-trace-evals.md)
- 第四部分《Agent 说“完成”时，哪些证据够用？》 → [Antigravity 分层验证与异构复核](./columns/antigravity-artifacts-and-knowledge-work.md)、[开发者 Harness 实战手册](./columns/agentic-dev-harness-playbook.md)、[自主编码工作流三派之争](./columns/spec-superpowers-ralph-loop.md)
