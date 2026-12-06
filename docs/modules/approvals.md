# 审批匹配

审批请求可能在用户切换窗格时抵达，也可能在前一个请求尚未完成时出现。这个模块据运行和连接确定请求的归属，并为同一条运行的审批提交提供进程内的串行约束。

## 两层身份

| API | 使用的字段 | 用途 |
| --- | --- | --- |
| `approvalRunKey(request)` | `runId` 与路由的三个 ID | 按运行定位门闩和停止状态。 |
| `approvalKey(request)` | `requestId` 加运行键 | 唯一标识一条关联后的请求。 |
| `approvalsForRun(requests, runId, route)` | `runId` 与完整的 `HarnessRoute` | 从请求列表中筛出属于指定运行和连接的条目。 |

两个键都使用 JSON 对数组编码。比较以原始 ID 为准，窗口位置、显示名与当前选中的模型都不参与。

`ApprovalRequest` 还包括请求类型、可选决策列表、详情、创建与到期时间。对应的决策类型支持单次、会话内或持续允许，以及拒绝和取消。实际可选动作和权限执行归连接与宿主处理。

## 在途与停止

1. `createApprovalGate()` 创建一组独立的运行状态。
2. `acquire(request)` 获取这条运行的在途标记并返回释放函数。同一运行已有提交在途，或已被标记停止时，调用会抛出异常。
3. 持有者在 `finally` 中释放。`busy(request)` 可检查对应运行是否仍有审批在途。
4. `stop(request)` 标记这条运行已停止，此时 `visible(request)` 为假，后续获取会失败。停止记录最多保留 2,048 条。

门闩保存在内存中。请求到期判定、原生请求是否仍然有效和最终决策执行，由使用 Core 的宿主或连接端负责。

## 验证两个窗格里的请求

```js
import assert from 'node:assert/strict';
import { approvalsForRun, createApprovalGate } from './dist/index.js';

const route = { harnessId: 'demo', connectionId: 'local', providerId: 'mock' };
const first = {
  requestId: 'draft-a', runId: 'review-1', route,
  kind: 'file_change', details: { name: '试玩清单.md' },
  createdAt: 0, expiresAt: 60_000,
};
const second = { ...first, requestId: 'draft-b' };
const other = { ...first, route: { ...route, connectionId: 'other' } };

assert.deepEqual(approvalsForRun([first, other], first.runId, route), [first]);

const gate = createApprovalGate();
const release = gate.acquire(first);
try {
  assert.throws(() => gate.acquire(second));
  assert.equal(gate.busy(first), true);
} finally {
  release();
}
gate.stop(first);
assert.equal(gate.visible(second), false);
assert.throws(() => gate.acquire(second));
```

[请求类型](../../src/approvalContracts.ts) · [匹配与门闩源码](../../src/approvalMatching.ts) · [执行策略](execution-policy.md)
