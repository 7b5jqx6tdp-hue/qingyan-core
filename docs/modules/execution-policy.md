# 执行策略

`ExecutionPolicy` 描述一轮工作所请求的文件访问范围和审批方式。`WorkSupport` 描述当前连接能提供哪些模式、原生选项和范围。请求与连接能力分别表达，桌面宿主和原生运行时负责实际执行时的权限检查。

## 策略字段

| 字段 | 含义 |
| --- | --- |
| `mode` | `read-only`、`workspace-write` 或 `full-access`。 |
| `workspace` | 工作目录字符串，或等待桌面宿主解析时的 `null`。 |
| `approvals` | `ask` 或 `deny`。 |
| `nativePolicy` | 可选的原生策略 ID。共享相同文件范围的两个原生选项仍可以有不同的策略 ID。 |

`readOnlyPolicy()` 返回 `{ mode: 'read-only', workspace: null, approvals: 'deny' }`。`samePolicy()` 比较上表四个字段，包括原生策略 ID。

## 解码与兼容

- `decodeExecutionPolicy()` 接收对象。出现未声明的键或无效模式时，返回 `undefined`。
- 非空工作目录必须是长度不超过 4,096 的字符串，且包含非空白字符并且没有 NUL 字符。这一步只校验数据形状。目录是否存在、是否可访问，由宿主在使用时校验。
- 旧数据的 `text-only` 模式读回为 `read-only`。这条兼容路径保留工作目录与审批方式，省略旧的原生策略标识。
- `orderedApprovalChoices()` 在一组原生选项具备受支持且唯一的图标语义、包含手动审批且有多个选项时，返回对应的显示顺序。其他组合返回 `undefined`，调用方可以保留原有展示。

## 验证旧数据与策略身份

```js
import assert from 'node:assert/strict';
import { decodeExecutionPolicy, readOnlyPolicy, samePolicy } from './dist/index.js';

const legacy = decodeExecutionPolicy({ mode: 'text-only', approvals: 'deny' });
assert.deepEqual(legacy, readOnlyPolicy());

const manual = { ...readOnlyPolicy(), nativePolicy: 'manual' };
const review = { ...readOnlyPolicy(), nativePolicy: 'review' };
assert.equal(samePolicy(manual, review), false);

assert.equal(decodeExecutionPolicy({ mode: 'unknown', approvals: 'ask' }), undefined);
```

[执行策略源码](../../src/executionPolicy.ts) · [审批请求如何归属](approvals.md) · [返回架构纵览](../architecture.md)
