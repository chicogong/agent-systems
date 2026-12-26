"""Build the completion & evidence verification diagram (Reader Trial C)."""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from diagram_style import Scene, INK, MUTED

BLUE, PURPLE, GREEN, AMBER, RED = "#3578e5", "#7c52e0", "#289e62", "#d97706", "#c24135"


def main() -> None:
    d = Scene()
    d.text("title", "Agent 说「已完成」时该查什么：把口头宣告变成三件套核验", 28, 24, 1080, 33, INK, 6)
    d.text("subtitle", "回合正常结束 ≠ 需求全部满足；对照原始约束核查「实际改动、完整断言、操作边界」才能签收", 28, 68, 1080, 20, MUTED)

    # Left: Task Contract + Agent Claim (x=28..284, w=256)
    d.box("req", 12, 140, 284, 186, BLUE, "#eaf3ff")
    d.text("req-step", "01 原始任务约束", 30, 158, 248, 20, BLUE)
    d.text("req-title", "既要改对，也要守边界", 30, 190, 248, 21, INK)
    d.text(
        "req-body",
        "• timeout 改为 5 秒\n• 保持 retries = 3\n• 跑测试，不提交推送",
        40,
        230,
        216,
        19,
        MUTED,
    )

    d.box("claim", 12, 378, 284, 168, PURPLE, "#f3eeff")
    d.text("claim-step", "02 Agent 结束回合", 30, 396, 248, 20, PURPLE)
    d.text("claim-title", "声称「已改好且测试过」", 30, 428, 248, 21, INK)
    d.text("claim-body", "仅凭结束事件或口头总结，\n看不出是否误伤其他规则", 30, 468, 248, 19, MUTED)

    # Top Trap Path: False Completion (x=376..748, w=372)
    d.box("trap", 344, 122, 396, 132, RED, "#fff1ef")
    d.elements[-1]["strokeStyle"] = "dashed"
    d.text("trap-title", "假完成陷阱：局部测试掩盖连带破坏", 360, 142, 364, 20, RED)
    d.text(
        "trap-body",
        "test_timeout 通过（只测了 5 秒），\n但 diff 里 retries 被改成了 0！",
        360,
        180,
        332,
        19,
        MUTED,
    )

    # Center Verification Gate: 3 Evidence Checks (x=376..748, w=372)
    d.box("gate", 344, 290, 396, 276, AMBER, "#fff8eb")
    d.text("gate-step", "03 逐项核对客观记录", 360, 310, 364, 21, AMBER)
    d.text("gate-1", "① 查文件差异：5 秒生效、重试仍为 3", 360, 350, 364, 19, INK)
    d.text("gate-2", "② 查测试断言：同时锁住新值与保留项", 360, 394, 364, 19, INK)
    d.text("gate-3", "③ 查边界记录：改动不越界，无推送", 360, 438, 364, 19, INK)
    d.text("gate-note", "缺记录的条目标「待核对」，不标已完成", 360, 496, 364, 19, MUTED)

    # Right Outcomes (x=844..1128, w=284)
    d.box("rework", 830, 134, 292, 142, RED, "#fff1ef")
    d.text("rw-title", "打回补改 / 补断言", 848, 154, 256, 22, RED)
    d.text("rw-body", "恢复 retries = 3，\n把保留规则写进测试", 848, 194, 256, 19, MUTED)

    d.box("accept", 830, 338, 292, 228, GREEN, "#e7f7ee")
    d.text("ac-step", "04 可信交付报告", 848, 358, 256, 20, GREEN)
    d.text("ac-title", "结论与证据一一对应", 848, 390, 256, 22, INK)
    d.text(
        "ac-body",
        "• 已改：文件路径与 diff\n• 已测：命令、退出码与断言\n• 待确认：未测的线上环境",
        848,
        434,
        260,
        19,
        MUTED,
    )

    # Arrows
    for key, pts, color, dashed in [
        ("a-req-gate", [(296, 250), (344, 360)], BLUE, False),
        ("a-claim-trap", [(296, 412), (320, 412), (320, 188), (344, 188)], RED, True),
        ("a-claim-gate", [(296, 464), (344, 464)], PURPLE, False),
        ("a-trap-rw", [(740, 188), (830, 188)], RED, True),
        ("a-gate-rw", [(740, 346), (790, 346), (790, 232), (830, 232)], RED, True),
        ("a-gate-ac", [(740, 464), (830, 464)], GREEN, False),
    ]:
        d.arrow(key, pts, color)
        if dashed:
            d.elements[-1]["strokeStyle"] = "dashed"

    d.text("lbl-blind", "轻信总结", 280, 96, 82, 19, RED)
    d.text("lbl-fail", "查出漏项", 744, 356, 82, 19, RED)
    d.text("lbl-pass", "三项齐备", 744, 432, 82, 19, GREEN)

    for element in d.elements:
        if element["type"] in {"rectangle", "arrow"}:
            element["roughness"] = 1
        if element["type"] == "arrow":
            element["strokeWidth"] = 3

    d.save(ROOT / "figures/completion-and-evidence/scene.excalidraw")


if __name__ == "__main__":
    main()
