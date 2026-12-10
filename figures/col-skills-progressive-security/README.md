# Agent Skills：三级渐进式披露与供应链四层防线

[返回前沿专栏](../../docs/columns/README.md) · [SVG／手机放大查看](diagram.svg)

这张图分上下两层拆解 Agent Skills 的运行时机制与安全边界。上半部分展示三级渐进式披露：阶段 1（Discovery）在启动时只注入每个 Skill 的 `name` 和 `description`，保持系统前缀稳定以命中 KV Cache；阶段 2（Activation）只在任务命中描述时才把 `SKILL.md` 正文读入上下文；阶段 3（Execution）按需读取 `references/`、`assets/` 并执行 `scripts/` 或调用 MCP/Apps。下半部分标出 2026 年 ToxicSkills 与 TrojanPony 暴露的真实供应链威胁链，以及工程团队必须落地的四层纵深防线：来源锁定与 Diff 审查、规范与静态审计、最小工具权限白名单、容器或 MicroVM 沙箱运行时隔离。

## 图源与显示

本图为前沿专栏配套原生矢量架构图（SVG），与专栏正文同步维护并随公开站点一起构建。
