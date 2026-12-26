"""Build the Harness Engineering deterministic guardrails feedback loop diagram."""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from diagram_style import Scene, INK, MUTED

BLUE, PURPLE, GREEN, AMBER, RED = "#3478e5", "#7c52e0", "#289e62", "#d97706", "#c0563b"


def main() -> None:
    d = Scene()
    d.text("title", "Harness Engineering：用确定性门禁替代口头提示", 28, 22, 1140, 31, INK, 6)
    d.text("subtitle", "只靠提示词提醒挡不住长程漂移；可靠工程系统把规则写成可自动执行的闭环门禁", 28, 64, 1140, 21, MUTED)

    d.box("agent-box", 28, 126, 236, 152, BLUE, "#eef5ff")
    d.text("agent-tag", "Agent 产出改动", 46, 144, 200, 21, BLUE)
    d.text("agent-b", "• 编写代码 / 文档\n• 提议工具调用\n• 生成结构化草稿", 46, 180, 200, 21, INK)

    d.box("g1-box", 324, 116, 256, 172, AMBER, "#fff8eb")
    d.text("g1-tag", "① 静态与契约门禁", 342, 134, 220, 21, AMBER)
    d.text("g1-b", "• Typecheck / Lint\n• JSON Schema 校验\n• 禁用接口与格式红线", 342, 170, 220, 21, INK)

    d.box("g2-box", 640, 116, 256, 172, PURPLE, "#f5f0ff")
    d.text("g2-tag", "② 沙箱确定性测试", 658, 134, 220, 21, PURPLE)
    d.text("g2-b", "• 单元测试与回归集\n• 端到端状态断言\n• 外部副作用隔离", 658, 170, 220, 21, INK)

    d.box("g3-box", 956, 116, 252, 172, RED, "#fdf2f0")
    d.text("g3-tag", "③ 边界与成本熔断", 974, 134, 216, 21, RED)
    d.text("g3-b", "• 路径 / 权限白名单\n• 密钥与敏感信息扫描\n• 步数与 Token 上限", 974, 170, 216, 21, INK)

    d.arrow("arr-a-g1", [(264, 202), (324, 202)], BLUE)
    d.arrow("arr-g1-g2", [(580, 202), (640, 202)], AMBER)
    d.arrow("arr-g2-g3", [(896, 202), (956, 202)], PURPLE)

    d.box("fb-box", 28, 372, 552, 148, RED, "#fdf2f0")
    d.text("fb-tag", "门禁拦截 → 精确错误回灌（不靠猜）", 48, 390, 512, 21, RED)
    d.text(
        "fb-b",
        "• 返回具体报错行号、失败用例名与违规规则编号\n• 限定自动修复轮次；连续失败立即暂停转人工接管\n• 把反复踩坑的失败样本沉淀为新的静态规则或单测",
        48,
        426,
        512,
        21,
        INK,
    )

    d.box("ok-box", 640, 372, 568, 148, GREEN, "#ebfaf2")
    d.text("ok-tag", "④ 全绿交付与定期熵清扫", 660, 390, 528, 21, GREEN)
    d.text(
        "ok-b",
        "• 三道门禁全绿 → 进入人工预览或合入主干\n• 定期清扫过时规则、冗余脚本与死代码，防文档腐化\n• 每次线上事故后补一道确定性护栏，持续抬高下限",
        660,
        426,
        528,
        21,
        INK,
    )

    d.arrow("arr-g1-fb", [(452, 288), (452, 372)], RED)
    d.elements[-1]["strokeStyle"] = "dashed"
    d.text("lbl-g1-fb", "任一门禁失败", 466, 316, 150, 21, RED)

    d.arrow("arr-fb-agent", [(146, 372), (146, 278)], RED)
    d.elements[-1]["strokeStyle"] = "dashed"
    d.text("lbl-fb-agent", "回灌修复", 160, 316, 110, 21, RED)

    d.arrow("arr-g3-ok", [(1082, 288), (1082, 372)], GREEN)
    d.text("lbl-g3-ok", "全部通过", 1096, 316, 100, 21, GREEN)

    for element in d.elements:
        if element["type"] in {"rectangle", "arrow"}:
            element["roughness"] = 1
        if element["type"] == "arrow":
            element["strokeWidth"] = 3

    d.save(ROOT / "figures/harness-engineering-loop/scene.excalidraw")


if __name__ == "__main__":
    main()
