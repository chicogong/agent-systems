# 云端 Harness Runtime 与 MicroVM 检查点：当 Agent 沙箱变成“可分叉、可回滚”的云基础设施

> **版本锚点**：2026-12-10（覆盖 DigitalOcean Harness Runtime 2026-12-04 特性文档与 Checkpoint/Fork 实测、AWS Bedrock Claude Managed Agents 2026-12-01 预览版）
> **前置主书**：建议先读主书第一部分《沙箱隔离执行》和《中断与恢复》。

<ColumnAudio src="/audio/columns/cloud-harness-runtime-and-microvm.mp3" title="本篇音频导读" duration="00:57" summary="1 分钟速览 Firecracker MicroVM 检查点、10 秒并行 Fork 与 Bedrock 托管路线" />

## 为什么截至 2026 年 12 月，云厂商开始直接卖 “Harness Runtime”？

过去两年，团队想把 Coding Agent 搬到云端跑后台任务，做法大多是自己拼一台容器机：起一个 Docker，把代码拉进去，塞进 API Key，任务跑完就销毁。

这套做法一进真实研发流水线就会碰到三个硬伤：
1. **重复搭建环境太贵**：每次新开任务都要重新 `git clone`、装依赖、编译、跑基线单测，白烧几分钟和一堆 Token。
2. **非线性试错成本高**：你想同时让 Agent 试三种性能优化方案，或者方案跑歪了想回退到“刚装好环境那一刻”，普通容器既不能 10 秒分叉出三台一模一样的机器，也很难一键整机回滚。
3. **企业安全与权限接不上**：数据能不能不出自有云账号？能不能直接复用现有 IAM 权限、密钥库和基础设施即代码（IaC）审计？

2026 年 12 月初，两条极具代表性的产品线同时落地，标志着 **Agent Harness 正在从开发者笔记本里的 CLI，正式演进为云端基础设施**：一侧是 12 月 4 日更新文档的 **DigitalOcean Harness Runtime**（中立多适配器 Firecracker MicroVM 沙箱），另一侧是 12 月 1–2 日发布的 **Claude Managed Agents for Amazon Bedrock**（模型原厂调优的企业云托管底座）。

![云端 Harness Runtime 的 Firecracker MicroVM 检查点与多路 Fork 架构图](../../figures/col-cloud-harness-microvm/diagram.svg)

## 核心原语拆解：Checkpoint、Fork 与 Rollback 到底省了什么？

在 [DigitalOcean Harness Runtime 特性文档](https://docs.digitalocean.com/products/managed-agents/agent-harness-runtime/details/features/) 里，每个 Agent 会话都运行在独立的 **Firecracker MicroVM** 硬件隔离沙箱中（内置 Chromium，支持通过 BYOT 注册团队自己的 OCI 镜像），并通过统一的 YAML 环境声明与 `doctl` 生命周期接口，直接托管 **Codex CLI、Claude Code、OpenCode**，以及 **LangGraph、CrewAI、Hermes、OpenHands** 等通用框架。

真正拉开代差的，是它把虚拟机快照做进了 Agent 工作流的一等原语。DigitalOcean 官方在 [Checkpoint & Fork 实测教程](https://www.digitalocean.com/community/tutorials/checkpoint-fork-harness-runtime) 里给出一组非常扎实的实测数据（2 vCPU / 4 GB 默认沙箱）：

| 生命周期操作 | 实测耗时 / 规模 | 工程效果 |
| :--- | :--- | :--- |
| **Checkpoint（整机快照）** | 约 **27 秒**（捕获整机镜像 84.0 GB） | 保存克隆好的仓库、Python 虚拟环境、15 项全绿单测与系统状态，而非事后重放步骤 |
| **Fork（并行分叉 3 路）** | **10.6 秒**拉起 3 个独立子会话 | 每个 Fork 拿到独立 Session ID，零初始化回合直接开跑，父会话不受干扰 |
| **并行策略赛马** | 基线 4,250–4,340 ms（15 项测试全绿） | Fork A（49s）单遍重写压到 **40.7 ms**；Fork B（92s）最小侵入改 12 行压到 **876.6 ms**；Fork C（187s）引 pandas 压到 **64.9 ms** |
| **Rollback（整机回滚）** | **5.8 秒**复原父会话 | 故意装错包、搞挂 2 个单测后，5.8 秒退回干净快照，包消失、校验和与 15 项测试全部复原 |

**为什么这种“先建干净快照，再并行 Fork 赛马”会改变研发方式？** 因为很多工程决策在动手前根本算不准“最小侵入改动”和“重构重写”哪个划算。有了 10 秒级 MicroVM Fork，你可以同时跑三路，最后直接把 Diff 行数、新增依赖数和压测耗时摆在桌上拍板，而不是让一个 Agent 串行试错半小时。

### 实测里最容易踩的一个暗坑：机器回来了，聊天记录没有回来

DigitalOcean 这篇实测里写了一条极有价值的避坑提醒：**整机 Checkpoint 恢复的是磁盘、依赖和操作系统状态，但不会恢复 Agent 的对话历史（Transcript）。**

无论是新 Fork 出来的子会话，还是 Rollback 之后的父会话，模型都会从空白对话起步（它甚至会直接告诉你“这是我们会话的开始”）。

**标准工程解只有一条**：在打 Checkpoint 之前的初始化回合，强制让 Agent 把仓库结构、基线耗时、校验和与约束条件写进一个落盘文件（比如 `BRIEF.md`）。这样无论后面分叉出多少路、回滚多少次，每个新会话读一眼磁盘上的 `BRIEF.md` 就能无缝接盘。这也再次印证了主书反复强调的原则——**关键状态一定要落磁盘，不要只寄存在易失的聊天窗口里。**

一套可直接复用的快照交接模板如下（在执行 `checkpoint` 前落盘到仓库根目录）：

```markdown
# BRIEF.md（MicroVM Checkpoint 交接单）

## 基线环境
- Commit: `a1b2c3d`（工作区干净）
- 验证命令: `pytest -q`（当前 15/15 通过）
- 性能基线: `python bench.py` → `4280 ms`（输出校验和 `sha256:9f86d0...`）

## 本次 Fork 约束
- 允许修改目录: `src/parser/`
- 禁止修改: `tests/` 中的既有断言与输出校验逻辑
- 验收标准: 全部单测通过、输出校验和一致，并汇报耗时与新增依赖数
```

顺带注意成本边界：闲置会话可以通过超时自动 `pause` 挂起算力、保留磁盘状态省钱，但 Checkpoint 镜像按存储计费（每 GiB 每月 0.05 美元，一个 84 GB 整机快照长期不删会持续产生成本），用完记得及时清理。

## 另一条路线：企业云原生托管与 Terraform 基础设施即代码

如果说 DigitalOcean 解决的是“怎么用中立 MicroVM 跑任意开源或商业 Harness”，那么 2026 年 12 月 1 日 AWS 与 Anthropic 联合发布的 [Claude Managed Agents for Amazon Bedrock 预览版](https://aws.amazon.com/about-aws/whats-new/2026/12/claude-managed-agents-amazon-bedrock-preview/)，回答的则是大企业的合规与治理问题（[Amazon 官方公告](https://www.aboutamazon.com/news/aws/aws-anthropic-claude-on-premises-managed-agents)）：

- **原厂调优 Harness + 客户自有云边界**：把 Anthropic 针对 Claude 专门调优的工具调用、上下文压缩与重试回路，直接托管在客户自己的 AWS 账号里运行；数据静态加密、不出 AWS 边界，权限完全复用企业现有的 AWS IAM 身份体系，高敏行业甚至可以通过 AWS AI Factories 跑在自有本地机房。
- **跨会话记忆库（Memory Stores）**：支持把跨任务沉淀下来的经验持久化，不用每次新任务从零摸索。
- **Harness 进入 Terraform IaC 时代**：配合 Anthropic 同期推出的 Terraform Provider，团队已经可以把 `agents`、`environments`、`vaults` 和 `skills` 放进同一套基础设施代码里做版本管理、权限审计与环境复制。

## 两条路线怎么选？给架构师的判断清单

1. **需要混跑多家 Coding Agent（Codex + Claude Code + OpenCode）或做并行 A/B 方案探索**：优先看 **中立 MicroVM Harness Runtime** 路线，重点考察冷启动速度、OCI 自定义模板（BYOT）、Checkpoint/Fork 成本以及闲置休眠机制。
2. **重合规企业、已有深厚 AWS / 云厂商 IAM 与审计体系，且主力模型已收敛**：优先看 **云原厂托管 Managed Agents** 路线，省去自己维护沙箱补丁、密钥中转和长程重试队列的隐性运维账。
3. **无论选哪条路线，都要立一条铁律**：把“会话对话”当成随时可丢弃的临时计算层，把“方案、进度、验收基准”当成必须落盘或入库的持久状态。

> **与主书联动**：想理解底层为什么必须把“审批”和“硬件沙箱隔离”拆开，可回看主书第一部分 [沙箱隔离执行](../concepts/sandbox-execution.md) 与 [中断与恢复](../concepts/interruption-recovery.md)。

## 一手来源台账

- DigitalOcean Docs, [Harness Runtime Overview](https://docs.digitalocean.com/products/managed-agents/agent-harness-runtime/concepts/overview/) (2026-11-05) & [Harness Runtime Features](https://docs.digitalocean.com/products/managed-agents/agent-harness-runtime/details/features/) (2026-12-04)
- DigitalOcean Engineering Tutorial, [Stop Paying to Rebuild Your AI Agent: Fork It with Harness Runtime](https://www.digitalocean.com/community/tutorials/checkpoint-fork-harness-runtime) (2026-09-24)
- AWS What's New, [Claude Managed Agents for Amazon Bedrock is now available in preview](https://aws.amazon.com/about-aws/whats-new/2026/12/claude-managed-agents-amazon-bedrock-preview/) (2026-12-01)
- Amazon News, [AWS and Anthropic bring Claude on-premises via AI Factories](https://www.aboutamazon.com/news/aws/aws-anthropic-claude-on-premises-managed-agents) (2026-12-02)
