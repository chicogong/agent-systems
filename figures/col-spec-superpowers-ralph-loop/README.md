# 自主编码工作流三派对比：Spec Kit、Superpowers 与 Ralph Loop

[返回前沿专栏](../../docs/columns/README.md) · [SVG／手机放大查看](diagram.svg)

这张图横向对比 2026 下半年自主编码工程的三种主流工作流：左栏是文档驱动的 Spec Kit（SDD），通过版本化的 `spec.md → plan.md → tasks.md` 与 `/speckit-converge` 收敛实现与规格漂移，适合跨团队对齐需求，但伴随约 12K Token 规则开销和文档仪式感；中栏是流程钩子驱动的 Superpowers，借助 `SessionStart` 强制路由与红绿 TDD、Git Worktree 和子代理审查约束 Agent 的执行过程；右栏是外层强循环驱动的 Ralph Loop，每轮以新鲜上下文重启、将代码库本身作为状态记忆，依靠确定性测试与类型检查反压收敛，但无人值守下易出现超大 PR、费用失控与 3–6 个月后的架构熵增。底栏给出三条按场景选型的工程准则。

## 图源与显示

本图为前沿专栏配套原生矢量架构图（SVG），与专栏正文同步维护并随公开站点一起构建。
