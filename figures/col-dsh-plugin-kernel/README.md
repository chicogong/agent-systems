# DeepSeek Harness (dsh)：Cordis 插件微内核与分层装配

[返回前沿专栏](../../docs/columns/README.md) · [SVG／手机放大查看](diagram.svg)

这张图拆解 DeepSeek Harness（`dsh`）的“Everything is a Plugin”微内核架构。左侧展示按 Profile 与 Bundle 分层装配的插件树：最底层是 Cordis 响应式插件内核与用户覆写文件 `cordis.patch.yml`，所有注册都是可逆副作用，连 Agent Loop 本身也可替换；中层 `dsh-base` 提供模型适配器、工具表、会话日志、沙箱审批与遥测（`dsh-sdk-minimal` 可显式跳过）；上层按需叠加 Web UI、Headless、JSON-RPC SDK 或编辑器 ACP 外壳。右侧展示 `dsh-subagent` 统一委派接缝：`SubagentManager` 在同一并发配额池（默认 8）下同时调度进程内可续聊的 `spawn/fork` 与跨进程单次执行的 ACP、Codex、Claude Code 后端，并保证委派描述符只落日志而不污染模型历史。

## 图源与显示

本图为前沿专栏配套原生矢量架构图（SVG），与专栏正文同步维护并随公开站点一起构建。
