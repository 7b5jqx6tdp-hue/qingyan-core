/**
 * WorkEvent v2 前端解码 / 投影（候选，未合入主树）。
 *
 * 唯一权威：work-events-v2.json 冻结登记表（version=2）。
 * 本文件不发明协议：envelope 必填项、payload 必填字段/类型/maxBytes、枚举均按登记表转录，
 * 并由 tests/work-events-v2.test.mjs 反向核对「转录表 == 冻结登记表」（单一来源交叉层测试）。
 *
 * 语义要点（按登记表 rules）：
 * - fieldPlacement：kind 相关字段只能位于 payload；envelope 只拥有 v/kind/runId/turnId/
 *   stepId/agentId/parentAgentId/origin/seq/ts/status/content/error。顶层未知键一律拒绝。
 * - maxBytes 是 UTF-8 字节上限（不是字符数）：按 TextEncoder 字节数校验。
 * - 未知 kind → 合成 notice（code 记在解码结果的 noticeCode 上），绝不静默丢弃；
 *   合成 notice 不携带原始 Harness 事件类型（登记表要求原始类型不落盘）。
 * - 超时/关闭等不具备自动回答语义，本模块不做任何自动批准/自动完成；run 只有收到显式
 *   run.ended 才进入终态。
 * - 只做解码与纯投影，无计时器、无 IPC、无 DOM。
 * - W10：文件末尾的运行中实时 v2 帧 store 是唯一的有状态部分：由 runtime 写入
 *   （harnessRuntime），AgentTree/JobsPanel 只读订阅；帧只做展示，不写任何持久化状态，
 *   结束/失败由 runtime 清理并回落 journal 回放。
 */

import type { WorkItem, WorkViewState } from './workEvents.js';

export const WORK_EVENT_V2_SCHEMA = 'qingyan.work-events';
export const WORK_EVENT_V2_VERSION = 2;

export const WORK_EVENT_V2_ORIGINS = ['root', 'child', 'background'] as const;
export type WorkEventV2Origin = (typeof WORK_EVENT_V2_ORIGINS)[number];

export const WORK_EVENT_V2_STATUSES = [
  'running',
  'completed',
  'failed',
  'declined',
  'cancelled',
  'interrupted',
  'unknown',
] as const;
export type WorkEventV2Status = (typeof WORK_EVENT_V2_STATUSES)[number];

/** envelope 允许的顶层键（fieldPlacement：kind 字段不能出现在这里）。 */
export const WORK_EVENT_V2_ENVELOPE_KEYS = [
  'v',
  'kind',
  'runId',
  'turnId',
  'stepId',
  'agentId',
  'parentAgentId',
  'origin',
  'seq',
  'ts',
  'status',
  'content',
  'error',
  'payload',
] as const;

export const WORK_EVENT_V2_ENVELOPE_REQUIRED = ['v', 'kind', 'runId', 'seq', 'ts', 'origin'] as const;

export interface WorkEventV2ContentRef {
  store: 'work-blob';
  blobId: string;
  offset: number;
  length: number;
  sha256?: string;
}

export interface WorkEventV2Content {
  preview: string;
  truncated: boolean;
  contentRef?: WorkEventV2ContentRef;
  sha256?: string;
}

export interface WorkEventV2Error {
  code?: string;
  message: string;
  retriable?: boolean;
}

export interface WorkEventV2 {
  v: 2;
  kind: string;
  runId: string;
  turnId?: string;
  stepId?: string;
  agentId?: string;
  parentAgentId?: string;
  origin: WorkEventV2Origin;
  seq: number;
  ts: string;
  status?: WorkEventV2Status;
  content?: WorkEventV2Content;
  error?: WorkEventV2Error;
  payload: Record<string, unknown>;
}

export interface KindPropertyDescriptor {
  type?: 'string' | 'integer' | 'boolean' | 'array' | 'object';
  ref?: 'contentRef';
  enum?: readonly string[];
  maxBytes?: number;
  maxItems?: number;
  /** 整数下界（ADR-036 新增的 job startedAt/finishedAt）。 */
  minimum?: number;
  /** 内联对象属性（目前仅 approval.asked.actionRef）；解码只做 object 形状校验。 */
  properties?: Readonly<Record<string, { type?: string }>>;
}

export interface KindDescriptor {
  kind: string;
  required: readonly string[];
  properties: readonly { key: string; value: KindPropertyDescriptor }[];
}

/**
 * 从冻结登记表 `.kinds[]` 逐项转录（kind/required/properties 的类型、枚举、maxBytes、maxItems）。
 * tests 会读取 冻结登记表 work-events-v2.json 并断言本表与登记表完全一致；
 * 登记表新增/修改 kind 而未同步本表时测试失败（避免静默漂移）。
 */
export const WORK_EVENT_V2_KINDS: readonly KindDescriptor[] = [{"kind":"run.started","required":[],"properties":[]},{"kind":"run.ended","required":["status"],"properties":[]},{"kind":"turn.started","required":["turnId"],"properties":[]},{"kind":"turn.ended","required":["turnId","status"],"properties":[{"key":"reason","value":{"type":"string","maxBytes":64}}]},{"kind":"step.started","required":["turnId","stepId"],"properties":[]},{"kind":"step.ended","required":["turnId","stepId","status"],"properties":[]},{"kind":"text.delta","required":["text"],"properties":[{"key":"text","value":{"type":"string","maxBytes":4096}}]},{"kind":"file.change","required":["path","changeKind"],"properties":[{"key":"path","value":{"type":"string"}},{"key":"changeKind","value":{"type":"string"}},{"key":"movePath","value":{"type":"string"}},{"key":"diffRef","value":{"type":"string"}}]},{"kind":"diff","required":["path"],"properties":[{"key":"path","value":{"type":"string"}},{"key":"contentRef","value":{"ref":"contentRef"}}]},{"kind":"tool.call","required":["callId","tool"],"properties":[{"key":"callId","value":{"type":"string"}},{"key":"tool","value":{"type":"string"}},{"key":"argumentsRef","value":{"ref":"contentRef"}},{"key":"argumentsPreview","value":{"type":"string","maxBytes":4096}}]},{"kind":"tool.result","required":["callId","status"],"properties":[{"key":"callId","value":{"type":"string"}},{"key":"status","value":{"type":"string"}},{"key":"contentRef","value":{"ref":"contentRef"}},{"key":"errorPreview","value":{"type":"string","maxBytes":2048}},{"key":"metaPreview","value":{"type":"string","maxBytes":2048}}]},{"kind":"approval.asked","required":["requestId","origin"],"properties":[{"key":"requestId","value":{"type":"string"}},{"key":"actionPreview","value":{"type":"string","maxBytes":2048}},{"key":"actionRef","value":{"type":"object","properties":{"store":{"type":"string"},"id":{"type":"string"}}}},{"key":"sensitive","value":{"type":"boolean"}},{"key":"display","value":{"type":"string","maxBytes":2048}},{"key":"expiresAt","value":{"type":"string"}}]},{"kind":"approval.decided","required":["requestId","decision"],"properties":[{"key":"requestId","value":{"type":"string"}},{"key":"decision","value":{"enum":["allow_once","deny","cancel"]}}]},{"kind":"question.asked","required":["questionId","intent","prompt"],"properties":[{"key":"questionId","value":{"type":"string"}},{"key":"intent","value":{"enum":["ask","plan-review"]}},{"key":"prompt","value":{"type":"string","maxBytes":8192}},{"key":"options","value":{"type":"array","maxItems":32}},{"key":"deadline","value":{"type":"string"}}]},{"kind":"question.answered","required":["questionId","decision"],"properties":[{"key":"questionId","value":{"type":"string"}},{"key":"decision","value":{"enum":["answer","deny","cancel","expired"]}},{"key":"answerHash","value":{"type":"string"}}]},{"kind":"question.expired","required":["questionId"],"properties":[{"key":"questionId","value":{"type":"string"}},{"key":"reason","value":{"enum":["timeout","stopped","closed","restarted"]}}]},{"kind":"plan.updated","required":["planRevision"],"properties":[{"key":"planRevision","value":{"type":"string"}},{"key":"contentRef","value":{"ref":"contentRef"}}]},{"kind":"todo.updated","required":["todos"],"properties":[{"key":"todos","value":{"type":"array","maxItems":100}}]},{"kind":"goal.updated","required":["goalId","revision","action"],"properties":[{"key":"goalId","value":{"type":"string"}},{"key":"revision","value":{"type":"integer"}},{"key":"action","value":{"type":"string"}},{"key":"autoRound","value":{"type":"integer"}}]},{"kind":"agent.started","required":["agentId","origin"],"properties":[{"key":"agentId","value":{"type":"string"}},{"key":"parentAgentId","value":{"type":"string"}},{"key":"model","value":{"type":"string"}}]},{"kind":"agent.updated","required":["agentId","status"],"properties":[{"key":"agentId","value":{"type":"string"}},{"key":"status","value":{"type":"string"}},{"key":"usage","value":{"ref":"contentRef"}}]},{"kind":"agent.ended","required":["agentId","status"],"properties":[{"key":"agentId","value":{"type":"string"}},{"key":"status","value":{"type":"string"}},{"key":"resultRef","value":{"ref":"contentRef"}},{"key":"provider","value":{"type":"string","maxBytes":64}},{"key":"stopReason","value":{"type":"string","maxBytes":64}}]},{"kind":"job.registered","required":["jobId"],"properties":[{"key":"jobId","value":{"type":"string"}},{"key":"commandPreview","value":{"type":"string","maxBytes":2048}},{"key":"kind","value":{"type":"string","maxBytes":32}},{"key":"startedAt","value":{"type":"integer","minimum":0}}]},{"kind":"job.output","required":["jobId","stream"],"properties":[{"key":"jobId","value":{"type":"string"}},{"key":"stream","value":{"enum":["stdout","stderr"]}},{"key":"contentRef","value":{"ref":"contentRef"}}]},{"kind":"job.settled","required":["jobId","status"],"properties":[{"key":"jobId","value":{"type":"string"}},{"key":"status","value":{"type":"string"}},{"key":"exitCode","value":{"type":"integer"}},{"key":"finishedAt","value":{"type":"integer","minimum":0}},{"key":"cause","value":{"type":"string","maxBytes":32}},{"key":"detail","value":{"type":"string","maxBytes":2048}}]},{"kind":"workflow.updated","required":["workflowId","phase"],"properties":[{"key":"workflowId","value":{"type":"string"}},{"key":"phase","value":{"type":"string"}},{"key":"agents","value":{"type":"array"}}]},{"kind":"web.search","required":["queries"],"properties":[{"key":"queries","value":{"type":"array"}},{"key":"resultCount","value":{"type":"integer"}}]},{"kind":"web.result","required":["url"],"properties":[{"key":"url","value":{"type":"string"}},{"key":"title","value":{"type":"string"}},{"key":"contentRef","value":{"ref":"contentRef"}}]},{"kind":"skill.invoked","required":["skill"],"properties":[{"key":"skill","value":{"type":"string"}},{"key":"argumentsPreview","value":{"type":"string","maxBytes":2048}}]},{"kind":"skill.result","required":["skill","status"],"properties":[{"key":"skill","value":{"type":"string"}},{"key":"status","value":{"type":"string"}},{"key":"contentRef","value":{"ref":"contentRef"}}]},{"kind":"mcp.resource","required":["server","uri"],"properties":[{"key":"server","value":{"type":"string"}},{"key":"uri","value":{"type":"string"}},{"key":"contentRef","value":{"ref":"contentRef"}}]},{"kind":"terminal.updated","required":["terminalId","status"],"properties":[{"key":"terminalId","value":{"type":"string"}},{"key":"status","value":{"type":"string"}},{"key":"contentRef","value":{"ref":"contentRef"}}]},{"kind":"artifact.produced","required":["artifactKind"],"properties":[{"key":"artifactKind","value":{"type":"string"}},{"key":"path","value":{"type":"string"}},{"key":"contentRef","value":{"ref":"contentRef"}}]},{"kind":"usage","required":["usage"],"properties":[{"key":"usage","value":{"ref":"contentRef"}}]},{"kind":"notice","required":["message"],"properties":[{"key":"message","value":{"type":"string","maxBytes":4096}},{"key":"level","value":{"enum":["info","warning","error"]}}]},{"kind":"diagnostic","required":["code","message"],"properties":[{"key":"code","value":{"type":"string"}},{"key":"message","value":{"type":"string","maxBytes":4096}}]}];

const KIND_BY_NAME = new Map(WORK_EVENT_V2_KINDS.map((descriptor) => [descriptor.kind, descriptor]));

export interface WorkEventV2DecodeOk {
  ok: true;
  event: WorkEventV2;
  /** 未知 kind 被合成为 notice 时标记，便于上层计数/诊断；不含原始事件类型。 */
  noticeCode?: 'unsupported_event_kind';
}

export interface WorkEventV2DecodeErr {
  ok: false;
  reason: string;
}

export type WorkEventV2Decode = WorkEventV2DecodeOk | WorkEventV2DecodeErr;

const RUN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const TS_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})$/;

export const TEXT_DELTA_MAX_BYTES = 4096;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function utf8Bytes(value: string): number {
  return new TextEncoder().encode(value).length;
}

function isSafeNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function bad(reason: string): WorkEventV2DecodeErr {
  return { ok: false, reason };
}

function validateContentRef(value: unknown, field: string): string | null {
  if (!isRecord(value)) return field + ' 必须是对象';
  for (const key of Object.keys(value)) {
    if (!['store', 'blobId', 'offset', 'length', 'sha256'].includes(key)) return field + ' 包含未知键 ' + key;
  }
  if (value.store !== 'work-blob') return field + '.store 必须是 work-blob';
  if (typeof value.blobId !== 'string' || !SHA256_PATTERN.test(value.blobId)) return field + '.blobId 必须是 64 位小写十六进制';
  if (!isSafeNonNegativeInt(value.offset)) return field + '.offset 必须是非负安全整数';
  if (!isSafeNonNegativeInt(value.length)) return field + '.length 必须是非负安全整数';
  if (value.sha256 !== undefined && (typeof value.sha256 !== 'string' || !SHA256_PATTERN.test(value.sha256))) {
    return field + '.sha256 必须是 64 位小写十六进制';
  }
  return null;
}

function validateContent(value: unknown): string | null {
  if (!isRecord(value)) return 'content 必须是对象';
  for (const key of Object.keys(value)) {
    if (!['preview', 'truncated', 'contentRef', 'sha256'].includes(key)) return 'content 包含未知键 ' + key;
  }
  if (typeof value.preview !== 'string') return 'content.preview 必须是字符串';
  if (utf8Bytes(value.preview) > 4096) return 'content.preview 超过 4096 字节';
  if (typeof value.truncated !== 'boolean') return 'content.truncated 必须是布尔值';
  if (value.contentRef !== undefined) {
    const reason = validateContentRef(value.contentRef, 'content.contentRef');
    if (reason) return reason;
  }
  if (value.sha256 !== undefined && (typeof value.sha256 !== 'string' || !SHA256_PATTERN.test(value.sha256))) {
    return 'content.sha256 必须是 64 位小写十六进制';
  }
  return null;
}

function validateError(value: unknown): string | null {
  if (!isRecord(value)) return 'error 必须是对象';
  for (const key of Object.keys(value)) {
    if (!['code', 'message', 'retriable'].includes(key)) return 'error 包含未知键 ' + key;
  }
  if (typeof value.message !== 'string') return 'error.message 必须是字符串';
  if (utf8Bytes(value.message) > 4096) return 'error.message 超过 4096 字节';
  if (value.code !== undefined && typeof value.code !== 'string') return 'error.code 必须是字符串';
  if (value.retriable !== undefined && typeof value.retriable !== 'boolean') return 'error.retriable 必须是布尔值';
  return null;
}

function validatePayload(kind: string, payload: unknown): string | null {
  if (!isRecord(payload)) return 'payload 必须是对象';
  const descriptor = KIND_BY_NAME.get(kind);
  if (!descriptor) return 'kind 不在冻结登记表中';
  for (const key of Object.keys(payload)) {
    // 登记表中有 required 但未声明 property schema 的 kind 字段（如 turnId/status/origin）
    // 允许出现，但无法做类型约束；其余未知键 fail-closed。
    if (
      !descriptor.required.includes(key)
      && !descriptor.properties.some((property) => property.key === key)
    ) {
      return 'payload 包含未知键 ' + key;
    }
  }
  for (const key of descriptor.required) {
    if (!Object.prototype.hasOwnProperty.call(payload, key)) return 'payload 缺少必填字段 ' + key;
  }
  for (const property of descriptor.properties) {
    if (!Object.prototype.hasOwnProperty.call(payload, property.key)) continue;
    const value = payload[property.key];
    const spec = property.value;
    if (spec.ref === 'contentRef') {
      const reason = validateContentRef(value, 'payload.' + property.key);
      if (reason) return reason;
      continue;
    }
    if (spec.enum) {
      if (typeof value !== 'string' || !spec.enum.includes(value)) return 'payload.' + property.key + ' 不是登记表枚举值';
      continue;
    }
    switch (spec.type) {
      case 'string':
        if (typeof value !== 'string') return 'payload.' + property.key + ' 必须是字符串';
        if (spec.maxBytes !== undefined && utf8Bytes(value) > spec.maxBytes) {
          return 'payload.' + property.key + ' 超过 ' + spec.maxBytes + ' 字节';
        }
        break;
      case 'integer':
        if (!isSafeNonNegativeInt(value)) return 'payload.' + property.key + ' 必须是非负安全整数';
        break;
      case 'boolean':
        if (typeof value !== 'boolean') return 'payload.' + property.key + ' 必须是布尔值';
        break;
      case 'array':
        if (!Array.isArray(value)) return 'payload.' + property.key + ' 必须是数组';
        if (spec.maxItems !== undefined && value.length > spec.maxItems) {
          return 'payload.' + property.key + ' 超过 ' + spec.maxItems + ' 项';
        }
        break;
      case 'object':
        if (!isRecord(value)) return 'payload.' + property.key + ' 必须是对象';
        break;
      default:
        break;
    }
  }
  return null;
}

/** 把未知 kind 合成为登记表内合法的 notice（不携带原始事件类型/原始 payload）。 */
function noticeFromUnknownKind(raw: Record<string, unknown>): WorkEventV2 {
  return {
    v: 2,
    kind: 'notice',
    runId: raw.runId as string,
    ...(typeof raw.turnId === 'string' ? { turnId: raw.turnId } : {}),
    ...(typeof raw.stepId === 'string' ? { stepId: raw.stepId } : {}),
    ...(typeof raw.agentId === 'string' ? { agentId: raw.agentId } : {}),
    ...(typeof raw.parentAgentId === 'string' ? { parentAgentId: raw.parentAgentId } : {}),
    origin: raw.origin as WorkEventV2Origin,
    seq: raw.seq as number,
    ts: raw.ts as string,
    ...(typeof raw.status === 'string' ? { status: raw.status as WorkEventV2Status } : {}),
    payload: {
      message: 'unsupported_event_kind',
      level: 'warning',
    },
  };
}

/** 严格解码一条 v2 工作事件；未知 kind 返回合成的 notice 事件（noticeCode 标记）。 */
export function decodeWorkEventV2(raw: unknown): WorkEventV2Decode {
  if (!isRecord(raw)) return bad('事件必须是对象');
  for (const key of Object.keys(raw)) {
    if (!(WORK_EVENT_V2_ENVELOPE_KEYS as readonly string[]).includes(key)) return bad('事件包含未允许的顶层键 ' + key);
  }
  for (const key of WORK_EVENT_V2_ENVELOPE_REQUIRED) {
    if (!Object.prototype.hasOwnProperty.call(raw, key)) return bad('事件缺少必填字段 ' + key);
  }
  if (raw.v !== WORK_EVENT_V2_VERSION) return bad('v 必须是 2');
  if (typeof raw.kind !== 'string' || raw.kind.length === 0) return bad('kind 必须是非空字符串');
  if (typeof raw.runId !== 'string' || !RUN_ID_PATTERN.test(raw.runId)) return bad('runId 格式无效');
  if (!isSafeNonNegativeInt(raw.seq)) return bad('seq 必须是非负安全整数');
  if (typeof raw.ts !== 'string' || !TS_PATTERN.test(raw.ts)) return bad('ts 必须是 date-time');
  if (typeof raw.origin !== 'string' || !(WORK_EVENT_V2_ORIGINS as readonly string[]).includes(raw.origin)) {
    return bad('origin 不是登记表枚举值');
  }
  // rules.origins.childRequiresParent: child events must identify their parent.
  if (raw.origin === 'child' && !(typeof raw.parentAgentId === 'string' && raw.parentAgentId.length > 0)) {
    return bad('origin=child 必须提供 parentAgentId');
  }
  for (const key of ['turnId', 'stepId', 'agentId', 'parentAgentId']) {
    if (raw[key] !== undefined && typeof raw[key] !== 'string') return bad(key + ' 必须是字符串');
  }
  if (raw.status !== undefined && (typeof raw.status !== 'string' || !(WORK_EVENT_V2_STATUSES as readonly string[]).includes(raw.status))) {
    return bad('status 不是登记表枚举值');
  }
  if (raw.content !== undefined) {
    const reason = validateContent(raw.content);
    if (reason) return bad(reason);
  }
  if (raw.error !== undefined) {
    const reason = validateError(raw.error);
    if (reason) return bad(reason);
  }
  if (!Object.prototype.hasOwnProperty.call(raw, 'payload')) return bad('事件缺少 payload');
  if (!isRecord(raw.payload)) return bad('payload 必须是对象');

  if (!KIND_BY_NAME.has(raw.kind)) {
    return { ok: true, event: noticeFromUnknownKind(raw), noticeCode: 'unsupported_event_kind' };
  }
  const payloadReason = validatePayload(raw.kind, raw.payload);
  if (payloadReason) return bad(payloadReason);

  const event: WorkEventV2 = {
    v: 2,
    kind: raw.kind,
    runId: raw.runId,
    origin: raw.origin as WorkEventV2Origin,
    seq: raw.seq,
    ts: raw.ts,
    payload: { ...raw.payload },
  };
  if (typeof raw.turnId === 'string') event.turnId = raw.turnId;
  if (typeof raw.stepId === 'string') event.stepId = raw.stepId;
  if (typeof raw.agentId === 'string') event.agentId = raw.agentId;
  if (typeof raw.parentAgentId === 'string') event.parentAgentId = raw.parentAgentId;
  if (typeof raw.status === 'string') event.status = raw.status as WorkEventV2Status;
  if (raw.content !== undefined) event.content = raw.content as WorkEventV2Content;
  if (raw.error !== undefined) event.error = raw.error as WorkEventV2Error;
  return { ok: true, event };
}

// ---------------------------------------------------------------------------
// 纯 reducer / 投影
// ---------------------------------------------------------------------------

export const WORK_EVENT_V2_MAX_TEXT = 32000;
export const WORK_EVENT_V2_MAX_ITEMS = 320;
export const WORK_EVENT_V2_MAX_DIFF = 128000;
export const WORK_EVENT_V2_MAX_ORDER = 1000;
export const WORK_EVENT_V2_MAX_NOTICES = 64;
export const WORK_EVENT_V2_MAX_TOOLS = 64;
export const WORK_EVENT_V2_MAX_AGENTS = 64;
export const WORK_EVENT_V2_MAX_WORKFLOWS = 16;
export const WORK_EVENT_V2_MAX_WORKFLOW_AGENTS = 64;
export const WORK_EVENT_V2_MAX_WEB_SEARCHES = 16;
export const WORK_EVENT_V2_MAX_SKILLS = 32;
export const WORK_EVENT_V2_MAX_TODOS = 100;
export const WORK_EVENT_V2_MAX_GOALS = 32;
export const WORK_EVENT_V2_MAX_JOBS = 32;
const WORK_EVENT_V2_MAX_OUTPUT_FILES = 64;

export interface WorkEventV2ToolCall {
  callId: string;
  tool: string;
  argumentsPreview: string | null;
  status: string;
  resultPreview: string | null;
  /** 上游 tool/result.error 的有界摘要（errorPreview）。 */
  resultError: string | null;
  metaPreview: string | null;
  calledSeq: number;
  resultSeq: number | null;
}

export interface WorkEventV2Approval {
  requestId: string;
  display: string | null;
  sensitive: boolean;
  expiresAt: string | null;
  decision: string | null;
  askedSeq: number;
  decidedSeq: number | null;
}

export interface WorkEventV2Question {
  questionId: string;
  intent: string;
  prompt: string;
  options: readonly string[];
  deadline: string | null;
  decision: string | null;
  expiredReason: string | null;
  askedSeq: number;
  settledSeq: number | null;
}

export interface WorkEventV2Notice {
  message: string;
  level: string;
  seq: number;
  ts: string;
  code: string;
}

/** 单个 Agent（子代理 / 工作流内 agent）的生命周期投影。 */
export interface WorkEventV2Agent {
  agentId: string;
  parentAgentId: string | null;
  origin: WorkEventV2Origin;
  status: string;
  /** 上游 provider/stopReason 原词（ADR-036 附加字段）。 */
  provider: string | null;
  stopReason: string | null;
  /** 子代理结果正文（agent.ended envelope.content.preview；超大结果可能带 blob 引用）。 */
  resultPreview: string | null;
  resultTruncated: boolean;
  startedSeq: number;
  endedSeq: number | null;
}

/** 工作流摘要里的一个 agent 条目（来自 workflow.updated.agents[]，只保留已理解字段）。 */
export interface WorkEventV2WorkflowAgent {
  agentId: string;
  seq: number | null;
  childId: string | null;
  label: string | null;
  phase: string | null;
  status: string;
}

/** 工作流投影：phase 为最近一次阶段标题/终态标记，status 只收敛为登记表状态词汇。 */
export interface WorkEventV2Workflow {
  workflowId: string;
  phase: string;
  status: string;
  updatedSeq: number;
  agents: readonly WorkEventV2WorkflowAgent[];
}

/** 目标变化（goal.updated）投影，供时间线观察目标状态变化。 */
export interface WorkEventV2Goal {
  goalId: string;
  revision: number;
  action: string;
  autoRound: number | null;
  seq: number;
  ts: string;
}

export interface WorkEventV2Turn {
  turnId: string;
  status: string;
  /** 上游 turn/end reason 原词（ADR-036 附加字段）。 */
  reason: string | null;
  startedSeq: number;
  endedSeq: number | null;
}

/** 回合/运行错误（envelope.error）：code+message 有界保留，用于时间线失败原因。 */
export interface WorkEventV2RunError {
  code: string;
  message: string;
  seq: number;
}

export interface WorkEventV2Step {
  turnId: string;
  stepId: string;
  status: string;
  startedSeq: number;
  endedSeq: number | null;
}

export interface WorkEventV2FileChange {
  path: string;
  changeKind: string;
  movePath: string | null;
  seq: number;
}

/** 后台任务生命周期投影：jobId/状态/类型/时间/终态原因；不投影 label（命令原文）与输出正文。 */
export interface WorkEventV2Job {
  jobId: string;
  status: string;
  startedTs: string;
  settledTs: string | null;
  /** ADR-036：上游不提供 exitCode；字段保留为历史兼容，来源仅旧记录。 */
  exitCode: number | null;
  /** 任务类型（job.registered.kind）。 */
  kind?: string | null;
  /** 终态原因摘要：cause + detail（detail 常为 exit code/signal/sandbox 说明）。 */
  detail?: string | null;
  finishedAt?: number | null;
  registeredSeq: number;
  settledSeq: number | null;
}

/** 联网搜索（web.search）：保留查询词（有界）。 */
export interface WorkEventV2WebSearch {
  queries: readonly string[];
  resultCount: number | null;
  seq: number;
}

/** 技能调用（skill.invoked）：保留技能名与参数预览。 */
export interface WorkEventV2SkillInvocation {
  skill: string;
  argumentsPreview: string | null;
  seq: number;
}

export interface WorkEventV2Todo {
  content: string;
  status: string;
}

export interface WorkEventV2RunProjection {
  runId: string;
  status: string;
  startedTs: string | null;
  endedTs: string | null;
  lastSeq: number;
  turns: Record<string, WorkEventV2Turn>;
  steps: Record<string, WorkEventV2Step>;
  text: string;
  textTruncated: boolean;
  tools: Record<string, WorkEventV2ToolCall>;
  files: WorkEventV2FileChange[];
  outputFiles: string[];
  approvals: Record<string, WorkEventV2Approval>;
  questions: Record<string, WorkEventV2Question>;
  notices: WorkEventV2Notice[];
  agents: Record<string, WorkEventV2Agent>;
  workflows: Record<string, WorkEventV2Workflow>;
  goals: WorkEventV2Goal[];
  jobs: Record<string, WorkEventV2Job>;
  webSearches: WorkEventV2WebSearch[];
  skills: WorkEventV2SkillInvocation[];
  todos: WorkEventV2Todo[];
  /** 最近一次 envelope.error（回合失败原因）；时间线与 AgentTree 展示。 */
  lastError: WorkEventV2RunError | null;
  plans: number;
  usageEvents: number;
  diagnostics: number;
}

export interface WorkEventV2State {
  runs: Record<string, WorkEventV2RunProjection>;
  /** 已成功解码并应用的事件数（含合成 notice）。 */
  applied: number;
  /** 同一 run 重复 seq 被忽略的次数。 */
  duplicates: number;
  /** seq 小于该 run 已见最大值的次数（仍应用，但计数以便诊断）。 */
  outOfOrder: number;
  /** 有界事件水印（runId:seq），用于重复检测。 */
  order: readonly string[];
}

export function initialWorkEventV2State(): WorkEventV2State {
  return { runs: {}, applied: 0, duplicates: 0, outOfOrder: 0, order: [] };
}

function emptyRun(runId: string): WorkEventV2RunProjection {
  return {
    runId,
    status: 'running',
    startedTs: null,
    endedTs: null,
    lastSeq: -1,
    turns: {},
    steps: {},
    text: '',
    textTruncated: false,
    tools: {},
    files: [],
    outputFiles: [],
    approvals: {},
    questions: {},
    notices: [],
    agents: {},
    workflows: {},
    goals: [],
    jobs: {},
    webSearches: [],
    skills: [],
    todos: [],
    lastError: null,
    plans: 0,
    usageEvents: 0,
    diagnostics: 0,
  };
}

function clipText(text: string, max: number): { text: string; truncated: boolean } {
  const chars = Array.from(text);
  return chars.length <= max
    ? { text, truncated: false }
    : { text: chars.slice(0, max).join(''), truncated: true };
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function runOrEmpty(run: WorkEventV2RunProjection): WorkEventV2RunProjection {
  return {
    ...run,
    turns: { ...run.turns },
    steps: { ...run.steps },
    tools: { ...run.tools },
    files: run.files.slice(),
    approvals: { ...run.approvals },
    questions: { ...run.questions },
    notices: run.notices.slice(),
    agents: { ...run.agents },
    workflows: { ...run.workflows },
    goals: run.goals.slice(),
    jobs: { ...run.jobs },
  };
}

function terminalWeight(status: string): number {
  if (status === 'failed') return 4;
  if (status === 'cancelled' || status === 'interrupted' || status === 'declined') return 3;
  if (status === 'completed') return 2;
  return 0;
}

/** 状态单调：已确认终态不被迟到的 running/unknown 覆盖；不同终态取更保守者。 */
function chooseAgentStatus(previous: string, next: string): string {
  if (next.length === 0) return previous;
  const previousWeight = terminalWeight(previous);
  const nextWeight = terminalWeight(next);
  if (previousWeight > 0 && nextWeight > 0) return previousWeight >= nextWeight ? previous : next;
  if (previousWeight > 0) return previous;
  return next;
}

/** 任务状态收敛：登记表只约束 job.settled.status 为字符串；未知取值按 unknown 展示。 */
function jobStatusOf(value: unknown): string {
  const status = asString(value);
  return (WORK_EVENT_V2_STATUSES as readonly string[]).includes(status) ? status : 'unknown';
}

/** 工作流 phase → 状态词汇：阶段标题理解为运行中，终态词汇原样保留。 */
function agentOrigin(event: WorkEventV2, payload: Record<string, unknown>): WorkEventV2Origin {
  const raw = payload.origin;
  if (typeof raw === 'string' && (WORK_EVENT_V2_ORIGINS as readonly string[]).includes(raw)) {
    return raw as WorkEventV2Origin;
  }
  return event.origin;
}

function workflowStatusOf(phase: string): string {
  if (phase === 'completed' || phase === 'failed' || phase === 'cancelled' || phase === 'interrupted' || phase === 'unknown') {
    return phase;
  }
  return 'running';
}

/** agent 终态传播到各个工作流摘要里的同名条目（agent.ended 不带 workflowId）。 */
function updateWorkflowAgentStatuses(
  run: WorkEventV2RunProjection,
  agentId: string,
  status: string,
): void {
  for (const workflow of Object.values(run.workflows)) {
    const index = workflow.agents.findIndex((agent) => agent.agentId === agentId);
    if (index < 0) continue;
    const agents = workflow.agents.slice();
    agents[index] = { ...agents[index], status: chooseAgentStatus(agents[index].status, status) };
    run.workflows[workflow.workflowId] = { ...workflow, agents };
  }
}

function mapItemStatus(status: string): WorkItem['status'] {
  if (status === 'completed' || status === 'failed' || status === 'declined') return status;
  if (status === 'running') return 'running';
  // 上游取消/中断语义映射为 declined，避免在时间线上显示为未知。
  if (status === 'interrupted' || status === 'cancelled') return 'declined';
  return 'unknown';
}

/** 应用一条已解码事件；重复 seq 幂等忽略，乱序仍应用并计数。 */
export function reduceWorkEventV2(state: WorkEventV2State, event: WorkEventV2): WorkEventV2State {
  const key = event.runId + ':' + event.seq;
  if (state.order.includes(key)) {
    return { ...state, duplicates: state.duplicates + 1 };
  }
  const run = runOrEmpty(state.runs[event.runId] ?? emptyRun(event.runId));
  const outOfOrder = event.seq < run.lastSeq ? state.outOfOrder + 1 : state.outOfOrder;
  if (event.seq > run.lastSeq) run.lastSeq = event.seq;
  const payload = event.payload;

  switch (event.kind) {
    case 'run.started':
      run.startedTs = run.startedTs ?? event.ts;
      if (run.endedTs === null && run.status !== 'completed') run.status = 'running';
      break;
    case 'run.ended':
      run.status = asString(payload.status);
      run.endedTs = event.ts;
      break;
    case 'turn.started': {
      const turnId = asString(payload.turnId);
      run.turns[turnId] = { turnId, status: 'running', reason: null, startedSeq: event.seq, endedSeq: null };
      break;
    }
    case 'turn.ended': {
      const turnId = asString(payload.turnId);
      const previous = run.turns[turnId];
      run.turns[turnId] = {
        turnId,
        status: asString(payload.status),
        reason: typeof payload.reason === 'string' && payload.reason.length > 0 ? payload.reason : null,
        startedSeq: previous ? previous.startedSeq : event.seq,
        endedSeq: event.seq,
      };
      if (event.error) {
        run.lastError = { code: event.error.code ?? '', message: event.error.message, seq: event.seq };
      }
      break;
    }
    case 'step.started': {
      const stepId = asString(payload.stepId);
      run.steps[stepId] = {
        turnId: asString(payload.turnId),
        stepId,
        status: 'running',
        startedSeq: event.seq,
        endedSeq: null,
      };
      break;
    }
    case 'step.ended': {
      const stepId = asString(payload.stepId);
      const previous = run.steps[stepId];
      run.steps[stepId] = {
        turnId: asString(payload.turnId),
        stepId,
        status: asString(payload.status),
        startedSeq: previous ? previous.startedSeq : event.seq,
        endedSeq: event.seq,
      };
      break;
    }
    case 'text.delta': {
      const merged = clipText(run.text + asString(payload.text), WORK_EVENT_V2_MAX_TEXT);
      run.text = merged.text;
      run.textTruncated = run.textTruncated || merged.truncated;
      break;
    }
    case 'tool.call': {
      const callId = asString(payload.callId);
      run.tools[callId] = {
        callId,
        tool: asString(payload.tool),
        argumentsPreview: typeof payload.argumentsPreview === 'string' ? payload.argumentsPreview : null,
        status: 'running',
        resultPreview: null,
        resultError: null,
        metaPreview: null,
        calledSeq: event.seq,
        resultSeq: null,
      };
      break;
    }
    case 'tool.result': {
      const callId = asString(payload.callId);
      const previous = run.tools[callId];
      run.tools[callId] = {
        callId,
        tool: previous ? previous.tool : '',
        argumentsPreview: previous ? previous.argumentsPreview : null,
        status: asString(payload.status),
        resultPreview: event.content ? event.content.preview : null,
        resultError: typeof payload.errorPreview === 'string' ? payload.errorPreview : null,
        metaPreview: typeof payload.metaPreview === 'string' ? payload.metaPreview : null,
        calledSeq: previous ? previous.calledSeq : event.seq,
        resultSeq: event.seq,
      };
      break;
    }
    case 'file.change':
      run.files.push({
        path: asString(payload.path),
        changeKind: asString(payload.changeKind),
        movePath: typeof payload.movePath === 'string' ? payload.movePath : null,
        seq: event.seq,
      });
      break;
    case 'plan.updated':
      run.plans += 1;
      break;
    case 'usage':
      run.usageEvents += 1;
      break;
    case 'approval.asked': {
      const requestId = asString(payload.requestId);
      run.approvals[requestId] = {
        requestId,
        display: typeof payload.display === 'string' ? payload.display : null,
        sensitive: payload.sensitive === true,
        expiresAt: typeof payload.expiresAt === 'string' ? payload.expiresAt : null,
        decision: null,
        askedSeq: event.seq,
        decidedSeq: null,
      };
      break;
    }
    case 'approval.decided': {
      const requestId = asString(payload.requestId);
      const previous = run.approvals[requestId];
      run.approvals[requestId] = {
        requestId,
        display: previous ? previous.display : null,
        sensitive: previous ? previous.sensitive : false,
        expiresAt: previous ? previous.expiresAt : null,
        decision: asString(payload.decision),
        askedSeq: previous ? previous.askedSeq : event.seq,
        decidedSeq: event.seq,
      };
      break;
    }
    case 'question.asked': {
      const questionId = asString(payload.questionId);
      const options = Array.isArray(payload.options)
        ? payload.options.map((option) => (typeof option === 'string' ? option : JSON.stringify(option)))
        : [];
      run.questions[questionId] = {
        questionId,
        intent: asString(payload.intent),
        prompt: asString(payload.prompt),
        options,
        deadline: typeof payload.deadline === 'string' ? payload.deadline : null,
        decision: null,
        expiredReason: null,
        askedSeq: event.seq,
        settledSeq: null,
      };
      break;
    }
    case 'question.answered': {
      const questionId = asString(payload.questionId);
      const previous = run.questions[questionId];
      run.questions[questionId] = {
        questionId,
        intent: previous ? previous.intent : '',
        prompt: previous ? previous.prompt : '',
        options: previous ? previous.options : [],
        deadline: previous ? previous.deadline : null,
        decision: asString(payload.decision),
        expiredReason: null,
        askedSeq: previous ? previous.askedSeq : event.seq,
        settledSeq: event.seq,
      };
      break;
    }
    case 'question.expired': {
      const questionId = asString(payload.questionId);
      const previous = run.questions[questionId];
      run.questions[questionId] = {
        questionId,
        intent: previous ? previous.intent : '',
        prompt: previous ? previous.prompt : '',
        options: previous ? previous.options : [],
        deadline: previous ? previous.deadline : null,
        decision: previous ? previous.decision : null,
        expiredReason: asString(payload.reason),
        askedSeq: previous ? previous.askedSeq : event.seq,
        settledSeq: event.seq,
      };
      break;
    }
    case 'agent.started': {
      const agentId = asString(payload.agentId);
      const previous = run.agents[agentId];
      const payloadParent = typeof payload.parentAgentId === 'string' ? payload.parentAgentId : '';
      const envelopeParent = typeof event.parentAgentId === 'string' ? event.parentAgentId : '';
      const parent = payloadParent.length > 0 ? payloadParent : envelopeParent;
      if (agentId.length > 0 && (previous !== undefined || Object.keys(run.agents).length < WORK_EVENT_V2_MAX_AGENTS)) {
        run.agents[agentId] = {
          agentId,
          parentAgentId: parent.length > 0 ? parent : previous ? previous.parentAgentId : null,
          origin: previous !== undefined ? previous.origin : agentOrigin(event, payload),
          status: previous ? previous.status : 'running',
          provider: previous ? previous.provider : typeof payload.provider === 'string' ? payload.provider : null,
          stopReason: previous ? previous.stopReason : typeof payload.stopReason === 'string' ? payload.stopReason : null,
          resultPreview: previous ? previous.resultPreview : null,
          resultTruncated: previous ? previous.resultTruncated : false,
          startedSeq: previous ? previous.startedSeq : event.seq,
          endedSeq: previous ? previous.endedSeq : null,
        };
        if (previous !== undefined && previous.parentAgentId !== null) {
          run.agents[agentId].parentAgentId = previous.parentAgentId;
        }
      }
      break;
    }
    case 'agent.updated': {
      const agentId = asString(payload.agentId);
      const status = asString(payload.status);
      const previous = run.agents[agentId];
      if (agentId.length > 0 && previous !== undefined) {
        run.agents[agentId] = { ...previous, status: chooseAgentStatus(previous.status, status) };
      } else if (agentId.length > 0 && Object.keys(run.agents).length < WORK_EVENT_V2_MAX_AGENTS) {
        run.agents[agentId] = {
          agentId,
          parentAgentId: null,
          origin: agentOrigin(event, payload),
          status: chooseAgentStatus('unknown', status),
          provider: typeof payload.provider === 'string' ? payload.provider : null,
          stopReason: typeof payload.stopReason === 'string' ? payload.stopReason : null,
          resultPreview: null,
          resultTruncated: false,
          startedSeq: event.seq,
          endedSeq: null,
        };
      }
      break;
    }
    case 'agent.ended': {
      const agentId = asString(payload.agentId);
      if (agentId.length > 0) {
        const previous = run.agents[agentId];
        const envelopeParent = typeof event.parentAgentId === 'string' ? event.parentAgentId : '';
        const status = chooseAgentStatus(previous ? previous.status : 'unknown', asString(payload.status));
        if (previous === undefined && Object.keys(run.agents).length >= WORK_EVENT_V2_MAX_AGENTS) break;
        run.agents[agentId] = {
          agentId,
          parentAgentId: previous ? previous.parentAgentId : envelopeParent.length > 0 ? envelopeParent : null,
          origin: previous ? previous.origin : agentOrigin(event, payload),
          status,
          provider:
            typeof payload.provider === 'string'
              ? payload.provider
              : previous
                ? previous.provider
                : null,
          stopReason:
            typeof payload.stopReason === 'string'
              ? payload.stopReason
              : previous
                ? previous.stopReason
                : null,
          resultPreview: event.content
            ? event.content.preview
            : previous
              ? previous.resultPreview
              : null,
          resultTruncated: event.content
            ? event.content.truncated
            : previous
              ? previous.resultTruncated
              : false,
          startedSeq: previous ? previous.startedSeq : event.seq,
          endedSeq: previous && previous.endedSeq !== null ? previous.endedSeq : event.seq,
        };
        updateWorkflowAgentStatuses(run, agentId, status);
      }
      break;
    }
    case 'workflow.updated': {
      const workflowId = asString(payload.workflowId);
      const previous = run.workflows[workflowId];
      if (workflowId.length === 0) break;
      if (previous === undefined && Object.keys(run.workflows).length >= WORK_EVENT_V2_MAX_WORKFLOWS) break;
      const agents: WorkEventV2WorkflowAgent[] = previous ? previous.agents.slice() : [];
      if (Array.isArray(payload.agents)) {
        for (const raw of payload.agents) {
          if (!isRecord(raw)) continue;
          const agentId = asString(raw.agentId);
          if (agentId.length === 0) continue;
          const entry: WorkEventV2WorkflowAgent = {
            agentId,
            seq: isSafeNonNegativeInt(raw.seq) ? raw.seq : null,
            childId: typeof raw.childId === 'string' && raw.childId.length > 0 ? raw.childId : null,
            label: typeof raw.label === 'string' && raw.label.length > 0 ? raw.label : null,
            phase: typeof raw.phase === 'string' && raw.phase.length > 0 ? raw.phase : null,
            status: typeof raw.status === 'string' && raw.status.length > 0 ? raw.status : 'running',
          };
          const index = agents.findIndex((agent) => agent.agentId === agentId);
          if (index >= 0) {
            const prior = agents[index];
            agents[index] = {
              agentId,
              seq: entry.seq === null ? prior.seq : entry.seq,
              childId: entry.childId === null ? prior.childId : entry.childId,
              label: entry.label === null ? prior.label : entry.label,
              phase: entry.phase === null ? prior.phase : entry.phase,
              status: chooseAgentStatus(prior.status, entry.status),
            };
          } else if (agents.length < WORK_EVENT_V2_MAX_WORKFLOW_AGENTS) {
            agents.push(entry);
          }
        }
      }
      const phase = asString(payload.phase);
      const nextStatus = workflowStatusOf(phase);
      // 终态单调：已结束的工作流不被迟到的非终态阶段帧（例如乱序/重放的 running）回退。
      const terminalPrevious = previous !== undefined && previous.status !== 'running';
      const keepTerminal = terminalPrevious && nextStatus === 'running';
      run.workflows[workflowId] = {
        workflowId,
        phase: keepTerminal ? previous.phase : phase,
        status: keepTerminal ? previous.status : previous ? chooseAgentStatus(previous.status, nextStatus) : nextStatus,
        updatedSeq: event.seq,
        agents,
      };
      break;
    }
    case 'web.search': {
      const queries = Array.isArray(payload.queries)
        ? payload.queries
            .filter((query): query is string => typeof query === 'string' && query.length > 0)
            .slice(0, 8)
        : [];
      if (queries.length === 0) break;
      run.webSearches = [
        ...run.webSearches,
        {
          queries,
          resultCount: isSafeNonNegativeInt(payload.resultCount) ? payload.resultCount : null,
          seq: event.seq,
        },
      ].slice(-WORK_EVENT_V2_MAX_WEB_SEARCHES);
      break;
    }
    case 'skill.invoked': {
      const skill = asString(payload.skill);
      if (skill.length === 0) break;
      run.skills = [
        ...run.skills,
        {
          skill,
          argumentsPreview:
            typeof payload.argumentsPreview === 'string' ? payload.argumentsPreview : null,
          seq: event.seq,
        },
      ].slice(-WORK_EVENT_V2_MAX_SKILLS);
      break;
    }
    case 'todo.updated': {
      if (!Array.isArray(payload.todos)) break;
      run.todos = payload.todos
        .filter(isRecord)
        .map((todo) => ({
          content: asString(todo.content),
          status: asString(todo.status),
        }))
        .filter((todo) => todo.content.length > 0)
        .slice(0, WORK_EVENT_V2_MAX_TODOS);
      break;
    }
    case 'goal.updated': {
      const goalId = asString(payload.goalId);
      if (goalId.length > 0) {
        run.goals = [
          ...run.goals,
          {
            goalId,
            revision: isSafeNonNegativeInt(payload.revision) ? payload.revision : 0,
            action: asString(payload.action),
            autoRound: isSafeNonNegativeInt(payload.autoRound) ? payload.autoRound : null,
            seq: event.seq,
            ts: event.ts,
          },
        ].slice(-WORK_EVENT_V2_MAX_GOALS);
      }
      break;
    }
    case 'job.registered': {
      const jobId = asString(payload.jobId);
      if (jobId.length === 0) break;
      const previous = run.jobs[jobId];
      // 终态不被迟到的 registered 覆盖；新 job 受数量上限约束。
      if (previous !== undefined && previous.settledSeq !== null) break;
      if (previous === undefined && Object.keys(run.jobs).length >= WORK_EVENT_V2_MAX_JOBS) break;
      run.jobs[jobId] = {
        jobId,
        status: previous ? previous.status : 'running',
        startedTs: previous ? previous.startedTs : event.ts,
        settledTs: previous ? previous.settledTs : null,
        exitCode: previous ? previous.exitCode : null,
        kind:
          typeof payload.kind === 'string' && payload.kind.length > 0
            ? payload.kind
            : previous
              ? previous.kind
              : null,
        detail: previous ? previous.detail : null,
        finishedAt: previous ? previous.finishedAt : null,
        registeredSeq: previous ? previous.registeredSeq : event.seq,
        settledSeq: previous ? previous.settledSeq : null,
      };
      break;
    }
    case 'job.settled': {
      const jobId = asString(payload.jobId);
      if (jobId.length === 0) break;
      const previous = run.jobs[jobId];
      if (previous !== undefined && previous.settledSeq !== null) break;
      if (previous === undefined && Object.keys(run.jobs).length >= WORK_EVENT_V2_MAX_JOBS) break;
      run.jobs[jobId] = {
        jobId,
        status: jobStatusOf(payload.status),
        startedTs: previous ? previous.startedTs : event.ts,
        settledTs: event.ts,
        exitCode: isSafeNonNegativeInt(payload.exitCode) ? payload.exitCode : previous ? previous.exitCode : null,
        kind: previous ? previous.kind : null,
        detail: jobDetailText(payload),
        finishedAt: isSafeNonNegativeInt(payload.finishedAt) ? payload.finishedAt : null,
        registeredSeq: previous ? previous.registeredSeq : event.seq,
        settledSeq: event.seq,
      };
      break;
    }
    case 'artifact.produced': {
      const path = asString(payload.path);
      if (payload.artifactKind === 'file' && path.trim() && !run.outputFiles.includes(path)) {
        run.outputFiles = [...run.outputFiles, path].slice(-WORK_EVENT_V2_MAX_OUTPUT_FILES);
      }
      break;
    }
    case 'diagnostic':
      run.diagnostics += 1;
      run.notices = [...run.notices, {
        message: asString(payload.message),
        level: 'error',
        seq: event.seq,
        ts: event.ts,
        code: asString(payload.code),
      }].slice(-WORK_EVENT_V2_MAX_NOTICES);
      break;
    case 'notice':
      run.notices = [...run.notices, {
        message: asString(payload.message),
        level: typeof payload.level === 'string' ? payload.level : 'info',
        seq: event.seq,
        ts: event.ts,
        code: '',
      }].slice(-WORK_EVENT_V2_MAX_NOTICES);
      break;
    default:
      // 登记表内其它 kind（agent/job/workflow/web/skill/mcp/terminal/artifact/todo/goal/diff）
      // 当前投影不消费；仍已通过解码与重复/乱序检查，由时间线选择器按需扩展。
      break;
  }

  const order = [...state.order, key].slice(-WORK_EVENT_V2_MAX_ORDER);
  return {
    runs: { ...state.runs, [event.runId]: run },
    applied: state.applied + 1,
    duplicates: state.duplicates,
    outOfOrder,
    order,
  };
}

export function selectRun(state: WorkEventV2State, runId: string): WorkEventV2RunProjection | null {
  return state.runs[runId] ?? null;
}

export function selectRunStatus(state: WorkEventV2State, runId: string): string {
  return state.runs[runId]?.status ?? 'unknown';
}

export function selectRunText(state: WorkEventV2State, runId: string): { text: string; truncated: boolean } {
  const run = state.runs[runId];
  return run ? { text: run.text, truncated: run.textTruncated } : { text: '', truncated: false };
}

export function selectToolPairs(state: WorkEventV2State, runId: string): WorkEventV2ToolCall[] {
  const run = state.runs[runId];
  if (!run) return [];
  return Object.values(run.tools).sort((left, right) => left.calledSeq - right.calledSeq);
}

export function selectApprovals(state: WorkEventV2State, runId: string): WorkEventV2Approval[] {
  const run = state.runs[runId];
  if (!run) return [];
  return Object.values(run.approvals).sort((left, right) => left.askedSeq - right.askedSeq);
}

export function selectQuestions(state: WorkEventV2State, runId: string): WorkEventV2Question[] {
  const run = state.runs[runId];
  if (!run) return [];
  return Object.values(run.questions).sort((left, right) => left.askedSeq - right.askedSeq);
}

export function selectNotices(state: WorkEventV2State, runId: string): WorkEventV2Notice[] {
  const run = state.runs[runId];
  return run ? run.notices.slice() : [];
}

/** Agent 生命周期投影（按开始 seq 排序）。 */
export function selectAgents(state: WorkEventV2State, runId: string): WorkEventV2Agent[] {
  const run = state.runs[runId];
  if (!run) return [];
  return Object.values(run.agents).sort((left, right) => left.startedSeq - right.startedSeq);
}

/** Agent 状态聚合计数（运行/完成/失败/取消/未知；total 为全部 agent 数）。 */
export interface AgentAggregateCounts {
  running: number;
  completed: number;
  failed: number;
  cancelled: number;
  unknown: number;
  total: number;
}

export const EMPTY_AGENT_AGGREGATE_COUNTS: AgentAggregateCounts = Object.freeze({
  running: 0,
  completed: 0,
  failed: 0,
  cancelled: 0,
  unknown: 0,
  total: 0,
});

/** 状态 → 聚合桶：cancelled/interrupted/declined 统一计入“取消”，不推断未出现的终态。 */
function aggregateBucket(status: string): keyof Omit<AgentAggregateCounts, 'total'> {
  if (status === 'running') return 'running';
  if (status === 'completed') return 'completed';
  if (status === 'failed') return 'failed';
  if (status === 'cancelled' || status === 'interrupted' || status === 'declined') return 'cancelled';
  return 'unknown';
}

/** 对一组 agent 状态做有界聚合（不伪造结果内容）。 */
export function countAgentStatuses(statuses: Iterable<string>): AgentAggregateCounts {
  const counts: AgentAggregateCounts = { ...EMPTY_AGENT_AGGREGATE_COUNTS };
  for (const status of statuses) {
    counts[aggregateBucket(status)] += 1;
    counts.total += 1;
  }
  return counts;
}

/** 工作流结束原因：仅当投影已进入终态时返回；运行中为 null（不推断）。 */
export function workflowOutcome(workflow: Pick<WorkEventV2Workflow, 'status'>): string | null {
  if (workflow.status === 'running' || workflow.status === 'started' || workflow.status === '') return null;
  return workflow.status;
}

/** 工作流聚合视图：保留阶段/终态/结束原因与 per-workflow agent 计数。 */
export interface WorkflowAggregate extends WorkEventV2Workflow {
  counts: AgentAggregateCounts;
  /** 终态结束原因（completed/failed/cancelled/interrupted/unknown）；运行中为 null。 */
  outcome: string | null;
}

/** AgentTree 汇总投影：全局计数 + 工作流聚合 + agent 列表（乱序/重复已由 reducer 幂等处理）。 */
export interface AgentTreeAggregate {
  counts: AgentAggregateCounts;
  workflows: readonly WorkflowAggregate[];
  agents: readonly WorkEventV2Agent[];
}

export function selectAgentTreeAggregate(state: WorkEventV2State, runId: string): AgentTreeAggregate {
  const agents = selectAgents(state, runId);
  const counts = countAgentStatuses(agents.map((agent) => agent.status));
  const workflows = selectWorkflows(state, runId).map((workflow) => ({
    ...workflow,
    counts: countAgentStatuses(workflow.agents.map((agent) => agent.status)),
    outcome: workflowOutcome(workflow),
  }));
  return { counts, workflows, agents };
}

/** 工作流投影（按最近更新 seq 排序）。 */
export function selectWorkflows(state: WorkEventV2State, runId: string): WorkEventV2Workflow[] {
  const run = state.runs[runId];
  if (!run) return [];
  return Object.values(run.workflows).sort((left, right) => left.updatedSeq - right.updatedSeq);
}

/** 目标变化投影（按事件 seq 排序）。 */
export function selectGoals(state: WorkEventV2State, runId: string): WorkEventV2Goal[] {
  const run = state.runs[runId];
  if (!run) return [];
  return run.goals.slice();
}

/** 后台任务投影（按注册 seq 排序；终态含 settledTs/exitCode）。 */
export function selectJobs(state: WorkEventV2State, runId: string): WorkEventV2Job[] {
  const run = state.runs[runId];
  if (!run) return [];
  return Object.values(run.jobs).sort((left, right) => left.registeredSeq - right.registeredSeq);
}

/** job.settled 终态原因：cause 与 detail（exit code/signal/sandbox 说明）合成有界文本。 */
function jobDetailText(payload: Record<string, unknown>): string | null {
  const cause = typeof payload.cause === 'string' ? payload.cause : '';
  const detail = typeof payload.detail === 'string' ? payload.detail : '';
  if (cause.length === 0 && detail.length === 0) return null;
  if (cause.length === 0) return detail;
  if (detail.length === 0) return cause;
  return cause + '：' + detail;
}

const GOAL_ACTION_LABEL: Readonly<Record<string, string>> = {
  create: '建立',
  edit: '编辑',
  pause: '暂停',
  resume: '继续',
  complete: '完成',
  block: '阻塞',
  clear: '清除',
};

function goalActionLabel(action: string): string {
  return GOAL_ACTION_LABEL[action] ?? action;
}

/**
 * 与现有 WorkTrace/WorkTimeline 的最小映射：产出既有 WorkViewState（items/diff/truncated）。
 * 只做展示投影，不改变解码/reducer 状态；diff 事件仅带 contentRef，无内联文本，故不伪造 diff。
 */
export function projectWorkViewState(state: WorkEventV2State, runId: string): WorkViewState {
  const run = state.runs[runId];
  if (!run) return { items: [], diff: '', truncated: false };
  const items: WorkItem[] = [];
  for (const tool of selectToolPairs(state, runId)) {
    items.push({
      id: 'tool:' + tool.callId,
      kind: 'tool',
      title: tool.tool.length > 0 ? tool.tool : '工具调用',
      status: tool.resultSeq === null ? 'running' : mapItemStatus(tool.status),
      detail: tool.argumentsPreview,
      // 工具错误摘要优先展示；大内容 preview 与错误可同时存在。
      output:
        tool.resultError === null
          ? tool.resultPreview
          : tool.resultPreview === null
            ? tool.resultError
            : tool.resultError + '\n' + tool.resultPreview,
      files: [],
      truncated: false,
    });
  }
  for (const file of run.files) {
    items.push({
      id: 'file:' + file.seq,
      kind: 'file-change',
      title: file.path,
      status: 'completed',
      detail: file.changeKind,
      output: null,
      files: [{ path: file.path, kind: file.changeKind, movePath: file.movePath, diff: '' }],
      truncated: false,
    });
  }
  for (const approval of selectApprovals(state, runId)) {
    items.push({
      id: 'approval:' + approval.requestId,
      kind: 'tool',
      title: '确认请求',
      status: approval.decision === null ? 'running' : mapItemStatus(approval.decision === 'allow_once' ? 'completed' : 'declined'),
      detail: approval.display,
      output: null,
      files: [],
      truncated: false,
    });
  }
  for (const question of selectQuestions(state, runId)) {
    items.push({
      id: 'question:' + question.questionId,
      kind: 'tool',
      title: question.intent === 'plan-review' ? '计划审阅' : '提问',
      status: question.settledSeq === null ? 'running' : 'completed',
      detail: question.prompt,
      output: null,
      files: [],
      truncated: false,
    });
  }
  for (const goal of selectGoals(state, runId)) {
    items.push({
      id: 'goal:' + goal.goalId + ':' + String(goal.seq),
      kind: 'plan',
      title: '目标更新',
      status: 'completed',
      detail:
        '目标 ' + goal.goalId +
        ' · 修订 ' + String(goal.revision) +
        ' · ' + goalActionLabel(goal.action) +
        (goal.autoRound === null ? '' : ' · 自动轮次 ' + String(goal.autoRound)),
      output: null,
      files: [],
      truncated: false,
    });
  }
  for (const skill of run.skills) {
    items.push({
      id: 'skill:' + skill.seq,
      kind: 'tool',
      title: '技能 · ' + skill.skill,
      status: 'completed',
      detail: skill.argumentsPreview,
      output: null,
      files: [],
      truncated: false,
    });
  }
  for (const search of run.webSearches) {
    items.push({
      id: 'web-search:' + search.seq,
      kind: 'tool',
      title: '联网搜索',
      status: 'completed',
      detail: search.queries.join('；'),
      output: null,
      files: [],
      truncated: false,
    });
  }
  if (run.todos.length > 0) {
    items.push({
      id: 'todos:latest',
      kind: 'plan',
      title: '任务清单',
      status: 'completed',
      detail: run.todos
        .map((todo) => (todo.status === 'completed' ? '✓ ' : todo.status === 'in_progress' ? '… ' : '· ') + todo.content)
        .join('\n'),
      output: null,
      files: [],
      truncated: false,
    });
  }
  for (const agent of selectAgents(state, runId)) {
    items.push({
      id: 'subagent:' + agent.agentId,
      kind: 'subagent',
      title: '子代理',
      status: mapItemStatus(agent.status),
      detail: agent.stopReason,
      output: agent.resultPreview,
      files: [],
      truncated: agent.resultTruncated,
    });
  }
  for (const path of run.outputFiles) {
    items.push({
      id: 'output:' + path,
      kind: 'artifact',
      title: '交付文件',
      status: 'completed',
      detail: null,
      output: null,
      files: [{path,kind:'artifact',diff:''}],
      truncated: false,
    });
  }
  for (const job of selectJobs(state, runId)) {
    items.push({
      id: 'job:' + job.jobId,
      kind: 'tool',
      title: '后台任务' + (job.kind === null || job.kind === undefined ? '' : ' · ' + job.kind),
      status: job.settledSeq === null ? 'running' : mapItemStatus(job.status),
      detail: job.detail ?? null,
      output: null,
      files: [],
      truncated: false,
    });
  }
  if (run.lastError !== null) {
    items.push({
      id: 'error:' + run.lastError.seq,
      kind: 'tool',
      title: '本轮失败原因',
      status: 'failed',
      detail: run.lastError.message,
      output: null,
      files: [],
      truncated: false,
    });
  }
  for (const notice of run.notices) {
    items.push({
      id: 'notice:' + notice.seq,
      kind: 'tool',
      title: '提示',
      status: notice.level === 'error' ? 'failed' : notice.level === 'warning' ? 'declined' : 'completed',
      detail: notice.message,
      output: null,
      files: [],
      truncated: false,
    });
  }
  const trimmedItems = items.slice(-WORK_EVENT_V2_MAX_ITEMS);
  return {
    items: trimmedItems,
    ...(run.todos.length?{planSteps:run.todos}:{}),
    diff: '',
    truncated: items.length > WORK_EVENT_V2_MAX_ITEMS || run.textTruncated,
  };
}

// ---------------------------------------------------------------------------
// W10：运行中实时 v2 帧（Agent/Workflow/Jobs 可见性）
//
// Rust 侧只实时回传可见性子集（agent.* / workflow.updated / job.*），且这些帧
// **永不落盘**；本 store 只保存内存中的局部投影，供 AgentTree/JobsPanel 运行中增量展示。
// 运行结束/失败/中断时由 harnessRuntime 调用 clear，组件自行回落 journal 回放。
// ---------------------------------------------------------------------------

/** 实时可见性子集（与 Rust 侧 is_live_work_kind 对齐；解码边界再次防御）。 */
export const LIVE_WORK_EVENT_V2_KINDS = [
  'agent.started',
  'agent.updated',
  'agent.ended',
  'workflow.updated',
  'job.registered',
  'job.settled',
  'job.output',
] as const;

export function isLiveWorkEventV2Kind(kind: string): boolean {
  return kind === 'workflow.updated' || kind.startsWith('agent.') || kind.startsWith('job.');
}

/**
 * 严格解码一条运行中实时帧；坏帧 / 跨 run / 非可见性 kind → null。
 * fail-soft：展示数据异常绝不拖垮整轮（调用方直接丢弃）。
 */
export function decodeWorkEventV2Live(
  raw: unknown,
  expectedRunId?: string,
): WorkEventV2 | null {
  const decoded = decodeWorkEventV2(raw);
  if (!decoded.ok) return null;
  const event = decoded.event;
  if (expectedRunId !== undefined && event.runId !== expectedRunId) return null;
  if (!isLiveWorkEventV2Kind(event.kind)) return null;
  return event;
}

export const LIVE_WORK_EVENT_MAX_RUNS = 4;
export const LIVE_WORK_EVENT_MAX_FRAMES_PER_RUN = 2000;
export const LIVE_WORK_EVENT_MAX_CLOSED_RUNS = 16;

export interface LiveWorkEventV2Store {
  /** 应用一条已解码实时帧：重复 seq 幂等、乱序仍应用（与 reduce 同语义）；跨 run / 已清理 run 忽略。 */
  ingest(runId: string, event: WorkEventV2): void;
  /** 运行结束/失败/中断：清理实时态并封口（之后迟到帧不再重建）。 */
  clear(runId: string): void;
  /** 当前实时态；无则 null（调用方回落到 journal 回放）。 */
  get(runId: string): WorkEventV2State | null;
  /** 订阅变化（React useSyncExternalStore 接口）。 */
  subscribe(listener: () => void): () => void;
  /** 当前持有实时态的 run（诊断/测试用）。 */
  activeRunIds(): string[];
}

export function createLiveWorkEventV2Store(
  options: { maxRuns?: number; maxFramesPerRun?: number } = {},
): LiveWorkEventV2Store {
  const maxRuns = options.maxRuns ?? LIVE_WORK_EVENT_MAX_RUNS;
  const maxFramesPerRun = options.maxFramesPerRun ?? LIVE_WORK_EVENT_MAX_FRAMES_PER_RUN;
  const runs = new Map<string, { state: WorkEventV2State; frames: number }>();
  const closed = new Set<string>();
  const listeners = new Set<() => void>();

  const notify = (): void => {
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch {
        // 单个订阅者异常不影响其它订阅者。
      }
    }
  };

  return {
    ingest(runId, event) {
      if (runId.length === 0 || event.runId !== runId || closed.has(runId)) return;
      const existing = runs.get(runId);
      if (existing !== undefined && existing.frames >= maxFramesPerRun) return;
      if (existing === undefined && runs.size >= maxRuns) {
        const oldest = runs.keys().next().value;
        if (oldest !== undefined) runs.delete(oldest);
      }
      const state = existing === undefined ? initialWorkEventV2State() : existing.state;
      runs.set(runId, {
        state: reduceWorkEventV2(state, event),
        frames: (existing?.frames ?? 0) + 1,
      });
      notify();
    },
    clear(runId) {
      if (runId.length === 0) return;
      closed.add(runId);
      while (closed.size > LIVE_WORK_EVENT_MAX_CLOSED_RUNS) {
        const oldest = closed.values().next().value;
        if (oldest === undefined) break;
        closed.delete(oldest);
      }
      if (runs.delete(runId)) notify();
    },
    get(runId) {
      return runs.get(runId)?.state ?? null;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    activeRunIds() {
      return [...runs.keys()];
    },
  };
}

/** 应用级单例：harnessRuntime 写入，AgentTree/JobsPanel 只读订阅；不持久化。 */
export const liveWorkEventV2Store = createLiveWorkEventV2Store();
