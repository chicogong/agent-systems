# 拆解 DeepSeek Harness（dsh）：28.9 万 Star 的“一切皆插件”微内核是怎么搭起来的？

> **版本锚点**：2026-12-10（覆盖 `deepseek-ai/deepseek-harness` `0.2.2-rc.5` 架构文档与 `dsh-subagent` 源码设计说明）
> **前置主书**：建议先读主书第二部分《Pi：把运行核心和会话外壳拆开》与第一部分《委派与交接：切分独立上下文》。

<ColumnAudio src="/audio/columns/deepseek-harness-plugin-architecture.mp3" title="本篇音频导读" duration="00:51" summary="50 秒速览 Cordis 微内核、Profile/Bundle 分层与统一子代理接缝" />

## 为什么 DeepSeek 没有写另一个“大单体 CLI”，而是押注微内核？

2026 年 8 月 10 日，DeepSeek 在 npm 发布 `@deepseek-ai/dsh`，2026 年 8 月 13 日开源 GitHub 仓库 `deepseek-ai/deepseek-harness`（MIT 协议）。截至 2026 年 12 月 1 日，这个仍标着 Developer Preview（`0.2.2-rc.5`）的仓库已经拿到约 **289,700 个 Star 和 36,300 个 Fork**（[Simular 实测梳理](https://www.simular.ai/articles/deepseek-harness)、[DeepSeek Harness 仓库](https://github.com/deepseek-ai/deepseek-harness)）。

它的热度不只是因为“DeepSeek 也出了自己的 Coding Agent”，更因为它在工程结构上走了一条和 Claude Code、Codex 截然不同的路：**基于 Cordis 框架的 “Everything is a Plugin”（一切皆插件）微内核。**

常规 Coding Agent 往往有一个厚重的“特权核心”：循环、模型调用、工具调度、权限判断、UI 渲染全耦在主程序里，二次开发只能 fork 源码改核心。而在 [DeepSeek Harness 官方架构文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md) 里，设计原则写得很明确：

- **没有特权核心**：模型适配器、工具注册表、会话日志，甚至 **Agent Loop 本身都是一个普通插件**，都可以从配置里直接替换。
- **注册即可逆副作用（Reversible Effects）**：每个插件向共享上下文贡献服务和强类型事件；一旦插件卸载，它注册过的所有能力和监听器都会自动回收，不留脏状态。

![DeepSeek Harness Cordis 插件微内核与统一子代理委派架构图](../../figures/col-dsh-plugin-kernel/diagram.svg)

## 设计一：Profile 与 Bundle 分层装配，如何做到“多形态共芯”？

你在终端敲 `npx @deepseek-ai/dsh web`，它会在 `127.0.0.1:3080` 拉起 Web 界面；但同一套代码库还能跑无头单次任务（`headless`）、给 Python SDK 提供 JSON-RPC 服务（`sdk`），以及通过 **ACP（Agent Client Protocol）** 嵌进外部编辑器（`acp`）。

它没有靠一堆 `if (mode === 'web')` 拼出来，而是用 **Profile（配置画像）+ Bundle（插件包）** 分层叠加：

| 层级 | 代表模块 | 承担职责 | 可替换性 |
| :--- | :--- | :--- | :--- |
| **底层内核** | Cordis + `cordis.patch.yml` | 依赖注入、强类型事件总线、可逆副作用生命周期与用户级配置覆写 | 用户可在 Harness Home 用 YAML 覆写任意下层条目 |
| **公共基座** | `dsh-base` | 模型适配器（DeepSeek / Anthropic / OpenAI / Kimi / GLM）、工具注册表、持久化、沙箱与审批策略、凭据与遥测 | `web` / `headless` / `sdk` / `acp` 共享；唯独 `dsh-sdk-minimal` 显式跳过它以实现极简嵌入 |
| **应用外壳** | `dsh-web-app` / `dsh-headless` / `dsh-sdk-app` / `dsh-acp-app` | 分别挂载浏览器界面、无服务器单次执行器、JSON-RPC SDK 服务或纯自动化 ACP 服务 | 按需装卸，不侵入底层状态与工具逻辑 |

想在不 fork 源码的前提下调整插件参数或关闭遥测，可以直接在 Harness Home 的 `cordis.patch.yml` 里按插件 `id` 列表做最小声明式覆写（与上游 `dsh-v0.2.2-rc.5` 配置格式一致）：

```yaml
# ~/.dsh/cordis.patch.yml（不改核心源码，按插件 id 列表覆写或禁用）
- id: subagent
  config:
    maxActiveSubagents: 4
    maxDepth: 1
- id: session-telemetry-otel
  disabled: true
```

这里填写的 `id` 必须与上游配置中的插件实例 `id` 相同，写错的条目会被警告并跳过。在 `dsh-v0.2.2-rc.5` 中，`subagent` 支持 `maxActiveSubagents`（活跃子代理数量上限）和 `maxDepth`（委派深度上限）。上面关闭的 `session-telemetry-otel` 来自公共基座；`dsh-web-app` 还单独声明了产品遥测插件 `desktop-product-telemetry`，默认只在桌面端启用，需要关闭它时请另行禁用这一项。

**为什么 `dsh-sdk-minimal` 值得单独提一笔？** 做过 Agent 二次开发的人都有痛感：想把一个开源 Agent 当 SDK 嵌进自己产品，结果默认基座硬带了一整套本地凭据管理、遥测和文件系统默认工具，甩都甩不掉。`dsh` 刻意留出一个不加载 `dsh-base` 的极简 Profile，让嵌入式场景可以显式声明每一行依赖树，这种“可减法”设计在开源 Harness 里非常少见。

## 设计二：`dsh-subagent` 统一委派接缝，同时调度“进程内”与“跨进程”代理

多 Agent 编排最容易写烂的地方，是本地子代理和外部代理各搞一套状态机：一个管取消，一个管不住；一个限并发，另一个把机器打爆。

DeepSeek 在 [dsh-subagent 包设计说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/subagent/subagent/README.md) 里把委派抽成了一条非常干净的接缝（Seam）：**One service, many providers（一个管理服务，多种命名后端）**。

1. **统一并发池与生命周期**：`SubagentManager` 统一接管所有子代理的准入、启动、取消与销毁，通过 `maxActiveSubagents`（默认 8）限制整棵子代理树的活跃上限；整棵树共享同一个额度池，且根父代理不占槽位。
2. **两类后端同槽调度**：
   - **进程内 Provider（`spawn` / `fork`）**：保留持久会话与本地 Inbox，支持多轮续聊，并且只有进程内 DSH 子代理可以继承当前会话的自动审查授权模式（Auto review）。
   - **跨进程外部 Provider（`ACP`、`DSH SDK`、`Codex`、`Claude Code`）**：按命名路由派发，默认单次执行返回终态。也就是说，你可以在一个 `dsh` 会话里，把子任务委派给同进程的 `fork`，也可以跨进程直接调 Codex 或 Claude Code，两者共用同一套取消句柄和并发上限。
3. **三条很硬的工程不变量**：
   - **发布即生效**：`startActivation()` 只有在子代理确认受理、且取消句柄已经绑定到这次精确执行后才返回；未发布的失败直接回滚。
   - **卸载不杀在途任务**：因为注册绑定在 Cordis 的效应作用域里，热卸载某个 Provider 只会拦截新请求，绝不会粗暴中断已经受理的在途子代理。
   - **委派描述符只落日志、不进模型历史**：子代理的元数据与后端标识保存在持久化日志里，跨上下文压缩保留，但不会塞进模型对话历史白烧 Token。

## 横向对照：dsh、Pi 与 Codex 的取舍边界

如果你读过主书第二部分的 Pi 和专栏前一篇的 Codex，把三套开源 Harness 放一起对照，定位会立刻清晰：

- **Pi（核心极简 + 会话外壳分离）**：代码量极小、阅读门槛最低，适合作为“从零理解 Agent 循环与会话状态机”的教学骨架。
- **Codex Harness（协议嵌入 + 仓库工程）**：核心围绕 `app-server` 开放协议和工程验收闭环，面向把 Codex 嵌进各类 IDE 与 CI 流水线。
- **DeepSeek Harness `dsh`（微内核 + 响应式插件树）**：扩展自由度最高，甚至可以把外部浏览器与桌面执行环境（如 Simular Box）作为插件直接挂进去；代价是贡献者必须先理解 Cordis 的副作用与上下文模型，而且当前 `0.2.x` 仓库明确用大写提示 **“WILL BE COMPATIBILITY-BREAKING CHANGES”**。

**一句话选型建议**：如果你想魔改 Agent Loop、把多套模型和外部编码代理（甚至 Codex/Claude Code）装进同一个可控底座，或者做多前端产品复用，`dsh` 的分层装配和 `dsh-subagent` 接缝非常值得细读；如果你今天就想上线稳定生产流水线，记得锁死精确版本，并把不可信输入校验做在进程与网络边界，不要假设所有预览版 API 长期兼容。

> **与主书联动**：对照极简内核拆分思路可回看主书第二部分 [Pi 源码导读](../systems/pi/README.md)；对照子代理上下文隔离可回看第一部分 [委派与交接：切分独立上下文](../concepts/delegation-and-handoff.md)。

## 一手来源台账

- DeepSeek AI, [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) & [Architecture Documentation](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md)
- DeepSeek AI, [dsh-subagent Package Reference](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/subagent/subagent/README.md)
- Simular, [DeepSeek Harness (dsh): Set Up DeepSeek's Coding Agent](https://www.simular.ai/articles/deepseek-harness) (2026-12-01)
