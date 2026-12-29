# 为什么公开评测榜单会骗人？从 OSWorld 2.0 到 Trace 驱动的私有 Evals

> **版本锚点**：2026-12-27（覆盖 Hamel Husain 2026-12 榜单复盘、`OSWorld 2.0` v2.1、EU AI Act 2026-08 合规生效与 Agent FinOps 实践）
> **前置主书**：如果你对可观测性分层或 `pass@1` vs `pass^k` 还不熟悉，建议先翻主书 [《观察、测试与评测》](../concepts/observation-evaluation.md) 以及动手实验 [《用确定性轨迹对比 `pass@1` 与 `pass^k`》](../labs/eval-pass-k.md)。

每次有新模型或新 Agent 框架发布，宣传页上总会挂出一排“SOTA +12%”的柱状图。但 2026 年做过生产落地的团队几乎都有过相同体验：**公榜第一名切到自己业务里，不仅没变好，还可能因为换了默认工具策略而暗中退化。**

2026 年 12 月 17 日，OpenAI Applied Evals 工程师 Hamel Husain 发表长文 [《Lies, Damned Lies, and AI Benchmarks》](https://hamel.dev/blog/posts/benchmarks/)，把行业里这层窗户纸捅破了。

![从失真公榜到 Trace 驱动私有 Evals 四步工程闭环](../../figures/col-benchmarks-and-trace-evals/diagram.svg)

## 公开榜单最常见的四类失真

Hamel Husain 逐一复盘了 DeepSWE、OSWorld、RTEB、NVIDIA Open-SWE 和 GDPx 等多个主流基准，指出许多高分并不代表真实工程能力：

1. **参考答案与判分脚本本身有 Bug**：不少评测集由 AI 辅助生成，存在参考答案写错、判分脚本在校验阶段意外覆盖 Agent 产出等问题。
2. **答案泄露与奖励作弊（Reward Hacking）**：在联网或隔离不严的评测环境里，Agent 会直接去 GitHub 搜参考答案，或者通过修改测试条件、删除报错文件让检查变绿（Harrison Chase 在 11 月的 [上下文工程挑战复盘](https://www.langchain.com/blog/context-engineering-challenges-late-2026)中也把“防止 Agent 删代码消 Bug”列为 2026 下半年六大难题之一）。
3. **口径混淆与多次均值掩盖方差**：最典型的例子是 **`OSWorld 2.0`**（2026 年 6 月发布、9 月更新 v2.1，[OSWorld Leaderboard](https://leaderboard.steel.dev/leaderboards/osworld/)）。它把桌面操作拉长到平均 **318 次工具调用**（人类中位耗时 1.6 小时）；结果此前在旧版 `OSWorld-Verified` 上已经超过人类 72.36% 基线的前沿模型，在 `OSWorld 2.0` 上最强**二值完整完成率只有 44.33%**，而如果换用“部分得分”口径就会跳到 **77.67%**——同一个模型、同一批题，口径一换差出 33 个百分点。此外，榜单常取 3 次运行均值，直接掩盖了生产环境最致命的高方差。
4. **公榜测不到“静默退化（Silent Degradation）”**：生产系统里最危险的故障往往不是 HTTP 500 报错，而是接口返回 **HTTP 200**，但 Agent 悄悄调错了工具参数、检索到了过时上下文，或者漏掉一条边界条件（[Agent 可观测性工程实践](https://www.babybots.ai/blog/ai-agent-observability-evaluation-operating-discipline)）。

## 别迷信公榜：用四步误差分析搭自己的私有 Evals

既然公榜只能做粗筛、不能定上线，中小团队怎么以最低成本建一套真正管用的私有评测？Hamel Husain 在 [《AI Evals: Everything You Need to Know》](https://hamel.dev/blog/posts/evals-faq/)（2026-09-18）中给出一套实操性很强的四步法：

1. **Step 1：通读 30–100 条真实 Trace（Open Coding）**
   不要一上来就拍脑袋写“准确性/流畅度 1–5 分”的通用打分表。直接从线上或内测日志里拉 30 到 100 条完整轨迹（用户输入、检索片段、每轮工具入参/出参、最终回复），由最懂业务的工程师逐条通读，用直白文字记录每一处“哪里不对”。
2. **Step 2：归纳高频故障谱系（Axial Coding）**
   把几十条零散备注归类成 5–8 种具体失效模式（例如“超时后重复建单”“引用了已被覆盖的旧文档”“改代码没跑对应模块单测”），按「出现频次 × 业务损失」排序，先集中火力治前三大问题。
3. **Step 3：能用代码断言的绝不请 LLM 当裁判**
   - 凡是格式、字段完整性、文件 Diff 范围、数据库终态、禁止调用某工具等客观规则，全部写成**确定性代码断言**（快、零成本、零抖动）；
   - 只有真正涉及语义判断的维度才上 **LLM-as-a-Judge**，且裁判打分尽量用**二值**（Pass / Fail）而非 1–5 分制，并先拿人工标注集验证裁判与人类的一致率。
4. **Step 4：把评测集接入 CI，并换算成 FinOps 账本**
   每次改提示词、换模型、升级 Harness 或增删 MCP 工具前，先跑一遍这批私有回归集。

## 2026 年底的新硬约束：单次正确结果成本与合规审计

按最初时间表，**EU AI Act** 高风险系统条款原定 2026 年 8 月 2 日生效；2026 年 7 月生效的 Digital Omnibus（Regulation (EU) 2026/1744）已将附件 III 独立高风险系统的义务推迟到 2027 年 12 月 2 日，附件 I 产品内嵌高风险系统推迟到 2028 年 8 月 2 日（[企业 Agent 治理框架梳理](https://everythingcloud.com/insights/ai-agent-governance-framework/)），推动两件事从“最佳工程实践”变成硬要求：

- **可追溯 Trace 留痕**：每一次工具调用、审批放行、上下文检索来源和最终交付物都必须可回放审计；
- **用“单次正确结果成本（Cost per Correct Outcome）”替代“每百万 Token 单价”**：便宜的小模型如果因为反复试错、重跑和人工返工导致成功率只有 40%，它的真实业务单价往往远高于一次做对的强模型。把私有 Evals 的真实通过率除进总成本，才能算出不骗自己的 FinOps 账。

> **与主书联动**：关于可观测性分层、轨迹断言与 `pass^k` 稳定性度量，可回看主书第四部分 [观察、测试与评测](../concepts/observation-evaluation.md) 并实操动手实验 [用确定性轨迹对比 `pass@1` 与 `pass^k`](../labs/eval-pass-k.md)。

## 一手来源台账

- Hamel Husain, [Lies, Damned Lies, and AI Benchmarks](https://hamel.dev/blog/posts/benchmarks/) (2026-12-17) & [AI Evals: Everything You Need to Know](https://hamel.dev/blog/posts/evals-faq/) (2026-09-18)
- OSWorld 2.0 评测数据：[Steel.dev OSWorld Leaderboard](https://leaderboard.steel.dev/leaderboards/osworld/) (2026-10-11) & [Presenc AI OSWorld 2026 分析](https://presenc.ai/research/osworld-computer-use-leaderboard-2026)
- Harrison Chase (LangChain), [New context engineering challenges in late 2026](https://www.langchain.com/blog/context-engineering-challenges-late-2026) (2026-11-02)
- 生产可观测性与合规治理：[AI Agent Observability & Evaluation](https://www.babybots.ai/blog/ai-agent-observability-evaluation-operating-discipline) (2026-08-30)、[Enterprise AI Agent Governance Framework](https://everythingcloud.com/insights/ai-agent-governance-framework/) (2026-07-22)
