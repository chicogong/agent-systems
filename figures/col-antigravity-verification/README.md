# Antigravity 四层验收漏斗与通用底座双外壳架构

[返回前沿专栏](../../docs/columns/README.md) · [SVG／手机放大查看](diagram.svg)

左半部分展示四层验收闭环：从秒级的静态类型/单测拦截，到 /browser 实跑与双端截图核验，再到 /swarm 绑定异构模型 @verifier 交叉审测试 Diff 防止自降断言，最后由人类异步审 Visual Artifacts 拍板。右半部分对比 Software Engineering 与 Knowledge Work 两套界面外壳：两者共用完全一致的底层 Antigravity Agent Harness，仅通过隐藏 Git/IDE 噪声与收起工具细节，就把代码代理底座平滑扩展到了通用知识工作。

## 图源与显示

本图为前沿专栏配套原生矢量架构图（SVG），与专栏正文同步维护并随公开站点一起构建。
