import type { HarnessRoute } from './harnessContracts.js';
export type ApprovalDecision = 'allow_once' | 'allow_session' | 'allow_always' | 'deny' | 'cancel';
export interface ApprovalRequest {
  requestId: string; runId: string; route: HarnessRoute;
  kind: 'command' | 'file_change' | 'permission' | 'tool';
  decisions?: ApprovalDecision[]; details: Record<string, unknown>; createdAt: number; expiresAt: number;
}
