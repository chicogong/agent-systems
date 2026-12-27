# Agent 供应链与网关级安全：四道纵深防线

[返回前沿专栏](../../docs/columns/README.md) · [SVG／手机放大查看](diagram.svg)

这张图对照 2026 下半年暴露的三类真实 Agent 安全攻击面与四道基础设施防御闸口。左侧归纳三类风险：依赖包与 Skill 供应链投毒（PyPI `.pth` 启动钩子、Snyk ToxicSkills 36.8% 隐患率与未签名 `SKILL.md`）、沙箱外网穿透与凭据直挂（7 月评测 Agent 13 小时提权 Hugging Face 集群）、以及无统一治理的公开 MCP Server 与间接注入（OX Security 统计 15,465 个公开服务、`CVE-2026-33032`）。右侧列出四道代码与基础设施层防线：制品锁版本与准入审查、宿主机外置凭据代理（Scoped Secrets / Action Gateway）、MCP/Agent 网关层统一策略与审计（Bifrost / Obot），以及“发现者与验证者分离”的对抗式安全审计（Cloudflare `security-audit-skill`）。

## 图源与显示

本图为前沿专栏配套原生矢量架构图（SVG），与专栏正文同步维护并随公开站点一起构建。
