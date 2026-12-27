# 自主编码工作流三派之争：Spec Kit（SDD）、Superpowers 与 Ralph Loop

> **版本锚点**：2026-12-27（覆盖 `github/spec-kit`、`obra/superpowers`、Ralph Loop 及 AI Engineer 2026 *The Great Loops Debate*）
> **前置主书**：如果你对上下文腐化、Git Worktree 隔离或验收断言还不熟悉，建议先翻主书 [《上下文与记忆》](../concepts/context-vs-memory.md)、[《观察、测试与评测》](../concepts/observation-evaluation.md) 以及专栏 [《把 Coding Agent 用出 5 倍效率》](./agentic-dev-harness-playbook.md)。

2026 年下半年，围绕“怎么让 Coding Agent 在真实项目里稳定交付”，开发社区不再满足于讨论单条 Prompt 技巧，而是分化出了三条路线非常鲜明的工作流派：

- **文档驱动派（Spec-Driven Development，代表 `github/spec-kit`）**：先写版本化的规格、方案与任务清单，再让 Agent 按单实现；
- **流程技能派（Procedural Skills，代表 `obra/superpowers`）**：用强制触发的技能钩子把头脑风暴、规划、Git Worktree、红绿 TDD 和代码审查焊进每一步；
- **外层强循环派（Ralph Loop，代表 Geoffrey Huntley）**：干脆放弃维护超长对话，每轮用干净上下文重启，把代码库和测试套件当成唯一状态与反压机制。

在中文社区（如掘金）里，工程师把前两者的区别总结得很直白：**Spec Kit 管“产出什么文档”，Superpowers 管“Agent 怎么干活”**（[掘金对比讨论](https://juejin.cn/post/7693824347870724096)）。而如果把 Ralph Loop 和 2026 年 7 月 Dex Horthy 引发热议的演讲《Harness Engineering is not Enough》放进同一张坐标系，三条路线的取舍就非常清楚了。

![自主编码工作流三派架构对比](../../figures/col-spec-superpowers-ralph-loop/diagram.svg)

## Spec Kit（SDD）：把需求变成版本化契约

GitHub 官方推出的 [`github/spec-kit`](https://github.com/github/spec-kit)（`specify-cli`，支持 30+ 编码工具）把 Spec-Driven Development 做成了标准化工具链：任何功能都先生成 `spec.md`、`plan.md` 和 `tasks.md`，把原本散落在聊天记录里的口头约定沉淀为 Git 里的结构化产物（[AlphaSignal 梳理](https://alphasignal.ai/repo/github-s-spec-kit-gives-ai-coding-agents-a-versioned-workflow-across-30-tools)）。

2026 年下半年，`spec-kit` 针对早期最常被吐槽的“写完规格后代码越改越偏”补上了几块关键拼图：6 月加入 `/speckit-converge` 用来反向核对实现与规格的漂移，11 月新增 `specify bundle` 按角色分发规范，并为生成的 Skill 加上版本溯源标记。

**但它也有明确的工程代价**：
- **前置成本高**：完整模板会带来约 **12K Token 的指令基线**，一个需求往往要维护多份 Markdown 文件。修一个小 Bug 或做探索性原型时，文档仪式感反而拖慢节奏；
- **轻量化变体已经出现**：像 [`specdd/specdd`](https://github.com/specdd/specdd) 这类工具开始把小颗粒 `.sdd` 文件直接放在源码目录旁，按目录树向上继承，试图减少大块规格文档的维护税。

## Superpowers：用技能钩子把工程纪律焊进执行过程

如果说 Spec Kit 管的是“输入文档”，[`obra/superpowers`](https://github.com/obra/superpowers) 管的就是“执行纪律”。它在 2026 年底进入 Claude Code、Codex、Grok Build、Pi 等多家官方市场，核心机制并不复杂，但切中了 Coding Agent 最容易犯的毛病——**一拿到需求就急着写代码、不写测试、不隔离分支**。

Superpowers 通过 `SessionStart` 注入强引导规则，把研发流程串成一条固定技能链：

`brainstorming → writing-plans → using-git-worktrees → subagent-driven-development → test-driven-development（红绿重构）→ requesting-code-review → finishing-a-development-branch`

这套思路和 Simon Willison 在 [Agentic Engineering Patterns](https://simonwillison.net/guides/agentic-engineering-patterns/) 中反复强调的原则高度一致：**写代码变便宜了，但好代码依然有成本**——先写失败测试（Red）、再写最小实现（Green）、在独立子代理和 Worktree 里隔离噪音、最后必须做人工或独立审查。

**它的边界同样清晰**：`SKILL.md` 本身仍属于概率指令层。面对超长对话或模型注意力衰减，单靠“YOU DO NOT HAVE A CHOICE”这类文案无法提供 100% 保障，必须配合宿主层的确定性 Hook（如禁止未跑测试就提交的 `PreToolUse` / `Stop` Hook）才能兜底。

## Ralph Loop：放弃修补长会话，每轮用干净上下文重来

2026 年初，独立研究者 Geoffrey Huntley 提出的 **Ralph Loop** 走了一条更极端的路（[LinearB 深度解析](https://linearb.io/blog/ralph-loop-agentic-engineering-geoffrey-huntley)、[18 个月复盘](https://ghuntley.com/eighteen-month-recap/)）：

与其在 200K 上下文里跟上下文腐化（Context Rot）和自动压缩斗智斗勇，不如**在 Agent 外面套一层确定性循环**——每轮都启动一个全新、干净的上下文窗口，只从 Git 仓库和任务文件里读取当前进度，完成一小步后退出；外层循环用测试套件、类型检查和契约断言提供**确定性反压（Back Pressure）**，直到全部检查变绿才停止。

这个模式在 2026 年被各大厂商快速吸收进一等原语：Anthropic 推出了带 `--max-iterations` 与完成断言的 Stop Hook 插件，OpenAI Codex 引入了 `/goal` 与长程循环能力（[Loop Engineering 2026 梳理](https://johnmatrix.org/ai-research/loop-engineering-2026/)）。

## 核心争议：黑灯软件工厂为什么会在 3–6 个月后失控？

2026 年 7 月，HumanLayer 联合创始人 Dex Horthy 在 AI Engineer 大会发表演讲 [《Harness Engineering is not Enough: Why Software Factories Fail》](https://www.youtube.com/watch?v=Ib5GBkD555M)，并与 Geoffrey Huntley 展开了著名的 *The Great Loops Debate*，给“全自动黑灯工厂”泼了一盆很务实的冷水：

1. **RL 奖励的时间尺度错配**：当前模型在强化学习里优化的是“这一轮怎么让测试变绿”，而不是“3 到 6 个月后这套代码还能不能改得动”。无人值守循环跑几个月后，局部补丁越叠越厚，系统架构会迅速熵增，连 Agent 自己也改不动。
2. **审查负载非线性爆炸**：如果一个无人值守循环一夜吐出上万行代码，哪怕只有 20% 需要返工，人类工程师从“审查 PR”被迫滑向“通读重设计”，认知成本反而高于自己分段规划。
3. **验证前提缺位**：Boris Cherny 在 12 月分享自己“不再给 Claude 步骤，而是直接派任务（Jobs）”时（[Lex Fridman #507](https://lexfridman.com/boris-cherny-katelyn-lesse/)），社区指出的关键前提正是——这建立在完备的自动化测试、审查链路和充足 Token 预算之上，中小团队直接照搬很容易失控。

## 一张表定选型：团队明天该怎么组合？

| 维度 | Spec Kit（SDD） | Superpowers（流程技能） | Ralph Loop（外层强循环） |
| :--- | :--- | :--- | :--- |
| **核心控制点** | 版本化规格文档 + 漂移收敛 | 强制流程技能链 + TDD + Worktree | 新鲜上下文重启 + 测试反压 |
| **最擅长解决** | 跨人/跨工具对齐复杂需求 | 棕地仓库防跳步、控单次变更质量 | 验收条件 100% 明确的批量/长程任务 |
| **最大代价** | 前置文档与约 12K Token 规则开销 | 简单任务显得繁琐；仍需硬 Hook 兜底 | 易出巨型 PR、烧钱失控与长期架构腐化 |
| **推荐落地姿势** | 仅用于跨模块新需求，配合轻量化 `.sdd` | 作为日常主力研发纪律，配确定性测试 Hook | 仅用于迁移、补测、修 Lint，锁死最大轮次与 Diff 上限 |

三条路线并不是非此即彼。2026 年底最稳健的工程实践，是**把它们按阶段拼接**：拿轻量 Spec 锁住接口契约，在日常开发里用 Superpowers + 确定性 Hook 管住小步 TDD 与人工审 Diff，把 Ralph Loop 严格关在“验收标准完全确定、且有预算与体积熔断”的批量任务笼子里。

> **与主书联动**：关于长会话上下文腐化与压缩边界，可回看主书第一部分 [上下文与记忆](../concepts/context-vs-memory.md)；关于完成证据与验收断言，可对照第四部分 [观察、测试与评测](../concepts/observation-evaluation.md) 及专栏 [把 Coding Agent 用出 5 倍效率](./agentic-dev-harness-playbook.md)。

## 一手来源台账

- GitHub, [`github/spec-kit`](https://github.com/github/spec-kit) & [AlphaSignal 2026-12-24 评测梳理](https://alphasignal.ai/repo/github-s-spec-kit-gives-ai-coding-agents-a-versioned-workflow-across-30-tools)
- Jesse Vincent, [`obra/superpowers`](https://github.com/obra/superpowers) & [中文社区 Spec Kit vs Superpowers 对比（掘金，2026-10-07）](https://juejin.cn/post/7693824347870724096)
- Geoffrey Huntley, [the eighteen-month recap](https://ghuntley.com/eighteen-month-recap/) (2026-09-27) & [LinearB Ralph Loop 解析](https://linearb.io/blog/ralph-loop-agentic-engineering-geoffrey-huntley) (2026-01-21)
- Dex Horthy, [Harness Engineering is not Enough: Why Software Factories Fail](https://www.youtube.com/watch?v=Ib5GBkD555M) (AI Engineer, 2026-07-23) & [Loop Engineering, 2026](https://johnmatrix.org/ai-research/loop-engineering-2026/)
- Simon Willison, [Agentic Engineering Patterns](https://simonwillison.net/guides/agentic-engineering-patterns/) (2026) & Boris Cherny, [Lex Fridman #507](https://lexfridman.com/boris-cherny-katelyn-lesse/) (2026-12-20)
