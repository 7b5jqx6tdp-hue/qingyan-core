# Harness 契约

一个 Harness 可以有多条连接，一条连接可以对应特定的提供方。`HarnessRoute` 用三个 ID 表示这条路由，`ConnectionProfile` 在其上附加连接名称、启用状态和模型选择。

## 连接、轮次和运行

| 类型 | 表示什么 |
| --- | --- |
| `HarnessRoute` | `harnessId`、`connectionId`、`providerId` 组成的连接身份。 |
| `HarnessDescriptor` | 运行时描述、提供方列表、静态能力基线和可选默认工作方式。 |
| `HarnessStatus` | 某条路由当前的可用性、模型、能力和工作模式声明。 |
| `TurnRequest` | 一次提交的请求，携带路由、`runId`、`localThreadId`、模型和正文，也可附执行策略及文件。 |
| `RunEvent` | 轮次流中的交付、文本、用量、工作记录和终态等消息。 |
| `ExecutionSnapshot` | 发起轮次时记录下来的选择，`attribution: 'requested'` 表示这些值来自请求。 |
| `RunRecord` | 用于关联本地会话、运行状态和可选后端会话 ID 的运行记录形状。 |

适配器通过 `status(connection)` 查询状态，并通过 `events(request, signal)` 产生异步事件流。`RunEvent` 包括 `delivery`、`delta`、`work`、`work.live` 和 `done` 等分支。界面可以分别展示提交是否被接收、文字是否抵达，以及运行最终如何结束。

## 能力声明

适配器用 `HarnessFeature` 描述一项能力，包含 `id`、`label`、`state`，可附范围和原因。运行期以 `HarnessStatus.features` 为准。公开的核心 ID 与 JSON 登记表对照，业务判断集中在 `hasFeature()` 和 `capabilitiesFromFeatures()`。

| 声明 | Core 怎样读取 |
| --- | --- |
| `supported` | `hasFeature()` 返回真。 |
| `unsupported` | 保留原因供展示，能力判定为假。缺少原因的条目会被过滤。 |
| `unavailable` 或 `experimental` | 可保留状态文案，能力判定为假。 |
| 缺少声明 | 能力判定为假。 |

`decodeHarnessFeatures()` 只检查输入数组的前 64 项，并过滤形状异常、状态未知或重复 ID 的条目。重复 ID 保留第一个通过校验的条目。

### 两种取消语义

- `cancellation.turn` 表示停止当前轮并保留连接，由 `canCancelTurn()` 查询。
- `cancellation.process-shutdown` 表示相应运行或命令依赖关闭进程来停止，由 `commandChannelUsesProcessShutdown()` 查询。

在仓库根目录执行 `npm run build` 后，可以验证只声明其中一项时，派生结果仍然独立。

```js
import assert from 'node:assert/strict';
import {
  FEATURE_IDS, canCancelTurn, commandChannelUsesProcessShutdown,
  decodeHarnessFeatures,
} from './dist/index.js';

const features = decodeHarnessFeatures([
  { id: FEATURE_IDS.cancellationTurn, label: '停止当前轮', state: 'supported' },
]);
assert.equal(canCancelTurn(features), true);
assert.equal(commandChannelUsesProcessShutdown(features), false);
```

## 额度与诊断数据

`decodeHarnessRateLimits()` 将可用的窗口与余额快照转换成统一形状。已用百分比限定在 0 到 100，重置时间按 Unix 秒处理，缺失或无法解码的额度保留为未知。额度展示函数使用「未提供」表达这种状态。`decodeJobOutput()` 则校验 DSH 后台任务输出的结构，应用可用它读取经过整理的输出。

[Harness 源码](../../src/harnessContracts.ts) · [核心能力 ID 清单](../../contracts/harness-feature-ids.json) · [返回架构纵览](../architecture.md)
