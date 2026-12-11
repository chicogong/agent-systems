# 动手：用确定性轨迹对比 `pass@1` 与 `pass^k` 一致性

[返回学习路径](../learning-path.md) · [观察、测试与评测](../concepts/observation-evaluation.md) · [源码与测试](../../examples/eval-pass-k/README.md)

<ChapterVideo slug="explainer-eval-pass-k" version="v1" title="40 秒看懂：演示跑通率 99.9%，为何一上线就频繁翻车？" duration="00:40" summary="pass@k 测的是能力上限，pass^k 才是线上稳定性——用确定性工作流与契约把 pass^5 从 16.9% 拉到 83.9%。" />

## 3 分钟显微镜：跑完这几行，你会亲眼看到什么？

很多团队上线 Agent 前，拿 10 道题在本地跑了一遍，看到 7 道都“曾经跑通过”就觉得稳了。可真正放到生产环境后，用户隔三岔五就撞上漏字段、调错参数或中途卡死。

原因藏在两个很容易混淆的评测指标里：

- **`pass@k`（能力上限）**：连续尝试 `k` 次，只要有 1 次跑通就算过（`1 - (1 - p)^k`）；
- **`pass^k`（生产稳定性）**：连续运行 `k` 次，**每一次都必须稳定通过**才算过（`p^k`）。

在这个纯 Python 标准库小实验里，只要跑完下面三行命令，你会亲眼看到同一个 4 步串联任务在 `k=5` 轮回归测试下的惊人反差：`prompt_only` 模式下 `observed_pass_at_k` 高达 `1.0`（演示必过），但 `theoretical_pass_power_k` 只有 `0.1699`（连跑 5 次全部稳过的概率不到 17%）；只有把确定性工作流与输出契约加上后，`pass^5` 才会跃升过 `80%` 发布红线。

![pass@1 与 pass^k：为什么“跑通一次”不等于“上线可用”](../../figures/eval-pass-k/diagram.svg)

[图的文字说明](../../figures/eval-pass-k/README.md) · [可编辑图源](../../figures/eval-pass-k/scene.excalidraw) · [PNG 预览](../../figures/eval-pass-k/preview.png) · [单独打开 SVG 放大阅读](../../figures/eval-pass-k/diagram.svg)

## 第一步：连跑三种工程配置，盯住 `pass^5` 落差

在仓库根目录执行三条对照命令与单元测试：

```bash
python3 examples/eval-pass-k/demo.py --mode prompt_only
python3 examples/eval-pass-k/demo.py --mode with_guardrails
python3 examples/eval-pass-k/demo.py --mode workflow_plus_contract
python3 -m unittest discover -s examples/eval-pass-k -p 'test_*.py'
```

对比三种工程配置在 `k=5` 下的指标输出：

| 运行模式 | 单步平均成功率 | 单轮端到端 `p` | `pass@5`（乐观） | `pass^5`（真实稳定性） | 发布门禁（`>= 0.80`） |
| --- | --- | --- | --- | --- | --- |
| `prompt_only`（纯提示词） | `91.5%` | `0.7009` | `0.9976` | `0.1692` | 未通过 |
| `with_guardrails`（加护栏与 Schema 重试） | `97.25%` | `0.8944` | `1.0000` | `0.5723` | 未通过 |
| `workflow_plus_contract`（锁死工作流 + 输出契约） | `99.1%` | `0.9654` | `1.0000` | `0.8386` | **通过** |

## 第二步：为什么单步 `91.5%` 看起来很高，连跑 5 次却只剩 `17%`？

> [!NOTE] 真实行业基准对照
> 在 Sierra 提出的 **τ-bench**（零售与航空多轮工具+政策评测）中，GPT-4o 的单次成功率（`pass^1`）不足 `50%`，但到 `pass^8`（连续 8 次全稳）直接暴跌至 **`25%` 以下**；Anthropic 在《Demystifying evals for AI agents》中也指出，即便单次成功率高达 `90%`，`pass@8` 高达 `99.99%`，而 **`pass^8` 仅剩 `43%`**——连续服务 8 位客户有 `57%` 概率至少搞砸一位。

打开 [`demo.py`](../../examples/eval-pass-k/demo.py) 看 `simulate_trials()` 的两层乘积效应：

1. **第一层串联衰减（步骤数乘积）**：一个 4 步任务，每步都有 `91.5%` 成功率，四步全对的概率是 `0.92 × 0.91 × 0.92 × 0.91 ≈ 70.16%`。
2. **第二层重复衰减（`pass^k` 指数放大）**：在 `70.16%` 的单轮成功率下，连续 5 位用户请求全部一次成功的概率只有 `0.7016^5 ≈ 16.99%`——哪怕你用 `pass@5` 测出来是 `99.76%`，上线后依然会被投诉“十次里面翻三次”。

## 第三步：把发布门槛拉回 `80%` 以上的三把手术刀

1. **压缩自由度**：把确定性的前处理、参数校验与固定流转从模型自主循环里抽出来交给代码（参考[Agent、工作流与多 Agent](../concepts/agent-workflow-multiagent.md)）。
2. **事前护栏 + Schema 强校验**：把 `91.5%` 级的格式抖动消灭在工具执行之前，不让脏格式污染后续步骤（参考[分层护栏](../concepts/guardrails-and-validation.md)）。
3. **用 `pass^k` 卡死每次发版**：每次修改系统提示词或升级模型版本时，必须对固定回归集连续跑 `k` 遍看 `pass^k`，绝不只凭“刚才测了一次能跑通”就上线。

## 来源与边界

本实验用确定性概率模型与固定试次序列复现 `pass@k` 与 `pass^k`（参考 τ-bench 多轮一致性评测思路）的数学放大效应，不连接真实模型 API 或线上评测平台；实际工程中各步骤之间可能存在相关性（前一步失败直接锁死后续步骤），具体基准须在业务自有回归集上实测。
