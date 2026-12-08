# 代码导读：追踪 Mem0 的事实提炼落库与混合检索漏斗

[返回 Mem0 剖面](README.md) · 固定源码版本 [`f8082a73`](https://github.com/mem0ai/mem0/tree/f8082a7345dadd9e042ebbc40b57b1498c8f6d63)

在应用里调用 `memory.add(messages, user_id="u1")` 和 `memory.search(query, filters={"user_id": "u1"})` 看似只有两行代码，但底层其实横跨了大模型事实抽取、MD5 局部去重、向量库批量回退以及多信号归一化打分。下面固定在 Python 开源版的同步 `Memory.add(infer=True)` 与默认检索路径（未开启可选 `rerank`），逐段拆解字节流转与隐藏边界。

> [!NOTE] 30 秒导读与停靠点（源码篇选读提示）
> - **到这里可以先停**：如果你的目标只是看懂外置记忆层的写入语义与混合检索漏斗，读完 [Mem0 首页剖面](README.md) 已经够用，可以直接跳过逐函数导读，继续看下一套系统或[横向对照](../../comparisons/README.md)。
> - **准备啃源码前的 2 条主线**：下文依次拆解 ① 写入链路（作用域门禁 → LLM 事实抽取 → 局部 MD5 排重 → 批量写库回退与 ADD-only 隐藏边界）→ ② 检索链路（`filters` 强制校验 → 语义单门入围池 → `score_and_rank` 阈值裁剪与多信号归一化 → 可选 `rerank`）。

```text
add(messages, user_id="u1", infer=True)
  ├─► _build_filters_and_metadata：校验作用域 (user_id / agent_id / run_id)
  ├─► 采集近期会话消息 + 向量检索最多 10 条既有记忆作为参考
  ├─► LLM 提取原子事实列表 ──► 空结果？仅保存原始消息并返回 {"results": []}
  ├─► 计算新事实 embedding + 按文本 MD5 局部排重
  ├─► vector_store.insert 批量写入（失败则逐条重试）+ 记 ADD 历史 + 实体关联
  └─► 保存本轮原始消息 ──► 返回 {"results": [{"id": "...", "memory": "...", "event": "ADD"}]}

search(query, filters={"user_id": "u1"}, top_k=5)
  ├─► 强制校验 filters 中的作用域标识与参数阈值
  ├─► query embedding 语义检索（放大召回池，建立唯一 candidates 入围池，跳过过期项）
  ├─► 尝试拉取 keyword_search 分数与实体关联信号
  ├─► score_and_rank：先卡语义阈值，再叠加可用 BM25 / 实体分并归一化取 top_k
  └─► 格式化输出（可选 rerank 重排）──► 返回 {"results": [...]} 交由上层应用装入提示
```

## 写入链路：从多轮原始对话到 `ADD` 记录

1. **入口分流与作用域门禁**：[`add()`](https://github.com/mem0ai/mem0/blob/f8082a7345dadd9e042ebbc40b57b1498c8f6d63/mem0/memory/main.py#L817-L877) 首先拦截 OSS 版不支持的 `timestamp` 参数，调用 [`_build_filters_and_metadata`](https://github.com/mem0ai/mem0/blob/f8082a7345dadd9e042ebbc40b57b1498c8f6d63/mem0/memory/main.py#L360-L404) 强制要求 `user_id`、`agent_id`、`run_id` 至少传入其一，并把纯字符串或单字典统一规整为消息列表。若传入 `procedural_memory` 或 `infer=False`，控制流会在此提前分叉，不走下面的事实提取漏斗。
2. **拼装提取上下文**：进入 [`_add_to_vector_store()`](https://github.com/mem0ai/mem0/blob/f8082a7345dadd9e042ebbc40b57b1498c8f6d63/mem0/memory/main.py#L916-L953) 后，程序先拉取同作用域的最近消息，再用当前新消息的 embedding 去向量库查出最多 10 条相近既有记忆，连同新消息一起组装成提取提示词。注意这 10 条旧记忆只是给大模型看的“防重复参考背景”，并不是待修改的目标清单。
3. **LLM 抽取与空事实兜底**：大模型返回 JSON 后解析出候选 `memory` 字符串列表（调用异常直接抛 `LLMError`）。如果模型认为这轮对话纯属寒暄、返回空列表或解析不到有效事实，代码依然会把本轮原始消息存入消息表，然后干净地返回空结果。这意味着**消息留档与事实落库是解耦的两份存储**。[提取与空结果](https://github.com/mem0ai/mem0/blob/f8082a7345dadd9e042ebbc40b57b1498c8f6d63/mem0/memory/main.py#L955-L989)
4. **向量化与局部 MD5 排重**：代码遍历每条新事实生成 embedding，同时计算文本的 MD5 哈希，跟**刚才查出的那最多 10 条既有记忆**以及**当前同一批次已处理的事实**做精确比对，跳过完全重名的条目或生成向量失败的项。注意排重窗口仅限这局部集合而非全库扫描；若全部跳过，同样只保存原始消息并返回空列表。[embedding 与排重](https://github.com/mem0ai/mem0/blob/f8082a7345dadd9e042ebbc40b57b1498c8f6d63/mem0/memory/main.py#L991-L1043)
5. **批量写库回退与 ADD-only 语义**：留下的记录优先调用 `vector_store.insert` 批量入库，若抛错则自动退化为逐条 `insert`；随后依次写入 `ADD` 审计历史、尝试更新实体关联存储，最后保存本轮消息。再次强调，这条自动提取链路对记忆主记录是 **ADD-only** 的（虽然实体存储自身会刷新关联，但向量库里的旧记忆不会被自动改写或删除，需另调显式 `update / delete`）。[向量写入与回退](https://github.com/mem0ai/mem0/blob/f8082a7345dadd9e042ebbc40b57b1498c8f6d63/mem0/memory/main.py#L1045-L1062) · [历史、实体与消息](https://github.com/mem0ai/mem0/blob/f8082a7345dadd9e042ebbc40b57b1498c8f6d63/mem0/memory/main.py#L1064-L1206)
6. **一个值得警惕的回退细节**：查看[回退异常处理](https://github.com/mem0ai/mem0/blob/f8082a7345dadd9e042ebbc40b57b1498c8f6d63/mem0/memory/main.py#L1050-L1062)与末尾的[返回项构造](https://github.com/mem0ai/mem0/blob/f8082a7345dadd9e042ebbc40b57b1498c8f6d63/mem0/memory/main.py#L1192-L1206)可以发现，当批量插入失败进入逐条重试循环时，单条插入抛出的异常只记录了错误日志，并没有把失败项从 `records` 列表中剔除——结果函数末尾仍会照着原 `records` 拼出 `event: "ADD"` 返回给调用方。一旦线上向量库出现抖动，不能单凭返回数组断言落盘成功，需按返回 ID 读回核验。

## 检索链路：为什么说它是“语义单门入围、多信号重排”

1. **严格校验 `filters` 形态**：[`search()`](https://github.com/mem0ai/mem0/blob/f8082a7345dadd9e042ebbc40b57b1498c8f6d63/mem0/memory/main.py#L1432-L1461) 拒绝把 `user_id` 等直接塞在顶层关键字参数里，强制要求放进 `filters` 字典（且至少包含一个合法作用域 ID），同时校验 `query` 非空、分数阈值与 `top_k` 合法，防止误发全表裸查。
2. **构建唯一语义候选池**：[`_search_vector_store()`](https://github.com/mem0ai/mem0/blob/f8082a7345dadd9e042ebbc40b57b1498c8f6d63/mem0/memory/main.py#L1628-L1677) 先把 `query` 转为向量，用放大后的内部抓取条数拉回语义最近邻，并过滤掉已过期的记忆条目。紧接着代码虽然也会去调向量库适配器的关键词检索与实体查询，但仔细看 `candidates` 字典的构建逻辑就会发现：**候选池的钥匙完全捏在语义检索手里**——关键词与实体检索只给池内已有记录补充分数，不会往 `candidates` 里塞新记录。
3. **阈值裁剪与动态归一化**（`score_and_rank`）：进入[`score_and_rank()`](https://github.com/mem0ai/mem0/blob/f8082a7345dadd9e042ebbc40b57b1498c8f6d63/mem0/utils/scoring.py#L60-L139) 后，先拿**纯语义分数**跟调用方设定的阈值做第一轮淘汰；留下来的候选再叠加当前可用的 BM25 分数与实体命中加分，并根据本次实际启用了哪几路信号做权重归一化，排完序截取前 `top_k` 条。
4. **格式化与可选重排**：入选记录经[格式化](https://github.com/mem0ai/mem0/blob/f8082a7345dadd9e042ebbc40b57b1498c8f6d63/mem0/memory/main.py#L1689-L1731)组装成标准字典；如果调用方显式传了 `rerank=True` 且实例配好了 reranker，还会走一趟[可选 rerank](https://github.com/mem0ai/mem0/blob/f8082a7345dadd9e042ebbc40b57b1498c8f6d63/mem0/memory/main.py#L1493-L1522)（重排报错则降级保留原顺序）。最终返回的 `{"results": [...]}` 到此交棒——至于挑哪几条塞进系统提示、塞在什么位置、遇到前后矛盾怎么取舍，全部移交给上层 Agent 应用自己裁决。

## 来源与边界

本导读基于 [`mem0ai/mem0@f8082a7345dadd9e042ebbc40b57b1498c8f6d63`](https://github.com/mem0ai/mem0/tree/f8082a7345dadd9e042ebbc40b57b1498c8f6d63) 静态核对 Python OSS 同步路径。本文未连接在线模型或真实向量数据库运行故障注入，各具体向量库适配器是否实现 `keyword_search()`、实体提取准确率及不同 reranker 的排序收益需在目标部署配置下实测验证。
