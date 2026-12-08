"""Build the pass@k vs pass^k multi-turn reliability comparison diagram."""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from diagram_style import Scene, INK, MUTED

BLUE, PURPLE, GREEN, AMBER, RED = "#3478e5", "#7c52e0", "#289e62", "#d97706", "#c0563b"


def main() -> None:
    d = Scene()
    d.text("title", "pass@1 与 pass^k：为什么“跑通一次”不等于“上线可用”", 28, 22, 1100, 31, INK, 6)
    d.text("subtitle", "同样一个 4 步任务，单步偶发抖动在多次连续运行后会被指数放大；护栏与回执校验决定曲线能稳在哪里", 28, 64, 1100, 20, MUTED)

    # Left Card: pass@k (Optimistic / Demo)
    d.box("left-box", 28, 114, 534, 224, AMBER, "#fff8eb")
    d.text("left-tag", "指标 A：pass@k（只要 k 次里成功 1 次就算过）", 48, 132, 494, 21, AMBER)
    d.text("left-h", "适合做能力上限摸底，却会掩盖真实稳定性", 48, 166, 494, 20, INK)
    d.text(
        "left-b",
        "• 定义：1 - (1 - p)^k\n• 若单轮完整任务成功率 p = 70%：\n  - pass@1 = 70%（演示时十次能成七次）\n  - pass@3 = 97.3%（多试三次几乎必过）\n• 盲区：用户真实使用时只给一次机会，不会重抽三次",
        48,
        202,
        494,
        20,
        MUTED,
    )

    # Right Card: pass^k (Production / Consistency)
    d.box("right-box", 594, 114, 534, 224, RED, "#fdf2f0")
    d.text("right-tag", "指标 B：pass^k（连续 k 次全部稳定通过才算过）", 614, 132, 494, 21, RED)
    d.text("right-h", "决定真实用户体感与生产 SLA 的一致性尺子", 614, 166, 494, 20, INK)
    d.text(
        "right-b",
        "• 定义：p^k（4 步串联时先受每步准确率乘积约束）\n• 若单轮完整任务成功率 p = 70%：\n  - pass^1 = 70.0%\n  - pass^3 = 34.3%（连续跑三遍只剩三分之一稳）\n  - pass^5 = 16.8%（长链几乎必然翻车）",
        614,
        202,
        494,
        20,
        MUTED,
    )

    # Bottom Engineering Lever Box
    d.box("bot-box", 28, 376, 1100, 178, GREEN, "#ebfaf2")
    d.text("bot-tag", "工程解药：怎样把 pass^5 从 16.8% 拉升到 85%+？", 48, 394, 1060, 21, GREEN)
    d.text(
        "bot-c1",
        "① 缩小单步自由度\n用确定性工作流锁死固定步骤\n减少模型每步自由发挥的分支",
        48,
        432,
        330,
        20,
        INK,
    )
    d.text(
        "bot-c2",
        "② 加上 Schema 与护栏拦截\n格式或参数越界在工具前当场纠错\n不把脏状态带进后续步骤",
        412,
        432,
        340,
        20,
        INK,
    )
    d.text(
        "bot-c3",
        "③ 终态断言回归测试\n每次改提示词或换模型跑同一套夹具\n用 pass^k 下限守住发布门槛",
        780,
        432,
        330,
        20,
        INK,
    )

    d.arrow("arr-l-b", [(295, 338), (295, 376)], AMBER)
    d.arrow("arr-r-b", [(861, 338), (861, 376)], RED)

    for element in d.elements:
        if element["type"] in {"rectangle", "arrow"}:
            element["roughness"] = 1
        if element["type"] == "arrow":
            element["strokeWidth"] = 3

    d.save(ROOT / "figures/eval-pass-k/scene.excalidraw")


if __name__ == "__main__":
    main()
