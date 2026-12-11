# 架构纵览

青砚把围绕一个项目展开的对话、文件和执行记录放在同一个桌面工作区。以首页的「山城遗迹」为例，主聊整理试玩路线，侧聊讨论奖励布局。用户把侧聊的结论引用回主聊，并通过工作摘要查看这轮的计划、后台任务和附件。

公开 Core 是桌面版使用的一组 TypeScript 契约和处理逻辑。它可以在 Node.js 中独立构建和运行。下面的桌面图描述各部分的职责，具体的接口、数据形状和边界以本仓库源码为准。

## 桌面、适配器与 Core

```mermaid
flowchart LR
    User[用户] --> Desktop[桌面工作区]
    Desktop -->|提交轮次、展示状态| Host[桌面宿主]
    Host -->|转交轮次、查询状态| Adapter[Harness 适配器]
    Adapter -->|原生交互| Harness[Harness 及其 Agent Loop]
    Harness -->|状态、回复与执行过程| Adapter
    Adapter -->|归一化的状态和事件| Host
    Host -->|连接、权限和事件数据| Core[公开 TypeScript Core]
    Core -->|能力、审批关联与运行投影| Desktop
```

图中的箭头表示职责间的数据流。Core 暴露 `HarnessAdapter` 接口，负责声明状态与事件形状。实际的登录、进程连接、轮次执行和原生权限由桌面宿主和适配器衔接，Harness 自身负责 Agent Loop。

| 部分 | 所负责的事 |
| --- | --- |
| 桌面工作区 | 组织项目、主聊、右侧多标签侧聊、原文即时问答、窗口内文件预览，以及模型回复、审批和工作摘要。 |
| 桌面宿主与适配器 | 基于 Tauri（Rust 与 AppKit 原生输入层）连接外部 Harness，执行宿主侧权限与文件访问检查，把原生状态和事件转换为通用数据。 |
| 公开 Core | 规定数据接口，校验能力和工作事件，关联审批请求，把运行事件归并成可查询的投影。 |
| 外部 Harness | 运行自己的 Agent Loop，按自身支持的能力处理模型、工具和会话。 |

## 一轮会话如何变成工作摘要

1. **选择连接。** 桌面为本轮确定 Harness、连接、提供方、模型与执行策略。`HarnessRoute` 保存前三项身份，`TurnRequest` 再携带运行 ID 和本地会话 ID。见 [Harness 契约](modules/harness.md)。
2. **提交给原生运行时。** 适配器用 `status()` 提供连接状态，用 `events()` 返回轮次事件流。回复片段、用量、交付确认和结束状态都在 `RunEvent` 中表达。
3. **归集过程记录。** v2 工作事件用 `runId` 和 `seq` 关联与排序标记。Core 先校验事件，再按收到的顺序归并为运行投影。工具结果、文件变更和后台任务可以各自查询。见 [工作事件与投影](modules/work-events.md)。
4. **关联用户审批。** 审批匹配同时检查运行 ID 与完整连接身份。切换工作区窗格只改变展示位置，原请求仍归属于同一条运行和连接。见 [审批匹配](modules/approvals.md)。
5. **展示和回看。** Core 可将运行投影转换成时间线消费的 `WorkViewState`。运行中的部分子代理和后台任务状态也可以从有容量上限的实时存储读取。

## 为什么分成这些边界

**用能力表达差异。** 不同 Harness 对附件、会话恢复、原生工具或取消的支持不同。Core 从 `features` 推导能力，桌面可以根据声明呈现相应操作。停止当前轮并保留连接，与通过关闭进程停止，是两项独立能力。

**用稳定身份关联操作。** 一个项目可以并排打开多个会话，连接显示名称也可能相同。审批匹配使用 `runId`、`harnessId`、`connectionId` 与 `providerId`，避免把界面位置当成请求归属。

**区分事件与显示状态。** `WorkEventV2` 描述发生了什么，投影描述当前能取到哪些状态。这样可以用一段人工构造的事件验证摘要或时间线，同时保持与具体桌面界面解耦。

## 源码入口

如果先想看这些部分在使用中怎样配合，可以从[桌面工作台](workstation.md)读起。

从 [src/index.ts](../src/index.ts) 查看公开导出。按功能阅读可从 [Harness 契约](modules/harness.md)、[执行策略](modules/execution-policy.md)、[审批匹配](modules/approvals.md)、[工作事件](modules/work-events.md) 或[轮次数据类型](modules/turn-data.md) 开始。[开发与验证](development.md) 提供构建和运行示例的方法。
