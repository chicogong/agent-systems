# 更新雷达（What's New）

如果你已经读过《图解 Agent 系统》的主体章节，不需要重翻整本目录。这里按时间倒序记录每次实质性更新，方便你按需点读。

## 2026 年 12 月 10 日：新增「Agent Skills 开放标准与供应链安全」专栏

- **核心范式新篇**：[为什么全行业从“造 Agent”转向“写 Skill”？开放标准、渐进式披露与供应链攻防](./columns/agent-skills-standard-and-security.md) — 结合 OpenAI 12 月 11 日正式退役 Custom GPTs 转向 Skills/Plugins、Anthropic 向 Linux 基金会 AAIF 捐赠标准，拆解三级渐进式披露、MCP/Skill/Subagent 分工边界，以及 Snyk ToxicSkills 与 AIR Security TrojanPony 真实攻击链与四层工程防线。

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
- 第四部分《Agent 说“完成”时，哪些证据够用？》 → [Antigravity 分层验证与异构复核](./columns/antigravity-artifacts-and-knowledge-work.md)、[开发者 Harness 实战手册](./columns/agentic-dev-harness-playbook.md)
