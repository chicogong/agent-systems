# Qwen Code：连接上百个工具时，用延迟加载守住上下文窗口

[返回系统目录](../README.md) · [关键代码导读](code-walkthrough.md) · [图的文字版](../../../figures/qwen-code-deferred-tools/README.md)

给编码 Agent 接上 GitHub、Jira、Postgres、Sentry 等五六个 MCP 服务后，很多团队会发现一个荒诞现象：用户连一句 `"你好"` 都还没发出去，光是一百多个工具的 JSON Schema 声明就已经先吃掉了三万多 token。更棘手的是，把上百份结构近似的参数表每轮原样塞进 `tools` 列表，不仅拖慢首字延迟，还会严重稀释模型注意力——让它在相似工具间张冠李戴；可如果每轮动态增删顶层 `tools` 声明，又会导致请求前缀变化，直接击穿大模型服务端的 KV Cache 缓存。

Qwen Code 用**延迟工具加载**（Deferred Tools：`tool_search` → `tool_call`）解开了这个「工具广度」与「上下文精度」的死结：程序在本地注册表里保管全量工具，但开局只向模型暴露高频核心工具与两个轻量元入口；低频外部工具平时隐身，等模型真正需要时先搜 Schema、再借壳发起调用。

![Qwen Code 延迟工具的发现与执行双路径](../../../figures/qwen-code-deferred-tools/diagram.svg)

[图的文字版](../../../figures/qwen-code-deferred-tools/README.md) · [可编辑图源](../../../figures/qwen-code-deferred-tools/scene.excalidraw) · [关键代码导读](code-walkthrough.md)

## 核心机制：为什么拆成「藏、搜、借壳调」三步

### 第一步：注册表全量收留，模型侧按需隐身

所有工具启动时都会进入本地 `ToolRegistry`，但 `getFunctionDeclarations()` 在构造发给大模型的原生 `tools` 列表时，会主动筛掉仍处于隐藏状态的延迟工具。通过 MCP 协议接入的外部工具默认标记 `shouldDefer=true`（除非配置了强制常驻 `alwaysLoad`、命中 `visibleTools`，或因总体积很小在预算内被提前预加载）。这样开局的模型声明列表始终保持精干。[准备工具清单](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/tool-registry.ts#L835-L869) · [决定暂时隐藏哪些工具](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/tool-registry.ts#L955-L974) · [MCP 工具配置](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/mcp-tool.ts#L1015-L1035)

### 第二步：用 `tool_search` 按需拉取 Schema 文本，不动原生声明

当模型意识到手头缺少某类外部能力时，先调用常驻可见的 `tool_search`：既可以用关键词在隐藏的延迟工具池里模糊检索，也可以用 `select:<name>` 按精确名称点名查看（包括重看已显示工具的说明）。

命中后，`tool_search` 把目标工具的名称、功能描述与 JSON 参数结构拼进 `<functions>` 文本块，作为普通工具结果返回到对话消息流里。**注意这一步的精妙之处**：它只让模型在对话上下文里「读到了说明书」，并没有改动 `client.setTools()` 维护的模型顶层原生工具声明列表，从而避免了频繁改写系统前缀破坏缓存。[搜索方式](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/tool-search.ts#L129-L139) · [寻找候选](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/tool-search.ts#L258-L293) · [返回工具说明](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/tool-search.ts#L295-L411) · [setTools](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/core/client.ts#L1181-L1204)

### 第三步：用 `tool_call` 借壳提交，在调度器里脱壳验权

正因为目标工具依然不在模型接口的原生 `tools` 列表里，许多大模型网关会拦截或拒绝生成「未声明工具名」的原生函数调用。为此 Qwen Code 提供了配套的常驻入口 `tool_call { name, arguments }`，让模型把真实工具名和参数装进这个合法信封里发出来。

但「借壳调用」绝不能变成「借壳越权」——如果直接执行 `ToolCallTool.execute()`，高危工具就会披着 `tool_call` 的外衣逃过审批。因此 `ToolCallTool.execute()` 本身硬编码拒绝直接执行；所有请求必须先经调度器 `CoreToolScheduler` 调 `resolveDeferredToolCall()` 脱壳，还原成**真实目标工具名与真实参数**，再按目标工具自身的权限与审批规则走后续流程。[解析目标与条件](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/tool-call.ts#L60-L211) · [换成真实工具请求](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/core/coreToolScheduler.ts#L2645-L2729) · [限制直接执行](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/tool-call.ts#L214-L230)

一次完整的延迟工具发现与脱壳流转如下：

```json
// 1. 模型先搜隐藏的延迟工具
{ "tool": "tool_search", "args": { "query": "github issue" } }

// 2. 返回纯文本 Schema（顶层 native tools 列表保持不变）
// <functions>{"name":"mcp__github__create_issue","parameters":{"required":["repo","title"],...}}</functions>

// 3. 模型借 tool_call 信封发起调用
{
  "tool": "tool_call",
  "args": {
    "name": "mcp__github__create_issue",
    "arguments": { "repo": "org/app", "title": "Fix race in worker" }
  }
}

// 4. CoreToolScheduler 脱壳改写为真实调用，再触发 mcp__github__create_issue 的权限审批与执行
```

## 前置条件与直接调用边界

这套双跳机制并非无条件生效，阅读或改造源码时要认清四条硬边界：

1. **成对启用前置条件**：`tool_search` 与 `tool_call` 必须同时在当前上下文可用；缺掉任何一端，`resolveDeferredToolCall()` 都会直接拒绝解析，且禁止把 `tool_search` 或 `tool_call` 自己套进 `tool_call` 里递归调用。
2. **已显露工具必须直调**：核心内置工具、`alwaysLoad` 工具、命中 `visibleTools` 或已在会话中显露的工具，还有按体积预算自动预加载的小工具，本来就在原生 `tools` 声明里——模型应当直接按原名发起原生调用，不能绕道 `tool_call`（`CodeModeOnly` 模式则采用另一套独立声明路径）。[预算预加载](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/tool-registry.ts#L1032-L1085) · [模式选择](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/tool-registry.ts#L850-L903)
3. **跳过搜索盲调仍受全套门禁约束**：如果模型凭记忆跳过 `tool_search`、直接发起 `tool_call`，程序依然会逐项核对目标是否已注册、是否确属隐藏延迟工具、是否通过当前 Agent 的 `allowlist` / `blocklist` 以及目标工具自身的执行权限，不会因为跳步而漏检。[搜索与调用约定](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/tools/tool-search.ts#L129-L139) · [检查目标权限](https://github.com/QwenLM/qwen-code/blob/b9840886b86c23f196482cc1ee55d59cbc74df87/packages/core/src/core/coreToolScheduler.ts#L2706-L2729)
4. **多一轮往返的延迟代价**：用「先搜后调」换取干净上下文窗口，代价是首次触达某个隐藏工具时要多花一轮模型推理往返，且要求模型准确遵循两步协议。

想逐段查看 `ToolRegistry`、`ToolSearchTool` 与 `CoreToolScheduler` 之间的函数衔接和拒绝分支，请继续阅读[关键代码导读](code-walkthrough.md)。

## 来源与边界

本篇依据官方固定提交 [`QwenLM/qwen-code@b9840886b86c23f196482cc1ee55d59cbc74df87`](https://github.com/QwenLM/qwen-code/tree/b9840886b86c23f196482cc1ee55d59cbc74df87)（核对日期 2026-09-24）静态分析普通工具声明模式下 `ToolRegistry → tool_search → tool_call → CoreToolScheduler` 的设计闭环；Skill 文件发现、插件动态加载、MCP 断线重连以及不同模型遵循先搜后调协议的实测命中率需另行评估。
