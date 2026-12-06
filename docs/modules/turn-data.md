# 模型、附件和用量类型

这些接口补充了 Harness 的状态与轮次数据。它们通过公开入口以类型导出，TypeScript 构建会生成对应的声明文件。

| 类型 | 使用位置 | 主要字段 |
| --- | --- | --- |
| `ModelDescriptor` | `HarnessStatus.models` | 模型 ID、模型名、默认标记、推理强度选项和默认强度。 |
| `TurnAttachment` | `TurnRequest.attachments` | 图片或文件的名称和路径，可附媒体类型、大小和引用来源。 |
| `TokenCounts` | `RunEvent` 的用量分支、`RunRecord.usage` | 输入、输出、总 token 数，以及可选的缓存输入 token 数。 |
| `Reasoning` | 兼容的推理强度类型 | 当前公开声明为字符串。 |

## 模型能力与缺省值

`ModelDescriptor` 可以声明推理强度是否可选、是否支持图片输入、输入模态和服务层级。三个推理状态是 `selectable`、`unsupported` 与 `unknown`。可选字段的缺失表示没有拿到该声明，调用方可以保留未知状态。

## 附件是轮次输入

`TurnAttachment.kind` 为 `image` 或 `file`。`source` 可区分直接附件和引用。路径随轮次传给宿主，实际读取、权限校验、应用内文件预览与上传由接入方完成。

工作事件中的 `WorkEventV2ContentRef` 用来指向过程内容，其字段是 blob 标识、偏移与长度。它与轮次附件用途不同，详见[工作事件](work-events.md)。

## 用量数据保留未知

`cachedInputTokens` 只在后端报告时出现。缺少该字段的用量与明确报告 0 个缓存 token 含义不同。事件还可以单独给出本次用量、累计用量、上下文窗口或当前上下文 token 数，显示层可以按对应字段解释。

[模型类型](../../src/modelCapabilities.ts) · [附件类型](../../src/attachmentTransport.ts) · [用量类型](../../src/types.ts) · [公开导出](../../src/index.ts)
