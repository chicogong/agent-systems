# Qwen Code 代码导读：延迟工具怎样检索与脱壳执行

[返回首页](README.md) · 固定源码 [`b9840886`](https://github.com/QwenLM/qwen-code/tree/b9840886b86c23f196482cc1ee55d59cbc74df87)

读 Qwen Code 的延迟工具源码时，最容易混淆两个完全独立的状态：**模型在对话消息里读到了某工具的说明书**，以及**该工具出现在模型 API 的顶层原生声明列表里**。

看懂普通工具声明模式下这两件事是怎样分开处理的，就能彻底明白为什么搜索之后没有调 `revealDeferredTool`，以及为什么 `CoreToolScheduler` 必须在执行前拦截并改写 `tool_call`（至于预算内预加载、`visibleTools` 显式放行或 `CodeModeOnly` 分支，则走各自的直接路径）。

> [!NOTE] 30 秒导读与停靠点（源码篇选读提示）
> - **到这里可以先停**：如果你的目标只是看懂延迟工具的搜索-脱壳两跳模式，读完 [Qwen Code 首页图解](README.md) 已经够用，可以直接跳过逐函数导读，继续看下一套系统或[横向对照](../../comparisons/README.md)。
> - **准备啃源码前的 3 个路标**：下文依次拆解 ① `ToolRegistry.getFunctionDeclarations()` 在 `setTools` 入口筛除隐藏工具 → ② `ToolSearchTool` 只返回 `<functions>` 文本说明而不改原生声明表 → ③ `resolveDeferredToolCall()` 与 `CoreToolScheduler` 的权限核查和原地脱壳改写。

```text
初始化：ToolRegistry.getFunctionDeclarations() → client.setTools()
  ├─ 隐藏的延迟工具（shouldDefer 且未显露）→ 从顶层原生声明中筛除
  └─ 常驻工具 + tool_search + tool_call     → 保留在模型原生声明列表中

第 1 跳：模型调用 tool_search(query)
  └─ ToolSearchTool 检索隐藏池（或用 select:<name> 精确点名）
       → returnSchemas() 返回 <functions>{名称、用途、参数 Schema}</functions>
       → 不调用 revealDeferredTool，顶层原生声明列表保持不变

第 2 跳：模型调用 tool_call({ name, arguments })
  └─ CoreToolScheduler 拦截 → resolveDeferredToolCall() 校验双入口与目标合法性
       → 校验 Agent allowlist / blocklist
       → 将包装请求原地脱壳为真实工具名与参数 → 进入真实目标的权限审批与执行管线
```

## 1. 声明筛选：在 `setTools` 入口拦住长尾 Schema

`ToolRegistry.getFunctionDeclarations()` 负责生成传给大模型的函数声明数组。在默认模式下，它会把仍处于隐藏态的延迟工具统统排除在外，再由 `client.setTools()` 将过滤后的精简清单写入底层模型客户端。这样即使本地挂了几十个 MCP 工具，每轮发往大模型的顶层声明也只保留高频工具与 `tool_search`、`tool_call` 两个代理入口。[筛选声明](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/tool-registry.ts#L835-L869) · [交给模型](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/core/client.ts#L1181-L1204)

## 2. 搜索返回：只塞文本说明，不改原生工具表

搜索入口 `ToolSearchTool` 自身常驻可见，支持两套检索语法：普通关键词查询会在**尚未显露的延迟工具**里做匹配召回；而 `select:<name>` 前缀支持按精确工具名读取（即便某工具已经显露，也允许用 `select:` 重新调阅参数细节）。

找到候选后，`returnSchemas()` 把这些工具的名称、描述与 JSON Schema 序列化进 `<functions>` 文本返回给模型。关键就在这里：代码特意**不触发工具显露**（不调用 `revealDeferredTool`），也就是说目标工具依然没有被塞进顶层原生声明表——说明书已经作为对话历史落入上下文，而系统工具栏纹丝不动。[建立搜索入口](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/tool-search.ts#L472-L513) · [找候选工具](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/tool-search.ts#L258-L293) · [返回说明](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/tool-search.ts#L295-L411)

## 3. 脱壳与鉴权：把代理信封还原成真实工具调用

读完 `<functions>` 里的参数结构后，模型通过 `tool_call` 提交 `{ name, arguments }`。此时 `resolveDeferredToolCall()` 充当第一道安检门，逐条核验：

- **双入口完整性**：当前环境是否同时启用了配套的搜索与调用入口；
- **防套娃自指**：拒绝把 `tool_search` 或 `tool_call` 当作 `name` 塞进 `tool_call` 内部；
- **状态与可见性边界**：目标工具必须真实存在、可声明、未被当前上下文排除，且**确实仍是隐藏的延迟工具**（若该工具本来就已经在原生列表里可见，应当直接调用而非走代理）。

全部通过后，解析器才返回真实的目标工具实例与解包后的参数。[解析调用请求](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/tool-call.ts#L60-L211)

紧接着，工具调度器 `CoreToolScheduler` 接手第二道安检：先对照当前 Agent 的允许与禁止清单（`allowlist` / `blocklist`）检查该真实工具是否获准使用，随后把外层 `tool_call` 包装请求**原地改写为真实工具名与真实参数**，再送入标准确认审批与执行流水线。正因如此，无论是终端弹窗向用户展示的工具名，还是权限策略拦截的对象，永远都是脱壳后的真实目标工具，绝不会被 `tool_call` 外壳糊弄过去。[检查并改写请求](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/core/coreToolScheduler.ts#L2645-L2729) · [安排后续处理](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/core/coreToolScheduler.ts#L2823-L2863)

## 来源与边界

本篇导读固定在 [`QwenLM/qwen-code@b9840886b86c23f196482cc1ee55d59cbc74df87`](https://github.com/QwenLM/qwen-code/tree/b9840886b86c23f196482cc1ee55d59cbc74df87)，按静态源码还原 `ToolRegistry`、`ToolSearchTool`、`resolveDeferredToolCall` 与 `CoreToolScheduler` 的协作链路；真实任务中的 token 节省幅度与检索召回质量需结合具体工具集实测比较。
