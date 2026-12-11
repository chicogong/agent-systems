# A2A 1.0.1 与 MCP 协议边界：纵向接工具，横向连代理

[返回前沿专栏](../../docs/columns/README.md) · [SVG／手机放大查看](diagram.svg)

这张图对照同属 Linux 基金会 Agentic AI Foundation（AAIF）的两个互补标准。左栏概括 MCP 的纵向定位：负责 AI 应用与确定性工具、数据源之间的连接，采用工具清单与 JSON Schema 参数校验，并在 2026 年底转入六个月发版周期（下一规范版本瞄准 2027 年 3 月 30 日）。右栏概括 A2A 1.0.1 的横向定位：负责跨团队、跨厂商的独立 Agent 协作，由 6 个核心对象（Task、Message、Part、Artifact、Context ID、Agent Card）、11 个抽象操作与 3 种传输绑定（JSON-RPC 2.0、gRPC、HTTP+JSON）构成，明确了 `SendMessage` 默认阻塞、`messageId` 重试去重与调用方范围鉴权。底栏列出三条工程选型硬边界：同进程子任务优先本地 Subagent/Fork 而非 A2A；跨组织多轮自主任务用 A2A 而非硬塞 MCP；从旧版升级时须注意 A2A v0.3 与 v1.0 线格式不兼容。

## 图源与显示

本图为前沿专栏配套原生矢量架构图（SVG），与专栏正文同步维护并随公开站点一起构建。
