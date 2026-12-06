# 工作事件与投影

工作事件把一轮运行拆成可单独检查的记录，例如轮次结束、工具调用结果、文件变更和后台任务。Core 先解码事件，再归并成运行状态。界面可以查询需要的部分，也可以读通用的时间线投影。

```mermaid
flowchart LR
    Raw[收到的事件对象] --> Decode[解码与校验]
    Decode -->|有效事件或合成提示| Reduce[按运行归并]
    Decode -->|形状或字段无效| Detail[返回原因]
    Reduce -->|查询| State[运行状态与各类记录]
    Reduce -->|条目投影| View[工作时间线]
```

## v2 事件形状

| 字段 | 规则 |
| --- | --- |
| `v` 与 `kind` | 版本固定为 `2`。`kind` 用非空字符串标识事件类型。 |
| `runId` 与 `seq` | 运行 ID 用于归属，`seq` 为非负安全整数。两项一起用于重复检测。 |
| `ts` 与 `origin` | 时间戳用带时区的日期时间字符串。来源为 `root`、`child` 或 `background`。`child` 事件要求 `parentAgentId`。 |
| `payload` | 每条事件都带对象形式的载荷。已知类型按 `WORK_EVENT_V2_KINDS` 里的字段规则校验。 |
| `content` 与 `error` | 可选内容或错误元数据。内容预览设有 UTF-8 字节限制，也可以带经过形状校验的 blob 引用。 |
| 其他可选身份 | `turnId`、`stepId`、`agentId`、`parentAgentId` 可用于表达事件的细粒度归属。 |

`decodeWorkEventV2()` 的结果有三种常见用法。

- 解码成功时读取 `result.event`，再交给 reducer。
- 已知类型出现不符合登记规则的载荷，或顶层字段无效时，得到 `{ ok: false, reason }`。
- 合法封套中出现未知事件类型时，解码器返回 `notice` 和 `noticeCode: 'unsupported_event_kind'`。合成提示只保留通用标识和固定的警告文案。

事件登记表会检查它明确声明的字段类型、枚举和长度。对部分仅声明必填的字段，解码只检查字段存在。接入方仍应按事件语义构造完整的载荷。

## 归并与查询

`initialWorkEventV2State()` 创建初始状态。调用方按自己的输入顺序调用 `reduceWorkEventV2(state, event)`，用返回值继续归并。状态按 `runId` 保存分组投影。

| 关心的内容 | 读取方式 |
| --- | --- |
| 运行、回答文本和状态 | `selectRun()`、`selectRunText()`、`selectRunStatus()`。 |
| 工具调用、审批与提问 | `selectToolPairs()`、`selectApprovals()`、`selectQuestions()`。 |
| 子代理、工作流和后台任务 | `selectAgents()`、`selectAgentTreeAggregate()`、`selectWorkflows()`、`selectJobs()`。 |
| 计划与时间线条目 | `projectWorkViewState()` 生成 `WorkViewState`。 |

工具调用和结果用 `callId` 关联，审批用 `requestId` 归集。这个审批投影用于回看记录，提交中的请求归属和串行化见[审批匹配](approvals.md)。

去重只覆盖有界的近期事件窗口。窗口内相同的 `runId` 与 `seq` 会被忽略，并累加 `duplicates`。比该运行已见最大序号更小的新事件仍会被应用，同时增加 `outOfOrder`。例如 `text.delta` 按应用顺序拼接。需要严格顺序的回放应按运行从有序来源提供事件。

单条 `text.delta` 的载荷文本上限是 4,096 UTF-8 字节。累计运行文本最多保留 32,000 个 Unicode 码点，过长时可从 `selectRunText()` 读到 `truncated`。投影中的时间线条目也有数量上限。

## 实时显示与旧格式

`decodeWorkEventV2Live()` 接收子代理、工作流和后台任务相关的实时帧，可用 `expectedRunId` 拒绝其他运行的输入。实时存储默认最多保留 4 条运行，每条接收最多 2,000 帧。调用方在运行结束时调用 `clear()` 清理，并在有界的停止记录期间忽略该运行的迟到帧。长期记录由接入方保存。

`workEvents.ts` 定义较早的 `WorkEvent`，有 `item`、`output` 和 `diff` 三类，也定义时间线使用的 `WorkItem` 与 `WorkViewState`。v2 的投影可以向需要 `WorkViewState` 的消费端提供条目和计划步骤。这条投影的 `diff` 为当前接口预留的空字符串。

## 离线验证一轮运行

这个例子构造一次试玩记录汇总，验证解码、文本拼接、重复事件处理和终态。使用 [开发与验证](../development.md) 中的方法运行。

```js
import assert from 'node:assert/strict';
import {
  decodeWorkEventV2, initialWorkEventV2State, reduceWorkEventV2,
  selectRunStatus, selectRunText,
} from './dist/index.js';

const runId = 'playtest-1';
const base = { v: 2, runId, ts: '2026-12-05T00:00:00Z', origin: 'root' };
const finish = { ...base, seq: 3, kind: 'run.ended', payload: { status: 'completed' } };
const frames = [
  { ...base, seq: 1, kind: 'run.started', payload: {} },
  { ...base, seq: 2, kind: 'text.delta', payload: { text: '试玩记录已汇总。' } },
  finish,
  finish,
];

let state = initialWorkEventV2State();
for (const raw of frames) {
  const decoded = decodeWorkEventV2(raw);
  if (!decoded.ok) throw new Error(decoded.reason);
  state = reduceWorkEventV2(state, decoded.event);
}

assert.equal(selectRunStatus(state, runId), 'completed');
assert.deepEqual(selectRunText(state, runId), { text: '试玩记录已汇总。', truncated: false });
assert.equal(state.duplicates, 1);
```

[v2 源码和事件登记表](../../src/workEventsV2.ts) · [WorkEvent 与 WorkViewState](../../src/workEvents.ts) · [返回架构纵览](../architecture.md)
