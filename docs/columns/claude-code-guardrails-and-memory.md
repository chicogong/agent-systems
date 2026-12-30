# 拆解 Claude Code 与 Managed Agents：确定性护栏、Fork 缓存与“做梦”记忆

> **版本锚点**：2026-12-09（基于 Claude Code 截至 `v2.1.340` 更新日志、2026-12-08 官方最佳实践、2026-11-06 记忆架构博文及 Managed Agents 论文）
> **前置主书**：建议搭配主书第一部分 [《前缀缓存与上下文经济学》](../concepts/cache-and-cost-economics.md)、[《扩展能力的四个层次》](../concepts/extensibility-layers.md) 及第三部分 [《Letta Code》](../systems/letta/README.md)、[《Hermes》](../systems/hermes/README.md) 阅读。

<ColumnAudio src="/audio/columns/claude-code-guardrails-and-memory.mp3" title="本篇音频导读" duration="01:11" summary="1 分钟速览确定性 Hook 护栏、Fork 缓存账本与离线做梦记忆" />

## 一句话看懂 Anthropic 2026 年的 Agent 产品栈

很多人把“Claude Agent”当成单个产品，但截至 2026 年 12 月，Anthropic 已经把同一套核心能力拆成了三条职责非常清楚的执行路径（[Claude Agent 产品栈解析](https://dymesty.com/blogs/articles/claude-agent)、[Scaling Managed Agents](https://www.anthropic.com/research/managed-agents)）：

- **Claude Code**：本地交互式终端/IDE 代理，主打直接操作代码库、跑测试、出 Diff。
- **Claude Agent SDK**：把 Claude Code 背后的同一套循环、工具与权限模型封装成 Python / TypeScript SDK，让开发者嵌进自己的应用。
- **Claude Managed Agents**：把 Session（状态管理）与 Sandbox（计算执行）拆成稳定接口并托管到云端，专攻长周期、无人值守的生产级任务。

把这三层放在一起看，就能理解 Anthropic 在 2026 年落地的四项最值得学习的架构设计。

## 设计一：把“非确定性建议”和“确定性护栏”拆开

Anthropic 在 2026 年 12 月 8 日更新的 [Best practices for Claude Code](https://www.anthropic.com/engineering/claude-code-best-practices) 里，把给 Agent 的一切指令划成两条不可混用的轨道：

- **非确定性指令（模型读完自己判断）**：对话 Prompt、`CLAUDE.md`、`SKILL.md`（已发布为跨工具开放标准 `agentskills.io`）。模型大多数时候会照做，但仍是概率行为，无法保证零例外。
- **确定性指令（宿主运行时强制执行）**：Hooks（`PreToolUse`、`PostToolUse`、`Stop`）、沙箱策略和企业权限配置（例如 `v2.1.314` 引入的 `permissions.blockWritesOutsideWorkingDirectories`，以及 `v2.1.340` 的 `lockedEffortLevel` 与 `managed.require_loaded_settings`，[Claude Code 更新日志](https://code.claude.com/docs/en/changelog)、[11 月版本汇总](https://claude-world.com/articles/claude-code-november-2026-whats-new/)）。

由此可以提炼出一个极好记的四件套分工（[Skills vs Hooks vs Subagents](https://www.totalum.app/blog/claude-code-skills-totalum)）：

- **Skill**：教它“怎么做一件事”（可复用的操作手册与脚本）；
- **Hook**：规定“无论模型怎么想，每次都必须发生的动作”（保存后自动格式化、写文件前拦越界路径、宣布完成前强跑单测）；
- **Subagent**：切分独立上下文窗口去干脏活累活；
- **MCP**：连接外部系统的数据与工具。

**为什么这么设计？** 过去很多团队把安全红线全写进 `CLAUDE.md`（比如“千万别改生产配置文件”），结果会话一长模型就忘了。把确定性约束沉到 Hook 和沙箱之后，规则不再消耗模型注意力，也不会随着上下文拉长而衰减。下面是一段可直接用 `python3` 本地验证的最小 `PreToolUse` 护栏脚本（依据 [Claude Code Hooks 官方文档](https://code.claude.com/docs/en/hooks)，返回退出码 `2` 即向模型阻断并回传 stderr 原因）：

```python
# .claude/hooks/block_prod.py — 本地验证：
# echo '{"tool_input":{"file_path":"/home/user/project/.env.production"}}' | python3 .claude/hooks/block_prod.py
import json, sys
from pathlib import Path

payload = json.load(sys.stdin)
path = payload.get("tool_input", {}).get("file_path", "")
# Claude Code 传入的是绝对路径，因此按文件名判断是否为环境变量文件
name = Path(path).name
if name == ".env" or name.startswith(".env.") or "/prod/" in path:
    print(f"Blocked write to protected path: {path}", file=sys.stderr)
    sys.exit(2)
```

## 设计二：新鲜 Subagent、Fork 与 Agent Teams 的经济学账本

多 Agent 听起来很酷，但真实工程里第一笔要算的账是**上下文污染和 Token 费用**。截至 2026 年 12 月，Claude Code 提供了三种派发模式，背后的设计权衡非常微妙（[Claude Code Subagents 拆解](https://www.joinleland.com/library/a/claude-subagents)、[Subagents vs Agent Teams 成本分析](https://medium.com/@automation.labs/claude-code-subagents-vs-agent-teams-vs-workflows-one-costs-7x-912f547d8bb7)）：

![Claude Code 三种派发模式的上下文与成本对比图](../../figures/col-claude-dispatch-cost/diagram.svg)

1. **新鲜 Subagent（默认模式，如内置的 `Explore`、`Plan`）**：
   - **首要目的是上下文隔离，而不只是并行提速**。主会话 200K 窗口填到三分之二时，推理质量往往会肉眼可见地下降。把“找所有调用方、翻 40 个文件、看 300 行测试报错”交给独立子代理，中间噪音全留在子窗口里，最后只把一段干净摘要交回主会话。
   - 并发上限默认 20，支持 `isolation: worktree` 在临时工作树里安全改代码，`/batch` Skill 甚至能把一次大改动拆成 5–30 个隔离 worktree 子代理并行推进。
2. **Fork 模式（共享前缀缓存的“便宜子代理”）**：
   - 如果子任务强依赖当前主会话已经读过的文件和讨论过的决策，起一个全新 Subagent 反而要重新把文件读一遍，既慢又费钱。
   - **Fork 模式直接继承主会话的完整前缀（系统提示、工具表、历史对话），完整命中主会话的 Prompt Cache**，在需要共享上下文的子任务（例如 `/subtask` 顺手给刚写完的解析器补单测）上比新鲜 Subagent 更省钱。
3. **Agent Teams（多智能体团队协同）**：
   - 适合真正需要跨角色协作的大重构（主控规划 + 后端/前端/测试/安全各管一摊）。但实测下来，**Agent Teams 的 Token 消耗大约是普通子代理的 7 倍**，而且队友之间不能替人类批准高危操作。结论很务实：绝大多数日常任务用单会话 + 新鲜 Subagent / Fork 就够了，别为了形式感盲目开 Team。

## 设计三：Managed Agents 的“脑手解耦”

2026 年 4 月，Anthropic 在 [Scaling Managed Agents: Decoupling the brain from the hands](https://www.anthropic.com/research/managed-agents) 里把这一整套经验抽象成了 **Meta-Harness** 思想：

不要把业务状态、执行容器和模型推理焊死在同一个进程里，而是围绕模型定义两类极简、稳定的接口：**Session（持久状态）** 和 **Sandbox（隔离计算）**。

这样做有两个长远收益：第一，当新模型变强时，上层可以随时卸掉过时的 Prompt 兜底，底层状态和沙箱接口保持不动；第二，同一个“大脑”可以按需挂载多只“手”（多个沙箱、多个子代理），从单机交互平滑扩到云端多小时无人值守运行。

2026 年 12 月，Anthropic 又在 [Claude Platform 发布说明](https://platform.claude.com/docs/en/release-notes/overview)中补齐了长程异步运行最关键的两块控制流原语：一是 **Async Tools（12 月 9 日）**——客户端可以对耗时工具返回 `status: "running"`，Agent 无需阻塞等待，可以继续推进其他子任务，空闲时再调用 `wait` 原语汇合；二是 **Resumable Messages（12 月 22 日 Beta）**——触发 `max_tokens`、超时或 `pause_turn` 时返回续跑令牌，避免长回合从头重算。

## 设计四：离线“做梦（Dreaming）”记忆——为什么纯向量 RAG 撑不起长程 Agent？

2026 年 11 月 6 日，Anthropic 工程博客发表了 Lance Martin 执笔的重磅文章 [The components of agent memory](https://www.anthropic.com/research/components-of-agent-memory)，直接点破了一个困扰无数团队的现象：静态文档库用向量 RAG 很好使，但一旦拿纯向量检索做**跨会话的 Agent 记忆**，准确率经常卡在 50%–60% 上不去（[向记忆架构演进解读](https://medium.com/towardsdev/agent-memory-beyond-vector-rag-anthropics-dreaming-and-temporal-graphs-1bfd06426938)）。

原因叫 **记忆污染（memory pollution）**。举个很真实的工程例子：
- 第一周，Agent 记了一条：“预发环境部署到 `us-east-1` 的 ECS。”
- 第三周，你告诉它：“预发环境已经迁到东京的 Cloud Run，以后绝对别碰 ECS。”
- 第四周，两句话的向量几乎重叠，相似度检索会把两条互相矛盾的记录一起塞进上下文窗口，模型瞬间陷入精神分裂。

Anthropic 给出的解法是借鉴 Letta 与 UC Berkeley 的 sleep-time compute 思路，引入 **离线“做梦（Dreaming）”阶段**——在会话结束后，让 Agent 离线重读自己的日志与轨迹，做四件事（[实验数据拆解](https://www.beri.net/learning/anthropic-components-of-agent-memory)）：

1. **纠错与去重**：把过时、矛盾的旧笔记直接修正或清理；
2. **编译结构化 Wiki**：把零散流水账整理成带互链的知识 Wiki；
3. **记忆层级晋升**：把高频关键结论提拔到每轮必载的核心上下文里；
4. **目标聚焦**：按当前长期目标裁剪无关噪音。

文章给出了非常有说服力的定量结果：
- 在 CL-Bench 1.0 数据库任务上，加上持久化记忆目录后，Opus 5 的平均奖励从 **0.564 升到 0.828**；提示 Sonnet 4.6 先读记忆目录，得分从 **0.364 升到 0.641**。
- 在约 35 万个文件的 Stainless 代码库上，“Claude 自己维护的知识 Wiki + 搜索”达到 **61%** 评分标准（纯搜索只有 53%），而且**每个问题平均省下约 20,000 个 Token**。
- 在《宝可梦》长程实验里，堆了 413 个杂乱文件的记忆目录反而把 Agent 卡死了，而整理精简成 9 个文件的目录一口气拿下了 4 枚徽章。
- 在多 Agent 并发写入实验（LAB 合同任务）中，4 个并发 Agent 往同一张共享表写入最终只保住了 **41/57（72%）** 条事实，而改为每份合同独占一个文件并原样摘录后，保留率直接回到 **57/57（100%）**——并发记忆的写入隔离与整理同样关键。

> **与主书第三部分联动**：如果你读过主书第三部分的 **Letta Code（分层记忆文件系统 MemFS）**、**Hermes（后台复盘沉淀排障经验）** 和 **Mem0（外挂事实提炼层）**，就会发现 Anthropic 这篇论文等于是从一线大模型厂商的视角，正式确认了「文件系统 + 离线整理编译」正在取代「无脑塞向量库」，成为长程 Agent 记忆的主流方向。

下一篇（[《拆解 OpenAI Codex Harness》](./codex-open-harness-and-entropy.md)），我们把 2026 三大顶级 Harness 的最后一块拼图补齐：看 OpenAI 如何把仓库本身建造成可读系统，并用后台熵减 Agent 替代每周五的人工大扫除。

## 一手来源台账

- Anthropic Engineering, [Best practices for Claude Code](https://www.anthropic.com/engineering/claude-code-best-practices) (2026-12-08) & [Scaling Managed Agents](https://www.anthropic.com/research/managed-agents) (2026-04-08)
- Anthropic Engineering, [The components of agent memory](https://www.anthropic.com/research/components-of-agent-memory) (2026-11-06)
- Claude Code 官方文档与发布记录：[Claude Code Hooks](https://code.claude.com/docs/en/hooks)、[Claude Code Changelog](https://code.claude.com/docs/en/changelog) (`v2.1.340`, 2026-12-08)、[Claude Platform Release Notes](https://platform.claude.com/docs/en/release-notes/overview) & [GitHub Releases](https://github.com/anthropics/claude-code/releases)
- 社区深度拆解与定量解读：[Subagents vs Agent Teams 7x 成本分析](https://medium.com/@automation.labs/claude-code-subagents-vs-agent-teams-vs-workflows-one-costs-7x-912f547d8bb7) (2026-11-01)、[Claude Code Skills vs Hooks](https://www.totalum.app/blog/claude-code-skills-totalum) (2026-08-05)、[Agent Memory 实验数据笔记](https://www.beri.net/learning/anthropic-components-of-agent-memory) (2026-11-07)
