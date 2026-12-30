# 拆解 OpenAI Codex Harness：开放 `app-server` 协议、临时可观测栈与后台熵减 Agent

> **版本锚点**：2026-12-09（基于 OpenAI 2026 年 2 月 Harness Engineering 复盘与 8 月 Codex Platform 开放架构文档）
> **前置主书**：主书第二部分 [Codex 源码导读](../systems/codex/README.md) 已经带读过它的审批与沙箱源码，本篇聚焦它在 2026 年升级为完整工程体系与开放平台的四个核心设计。

<ColumnAudio src="/audio/columns/codex-open-harness-and-entropy.mp3" title="本篇音频导读" duration="01:13" summary="1 分钟速览百行 AGENTS.md 地图、开放协议与后台熵减 Agent" />

## 百万行零手写代码实验，真正值得学的不是“省了人工”

2026 年 2 月 11 日，OpenAI 的 Ryan Lopopolo 发表了 [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/)，披露了一个持续五个月的极端实验：从空仓库起步，团队从 3 人扩到 7 人，**一行代码不手写**，全部交给 Codex 生成并维护，最终在生产仓库里交付了约 **100 万行代码、约 1,500 个 PR**，人均每天合入 **3.5 个 PR**（[架构深度复盘](https://medium.com/jin-system-architect/harness-engineering-an-architects-deep-dive-into-agent-first-software-development-ba5a39e1a7a6)）。

很多人只记住了“10 倍提速”，却漏掉了这篇复盘真正硬核的结论：**当代码生成几乎免费后，工程瓶颈并没有消失，而是全部转移到了“约束代码生成器的宿主系统”上。** 团队工程师绝大部分时间不再写业务代码，而是在修仓库的导航地图、机械约束和自动清理管道。

![OpenAI Codex 开放 Harness 与后台熵减闭环图](../../figures/col-codex-entropy-loop/diagram.svg)

## 设计一：把仓库本身建造成“对 Agent 可读的唯一真相源”

OpenAI 团队在实验早期踩过一个几乎所有团队都会踩的坑：把所有规范、架构说明和踩坑史全塞进一个巨型 `AGENTS.md`。结果文件越写越长，既吃掉了宝贵的任务上下文，又在几周内迅速腐烂过时。

后来他们立了一条很硬的规矩：**对 Agent 而言，上下文里够不到的知识等于不存在**（藏在 Slack 聊天记录、飞书文档或某人脑子里的约定，Agent 永远看不见）。解决方式不是把所有规则堆进单个大文件，而是拆成三件套（[OpenAI Harness 梳理](https://www.nxcode.io/resources/news/harness-engineering-complete-guide-ai-agent-codex-2026)）：

1. **百行索引地图**：把 `AGENTS.md` 压到约 100 行，只当目录索引，指向仓库内结构化的 `docs/`（设计文档、执行计划、产品规格、参考手册）。
2. **执行计划进仓库**：把任务的阶段进度与决策日志直接提交到仓库，让新会话能无缝接力。
3. **CI 护航文档新鲜度**：用 Linter 和 CI 定期检查文档交叉引用和时效，不让文档变成没人维护的废纸。

## 设计二：自定义 Linter 的报错信息自带“修复指南”

怎么防止 Agent 在高速产码时把架构改乱？OpenAI 没有指望在提示词里反复叮嘱“请注意代码分层”，而是用机械约束把红线焊死：

- **严格的单向依赖分层**：每个业务域内强制 `Types → Config → Repo → Service → Runtime → UI` 单向依赖，所有横切关注点（鉴权、埋点、特性开关等）只能通过统一的 `Providers` 接口进入。
- **把报错信息写给 Agent 读**：团队用 Codex 自己写了一批自定义 Linter 和架构结构测试，最妙的细节在于**每条报错 stderr 里都直接写明“正确改法是什么”**。一旦 Agent 写错 import，构建立刻失败，而报错信息本身就成了下一轮最精准的修复上下文，无需人类介入（[OpenAI Harness 梳理](https://www.nxcode.io/resources/news/harness-engineering-complete-guide-ai-agent-codex-2026)）。下面这段最小 Python 脚本演示了“自带修复指引的架构 Linter”（直接 `python3 check_layers.py` 即可验证）：

```python
# check_layers.py — 单向依赖 Linter（报错 stderr 直接给出修复指令）
import sys

LAYERS = ["types", "config", "repo", "service", "runtime", "ui"]

def check_import(src_layer: str, dst_layer: str) -> int:
    if LAYERS.index(dst_layer) > LAYERS.index(src_layer):
        print(
            f"[ARCH-001] {src_layer} cannot import {dst_layer}. "
            f"Fix: move shared types to '{LAYERS[0]}/' or inject via 'providers/'.",
            file=sys.stderr,
        )
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(check_import("repo", "ui"))
```
- **每条 Worktree 配临时可观测栈**：为了让 Agent 能自己复现和验证 Bug，团队给每个 Git worktree 挂载了一套用完即毁的可观测栈，让 Codex 能直接用 LogQL 和 PromQL 查日志与指标，并通过 Chrome DevTools Protocol（CDP）抓 DOM 快照和页面截图完成端到端验收。

## 设计三：用后台“熵减 Agent”替代“每周五花 20% 工作时间清理 AI 垃圾代码”

当每天合入几十个 AI 生成的 PR，即便每个 PR 都过了单测和 Linter，代码库依然会慢慢变胖：废弃函数没人删、命名风格悄悄漂移、旧文档与新实现脱节。

实验初期，OpenAI 团队每周五要专门抽出 **20% 的工作时间** 人工清理这些所谓的“AI slop”。后来他们发现这根本扩展不了，于是换了一种从机制上兜底的解法（[AIEngg 复盘](https://aiengg.dev/blog/harness-engineering)）：

- 把团队的代码品味写进仓库里的“黄金原则（golden principles）”；
- 让后台定时运行的 Codex 清理任务持续扫描全仓，对照这些原则自动发起**极小粒度的重构 PR**；
- 每个重构 PR 变动克制，人类通常不到一分钟就能审完合入，把“定期大扫除”变成了持续的后台垃圾回收（GC）。

## 设计四：把开源 Harness 拆成三层接入协议（`exec` / SDK / `app-server`）

2026 年 8 月 19 日，OpenAI 在 [Codex as a platform: build on the open agent harness](https://developers.openai.com/blog/codex-as-a-platform) 中把 Codex 背后的整套开源执行层抽象成三种集成形态，让产品团队不必被迫把所有交互都塞进一个通用聊天框：

- **`codex exec`**：面向脚本、CI 流水线和一次性后台任务，跑完受控闭环后返回结构化输出。
- **Codex SDK**：面向应用代码，提供启动、恢复和流式订阅任务的标准编程接口。
- **`Codex app-server`**：面向要把 Agent 深度嵌进自家产品的团队。宿主应用通过公开客户端协议连接本地 Codex 进程，自由保留自己的看板、编辑器、队列和审批界面，同时把会话线程、工具调用、沙箱与审批请求交给开源 Harness 托管。

这和 Anthropic 的 Managed Agents、Google 的 Antigravity SDK 形成了清晰呼应：**截至 2026 年 12 月，顶级 Agent 正在集体从“聊天软件”下沉为“可嵌入、可审计、可替换模型与外壳的标准化执行底座”。**

## 一手来源台账

- OpenAI Engineering, [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/) (2026-02-11)
- OpenAI Developers, [Codex as a platform: build on the open agent harness](https://developers.openai.com/blog/codex-as-a-platform) (2026-08-19) & [openai/codex GitHub 仓库](https://github.com/openai/codex)
- 工程拆解与社区讨论：[OpenAI 百万行实验架构复盘](https://medium.com/jin-system-architect/harness-engineering-an-architects-deep-dive-into-agent-first-software-development-ba5a39e1a7a6) (2026-06-05)、[AIEngg 熵减机制梳理](https://aiengg.dev/blog/harness-engineering) (2026-10-23)、[NxCode Harness 完整指南](https://www.nxcode.io/resources/news/harness-engineering-complete-guide-ai-agent-codex-2026)、[Hacker News 讨论串](https://news.ycombinator.com/item?id=48416264)
