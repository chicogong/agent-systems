# 多 Agent 隔离三档位：Subagent · Fork · Git Worktree

[返回任务委派与交接章节](../../docs/concepts/delegation-and-handoff.md) · [图源](scene.excalidraw) · [原尺寸 SVG（手机可放大）](diagram.svg) · [PNG](preview.png)

并行多 Agent 协作的成本与稳定性取决于隔离粒度：

1. **① Subagent（独立上下文窗口）**：启动空白上下文窗口，只接收结构化任务摘要，不污染主会话，适合只读多源调研与独立核查。
2. **② Fork（前缀共享分支）**：共享主会话前半段对话与 KV Prefix Cache，降低多路探索的输入 Token 成本，但不隔离本地文件系统，不适合并行改同一批文件。
3. **③ Git Worktree（物理目录隔离）**：为每个并发修改任务分配独立分支与工作目录，彻底杜绝文件互相覆盖，是并行改代码与多分支验收的标准做法。

## 生成与核验

`build.py` 生成原生 `scene.excalidraw`，再由 `excalidraw-agent` 原生导出 `diagram.svg` 与 4× `preview.png`。
