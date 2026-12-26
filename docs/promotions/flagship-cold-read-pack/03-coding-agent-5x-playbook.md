# 把 Coding Agent 用出 5 倍效率：100 行仓库地图、机械验证闭环与可以扔掉的 5 个旧习惯

> 本文提炼自开源技术书《图解 Agent 系统》（在线阅读：`https://books.aimake.cc`），不绑定特定工具，适用于 Claude Code、Google Antigravity 与 OpenAI Codex 等主流编码代理。

同样在用前沿 Coding Agent，有人觉得“越改越乱”，有人每天稳定合入 3–5 个高质量 PR。拉开差距的不是 Prompt 咒语，而是是否切换到了 **Harness 工程工作法**。

> 配图建议：插入 `figures/col-dev-harness-flywheel/diagram.svg`。

## 1. 把仓库约定压进 100 行以内的“短地图”

超过千行的巨型 `AGENTS.md` 既占窗口又很快过时。只放三类信息，详细文档放 `docs/` 按需读取：

```markdown
# AGENTS.md（控制在 100 行内）
## 验收命令
- 类型检查：`pnpm typecheck`
- 单测：`pnpm test:unit`
- 构建：`pnpm build`

## 目录地图（按需阅读）
- 架构分层：`docs/architecture.md`
- 已知坑点：`docs/pitfalls.md`

## 绝对红线（配合 Hook 机械执行）
- 禁止修改 `generated/` 与 `.env*`
- 禁止通过删除或放宽旧断言让测试变绿
```

## 2. 用 Hook 和“自带修复指令的 Linter”取代口头叮嘱

- `PreToolUse` 拦住越界路径写入；
- `PostToolUse` 自动格式化；
- `Stop` 钩子强制跑完类型检查与快速单测；
- 自定义架构 Linter 报错时，直接把**正确的修复写法打进 stderr**，让报错本身成为下一轮精准上下文。

## 3. 按任务复杂度选隔离粒度（别一上来就重型多 Agent）

| 场景 | 推荐模式 | 原因 |
| --- | --- | --- |
| 几分钟局部修 Bug | 单会话 Local | 零切换成本 |
| 翻查 20+ 文件调用链 | 只读 Subagent | 把搜索噪音锁死在子窗口 |
| 顺手补单测 / 查旁枝问题 | 共享缓存 Fork / `/btw` | 复用主会话前缀缓存 |
| 并行推进 2–3 条独立需求 | Git Worktree 并行 | OS 级目录与依赖隔离 |
| 支付/权限等高危改动 | 独立 `@verifier` + 人工审测试 Diff | 防止同源盲区与放宽断言 |

## 4. 现在就可以放心扔掉的 5 个旧习惯

1. 停止写上千行没人维护的巨型规则文件；
2. 停止手把手教强模型每一步怎么思考，把精力转向写清 Spec 与验收标准；
3. 停止往会话里挂几十个用不上的 MCP 工具；
4. 停止只审实现 Diff、不审测试 Diff；
5. 停止把所有简单任务都塞进重型多 Agent 框架。

---

**延伸阅读与冷读反馈**
完整图文版与 7 个无 API Key 可跑机制小实验见：`https://books.aimake.cc`
欢迎到开源仓库 Issue #4 留下你的冷读反馈与一线提效技巧。
