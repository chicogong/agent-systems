# A2A 1.0.1 与 MCP 协议边界：什么时候该调工具，什么时候该跨边界委派 Agent？

> **版本锚点**：2026-12-10（覆盖 A2A v1.0.1 正式规范与 2026-11-16 更新的 MCP 路线图）
> **前置主书**：建议先读主书第一部分《开放 Agent 协议全景》和《MCP、Skill 与工具生命周期》。

<ColumnAudio src="/audio/columns/a2a-and-mcp-protocol-boundaries.mp3" title="本篇音频导读" duration="01:03" summary="1 分钟速览 A2A v1.0.1 三层结构、阻塞/幂等细则与 MCP 边界" />

## 两个标准进了同一个基金会，为什么团队还是经常用反？

截至 2026 年 12 月，Agent 互操作领域最关键的两个开放标准已经汇合在同一个中立屋檐下——Linux 基金会旗下的 **Agentic AI Foundation（AAIF）**：
- **MCP（Model Context Protocol）**：已转入正式的**六个月发版周期**，原定 2026 年 12 月的规范版本调整为瞄准 **2027 年 3 月 30 日**，并设立提前 2.5 个月的 SEP 软冻结窗口（[MCP 官方路线图](https://modelcontextprotocol.io/development/roadmap)）。
- **A2A（Agent2Agent Protocol）**：由 Google 于 2025 年 4 月提出、6 月捐赠给 Linux 基金会，**2026 年 3 月 12 日发布 v1.0.0**，**5 月 26 日发布 v1.0.1 维护版**，并于 2026 年 8 月正式加入 AAIF 成长阶段（[A2A 官方仓库](https://github.com/a2aproject/A2A)、[A2A v1.0 变更说明](https://a2a-protocol.org/latest/whats-new-v1/)）。

虽然官方反复强调“A2A 和 MCP 互补而非竞争”，但落到架构评审会上，最常见的扯皮依然是两件事：要么有人想用 A2A 把本地 Coding Agent 里的几个 Subagent 全部连起来，要么有人试图把一个耗时半小时的跨部门审批 Agent 硬塞成一个 MCP Tool。

把协议的三层设计和运行语义拆开来看，边界其实非常清晰。

![A2A 1.0.1 与 MCP 协议边界及选型决策图](../../figures/col-a2a-mcp-boundaries/diagram.svg)

## 拆开 A2A 1.0.1 的三层结构：它到底比“调一个 API”多规定了什么？

根据 [A2A 官方规范文档](https://github.com/a2aproject/A2A/blob/main/docs/specification.md)，整个协议以 `a2a.proto` 为唯一规范真相源，由清晰的三层构成，并自动生成 Python、Go、Java、JavaScript、.NET 和 Rust 官方 SDK：

1. **第一层：6 个核心数据对象**
   - **Agent Card**：远端 Agent 的能力名片，声明技能列表、输入输出媒体类型、安全认证方案（`securitySchemes`）以及按优先级排列的接口绑定与 `protocolVersion: "1.0"`。
   - **Task**：有状态的工作单元，负责承载跨多轮、长耗时的任务生命周期。
   - **Message & Part**：单轮交互消息与多模态内容块。
   - **Artifact**：任务产出的结构化交付物（供调用方验收，而不是只看一段聊天文本）。
   - **Context ID**：将一组相关联的 Task 归到同一上下文里。
2. **第二层：11 个抽象操作**
   - 最小可运行实现只需要 3 个操作：`SendMessage`、`GetTask` 和 `CancelTask`；流式推送（Streaming）与异步回调（Push）只有在 Agent Card 显式声明支持时才需要实现。
3. **第三层：3 种标准线协议绑定**
   - 同套抽象操作可以映射到 **JSON-RPC 2.0 over HTTP(S)**、**gRPC** 或 **HTTP+JSON（REST）**。规范有一条硬要求：**如果一个 Agent 同时暴露多种绑定，跨接口必须共享同一份任务状态**——通过 JSON-RPC 创建的 Task，用 gRPC 必须能查得到。

### 生产落地最容易踩的 4 条 A2A 语义细则

光看概念图很容易低估 A2A 在分布式系统上的严格约束，v1.0.1 里有四条规则写代码前必须盯死：

1. **`SendMessage` 默认是阻塞的**：除非请求里显式设置 `returnImmediately: true`，否则服务端必须等到任务进入终态或需要人工介入的中断态才会返回。长任务如果漏设这个字段，网关超时立刻报错。
2. **重试幂等性分两档**：`GetTask`、`ListTasks` 和 `CancelTask` 保证幂等；但 **`SendMessage` 只保证“可能幂等”**——规范允许远端 Agent 基于 `messageId` 去重，所以客户端超时重试时**必须复用同一个 `messageId`**，绝不能重新随机生成。
3. **任务可见性严格按调用方隔离**：服务端必须拒绝未认证调用，且 `ListTasks`（默认每页 50 条、上限 100 条）只能返回当前认证主体有权看到的任务，防止多租户串数据。
4. **v0.3 与 v1.0 线格式互不兼容**：v1.0 重命名了全部方法、移除了 `kind` 鉴别字段并改用 `SCREAMING_SNAKE_CASE` 枚举值，老版本客户端不能直接连 v1.0 服务端，必须通过 `A2A-Version` 请求头隔离迁移（[What's New in A2A v1.0](https://a2a-protocol.org/latest/whats-new-v1/)）。

下面是一条面向长任务的最小 A2A v1.0.1 `SendMessage` JSON-RPC 2.0 请求示例（显式声明版本头、开启非阻塞返回，并固定 `messageId` 以支持超时重试去重）：

```json
{
  "jsonrpc": "2.0",
  "id": "req-20261210-01",
  "method": "SendMessage",
  "params": {
    "configuration": {
      "returnImmediately": true,
      "acceptedOutputModes": ["application/json", "text/markdown"]
    },
    "message": {
      "messageId": "msg-q4-risk-audit-001",
      "role": "ROLE_USER",
      "parts": [
        { "text": "生成 Q4 财务风险分析报告，并附带核验依据 Artifact。" }
      ]
    }
  }
}
```

> 请求头需携带 `A2A-Version: 1.0`；若网关超时重试，务必保持 `messageId` 不变，后续通过返回的 `task.id` 调用 `GetTask` 轮询进度或 `CancelTask` 取消。

## 一张表看透 MCP 与 A2A 的真实分工

把两个协议放到同一组工程维度下对照（[PRIMO A2A & MCP 对照](https://primo.ai/wiki/Agent2Agent_Protocol_(A2A))）：

| 维度 | MCP（纵向：应用 → 工具/资源） | A2A 1.0.1（横向：Agent → 独立远端 Agent） |
| :--- | :--- | :--- |
| **调用对象** | 确定性工具、数据库、文件系统或外部 API | 拥有独立推理、私有工具、私有策略的不透明 Agent |
| **发现机制** | 工具清单与 JSON Schema 参数契约 | Agent Card（能力、媒体类型、鉴权与传输绑定） |
| **执行责任** | 按入参执行明确操作并返回结果 | 自主规划步骤、处理中间澄清、管理长程 Task 并交付 Artifact |
| **共享记忆** | 不自动提供 | 不自动提供 |
| **典型例子** | 查一张财务报表、拉取 Git Diff、读写 Jira 工单 | 把“撰写季度财务风险分析并附核验附件”委派给财务专职 Agent |

**最标准的多 Agent 架构，其实是“外层 A2A，内层 MCP”**：前端总控 Agent 通过 A2A 把跨团队目标委派给法务或财务 Agent，而后者在自己的安全边界内部，用 MCP 去查合同库、ERP 或数据库，最后只把脱敏后的 Artifact 通过 A2A 交回去。调用方全程看不到对方的私有提示词、内部工具和底层数据库凭证。

## 工程选型三条红线：什么时候千万别用 A2A 或 MCP？

1. **同一代码仓、同一进程里的多 Agent 协作，不要硬上 A2A**：Coding Agent 派一个只读搜索子代理，或者开 3 个 Git Worktree 并行改代码，需要的是低延迟、共享本地文件系统或共享 KV Cache 前缀缓存。A2A 既不共享内存又要走 HTTP/gRPC 序列化与鉴权，把内部子代理写成 A2A 只会凭空多出一套分布式故障面。
2. **跨组织、会持续几十分钟且可能反问澄清的任务，不要硬塞进 MCP Tool**：如果你把一个远端自主 Agent 强行包成普通同步工具，超时重试、取消语义、进度追踪、多轮补材料全得自己发明轮子，不如直接用 A2A 的 `Task` 状态机。
3. **还没验证跨边界协作刚需前，先守住最小集合**：先用 MCP 接好确定性工具、用 Skill 沉淀流程 SOP；只有当真正出现“两个分属不同团队或不同厂商、互不信任内部实现的 Agent 需要协同交付 Artifact”时，再引入 A2A 1.0.1，并从最小三接口（`SendMessage` / `GetTask` / `CancelTask`）起步。

> **与主书联动**：想看更完整的协议层演进脉络，可回看主书第一部分 [开放 Agent 协议全景](../concepts/open-agent-protocols.md)；关于重试幂等与远程副作用回执问题，可对照 [中断与恢复](../concepts/interruption-recovery.md) 与 [本地 HTTP 幂等实验](../labs/http-receipt.md)。

## 一手来源台账

- Linux Foundation / AAIF A2A Project, [a2aproject/A2A (v1.0.1)](https://github.com/a2aproject/A2A), [Protocol Specification](https://github.com/a2aproject/A2A/blob/main/docs/specification.md) & [What's New in v1.0](https://a2a-protocol.org/latest/whats-new-v1/)
- Model Context Protocol, [Official Roadmap (Six-Month Release Cycle & 2027-03-30 Target)](https://modelcontextprotocol.io/development/roadmap) (2026-11-16)
- PRIMO.ai, [Agent2Agent Protocol (A2A) Technical Baseline (v1.0.1)](https://primo.ai/wiki/Agent2Agent_Protocol_(A2A)) (2026-12-05)
