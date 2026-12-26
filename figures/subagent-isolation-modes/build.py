"""Build the Subagent / Fork / Git Worktree isolation modes comparison diagram."""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from diagram_style import Scene, INK, MUTED

BLUE, PURPLE, GREEN, AMBER, RED = "#3478e5", "#7c52e0", "#289e62", "#d97706", "#c0563b"


def main() -> None:
    d = Scene()
    d.text("title", "多 Agent 隔离三档位：Subagent · Fork · Git Worktree", 28, 22, 1140, 31, INK, 6)
    d.text("subtitle", "不是所有并行任务都要开重量级隔离；按上下文复用、KV 缓存与写文件冲突风险选型", 28, 64, 1140, 21, MUTED)

    d.box("orch-box", 320, 116, 560, 96, INK, "#f4f6fa")
    d.text("orch-tag", "主会话 Orchestrator（拆解任务 · 汇总结果）", 344, 134, 512, 21, INK)
    d.text("orch-b", "按子任务是否需要历史上下文、是否修改本地文件决定派发档位", 344, 170, 512, 19, MUTED)

    d.box("c1-box", 28, 286, 364, 254, BLUE, "#eef5ff")
    d.text("c1-tag", "① Subagent（独立上下文窗口）", 48, 304, 324, 21, BLUE)
    d.text(
        "c1-b",
        "• 上下文：全新空白窗口，仅传摘要\n• KV 缓存：不共享主会话前缀\n• 文件边界：默认只读或共享目录\n• 典型场景：多源调研、并行核查\n• 风险点：交接摘要漏信息易返工",
        48,
        344,
        324,
        20,
        INK,
    )

    d.box("c2-box", 418, 286, 364, 254, PURPLE, "#f5f0ff")
    d.text("c2-tag", "② Fork（前缀共享分支）", 438, 304, 324, 21, PURPLE)
    d.text(
        "c2-b",
        "• 上下文：继承主会话完整前缀\n• KV 缓存：命中共享前缀，省成本\n• 文件边界：仍共享同一工作目录\n• 典型场景：同背景多方案并行探索\n• 风险点：并行写同一文件会互覆盖",
        438,
        344,
        324,
        20,
        INK,
    )

    d.box("c3-box", 808, 286, 392, 254, AMBER, "#fff8eb")
    d.text("c3-tag", "③ Git Worktree（物理目录隔离）", 828, 304, 352, 21, AMBER)
    d.text(
        "c3-b",
        "• 上下文：按需独立或继承任务卡\n• KV 缓存：以独立任务边界为主\n• 文件边界：独立分支 + 独立目录\n• 典型场景：多 Agent 并行改代码\n• 风险点：合入前须统一跑集成验收",
        828,
        344,
        352,
        20,
        INK,
    )

    d.arrow("arr-o-1", [(450, 212), (210, 286)], BLUE)
    d.text("lbl-o-1", "低耦合只读", 204, 224, 120, 19, BLUE)

    d.arrow("arr-o-2", [(600, 212), (600, 286)], PURPLE)
    d.text("lbl-o-2", "重用前缀缓存", 614, 232, 130, 19, PURPLE)

    d.arrow("arr-o-3", [(750, 212), (1004, 286)], AMBER)
    d.text("lbl-o-3", "并行写代码", 904, 224, 120, 19, AMBER)

    d.box("rule-box", 28, 580, 1172, 74, GREEN, "#ebfaf2")
    d.text(
        "rule-t",
        "选型口诀：只读调研拆解用 Subagent  ·  同上下文多路探索用 Fork  ·  只要并行改代码，一律上 Git Worktree",
        52,
        604,
        1124,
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
