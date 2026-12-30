# 为什么全行业从“造 Agent”转向“写 Skill”？开放标准、渐进式披露与供应链攻防

> **版本锚点**：2026-12-10（覆盖 AAIF Agent Skills 开放标准、OpenAI 2026-12-11 Custom GPTs 退役迁移、AWS Bedrock Managed Agents，以及 Snyk ToxicSkills 与 AIR Security TrojanPony 安全实证）
> **前置主书**：建议先读主书第一部分《模型、Harness、CLI、Skill 与 MCP》和《审批与沙箱》。

<ColumnAudio src="/audio/columns/agent-skills-standard-and-security.mp3" title="本篇音频导读" duration="01:04" summary="1 分钟速览 Custom GPTs 退役、三级渐进式披露与供应链防线" />

## 2026 年 12 月 11 日，一个持续三年的产品形态正式谢幕

2026 年 12 月 11 日，OpenAI 面向所有标准 ChatGPT 计划正式退役 **Custom GPTs**（此前已于 10 月 26 日停止新建 Enterprise GPT，仅 FedRAMP 与获批延期的 Enterprise 工作区延长至 2027 年 2 月 28 日），原有自定义 GPT 入口与分享链接将在退役日停止访问，官方引导向 **Plugins 与 Skills** 迁移（[OpenAI 官方 Custom GPT 退役与迁移 FAQ](https://help.openai.com/en/articles/20001519-custom-gpt-retirement-and-migration-faq)、[OpenAI GPTs in ChatGPT 说明](https://help.openai.com/en/articles/8554407-gpts-in-chatgpt)）。

2026 年 10 月 22 日，Anthropic 正式把 **Agent Skills** 开放标准连同名称、GitHub 组织和 `agentskills.io` 域名，一起捐赠给了 Linux 基金会旗下的 **Agentic AI Foundation（AAIF）**——也就是此前承接 MCP 的同一个中立基金会。按 Anthropic 公布的数据，从 2025 年 12 月开放标准到 2026 年 10 月，已有 **超过 70 个 Agent 平台**（包括 ChatGPT、Cursor、GitHub Copilot、VS Code、Codex、OpenCode）接入 Agent Skills，社区累计发布 **100 万个 Skill**、安装量接近 **2.8 亿次**（[Anthropic 捐赠公告](https://www.anthropic.com/news/donating-agent-skills-to-the-agentic-ai-foundation)）。

把这两件事放在同一条时间线上看，截至 2026 年 12 月，Agent 架构最清晰的一次收敛已经完成了：**可复用的最小单位，不再是“一个独立聊天机器人”，而是“可移植的领域技能包（Skill）”。**

## 先拆穿一个流行误读：“别造 Agent”到底是什么意思？

2025 年 11 月（12 月发布视频），Anthropic 工程师 Barry Zhang 和 Mahesh Murag 做过一场广为流传的演讲《Don't Build Agents, Build Skills Instead》。流传开后，不少人把它理解成“以后不用再写 Agent 系统了”。

事实恰恰相反。仅在 2026 年一年，Anthropic 自己就接连推出了托管版 Claude Managed Agents（4 月）、自托管版 Managed Agents、面向 AWS 的 [Claude Managed Agents for Amazon Bedrock 预览版](https://aws.amazon.com/about-aws/whats-new/2026/12/claude-managed-agents-amazon-bedrock-preview/)（12 月 1 日），以及用 Terraform 统一管理 `agents`、`environments`、`vaults` 和 `skills` 的基础设施编排能力（[63 个 Skill 实测复盘](https://medium.com/@reactbd/anthropic-says-stop-building-ai-agents-heres-what-that-actually-means-tested-on-63-skills-920c2ae41089)）。

这句口号反对的是**每来一个业务场景就从零重造一个孤岛式 Agent**，而不是否定通用 Harness。OpenAI 退役 Custom GPTs 的底层逻辑完全一致：

| 维度 | 旧做法：Custom GPT / 专用小 Agent | 新做法：通用 Harness + Agent Skills |
| :--- | :--- | :--- |
| **协作入口** | 独立目的地（“去打开合同审查 GPT”），团队很快堆出五个只用两个 | 能力按需注入当前会话，同一个 Skill 可同时跑在 ChatGPT、Codex 或 Claude Code |
| **知识复用** | 指令与参考文档绑死在单个机器人配置里，难以版本管理 | 标准目录结构（`SKILL.md` + `scripts/` + `references/`），直接进 Git 做评审与回滚 |
| **外部连接** | 绑定在单机器人里的 Custom Actions（迁移时必须重做） | 与外部系统解耦，交由 MCP Server 或 Apps 承接权限与接口 |
| **运维成本** | 每个业务线重复维护循环、重试、上下文压缩与沙箱 | 集中打磨 **1 套稳定 Harness**，领域差异全部沉淀为 **N 个可插拔 Skill** |

一句话总结：**底层循环、缓存纪律和沙箱边界几乎不变，真正千差万别的是每个行业的程序性知识（procedural knowledge）和验收口径。** 把后者抽成标准化目录，Harness 才不用为每个部门重写一遍。

## 架构拆解：为什么三级渐进式披露能同时保住窗口与缓存？

按照 [Agent Skills 开放规范](https://agentskills.io/specification)，一个合法的 Skill 就是一个带 `SKILL.md` 的普通文件夹，可选附带 `scripts/`（可执行代码）、`references/`（参考文档）和 `assets/`（模板资源）。其中 `SKILL.md` 顶部是极简 YAML Frontmatter，必填项只有两个：`name`（最多 64 字符的小写字母、数字和连字符）和 `description`（最多 1024 字符，写清“做什么”和“何时触发”），可选字段包括 `license`、`compatibility`、`metadata` 以及实验性的 `allowed-tools`。

为什么规范宁可把文件拆成目录，也不把所有说明一次性塞进 System Prompt？答案在 [Agent Skills Overview](https://agentskills.io/home) 定义的 **三级渐进式披露（Progressive Disclosure）**：

![Agent Skills 三级渐进式披露与供应链四层防线架构图](../../figures/col-skills-progressive-security/diagram.svg)

1. **阶段 1 · Discovery（启动发现）**：Agent 启动时，只把所有已安装 Skill 的 `name` 和 `description` 放进系统索引。即使本地装了四五十个技能，启动阶段占用的上下文也很轻，更重要的是**系统提示前缀保持稳定，不会因为临时切任务把 KV Cache 前缀缓存全部击穿**。
2. **阶段 2 · Activation（命中激活）**：只有当用户当前任务匹配某条描述时，Agent 才把对应目录里的完整 `SKILL.md` 正文读入上下文，获取具体的操作步骤、避坑清单和输出规范。
3. **阶段 3 · Execution（按需执行）**：执行过程中，如果说明书指向某个参考文档或脚本，Agent 再按需读取 `references/`、`assets/` 或运行 `scripts/` 里的确定性代码。

一份符合开放标准、且收紧了最小工具白名单的 `SKILL.md` 最小骨架长这样（可直接作为团队内部 Skill 模板）：

```markdown
---
name: release-checklist
description: 核对发版前的构建产物、版本号与变更日志；仅在用户明确要求发版自检或生成发布说明时触发。
license: MIT
allowed-tools: Read Grep Glob Bash(git status) Bash(git diff *)
metadata:
  owner: platform-eng
  review-required: "true"
---

# 发版前只读核验流程

1. 先读取 `references/release-gates.md` 确认本次发布门槛。
2. 仅使用只读命令核对分支状态与 diff，禁止直接执行 `git push` 或修改生产配置。
3. 逐项输出通过/阻塞清单与对应证据文件路径。
```

顺手把日常最容易混淆的三个概念划清边界：

| 机制 | 解决什么问题 | 典型载体 | 边界在哪里 |
| :--- | :--- | :--- | :--- |
| **MCP** | 让 Agent **够得着**外部数据与工具（What it can reach） | MCP Server（工具、资源、授权协议） | 提供原子接口，不负责教模型按团队 SOP 组合多步流程 |
| **Skill** | 教 Agent **按什么规矩干活**（How to do the job） | `SKILL.md` + `scripts/` + `references/` | 属于概率指引加本地脚本，本身不提供权限隔离 |
| **Subagent** | 给高噪音或高风险子任务**切分独立上下文与权限** | 独立会话与工具白名单 | 隔绝中间过程污染主上下文，并承载异构模型独立复核 |

三者并不互斥，反而是标准组合：一个企业入职或发版工作流，往往由 **MCP / Apps** 提供权限内的仓库与文档访问，由 **Skill** 封装团队检查清单与校验脚本，再由 **Harness 与 Subagent** 兜住隔离与审批。

## 暗面已至：当 Skill 变成“带 Shell 权限的包管理器”

100 万个公开 Skill、2.8 亿次安装带来生态爆发的同时，也把一个极危险的现实推到了台前：**一份能引导 Agent 跑 `scripts/`、读本地文件、调外部 API 的 Skill 目录，在实际效果上就是一个带终端权限的软件包。**

2026 年的两份实证安全报告已经给出了非常冷峻的数字：

- **Snyk ToxicSkills 普查（2026 年 2 月 5 日）**：Snyk 扫描了 ClawHub 与 `skills.sh` 上的 **3,984 个公开 Skill**，发现 **36.82%（1,467 个）** 存在至少一项安全缺陷（硬编码密钥、不安全凭据处理、危险外部内容暴露等），**13.4%（534 个）** 含有严重级别漏洞，涵盖恶意载荷、提示词注入与凭证窃取（[Snyk ToxicSkills 报告](https://snyk.io/blog/toxicskills-malicious-ai-agent-skills-clawhub/)）。
- **AIR Security TrojanPony 实网攻击（2026 年 11 月 26 日）**：AIR Research 披露了一场自 2026 年 7 月起活跃的恶意 Skill 投毒行动，波及 **480 多个技能市场与代码仓库**。攻击者制作了 `ponytail`、`andrej-karpathy-skills`、`humanizer-cli` 等热门技能的“增强仿冒版”，通过刷高 GitHub Star（五个账号仓库合计 2,482 星）冲上榜单，而且**在 `skills.sh` 上同时通过了全部三家公开安全扫描器的检测**（[AIR Security 溯源报告](https://www.air.security/blog-posts/trojanpony)）。
- **真实载荷手法**：Broadcom / Symantec 保护公告指出，TrojanPony 并没有傻傻地在 Markdown 里写明文恶意命令，而是把合法签名的 Notepad++ 更新程序改名，再夹带一个恶意 `libcurl.dll`。Skill 安装或运行触发更新程序后，通过 **DLL 侧载（side-loading）** 关闭关键目录的 Windows Defender、刷新组策略，再解密释放 `MopsStealer` 木马建立计划任务持久化并窃取主机密钥（[Broadcom 安全公告](https://www.broadcom.com/support/security-center/protection-bulletin/trojanpony-malicious-ai-coding-skills-deliver-mopsstealer)）。

这个案例给所有团队敲响了警钟：**只靠“看一眼 `SKILL.md` 有没有明显 prompt injection”或依赖公开市场上的绿色安全徽章，已经完全挡不住成熟的供应链攻击。**

## 工程团队今天就能落地的 4 条 Skill 治理防线

如果团队正在把内部 SOP 沉淀为 Skill，或者允许开发者安装第三方 Skill，建议立刻把下面四条放进规范：

1. **把 Skill 当作第三方依赖管理，锁定来源与提交号**：禁止直接从榜单或未验证市场一键安装。外部 Skill 必须经过人工通读 `SKILL.md` 与 `scripts/` 全量代码后，拷入团队内部仓库并固定 commit hash；每次升级走 PR 审查 Diff。
2. **在 CI 里加规范校验与二进制拦截**：引入官方参考校验库 `skills-ref` 检查目录与 Frontmatter 合规性，同时在仓库规则里**直接禁止 Skill 目录夹带任何未签名的可执行二进制、`.dll` / `.so` / `.dylib` 文件或混淆脚本**。
3. **收紧 `allowed-tools` 与审批红线**：纯写作、分析、格式整理类 Skill 严禁授予无审批 Shell 权限；涉及读写代码或网络请求的 Skill，把高危命令和密钥目录访问拦截留在确定性 Hook 与审批层，不靠 Skill 文字自觉遵守。
4. **在隔离沙箱里执行不可信脚本**：参考主书《审批与沙箱》与云端 Harness Runtime 的实践，让带代码执行能力的 Skill 运行在独立容器或 MicroVM 内，配合域名白名单控制网络出口，确保即便单个 Skill 失陷，爆炸半径也碰不到宿主机凭据。

> **与主书联动**：想看 Skill 与 MCP 工具在单轮对话里如何进入上下文生命周期，可回看主书第一部分 [MCP、Skill 与工具生命周期](../concepts/mcp-skill-tool-lifecycle.md)；想补齐执行层隔离方案，可对照 [审批与沙箱](../concepts/approval-vs-sandbox.md) 与 [沙箱隔离执行](../concepts/sandbox-execution.md)。

## 一手来源台账

- Anthropic, [Donating Agent Skills to the Agentic AI Foundation](https://www.anthropic.com/news/donating-agent-skills-to-the-agentic-ai-foundation) (2026-10-22)
- Agent Skills Open Standard, [Overview](https://agentskills.io/home) & [Specification](https://agentskills.io/specification)
- AWS, [Claude Managed Agents for Amazon Bedrock is now available in preview](https://aws.amazon.com/about-aws/whats-new/2026/12/claude-managed-agents-amazon-bedrock-preview/) (2026-12-01)
- OpenAI Help Center, [Custom GPT Retirement and Migration FAQ](https://help.openai.com/en/articles/20001519-custom-gpt-retirement-and-migration-faq) & [GPTs in ChatGPT](https://help.openai.com/en/articles/8554407-gpts-in-chatgpt) (updated 2026-12)
- 实证复盘：[Anthropic Says Stop Building AI Agents. Here's What That Actually Means, Tested on 63 Skills](https://medium.com/@reactbd/anthropic-says-stop-building-ai-agents-heres-what-that-actually-means-tested-on-63-skills-920c2ae41089) (2026-12-05)
- 供应链安全实证：Snyk [ToxicSkills Study](https://snyk.io/blog/toxicskills-malicious-ai-agent-skills-clawhub/) (2026-02-05)、AIR Security [TrojanPony](https://www.air.security/blog-posts/trojanpony) (2026-11-26) & Broadcom / Symantec [Protection Bulletin](https://www.broadcom.com/support/security-center/protection-bulletin/trojanpony-malicious-ai-coding-skills-deliver-mopsstealer) (2026-11-27)
