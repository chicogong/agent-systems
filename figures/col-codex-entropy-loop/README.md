# OpenAI Codex Harness：仓库真相源、机械护栏与后台熵减闭环

[返回前沿专栏](../../docs/columns/README.md) · [SVG／手机放大查看](diagram.svg)

上方三根支柱概括 OpenAI 百万行零手写代码实验的核心机制：用百行 AGENTS.md 地图和 docs/ 把仓库建成唯一真相源；用强制分层和报错自带修复指引的自定义 Linter、临时可观测栈与 CDP 浏览器构成机械自证闭环；用后台定时运行的熵减 Agent 持续提交小粒度重构 PR 替代人工大扫除。下方展示开源 Codex Harness 的三层接入协议：codex exec、Codex SDK 与可嵌入自有产品的 Codex app-server。

## 图源与显示

本图为前沿专栏配套原生矢量架构图（SVG），与专栏正文同步维护并随公开站点一起构建。
