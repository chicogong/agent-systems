# Harness Engineering：用确定性门禁替代口头提示

[返回分层护栏章节](../../docs/concepts/guardrails-and-validation.md) · [图源](scene.excalidraw) · [原尺寸 SVG（手机可放大）](diagram.svg) · [PNG](preview.png)

长程编码与自动化任务中，仅在系统提示里叮嘱模型“别改坏测试、别泄露密钥”属于概率约束；工程化 Harness 把高频约束前置成四道确定性闭环：

1. **① 静态与契约门禁**：第一时间拦截类型错误、格式违规与 Schema 缺字段，把低级问题挡在测试之前。
2. **② 沙箱确定性测试**：在隔离环境运行单元测试与回归断言，用真实执行结果而非模型自评判断是否修好。
3. **③ 边界与成本熔断**：校验写入路径白名单、凭据脱敏与步数/Token 预算上限，防止失控扩散。
4. **回灌闭环与 ④ 定期熵清扫**：任一门禁失败都将精确错误回灌给 Agent 限轮修复；全绿交付后持续沉淀回归用例，并定期清理过期规则与死代码。

## 生成与核验

`build.py` 生成原生 `scene.excalidraw`，再由 `excalidraw-agent` 原生导出 `diagram.svg` 与 4× `preview.png`。
