"""Build the Subagent / Fork / Git Worktree isolation modes comparison diagram."""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from diagram_style import Scene, INK, MUTED

BLUE, PURPLE, GREEN, AMBER, RED = "#3478e5", "#7c52e0", "#289e62", "#d97706", "#c0563b"


def main() -> None:
    d = Scene()
    d.text("title", "多 Agent 隔离三档位：Subagent · Fork · Git Worktree", 28, 22, 1040, 31, INK, 6)
    d.text("subtitle", "不是所有并行任务都要开重量级隔离；按上下文复用、KV 缓存与写文件冲突风险选型", 28, 64, 1040, 21, MUTED)

    d.box("orch-box", 280, 116, 640, 96, INK, "#f4f6fa")
    d.text("orch-tag", "主会话 Orchestrator（拆解任务 · 汇总结果）", 304, 134, 592, 21, INK)
    d.text("orch-b", "按子任务是否需要历史上下文、是否修改本地文件决定派发档位", 304, 170, 592, 19, MUTED)

    d.box("c1-box", 12, 286, 338, 330, BLUE, "#eef5ff")
    d.text("c1-tag", "① Subagent\n（独立上下文窗口）", 32, 302, 300, 21, BLUE)
    d.text(
        "c1-b",
        "• 上下文：全新空白窗口，\n  仅传摘要\n• KV 缓存：不共享\n  主会话前缀\n• 文件边界：默认只读\n  或共享目录\n• 典型场景：多源调研、\n  并行核查\n• 风险点：交接摘要\n  漏信息易返工",
        32,
        366,
        300,
        19,
        INK,
    )

    d.box("c2-box", 372, 286, 338, 330, PURPLE, "#f5f0ff")
    d.text("c2-tag", "② Fork\n（前缀共享分支）", 392, 302, 300, 21, PURPLE)
    d.text(
        "c2-b",
        "• 上下文：继承主会话\n  完整前缀\n• KV 缓存：命中共享\n  前缀，省成本\n• 文件边界：仍共享\n  同一工作目录\n• 典型场景：同背景\n  多方案并行探索\n• 风险点：并行写同一\n  文件会互覆盖",
        392,
        366,
        300,
        19,
        INK,
    )

    d.box("c3-box", 732, 286, 338, 330, AMBER, "#fff8eb")
    d.text("c3-tag", "③ Git Worktree\n（物理目录隔离）", 752, 302, 300, 21, AMBER)
    d.text(
        "c3-b",
        "• 上下文：按需独立或\n  继承任务卡\n• KV 缓存：以独立\n  任务边界为主\n• 文件边界：独立分支\n  + 独立目录\n• 典型场景：多 Agent\n  并行改代码\n• 风险点：合入前须\n  统一跑集成验收",
        752,
        366,
        300,
        19,
        INK,
    )

    d.arrow("arr-o-1", [(450, 212), (181, 286)], BLUE)
    d.text("lbl-o-1", "低耦合只读", 150, 224, 120, 19, BLUE)

    d.arrow("arr-o-2", [(600, 212), (541, 286)], PURPLE)
    d.text("lbl-o-2", "重用前缀缓存", 584, 232, 130, 19, PURPLE)

    d.arrow("arr-o-3", [(750, 212), (901, 286)], AMBER)
    d.text("lbl-o-3", "并行写代码", 850, 224, 120, 19, AMBER)

    d.box("rule-box", 12, 640, 1058, 104, GREEN, "#ebfaf2")
    d.text(
        "rule-t",
        "选型口诀：只读调研拆解用 Subagent  ·  同上下文多路探索用 Fork\n只要并行改代码，一律上 Git Worktree",
        36,
        664,
        1010,
        21,
        GREEN,
    )

    for element in d.elements:
        if element["type"] in {"rectangle", "arrow"}:
            element["roughness"] = 1
        if element["type"] == "arrow":
            element["strokeWidth"] = 3

    d.save(ROOT / "figures/subagent-isolation-modes/scene.excalidraw")


if __name__ == "__main__":
    main()
