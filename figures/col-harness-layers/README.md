# Agent = Model + Harness：四层架构与概率/确定性边界

[返回前沿专栏](../../docs/columns/README.md) · [SVG／手机放大查看](diagram.svg)

这张图自下而上拆开 Agent 系统的四层职责：最底层 Model 只做无状态推理，L2 Scaffolding 负责提示词、百行地图规则与 Skill 手册，L3 Harness 是确定性运行时（事件循环、KV Cache 纪律、沙箱、Hook 与外部验收），最上层 Orchestrator 负责多 Agent 并行编排。右侧两条色带标出关键分界：提示词与 Skill 属于概率决策域，应随模型变强持续做减法以防变成牢笼；沙箱、Hook、编译器、单测与浏览器验收属于确定性执行域，凡不能出例外的红线必须沉到这一层。

## 图源与显示

本图为前沿专栏配套原生矢量架构图（SVG），与专栏正文同步维护并随公开站点一起构建。
