---
title: 更新雷达（What's New）
slug: whats-new
description: 面向老读者的增量更新日志，30 秒了解《图解 Agent 系统》新增的前沿拆解、图稿与主书联动。
updated_at: 2026-12-09
---

# 更新雷达（What's New）

如果你已经读过《图解 Agent 系统》的主体章节，不需要重翻整本目录。这里按时间倒序记录每次实质性更新，方便你按需点读。

## 2026 年 12 月：上线「前沿专栏」首发辑（6 篇正文 + 6 张架构图）

本次更新正式推出独立专栏，采用永久语义 URL，系统拆解 2026 年下半年工业界从 Agent Loop 转向 **Harness Engineering（宿主工程）** 的三大一线体系（Claude Code `v2.1.340`、Google Antigravity `v2.37+`、OpenAI Codex）：

- **核心范式总纲**：[Model + Harness：为什么 2026 年 Agent 的胜负手不在循环，而在宿主工程？](./columns/model-plus-harness.md)（配 `col-harness-layers.svg`）
- **Google Antigravity 上下篇**：[Project、Git Worktree 与多 Agent 并行编排](./columns/antigravity-parallel-orchestration.md)（配 `col-antigravity-worktree.svg`）与 [Visual Artifacts、异构模型复核与 Knowledge Work](./columns/antigravity-artifacts-and-knowledge-work.md)（配 `col-antigravity-verification.svg`）
- **Claude Code 深度篇**：[确定性护栏、Fork 缓存与“做梦”记忆](./columns/claude-code-guardrails-and-memory.md)（配 `col-claude-dispatch-cost.svg`）
- **OpenAI Codex 深度篇**：[开放 `app-server` 协议、临时可观测栈与后台熵减 Agent](./columns/codex-open-harness-and-entropy.md)（配 `col-codex-entropy-loop.svg`）
- **开发者提效实战手册**：[把 Coding Agent 用出 5 倍效率：Harness 工程实战手册](./columns/agentic-dev-harness-playbook.md)（配 `col-dev-harness-flywheel.svg`，附百行 `AGENTS.md` 与最小 Hook 配置模板）

### 主书章节轻量联动（原有 69 章编号不变）

以下主书章节末尾建议新增 1 条延伸阅读卡片，原有正文与结构不做破坏性改动：

- 第一部分《模型、Harness、CLI、Skill 与 MCP》 → 延伸至 `model-plus-harness`
- 第一部分《前缀缓存（KV Cache）与上下文经济学》 → 延伸至 `claude-code-guardrails-and-memory`
- 第一部分《委派与交接：切分独立上下文》 → 延伸至 `antigravity-parallel-orchestration`、`claude-code-guardrails-and-memory`
- 第二部分《Codex：把「批不批」与「关在哪个笼子里跑」彻底拆开》 → 延伸至 `codex-open-harness-and-entropy`
- 第三部分《Letta Code / Hermes / Mem0》 → 延伸至 `claude-code-guardrails-and-memory`（离线 Dreaming 记忆对比）
- 第四部分《Claude Code 与 Codex》 → 延伸至 `model-plus-harness`、`claude-code-guardrails-and-memory`、`codex-open-harness-and-entropy`
- 第四部分《Agent 说“完成”时，哪些证据够用？》 → 延伸至 `antigravity-artifacts-and-knowledge-work`、`agentic-dev-harness-playbook`
