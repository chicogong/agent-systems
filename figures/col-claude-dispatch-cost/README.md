# Claude Code 三种派发模式：上下文隔离、KV Cache 与成本权衡

[返回前沿专栏](../../docs/columns/README.md) · [SVG／手机放大查看](diagram.svg)

三列卡片横向对比 Claude Code 的三种任务派发模式。默认的新鲜 Subagent 使用全新空白窗口隔离大量读文件与报错噪音，只把摘要交回主会话；Fork 模式继承主会话前缀以共享 Prompt Cache，适合沿用当前上下文的派生小任务；Agent Teams 支持多角色持续协同，但 Token 消耗约为普通子代理的 7 倍，应克制用于真正需要多线并行的大型重构。

## 图源与显示

本图为前沿专栏配套原生矢量架构图（SVG），与专栏正文同步维护并随公开站点一起构建。
