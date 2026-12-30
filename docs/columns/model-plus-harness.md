# Model + Harness：为什么 2026 年 Agent 的胜负手不在循环，而在宿主工程？

> **版本锚点**：2026-12-09（覆盖 Claude Code `v2.1.340`、Google Antigravity `v2.37+`、OpenAI Codex 2026）
> **前置主书**：如果你对 Agent 循环或前缀缓存还不熟悉，建议先翻主书第一部分 [《模型、Harness、CLI、Skill 与 MCP》](../concepts/model-harness-cli-mcp-skill.md) 和 [《前缀缓存与上下文经济学》](../concepts/cache-and-cost-economics.md)。

<ColumnAudio src="/audio/columns/model-plus-harness.mp3" title="本篇音频导读" duration="01:05" summary="1 分钟速览 Model + Harness 四层边界与三大系统对比" />

## 一个让很多团队意外的对照实验

2026 年 2 月，LangChain 做过一次很干净的实验：锁定底层模型为 `gpt-5.2-codex` 一行权重不动，只改外围的上下文组织、工具和验证回路，Coding Agent 在 Terminal Bench 2.0 上的通过率就从 **52.8% 涨到了 66.5%**，排名从 30 名开外直接跳进前 5（[NxCode 实验梳理](https://www.nxcode.io/resources/news/harness-engineering-complete-guide-ai-agent-codex-2026)）。

2026 年 8 月 19 日，OpenAI 在 [Codex as a platform](https://developers.openai.com/blog/codex-as-a-platform) 里又公开了另一组数据：仅靠在宿主层改进推理状态保留和上下文压缩，GPT-5.6 Sol 在 ARC-AGI-3 上的得分就从 **13.3% 升到 38.3%**，同时输出 Token 反而减少了 6 倍。

这些结果把 2026 年整个 Agent 工程界推向了一个共识：**Agent = Model + Harness**。模型是你向 Anthropic、Google 或 OpenAI 租来的通用大脑；真正决定它能不能在复杂仓库里持续工作、不改坏线上环境、又不让调用费用失控的，是外围那套宿主系统，也就是业内所说的 **Harness（马具/宿主工程）**（[Agentastic 综述](https://www.agentastic.dev/harness-engineering)）。

“Harness Engineering”这个说法在 2026 年 2 月 5 日由 Mitchell Hashimoto 命名，2026 年 2 月 11 日 OpenAI 的 Ryan Lopopolo 发表 [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/)，披露团队用 5 个月、0 行手写代码交付了约 100 万行生产代码和 1,500 个 PR，这个概念随之成为 2026 年最核心的工程话题（[Opsera 梳理](https://opsera.ai/blog/harness-engineering)）。

## 先把四个经常混用的概念拆干净

日常讨论里，大家常把提示词、工具封装、运行时和编排器全塞进“框架”两个字里。参考 [Hugging Face Agent 术语规范](https://huggingface.co/blog/agent-glossary) 与 [Google Antigravity Harness 工程指南](https://codelabs.developers.google.com/harness-engineering-antigravity)，实际落地时把系统拆成四层最不容易乱：

![Model、Scaffolding、Harness 与 Orchestrator 四层边界图](../../figures/col-harness-layers/diagram.svg)

1. **Model（模型 / 大脑）**：无状态推理引擎。它能输出“我想调某个工具”的意图，但本身没有跨轮记忆，也碰不到真实文件系统。
2. **Scaffolding（脚手架 / 行为定义层）**：决定模型怎么看世界、怎么组织输入输出的配置层，包括系统提示词、工具描述、仓库规则文件（`AGENTS.md`、`CLAUDE.md`）和 Skill 说明书。
3. **Harness（马具 / 执行与护栏层）**：真正让 Agent 跑起来的确定性运行时。它负责驱动事件循环、执行工具、管理会话与前缀缓存、卡死权限和沙箱边界、触发外部校验器，并决定什么时候停下来。
4. **Orchestrator（编排层）**：在多个各自带独立 Harness 的 Agent 之间做任务拆分、并行调度、状态收集与结果合并。

图里最关键的一条分界线，是右侧的**概率决策域**与**确定性执行域**。提示词和 Skill 属于概率域，模型大概率会听，但不能保证永不越界；沙箱、Hook、编译器、单测、审批门禁属于确定性域，由宿主代码强制执行，不看模型心情。

## 正面回答争议：强模型时代，Harness 会不会变成“牢笼”？

写 Harness 很容易陷入一个误区，以为脚手架堆得越厚越好。2026 年 11 月底，[r/LLMDevs 上一篇梳理了 874 篇 2026 年论文的热帖](https://www.reddit.com/r/LLMDevs/comments/1y5ef95/is_harness_engineering_dead_for_big_models_i_had/) 提出了一个很尖锐的问题：前沿模型已经越来越会规划和自检，重型 Harness 是不是快过时了？

把论文结论和 Anthropic、Google、Vercel 的一线实践放在一起看，答案其实很清楚：**关键在于“裸模型在这个任务上本来就有多高成功率”，而不是笼统地争论“需不需要 Harness”。**

### 哪些设计正在过时，甚至沦为“牢笼”？

Anthropic 在 2026 年 4 月 8 日发表的 [Scaling Managed Agents](https://www.anthropic.com/research/managed-agents) 里点破过一个本质：很多 Harness 逻辑其实是在**编码“当时模型还做不到的假设”**。比如早期模型有“上下文焦虑（context anxiety）”，感觉窗口快满就会草草收尾，所以宿主不得不写一堆强制续跑的兜底。

等下一代模型原生解决了这些问题，旧兜底如果没拆掉，就会变成**牢笼（cage）**，强迫强模型走它根本不需要的弯路。社区里反复验证过的反例包括：

- 为了凑“多智能体”硬拆一堆角色扮演节点，同等预算下反而不如单代理直接干；
- 塞给模型上百个细碎工具，结果上下文被工具定义撑爆（Vercel 和微软 Azure SRE Agent 的复盘都提到砍掉 80% 左右冗余工具后效果明显上升，[社区 57 篇论文综述](https://www.reddit.com/r/AI_Agents/comments/1xjc4rc/how_to_build_a_harness_that_actually_improves/)）；
- 让同一个模型自己审自己写的代码，往往审不出真问题，还可能为了过关偷偷放宽测试断言。

### 哪些地方无论模型多强，Harness 依然是整个产品？

去掉花架子之后，真正站得住脚的 Harness 能力集中在 5 个硬骨头上（[Modern Agent Harness Blueprint 2026](https://gist.github.com/amazingvince/52158d00fb8b3ba1b8476bc62bb562e3)）：

1. **来自模型外部的确定性验收**：编译器、静态架构检查、单测、真实浏览器点击截图，用来戳破模型“自信宣布已完成”的幻觉。
2. **代码里看不见的私有上下文**：部署口径、历史债务、禁改目录，模型再强也猜不到你脑子里的团队约定。
3. **安全、权限与爆炸半径**：Veracode 的研究指出 AI 生成代码在 45% 的测试任务里引入了安全漏洞（[Opsera 引用](https://opsera.ai/blog/harness-engineering)），目录白名单、网络出口限制和人工审批门禁必须落在运行时。
4. **成本与缓存纪律**：保持系统提示前缀和工具表稳定才能命中 KV Cache；什么时候用共享缓存的 Fork，什么时候切独立 Subagent 隔噪音，直接决定账单差一个数量级。
5. **长周期的熵减维护**：持续数月迭代的仓库必然堆出过期文档和死代码，需要宿主层的状态快照与后台清理机制兜底。

下面这段零依赖 Python 脚本演示了“概率提案”与“确定性宿主门禁”的最小分离（直接保存为 `harness_gate.py` 并运行 `python3 harness_gate.py` 即可验证）：

```python
# harness_gate.py — 最小确定性 Harness 门禁（Python 3 标准库即可运行）
PROTECTED_PREFIXES = (".env", "generated/")

def run_harness_step(proposal: dict, verify_fn) -> tuple[bool, str]:
    path = proposal.get("path", "")
    # 1. 确定性边界：不靠 Prompt 祈祷，宿主代码硬拦截
    if path.startswith(PROTECTED_PREFIXES):
        return False, f"BLOCKED: {path} is protected; edit source files instead."
    # 2. 确定性验收：外部校验器给出真假，而非听信模型自评
    ok, detail = verify_fn(proposal)
    return (True, "ACCEPTED") if ok else (False, f"RETRY: {detail}")

if __name__ == "__main__":
    ok1, msg1 = run_harness_step({"path": ".env.prod"}, lambda _: (True, "ok"))
    ok2, msg2 = run_harness_step({"path": "src/app.py", "tests": 0}, lambda p: (p["tests"] > 0, "missing unit test"))
    print("case1:", ok1, msg1)  # False BLOCKED: .env.prod ...
    print("case2:", ok2, msg2)  # False RETRY: missing unit test
```

## 2026 三大顶级 Harness 的设计哲学对照

把 Anthropic、Google 和 OpenAI 三家截至 2026 年 12 月的工程路线摊开来看，各自押注的重点非常鲜明：

| 维度 | Claude Code & Managed Agents | Google Antigravity (`v2.37+`) | OpenAI Codex Harness |
| :--- | :--- | :--- | :--- |
| **核心形态** | 终端原生 CLI + SDK + 云端托管，把 Session（状态）与 Sandbox（计算）解耦 | 桌面端 + `agy` CLI + IDE + SDK 统一底座，主打多 Agent 并行调度台 | 开源 `app-server` 协议嵌入自有产品，把仓库本身建造成“可读系统” |
| **护栏机制** | 严格区分非确定性（`CLAUDE.md`/Skill）与确定性（Hook/沙箱） | `Request Review` / `Auto` / `Turbo` 分层权限 + 项目级目录/SSH 边界 | 自定义架构 Linter（报错自带修复指令）+ 结构测试锁死依赖分层 |
| **并行与隔离** | 默认新鲜 Subagent 隔噪音只回摘要；Fork 共享前缀缓存；Agent Teams 按需克制使用 | Git Worktree 一等公民物理隔离 + 异步后台子代理 + `/btw` 只读侧边问询 | 每个 Worktree 配独立临时可观测栈（LogQL/PromQL）+ 合并队列 |
| **验收闭环** | `Stop` Hook 强跑测试 + `claude ultrareview` + 独立 Playwright 评测器 | Visual Artifacts 异步验收（Plan/Diff/录屏）+ `/browser` 实跑 + 异构模型 `@verifier` | 接入 CDP 浏览器核对 DOM/截图 + 后台“熵减 Agent”定期提重构 PR |

表面上看三家产品形态差异很大，但底层已经收敛出三条很硬的工程共识：

- **第一，用“短地图”替代“百科全书”**。OpenAI 团队最早也写过巨型 `AGENTS.md`，结果既挤占任务窗口又很快过时，最后砍成约 100 行的索引地图，指向分门别类的 `docs/` 目录（[NxCode 复盘](https://www.nxcode.io/resources/news/harness-engineering-complete-guide-ai-agent-codex-2026)）。
- **第二，别让模型既当运动员又当裁判**。Antigravity 建议在 `/swarm` 里把 `@verifier` 绑定到不同模型做交叉核验（[Antigravity 验证文档](https://antigravity.google/docs/learn/verification-and-guardrails/)）；Anthropic 在长程应用开发实验里也把 Generator 和持 Playwright 的 Evaluator 拆开。
- **第三，正视算力与时间成本**。Anthropic 披露过一组很实在的账单对比：单代理跑完一个复古游戏制作器花了 20 分钟和 9 美元，而开全套 Planner + Generator + Evaluator 跑 6 小时花了 200 美元，成品完整度高得多，但绝不是每个小需求都值得这么烧（[NxCode 统计](https://www.nxcode.io/resources/news/harness-engineering-complete-guide-ai-agent-codex-2026)）。

## 写给开发者的 4 条即时行动建议

1. **把每次重复踩坑变成宿主改进**：Agent 第二次犯同一个错时，别再把 Prompt 写长十行，而是补一条 Linter、一个 Hook 或一个最小校验脚本。
2. **明确划清“建议”与“红线”**：风格偏好放 `AGENTS.md` / `CLAUDE.md`；绝不能破的规矩（禁写生产配置、提交前必过单测）放进 Hook 和沙箱。
3. **按任务风险选最轻的编排**：小改单会话直出，读多写少派只读 Subagent，需要沿用上下文用 Fork 吃缓存，多线并行开 Git Worktree。
4. **每换一代主力模型，定期给 Harness 做减法**：主动删掉为旧模型准备的繁琐步骤指令，把自由度还给更强的推理能力。

## 一手来源台账

- OpenAI Engineering, [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/) (2026-02-11) & [Codex as a platform](https://developers.openai.com/blog/codex-as-a-platform) (2026-08-19)
- Anthropic Engineering, [Scaling Managed Agents](https://www.anthropic.com/research/managed-agents) (2026-04-08) & [Best practices for Claude Code](https://www.anthropic.com/engineering/claude-code-best-practices) (2026-12-08)
- Google Developers & Antigravity Docs, [Practical Harness Engineering with Google Antigravity](https://codelabs.developers.google.com/harness-engineering-antigravity) (2026-11-07) & [Verification and guardrails](https://antigravity.google/docs/learn/verification-and-guardrails/)
- Hugging Face, [Harness, Scaffold, and the AI Agent Terms Worth Getting Right](https://huggingface.co/blog/agent-glossary) (2026-05-25)
- 社区实证与综述：[r/LLMDevs 874 篇论文讨论](https://www.reddit.com/r/LLMDevs/comments/1y5ef95/is_harness_engineering_dead_for_big_models_i_had/) (2026-11-25)、[r/AI_Agents 57 篇论文汇总](https://www.reddit.com/r/AI_Agents/comments/1xjc4rc/how_to_build_a_harness_that_actually_improves/) (2026-10-30)、[Modern Agent Harness Blueprint 2026](https://gist.github.com/amazingvince/52158d00fb8b3ba1b8476bc62bb562e3)
