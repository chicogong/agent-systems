# 云端 Harness Runtime：MicroVM 检查点、多路 Fork 与企业托管

[返回前沿专栏](../../docs/columns/README.md) · [SVG／手机放大查看](diagram.svg)

这张图展示 2026 年底云端 Agent Harness Runtime 的核心工作流与两条工业界路线。上半部分还原 DigitalOcean Harness Runtime 的实测闭环：先在 2 vCPU / 4 GB 的 Firecracker MicroVM 沙箱中完成仓库克隆、依赖安装并把背景写入 `BRIEF.md`，耗时约 27 秒打下整机 Checkpoint；随后仅用 10.6 秒并行拉起三路独立 Fork 测试不同优化策略（40.7 ms 单遍重写、876.6 ms 最小热点修改、64.9 ms pandas 向量化），父会话实验失败时 5.8 秒即可整机 Rollback。中段红框点出关键边界：整机快照只恢复磁盘和系统状态、不恢复聊天记录，因此需要靠磁盘文件交接上下文。下半部分对比两条云托管路线：一侧是以 DigitalOcean 为代表的多适配器中立沙箱，另一侧是以 AWS Bedrock Claude Managed Agents 为代表的模型原厂深度调优托管与 Terraform 基础设施即代码编排。

## 图源与显示

本图为前沿专栏配套原生矢量架构图（SVG），与专栏正文同步维护并随公开站点一起构建。
