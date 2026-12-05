import type { ApprovalRequest } from './approvalContracts.js';
import type { HarnessRoute } from './harnessContracts.js';

export const approvalRunKey = (request: Pick<ApprovalRequest, 'runId' | 'route'>) => JSON.stringify([request.runId, request.route.harnessId, request.route.connectionId, request.route.providerId]);
export const approvalKey = (request: Pick<ApprovalRequest,'requestId'|'runId'|'route'>) => JSON.stringify([request.requestId, approvalRunKey(request)]);

export function createApprovalGate() {
  const busy = new Set<string>();
  const stopped = new Set<string>();
  return {
    acquire(request: ApprovalRequest) {
      const key = approvalRunKey(request);
      if (busy.has(key) || stopped.has(key)) throw new Error('此轮正在处理审批或已经停止，请稍候刷新。');
      busy.add(key);
      return () => busy.delete(key);
    },
    stop(request: ApprovalRequest) {
      stopped.add(approvalRunKey(request));
      while (stopped.size > 2048) stopped.delete(stopped.values().next().value!);
    },
    visible: (request: ApprovalRequest) => !stopped.has(approvalRunKey(request)),
    busy: (request: ApprovalRequest) => busy.has(approvalRunKey(request)),
  };
}

// UI location is never an authorization identity. Keep all route fields when
// associating a native request with a message, even across panes or projects.
export function approvalsForRun<T extends Pick<ApprovalRequest,'runId'|'route'>>(requests: readonly T[], runId: string, route: HarnessRoute) {
  return requests.filter(request => request.runId === runId
    && request.route.harnessId === route.harnessId
    && request.route.connectionId === route.connectionId
    && request.route.providerId === route.providerId);
}
