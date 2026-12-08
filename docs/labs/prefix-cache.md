# 动手：KV 前缀缓存与缓存失效对比

[返回学习路线](../learning-path.md) · [前缀缓存与上下文经济学](../concepts/cache-and-cost-economics.md) · [上下文预算与可见性](context-budget.md)

## 3 分钟显微镜：跑完这几行，你会亲眼看到什么？

在多步 Agent 循环中，输入与输出 Token 量的比例常常高达 100:1。现代大模型底座依靠 Transformer 因果注意力的前缀缓存（KV Cache）将多轮输入的计费单价降低 50%～90%，并大幅降低首字延迟（TTFT）。

然而，前缀匹配是**逐字节从左向右严格比对**的：如果第 1 块 Token 发生哪怕 1 个字符的变动，整段几万 Token 的历史缓存就会全盘击穿。

在这个零依赖的 3 分钟小实验里，跑完下面三行命令，你会在终端 JSON 中亲眼观察到三种典型装配策略下的 Token 账单与状态流转差异：

```bash
# 1. 严格分层与纯追加：96.1% 高缓存命中
python3 examples/prefix-cache/demo.py --mode layered_hit

# 2. 系统提示注入动态时间戳：0% 命中，全盘击穿
python3 examples/prefix-cache/demo.py --mode dynamic_timestamp

# 3. 工具定义乱序注入：前缀分叉，历史无法复用
python3 examples/prefix-cache/demo.py --mode shuffled_tools
```

## 第一步：同场跑完三种装配策略

| 运行模式 | 状态标识 `status` | 5 轮累计输入 | 缓存读取 Token | 最终缓存命中率 | 账单与延迟表现 |
| --- | --- | --- | --- | --- | --- |
| `layered_hit` | `high_cache_hit` | 38,100 | 36,600 | **96.06%** | 算力成本节省 86.5%，TTFT 稳定在 95ms |
| `dynamic_timestamp` | `cache_bust_timestamp` | 38,100 | 0 | **0.00%** | 步步全额重算输入，TTFT 高达 850ms |
| `shuffled_tools` | `cache_bust_shuffled` | 38,100 | 24,000 | **62.99%** | 仅系统提示命中，后方对话前缀全灭 |

细看 `dynamic_timestamp` 模式的失控日志，前缀击穿的瞬间清晰可见：

```json
{
  "step": 2,
  "event": "cache_bust",
  "root_cause": "dynamic_timestamp_at_prefix_head",
  "recomputed_tokens": 7300,
  "cost_multiplier": "7.4x"
}
```

因为在系统提示词第 1 行插入了秒级动态时间戳，底层 KV 树从根节点开始无法匹配已有叶子节点，导致后方 7,000 多 Token 的工具描述和历史记录全部重新进行 Prefill 计算。

## 第二步：对着架构图看清前缀匹配的三大铁律

![前缀缓存装配与匹配机制](../../figures/prefix-cache-mechanics/diagram.svg)

1. **越稳定越靠前**：系统指令与工具 Schema 必须严格固定在最前排（工具定义按键名固定排序 `sort_keys=True`）；
2. **历史纯追加（Append-Only）**：新轮次消息只在队尾追加，绝不回头篡改历史措辞或逐条滑动窗口裁剪；
3. **动态状态挂队尾**：确需秒级时钟或单步瞬态标记时，作为增量观察挂在 `messages` 最末端。

## 第三步：把实验搬回线上——两分钟 `usage` 与 JSON diff 排查清单

回到自己的真实 Agent 服务时，不用靠猜就能定位缓存有没有被意外击穿：

1. **先把每轮 `usage` 打进轨迹日志**：记录总输入 Token（`prompt_tokens` / `input_tokens`）与缓存命中 Token（如 OpenAI 的 `prompt_tokens_details.cached_tokens`、Anthropic 的 `cache_read_input_tokens` 或 DeepSeek 的 `prompt_cache_hit_tokens`）。对于连续跑 10 步以上的长任务，如果平均命中率明显偏低（例如低于 60%），立刻进入下一步。
2. **抓相邻两步发出去的原始请求 JSON 做 `diff`**：分别把第 `k` 步与第 `k+1` 步的 `system`、`tools` 与 `messages[0..n-1]` 按 `json.dumps(..., sort_keys=False, indent=2)` 落盘并执行 `diff -u step_k.json step_k1.json`。
3. **只盯最早出现差异的那一行**：前缀缓存从左向右逐块匹配，排在最前面的第一个变动字节就是“罪魁祸首”——常见元凶依次是：① `system` 里的秒级时间或随机 Trace ID；② `tools` 数组增删或键序漂移；③ 滑动窗口 `pop(0)` 导致整段消息左移；④ 某条旧 `tool` 消息被就地改写或重新序列化。修掉这个最早分叉点，往往一刀就能把命中率拉回来。

## 来源与边界

本实验使用确定性数值模拟 Transformer 自回归前缀缓存命中机制与 Token 账单核验，无需外部 API Key 与真实 GPU 推理。真实服务商（vLLM、Anthropic、OpenAI）的最小起缓粒度（如 1024 Token 块对齐）与折扣比率需参照具体官方文档。
