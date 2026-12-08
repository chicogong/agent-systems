"""Build the layered Guardrails defense-in-depth diagram."""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from diagram_style import Scene, INK, MUTED

BLUE, PURPLE, GREEN, AMBER, RED = "#3478e5", "#7c52e0", "#289e62", "#d97706", "#c0563b"


def main() -> None:
    d = Scene()
    d.text("title", "分层护栏（Guardrails）：在模型推理前后与工具边界设防", 28, 22, 1120, 31, INK, 6)
    d.text("subtitle", "只靠系统提示叮嘱“不要泄露数据”随时会被绕过；可靠系统用四道独立闸门拦截越界", 28, 64, 1120, 21, MUTED)

    # Input source
    d.box("in-box", 28, 122, 236, 150, BLUE, "#eef5ff")
    d.text("in-tag", "用户输入与外部材料", 44, 138, 204, 21, BLUE)
    d.text("in-b", "• 对话请求\n• 检索网页 / 邮件\n• 历史会话记忆", 44, 174, 204, 21, INK)

    # Gate 1: Input Guardrails
    d.box("g1-box", 322, 112, 260, 170, AMBER, "#fff8eb")
    d.text("g1-tag", "① 输入安全护栏", 340, 128, 224, 21, AMBER)
    d.text("g1-b", "• 主题与越界分类器\n• 提示注入特征检测\n• 正则 / 长度确定性拦截", 340, 164, 224, 21, INK)

    # Model Core
    d.box("llm-box", 640, 122, 220, 150, PURPLE, "#f5f0ff")
    d.text("llm-tag", "② 模型推理提案", 658, 138, 184, 21, PURPLE)
    d.text("llm-b", "• 仅生成文本提案\n• 提议工具调用\n• 不直接碰外部世界", 658, 174, 184, 21, INK)

    # Gate 2: Tool Risk & Sandbox
    d.box("g2-box", 918, 112, 260, 170, RED, "#fdf2f0")
    d.text("g2-tag", "③ 工具风险分级闸口", 936, 128, 224, 21, RED)
    d.text("g2-b", "• 低风险（只读）：直通\n• 中高风险（写入/外发）：\n  强制人工确认或沙箱隔离", 936, 164, 224, 21, INK)

    # Arrows top row
    d.arrow("arr-in-g1", [(264, 196), (322, 196)], BLUE)
    d.arrow("arr-g1-llm", [(582, 196), (640, 196)], AMBER)
    d.arrow("arr-llm-g2", [(860, 196), (918, 196)], PURPLE)

    # Gate 3: Output Validation (Bottom Right -> Center)
    d.box("g3-box", 640, 354, 538, 152, GREEN, "#ebfaf2")
    d.text("g3-tag", "④ 输出结构与合规校验（Schema + PII + 引用核对）", 660, 372, 498, 21, GREEN)
    d.text(
        "g3-b",
        "• JSON Schema 校验：缺字段立即退回重生成\n• PII 与凭据脱敏：拦截身份证、密钥与内部路径外泄\n• 证据出处核对：未命中工具回执一律标待查",
        660,
        408,
        498,
        21,
        INK,
    )

    # Arrow from Tool/Model down to Gate 3
    d.arrow("arr-g2-g3", [(1048, 282), (1048, 354)], RED)
    d.text("lbl-g2-g3", "工具回执与草稿", 1060, 308, 140, 21, RED)
    d.arrow("arr-llm-g3", [(750, 272), (750, 354)], PURPLE)
    d.text("lbl-llm-g3", "直接回复草稿", 762, 308, 130, 21, PURPLE)

    # Output / Block box (Bottom Left)
    d.box("out-box", 28, 354, 520, 152, BLUE, "#eef5ff")
    d.text("out-tag", "安全交付或确定性拒止", 48, 372, 480, 21, BLUE)
    d.text(
        "out-b",
        "• 校验全绿 → 向用户交付结构化结果\n• 输入/工具/输出任一闸门拦截 → 拒绝执行或转人工接管\n• 全程记录触发规则与命中原因，供回归评测复盘",
        48,
        408,
        480,
        21,
        INK,
    )

    # Arrows to Output / Block
    d.arrow("arr-g3-out", [(640, 430), (548, 430)], GREEN)
    d.text("lbl-g3-out", "通过校验", 554, 396, 86, 21, GREEN)
    d.arrow("arr-g1-block", [(452, 282), (452, 354)], RED)
    d.elements[-1]["strokeStyle"] = "dashed"
    d.text("lbl-g1-block", "越界直接拦截（不进模型）", 232, 308, 214, 21, RED)

    for element in d.elements:
        if element["type"] in {"rectangle", "arrow"}:
            element["roughness"] = 1
        if element["type"] == "arrow":
            element["strokeWidth"] = 3

    d.save(ROOT / "figures/guardrails-layers/scene.excalidraw")


if __name__ == "__main__":
    main()
