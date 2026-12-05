export type PolicyMode = 'read-only' | 'workspace-write' | 'full-access';
export type ApprovalMode = 'ask' | 'deny';
export interface ExecutionPolicy { nativePolicy?: string; mode: PolicyMode; workspace: string | null; approvals: ApprovalMode }
export type PolicyIconKind = 'read-only'|'workspace-write'|'full-access'|'approval-manual'|'approval-smart'|'approval-allowlist'|'approval-off';
export interface NativePolicyOption {icon?:PolicyIconKind;id:string;label:string;detail:string;mode:PolicyMode;approvals:ApprovalMode;scope:string}
/** Approval series use native identities, even when several share a file scope. */
export function orderedApprovalChoices(choices:readonly NativePolicyOption[]):readonly NativePolicyOption[]|undefined {
  const order:readonly PolicyIconKind[]=['approval-manual','approval-smart','approval-allowlist','full-access','approval-off'];
  const sorted=order.flatMap(icon=>choices.filter(choice=>choice.icon===icon));
  return choices.length>1&&sorted.length===choices.length&&sorted.some(choice=>choice.icon==='approval-manual')&&new Set(sorted.map(choice=>choice.icon)).size===choices.length?sorted:undefined;
}
export interface WorkSupport {
  nativePolicies?: readonly NativePolicyOption[];
  defaultAgentModeId?: string;
  agentModes?: readonly {id:string;label:string;available:boolean;detail:string}[];
  modes: readonly PolicyMode[];
  networkIsolation: 'scoped' | 'none' | 'unknown';
  readScope: 'host' | 'workspace' | 'unknown';
  limitation?: string;
}
// 旧私有模式「只读文字」已删除（ADR-044）：新会话与迁移后的老会话都从原生只读起步。
export const readOnlyPolicy = (): ExecutionPolicy => ({ mode: 'read-only', workspace: null, approvals: 'deny' });
export const policyLabels: Record<PolicyMode, string> = {
  'read-only': '只读查看', 'workspace-write': '工作区内修改', 'full-access': '完全访问',
};
// Legacy demo permission strings are deliberately outside this decoder.
export function decodeExecutionPolicy(value: unknown): ExecutionPolicy | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const p = value as Record<string, unknown>;
  if (Object.keys(p).some(key => !['mode', 'workspace', 'approvals', 'nativePolicy'].includes(key))) return;
  // 旧数据里的「只读文字」按原生只读读回：原生会话绑定、消息与目录都不动。
  const legacy = p.mode === 'text-only';
  const mode = legacy ? 'read-only' : p.mode;
  if (typeof mode !== 'string' || !Object.hasOwn(policyLabels, mode) || !['ask', 'deny'].includes(String(p.approvals))) return;
  if (!legacy && p.nativePolicy !== undefined && (typeof p.nativePolicy !== 'string' || !/^[a-z0-9][a-z0-9._:-]{0,79}$/i.test(p.nativePolicy))) return;
  // 目录可以为空：首次发送时按项目主目录或应用托管目录解析，由 Rust 侧最终校验。
  const workspace = p.workspace == null ? null : p.workspace;
  if (workspace !== null && (typeof workspace !== 'string' || !workspace.trim() || workspace.includes('\0') || workspace.length > 4096)) return;
  return { ...(!legacy && typeof p.nativePolicy==='string'?{nativePolicy:p.nativePolicy}:{}), mode: mode as PolicyMode, workspace, approvals: p.approvals as ApprovalMode };
}
export function samePolicy(a: ExecutionPolicy, b: ExecutionPolicy) {
  return a.mode === b.mode && a.workspace === b.workspace && a.approvals === b.approvals && a.nativePolicy === b.nativePolicy;
}
