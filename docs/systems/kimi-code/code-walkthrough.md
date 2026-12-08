# Kimi Code 代码导读：`steer` 何时真正进入模型上下文

[返回主篇](README.md) · [图的文字版](../../../figures/kimi-code/README.md)

当测试脚本还在后台轰鸣，用户敲下一句「先解释失败原因」。这句话从进入 `TurnFlow.steer()` 到真正出现在大模型的 `messages` 数组里，中间究竟跨过了哪些状态锁、Hook 与循环关口？

顺着 `packages/agent-core` 的 8 个关键节点走一趟，就能把「回合互斥启动 → 忙时缓冲 → 步前优先刷盘 → 停机压哨续命 → 取消与异常收尾」整条状态机拼完整。

> [!NOTE] 30 秒导读与停靠点（源码篇选读提示）
> - **到这里可以先停**：如果你的目标只是看懂 `steer` 途中纠偏与单回合状态机，读完 [Kimi Code 首页图解](README.md) 已经够用，可以直接跳过逐函数导读，继续看下一套系统或[横向对照](../../comparisons/README.md)。
> - **准备啃源码前的 3 个路标**：下文依次拆解 ① `prompt()` 单回合互斥锁与 `steer()` 忙时转缓冲 → ② `beforeStep` 在上下文压缩前优先 `flushSteerBuffer()` → ③ `shouldContinueAfterStop()` 停机压哨续命与 `cancel()` / `goal` 收尾映射。

```text
空闲时 prompt() / steer() → launch() [单活动回合互斥锁 + 分配 turnId & AbortController]
  └─ runOneTurn() 发出 turn.started → UserPromptSubmit hook → runStepLoop() → runTurn()
       │
       ├─ 每步起点：检查 AbortSignal 与 maxSteps
       ├─ beforeStep：flushSteerBuffer() ──► 检查上下文压缩 ──► 注入补充材料 ──► buildMessages()
       ├─ 模型推理 & 工具执行（忙时新到的 steer() 一律暂存进 steerBuffer 并返回 null）
       └─ 本步无 tool_use 时：shouldContinueAfterStop()
            ├─ 1. flushSteerBuffer() 有新消息？ → 返回继续，跑下一步 Step！
            ├─ 2. 刚写入终态 goal outcome 提醒（可补收束）/ 一次性 Stop hook 要求补做？ → 返回继续
            └─ 3. 全部满足结束条件 → 退出循环，记录 completed / cancelled / failed
```

## 1. 回合互斥入口：`prompt()` 拒并跑，`steer()` 忙时转缓冲

1. **单回合互斥锁**（`prompt` / `launch`）：新任务由 `prompt()` 记录初始输入并调 `launch()` 启动。当前空闲时，`launch()` 分配唯一回合 ID、绑定专属 `AbortController` 并拉起后台 worker；若已有活动回合正在运行，`launch()` 直接拒绝并行开启第二个回合，保证同一会话上下文同一时刻只有一个执行流在写消息。[`prompt/launch`](https://github.com/MoonshotAI/kimi-code/blob/75a894e9ad5e8d49509664b3daaa1bbc9bb39432/packages/agent-core/src/agent/turn/index.ts#L120-L180)
2. **忙时分流缓冲**（`steer`）：`steer()` 在空闲时同样走 `launch()` 开新回合；一旦检测到当前正忙，就把输入消息与来源推入 `steerBuffer`，立即返回 `null`——告诉调用方「消息已收妥，并入当前回合处理」。[`steer`](https://github.com/MoonshotAI/kimi-code/blob/75a894e9ad5e8d49509664b3daaa1bbc9bb39432/packages/agent-core/src/agent/turn/index.ts#L130-L143)
3. **保序出队写入**（`flushSteerBuffer`）：刷盘函数本身极度纯粹——按消息抵达先后逐条调用 `context.appendUserMessage()` 写入会话上下文，随即清空 `steerBuffer`。它只管把话递进上下文，绝不越界触发模型调用。[`flushSteerBuffer`](https://github.com/MoonshotAI/kimi-code/blob/75a894e9ad5e8d49509664b3daaa1bbc9bb39432/packages/agent-core/src/agent/turn/index.ts#L265-L273)

## 2. 步进循环：为什么必须在上下文压缩前刷入 `steer`

4. **回合起点与前置拦截**（`runOneTurn`）：worker 进入 `runOneTurn()` 后先广播 `turn.started` 并写入初始输入。若输入来自用户，还会先过一道 `UserPromptSubmit` hook——这个回调有权在真正进入大模型循环之前直接拦停并结束本次回合。[turn 起点与 hook](https://github.com/MoonshotAI/kimi-code/blob/75a894e9ad5e8d49509664b3daaa1bbc9bb39432/packages/agent-core/src/agent/turn/index.ts#L415-L561)
5. **步前刷盘顺序**（`runStepLoop` → `beforeStep`）：进入 `runStepLoop()` 后，宿主把 `buildMessages`、工具集与生命周期钩子交给通用循环 `runTurn()`。注意 `beforeStep` 内部的严格先后顺序：**第一步先调 `flushSteerBuffer()`，第二步才检查是否触发上下文压缩（compaction）与补充材料注入**，最后调用 `buildMessages` 组装下一步请求。如果顺序反过来，刚压缩完的窗口可能漏算新指令的长度，甚至在整理历史时把用户刚发来的纠偏弄丢。[`runStepLoop`](https://github.com/MoonshotAI/kimi-code/blob/75a894e9ad5e8d49509664b3daaa1bbc9bb39432/packages/agent-core/src/agent/turn/index.ts#L563-L604)

## 3. 停机三道门与取消收尾

6. **压哨防漏检查**（`shouldContinueAfterStop`）：当某一步模型输出以 `tool_use` 结尾时，`runTurn()` 自然推进到下一步；若模型没调工具、打算收尾，循环不会立刻退出，而是调用 `shouldContinueAfterStop()`。Kimi Code 在这个回调里**第一顺位再次刷新缓冲区**（`flushSteerBuffer()`）——只要在最后关头捞出了新到的补充消息，立刻返回继续信号，让当前回合无缝多跑一步。[`runTurn`](https://github.com/MoonshotAI/kimi-code/blob/75a894e9ad5e8d49509664b3daaa1bbc9bb39432/packages/agent-core/src/loop/run-turn.ts#L82-L117) · [停止回调](https://github.com/MoonshotAI/kimi-code/blob/75a894e9ad5e8d49509664b3daaa1bbc9bb39432/packages/agent-core/src/agent/turn/index.ts#L611-L657)
7. **继续工作的优先级链与硬上限**：只有确认 `steerBuffer` 为空后，`shouldContinueAfterStop()` 才会先检查最后一条消息是否属于终态目标提醒（`goal_completion` / `goal_blocked`，未用过收束续跑且仍有预算时再跑一步给用户收尾），再检查一次性的 `Stop` hook 是否要求补做；源码明确注释未完结的活动 goal 不再在这里续跑本回合，而是等本回合结束后交由外层 `driveGoal` 决定是否另开新回合。与此同时，`runTurn()` 每步开头都会硬性检查取消信号与 `maxSteps` 步数上限——所以排查日志时要分清：「消息已被 `steer()` 收进缓冲」不等于「下一步一定来得及在触达 `maxSteps` 或取消前跑出来」。[停止优先序](https://github.com/MoonshotAI/kimi-code/blob/75a894e9ad5e8d49509664b3daaa1bbc9bb39432/packages/agent-core/src/agent/turn/index.ts#L618-L657) · [loop 上限与异常](https://github.com/MoonshotAI/kimi-code/blob/75a894e9ad5e8d49509664b3daaa1bbc9bb39432/packages/agent-core/src/loop/run-turn.ts#L74-L128)
8. **取消信号映射与外层目标循环**：用户主动取消时，`cancel()` 触发当前活动回合的 `AbortController`；`runOneTurn()` 捕获中止后将其归类为 `cancelled`（未捕获运行异常则归为 `failed`），最后发出 `turn.ended` 事件。如果外层还挂着未完结的持续 `goal`，外层驱动器会在回合结束后按策略拉起后续回合。[取消](https://github.com/MoonshotAI/kimi-code/blob/75a894e9ad5e8d49509664b3daaa1bbc9bb39432/packages/agent-core/src/agent/turn/index.ts#L205-L216) · [结束映射](https://github.com/MoonshotAI/kimi-code/blob/75a894e9ad5e8d49509664b3daaa1bbc9bb39432/packages/agent-core/src/agent/turn/index.ts#L441-L510) · [goal 外层驱动](https://github.com/MoonshotAI/kimi-code/blob/75a894e9ad5e8d49509664b3daaa1bbc9bb39432/packages/agent-core/src/agent/turn/index.ts#L282-L393)

## 来源与边界

本篇导读固定在 [`MoonshotAI/kimi-code@75a894e9ad5e8d49509664b3daaa1bbc9bb39432`](https://github.com/MoonshotAI/kimi-code/tree/75a894e9ad5e8d49509664b3daaa1bbc9bb39432) 的 `packages/agent-core` 目录，静态梳理单回合内 `TurnFlow` 与 `runTurn` 的代码路径；外层 `UserPromptSubmit` 与 `Stop` hook 的宿主配置策略及多端高并发事件交错时序需结合运行时日志另行核查。
