import type { ExecutionPolicy, WorkSupport } from './executionPolicy.js';
import type { WorkEvent } from './workEvents.js';
import type { WorkEventV2 } from './workEventsV2.js';
import type { ModelDescriptor } from './modelCapabilities.js';
import type { TokenCounts } from './types.js';
import type { TurnAttachment } from './attachmentTransport.js';
export interface HarnessRoute { harnessId: string; connectionId: string; providerId: string }
/**
 * W6 原生命令通道契约（MVP 只开放 /compact）。
 * - 清单结构对齐桥接命令清单 RPC 的 descriptor（name/description/input?）。
 * - 请求只带前端已解析的通用身份；backend session id 永远由 Rust 从绑定存储读取。
 * - 结果是有界结构：ok=true 时 text 已由桥接本地化为中文；ok=false 时 code 稳定、message 中文。
 */
export interface DshCommandDescriptor { name: string; description: string; input?: { hint: string; attachments?: boolean } }
export interface DshCommandRequest {
  localThreadId: string; line: string; model: string; effort?: string; policy: ExecutionPolicy;
}
export interface DshCommandOutcome {
  ok: boolean; commandId?: string; kind?: 'success' | 'error'; text?: string; resultCode?: string;
  sourceEventSeq?: number; code?: string; message?: string; warning?: string;
}
export interface ConnectionProfile extends HarnessRoute {
  name: string; enabled: boolean;
  selection: { model: string; reasoning?: string; serviceTier?: string };
}
export interface ProviderDescriptor { id: string; name: string; connectionId: string; availability: 'available' | 'desktop' | 'pending' }
export const FEATURE_STATES = ['supported', 'unsupported', 'unavailable', 'experimental'] as const;
export type HarnessFeatureState = (typeof FEATURE_STATES)[number];
/** 由 adapter 自报、Core 只校验形状的能力条目；缺省表示该后端没有声明。 */
export interface HarnessFeature { id: string; label: string; state: HarnessFeatureState; scope?: string; reason?: string }
// ---------------------------------------------------------------------------
// 单一能力模型：features[] 是唯一公开面
// ---------------------------------------------------------------------------
//
// 旧布尔块 `capabilities` 已删除。下面这些核心 id 是共享契约
// `contracts/harness-feature-ids.json` 的 TypeScript 镜像（Rust 侧见
// `src-tauri/src/harness_features.rs`），由契约测试双向比对。
// 任何布尔语义都必须经过 hasFeature()/capabilitiesFromFeatures() 派生，禁止另立字段。

/** 核心能力 id（共享契约的 TS 常量）。 */
export const FEATURE_IDS = {
  text: 'text',
  streaming: 'streaming',
  resume: 'resume',
  usage: 'usage',
  tools: 'tools',
  attachments: 'attachments',
  history: 'history',
  serviceTiers: 'service-tiers',
  cancellationTurn: 'cancellation.turn',
  cancellationProcessShutdown: 'cancellation.process-shutdown',
  processTrace: 'process.trace',
  processThinking: 'process.thinking',
  processSubagents: 'process.subagents',
  agentsControl: 'agents.control',
  sessionTitle: 'session.title',
} as const;
export type CoreFeatureId = (typeof FEATURE_IDS)[keyof typeof FEATURE_IDS];
/** 核心 id 的通用展示文案；adapter 可用更具体的 label 覆盖同一 id。 */
export const CORE_FEATURE_LABELS: Record<CoreFeatureId, string> = {
  text: '文字对话',
  streaming: '流式回复',
  resume: '会话恢复',
  usage: '用量统计',
  tools: '原生工具',
  attachments: '附件',
  history: '本机会话历史',
  'service-tiers': '服务层级',
  'cancellation.turn': '本轮取消（保留连接）',
  'cancellation.process-shutdown': '进程关闭取消',
  'process.trace': '过程时间线',
  'process.thinking': '模型思考过程',
  'process.subagents': '子代理过程',
  'agents.control': '子代理控制',
  'session.title': '原生会话标题',
};
/** 组合目录声明核心能力时使用（只有 supported 的核心位）。 */
export function supportedFeature(id: CoreFeatureId): HarnessFeature {
  return { id, label: CORE_FEATURE_LABELS[id], state: 'supported' };
}
/** 唯一判定入口：该能力条目是否明确 supported。 */
export function hasFeature(features: readonly HarnessFeature[] | undefined, id: CoreFeatureId): boolean {
  return !!features?.some((feature) => feature.id === id && feature.state === 'supported');
}
/** 由 features 派生的布尔位（只读视图；不是第二个声明面）。取消语义按用途分开，不合并成一个枚举。 */
export interface HarnessCapabilityBits {
  text: boolean; streaming: boolean; resume: boolean; usage: boolean; tools: boolean;
  attachments: boolean; history: boolean; serviceTiers: boolean;
  /** 停止当前轮时保留连接/进程（文本轮等）。 */
  turnCancel: boolean;
  /** 停止靠回收该命令/该轮的进程（工作轮、命令通道）。 */
  commandProcessShutdown: boolean;
}
/** 用途一：停止当前轮且保留连接。 */
export function canCancelTurn(features: readonly HarnessFeature[] | undefined): boolean {
  return hasFeature(features, FEATURE_IDS.cancellationTurn);
}
/** 用途二：命令/该轮停止依赖进程回收（例如每命令独立进程的命令通道）。 */
export function commandChannelUsesProcessShutdown(features: readonly HarnessFeature[] | undefined): boolean {
  return hasFeature(features, FEATURE_IDS.cancellationProcessShutdown);
}
/** 过程时间线：结构化工具/命令/文件变更/交付条目是否可展示（不含思考文本）。 */
export function supportsProcessTrace(features: readonly HarnessFeature[] | undefined): boolean {
  return hasFeature(features, FEATURE_IDS.processTrace);
}
/** 原生思考过程：只有上游真实提供 reasoning 事件时才为 true，不得合成。 */
export function supportsProcessThinking(features: readonly HarnessFeature[] | undefined): boolean {
  return hasFeature(features, FEATURE_IDS.processThinking);
}
/** 子代理过程：原生子代理事件可展示为条目/树。 */
export function supportsProcessSubagents(features: readonly HarnessFeature[] | undefined): boolean {
  return hasFeature(features, FEATURE_IDS.processSubagents);
}
export function capabilitiesFromFeatures(features: readonly HarnessFeature[] | undefined): HarnessCapabilityBits {
  return {
    text: hasFeature(features, FEATURE_IDS.text),
    streaming: hasFeature(features, FEATURE_IDS.streaming),
    resume: hasFeature(features, FEATURE_IDS.resume),
    usage: hasFeature(features, FEATURE_IDS.usage),
    tools: hasFeature(features, FEATURE_IDS.tools),
    attachments: hasFeature(features, FEATURE_IDS.attachments),
    history: hasFeature(features, FEATURE_IDS.history),
    serviceTiers: hasFeature(features, FEATURE_IDS.serviceTiers),
    turnCancel: canCancelTurn(features),
    commandProcessShutdown: commandChannelUsesProcessShutdown(features),
  };
}
const FEATURE_STATE_LABELS: Record<HarnessFeatureState, string> = { supported: '支持', unsupported: '不支持', unavailable: '暂不可用', experimental: '实验' };
export const featureStateLabel = (state: HarnessFeatureState) => FEATURE_STATE_LABELS[state];
/** 未知状态、缺 reason 的不支持项、重复 id 一律丢弃：宁可显示少，不假装支持。 */
export function decodeHarnessFeatures(value: unknown): HarnessFeature[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const rows: HarnessFeature[] = [];
  const shortText = (raw: unknown, max: number) => typeof raw === 'string' && raw.trim().length > 0 && raw.length <= max ? raw.trim() : '';
  for (const item of value.slice(0, 64)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    const id = shortText(record.id, 80);
    const label = shortText(record.label, 120);
    const state = typeof record.state === 'string' && (FEATURE_STATES as readonly string[]).includes(record.state) ? record.state as HarnessFeatureState : undefined;
    const reason = shortText(record.reason, 600);
    if (!id || !label || !state || seen.has(id)) continue;
    if (state === 'unsupported' && !reason) continue;
    const scope = shortText(record.scope, 60);
    seen.add(id);
    rows.push({ id, label, state, ...(scope ? { scope } : {}), ...(reason ? { reason } : {}) });
  }
  return rows;
}
export interface HarnessDescriptor { legacySelection?: {model:string; effort:string; tier?:string; defaultEffort?:string}; /** 新会话的默认工作权限；缺省时用原生只读。只在连接有自己的一套权限方式时声明。 */ defaultWorkMode?: 'read-only' | 'workspace-write' | 'full-access'; defaultNativePolicy?: string; id: string; name: string; /** 连接面板里名称旁的小字（出品方或运行时名称）。 */ tagline?: string; /** 一句话说明它擅长什么、怎么登录，直接展示给用户。 */ summary?: string; providers: readonly ProviderDescriptor[]; /** 组合目录声明的核心能力（静态基线）；运行期真相以 status.features 为准。 */ features: readonly HarnessFeature[] }
export interface HarnessStatus { workSupport?:WorkSupport; route: HarnessRoute; available: boolean; accountType: string | null; models: ModelDescriptor[]; nonce: string; capability?: 'text-read-only'; features?: HarnessFeature[]; rootName: string; recoveryNotice?: string; /** adapter 私有能力位（非公共契约）：本机工作后端声明支持本轮内步进插话（liveSteer）。缺省/false 时前端回退“停止后发送”。 */ liveSteer?: boolean; /** 额度窗口（best-effort；未知/失败为 null/缺省，UI 显示“未提供”）。 */ rateLimits?: HarnessRateLimits | null; /** 诊断单独读取，不阻塞模型目录。 */ rateLimitsDeferred?: boolean }
export interface TurnRequest { planMode?:boolean;agentMode?:string; policy?:ExecutionPolicy; route: HarnessRoute; runId: string; localThreadId: string; text: string; model: string; effort?: string; serviceTier?: string; attachments?: TurnAttachment[] }
export type RunEvent = (
  | { type: 'meta'; backendThreadId: string }
  | { type: 'title'; backendThreadId: string; title: string }
  | { type: 'delta'; text: string }
  | { type: 'activity'; text: string; finalAnswer?:{source:'native-final';start:number;end:number} }
  | { type: 'usage'; usage?: TokenCounts; cumulative?: TokenCounts; contextWindow?: number; contextTokens?:number }
  | { type: 'delivery'; state: 'submitting' | 'accepted' | 'not-submitted' }
  | { type:'work';event:WorkEvent }
  | { type:'work.live';event:WorkEventV2|null }
  | { type: 'error'; message: string }
  | { type: 'done'; status: 'completed' | 'interrupted' | 'failed' }) & {runId?:string;seq?:number};
export interface ExecutionSnapshot extends HarnessRoute { planMode?:boolean;agentMode?:string;
  policy?:ExecutionPolicy; runId: string; requestedAt: string; harnessName: string; providerName: string;
  model: string; reasoning?: string; serviceTier?: string; attribution: 'requested';
}
export interface HarnessAdapter {
  descriptor: HarnessDescriptor;
  status(connection: ConnectionProfile): Promise<HarnessStatus>;
  events(input: TurnRequest, signal: AbortSignal): AsyncGenerator<RunEvent>;
}

export type RunStatus = 'running' | 'cancel_requested' | 'completed' | 'interrupted' | 'failed' | 'unknown';
export interface RunRecord {
  id:string; route:HarnessRoute; localThreadId:string; model:string; effort?:string; serviceTier?:string;
  policy?:ExecutionPolicy;contextTokens?:number; createdAt:number; updatedAt:number; status:RunStatus; backendThreadId?:string; usage?:TokenCounts; contextWindow?:number; reason?:string;
}

// ---------------------------------------------------------------------------
// 额度窗口（本机连接 best-effort 返回；不含账户身份）
// ---------------------------------------------------------------------------
//
// 边界：
// - 数据面由 adapter 归一化（Rust 侧只保留窗口/百分比/重置时间/余额展示字段，
//   不携带 accountId 等身份信息）；前端只做严格解码与展示。
// - 未知/读取失败一律显示“未提供”，绝不推测或补 0；
// - 百分比只读；剩余 = 100 - 已用（夹取 0..100）；
// - `resetsAt` 是 Unix 秒（与后端一致），展示时按本地时区格式化。

export interface HarnessRateLimitWindow {
  /** 已用百分比（0..100，解码时再次夹取）。 */
  usedPercent: number;
  /** 窗口长度（分钟）；未知为 null。 */
  windowMinutes?: number | null;
  /** 重置时间（Unix 秒）；未知为 null。 */
  resetsAt?: number | null;
}

export interface HarnessRateLimitCredits {
  hasCredits?: boolean | null;
  unlimited?: boolean | null;
  /** 余额的展示字符串；后端给什么显示什么，不做算术换算。 */
  balance?: string | null;
}

export interface HarnessRateLimits {
  limitId?: string | null;
  limitName?: string | null;
  planType?: string | null;
  primary?: HarnessRateLimitWindow | null;
  secondary?: HarnessRateLimitWindow | null;
  /** 已达上限的类型（后端不透明字符串，仅展示）。 */
  reached?: string | null;
  credits?: HarnessRateLimitCredits | null;
}

/** 未知/失败时的统一文案（不伪造数值）。 */
export const RATE_LIMITS_UNKNOWN_TEXT = '未提供';

export interface RateLimitRow {
  label: string;
  value: string;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function boundedText(value: unknown, maxChars: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = [...value]
    .filter((ch) => {
      const code = ch.codePointAt(0)!;
      return code >= 0x20 && code !== 0x7f;
    })
    .join('')
    .trim()
    .slice(0, maxChars);
  return cleaned.length > 0 ? cleaned : null;
}

function decodeRateLimitWindow(value: unknown): HarnessRateLimitWindow | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const used = finiteNumber(record.usedPercent);
  if (used === null) return null;
  const minutes = finiteNumber(record.windowMinutes);
  const resetsAt = finiteNumber(record.resetsAt);
  return {
    usedPercent: Math.min(100, Math.max(0, used)),
    windowMinutes:
      minutes !== null && Number.isInteger(minutes) && minutes >= 0 ? minutes : null,
    resetsAt: resetsAt !== null && Number.isInteger(resetsAt) && resetsAt > 0 ? resetsAt : null,
  };
}

function decodeRateLimitCredits(value: unknown): HarnessRateLimitCredits | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const credits: HarnessRateLimitCredits = {
    hasCredits: typeof record.hasCredits === 'boolean' ? record.hasCredits : null,
    unlimited: typeof record.unlimited === 'boolean' ? record.unlimited : null,
    balance: boundedText(record.balance, 64),
  };
  const hasData =
    credits.hasCredits !== null || credits.unlimited !== null || credits.balance !== null;
  return hasData ? credits : null;
}

/**
 * 严格解码 adapter 返回的额度快照（fail-safe）：
 * - 非对象/没有任何可展示数据 → null（UI 显示“未提供”）；
 * - 百分比夹取 0..100，窗口分钟/重置时间只接受合理整数；
 * - 只挑白名单字段：即使后端误带 accountId/邮箱等身份字段也不会进 UI。
 */
export function decodeHarnessRateLimits(value: unknown): HarnessRateLimits | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const limits: HarnessRateLimits = {
    limitId: boundedText(record.limitId, 64),
    limitName: boundedText(record.limitName, 80),
    planType: boundedText(record.planType, 40),
    primary: decodeRateLimitWindow(record.primary),
    secondary: decodeRateLimitWindow(record.secondary),
    reached: boundedText(record.reached, 80),
    credits: decodeRateLimitCredits(record.credits),
  };
  const hasData =
    limits.primary !== null ||
    limits.secondary !== null ||
    limits.reached !== null ||
    limits.credits !== null;
  return hasData ? limits : null;
}

/** 窗口长度文案：300 分钟 → “5 小时窗口”，10080 → “7 天窗口”，未知 → “额度窗口”。 */
export function rateLimitWindowLabel(windowMinutes?: number | null): string {
  if (
    typeof windowMinutes !== 'number' ||
    !Number.isFinite(windowMinutes) ||
    windowMinutes <= 0
  ) {
    return '额度窗口';
  }
  const days = windowMinutes / 1440;
  if (windowMinutes >= 1440 && Math.abs(days - Math.round(days)) < 1e-9) {
    return `${Math.round(days)} 天窗口`;
  }
  const hours = windowMinutes / 60;
  if (windowMinutes >= 60 && Math.abs(hours - Math.round(hours)) < 1e-9) {
    return `${Math.round(hours)} 小时窗口`;
  }
  return `${Math.round(windowMinutes)} 分钟窗口`;
}

/** 相对重置文案；未知 → “未提供”，已过期 → “已重置，可重试”。 */
export function rateLimitResetText(resetsAt?: number | null, nowMs: number = Date.now()): string {
  if (typeof resetsAt !== 'number' || !Number.isFinite(resetsAt) || resetsAt <= 0) {
    return RATE_LIMITS_UNKNOWN_TEXT;
  }
  const leftSeconds = Math.round(resetsAt - nowMs / 1000);
  if (leftSeconds <= 0) return '已重置，可重试';
  if (leftSeconds < 3600) return `${Math.max(1, Math.ceil(leftSeconds / 60))} 分钟后重置`;
  if (leftSeconds < 86400) return `${Math.ceil(leftSeconds / 3600)} 小时后重置`;
  return `${Math.ceil(leftSeconds / 86400)} 天后重置`;
}

/** 绝对重置时间（本地时区）；未知 → “重置时间未提供”。 */
export function formatRateLimitResetAt(resetsAt?: number | null): string {
  if (typeof resetsAt !== 'number' || !Number.isFinite(resetsAt) || resetsAt <= 0) {
    return '重置时间未提供';
  }
  const date = new Date(resetsAt * 1000);
  if (Number.isNaN(date.getTime())) return '重置时间未提供';
  const pad = (value: number) => value.toString().padStart(2, '0');
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function remainingPercent(window: HarnessRateLimitWindow): number {
  return Math.max(0, Math.min(100, 100 - window.usedPercent));
}

/** 概览文案（一条）：优先主窗口剩余%，其次次窗口，再退化到上限/积分；无数据返回 ''。 */
export function rateLimitSummary(
  limits: HarnessRateLimits | null | undefined,
  nowMs: number = Date.now(),
): string {
  if (!limits) return '';
  const window = limits.primary ?? limits.secondary;
  if (window) {
    const reset = rateLimitResetText(window.resetsAt, nowMs);
    return `额度剩余 ${Math.round(remainingPercent(window))}%${
      reset === RATE_LIMITS_UNKNOWN_TEXT ? '' : ` · ${reset}`
    }`;
  }
  if (limits.reached) return '额度已达上限';
  if (limits.credits?.unlimited === true) return '额度不限';
  if (limits.credits?.hasCredits === false) return '额度已用尽';
  if (limits.credits?.balance) return `额度余额 ${limits.credits.balance}`;
  return '';
}

/** 详情行（弹层用）：窗口/剩余%/重置时间/上限/积分；无数据返回空数组。 */
export function rateLimitRows(
  limits: HarnessRateLimits | null | undefined,
  nowMs: number = Date.now(),
): RateLimitRow[] {
  if (!limits) return [];
  const rows: RateLimitRow[] = [];
  if (limits.limitName) rows.push({ label: '额度类型', value: limits.limitName });
  if (limits.planType) rows.push({ label: '套餐', value: limits.planType });
  const windows: Array<{ window: HarnessRateLimitWindow; suffix: string }> = [];
  if (limits.primary) windows.push({ window: limits.primary, suffix: '' });
  if (limits.secondary) windows.push({ window: limits.secondary, suffix: '（次窗口）' });
  for (const { window, suffix } of windows) {
    const label = `${rateLimitWindowLabel(window.windowMinutes)}${suffix}`;
    rows.push({
      label,
      value: `已用 ${Math.round(window.usedPercent)}% · 剩余 ${Math.round(remainingPercent(window))}%`,
    });
    const relative = rateLimitResetText(window.resetsAt, nowMs);
    const absolute = formatRateLimitResetAt(window.resetsAt);
    rows.push({
      label: `${label.replace(/窗口.*$/, '窗口')}重置`,
      value: absolute === '重置时间未提供' ? RATE_LIMITS_UNKNOWN_TEXT : `${absolute}（${relative}）`,
    });
  }
  if (limits.reached) rows.push({ label: '上限状态', value: `已达上限（${limits.reached}）` });
  if (limits.credits) {
    if (limits.credits.unlimited === true) rows.push({ label: '积分', value: '不限' });
    else if (limits.credits.hasCredits === false) rows.push({ label: '积分', value: '已用尽' });
    else if (limits.credits.balance) rows.push({ label: '积分余额', value: limits.credits.balance });
  }
  return rows;
}

/** W15 后台任务输出（展示型、不落盘；Rust 侧已按 64KiB 上限校验，前端再校验一次）。 */
export interface DshJobOutput {
  jobId: string;
  text: string;
  truncated: boolean;
  bytes: number;
}

const JOB_OUTPUT_MAX_BYTES = 64 * 1024;
const JOB_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;

/** 严格解码 `harness_job` 的 output 返回；任何未知字段/越界/不一致都返回 null（UI 显示中文原因）。 */
export function decodeJobOutput(value: unknown): DshJobOutput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((key) => !['jobId', 'text', 'truncated', 'bytes'].includes(key))) return null;
  const jobId = record.jobId;
  if (typeof jobId !== 'string' || !JOB_ID_PATTERN.test(jobId)) return null;
  const text = record.text;
  if (typeof text !== 'string') return null;
  const bytes = record.bytes;
  if (typeof bytes !== 'number' || !Number.isSafeInteger(bytes) || bytes < 0 || bytes > JOB_OUTPUT_MAX_BYTES) return null;
  if (new TextEncoder().encode(text).length !== bytes) return null;
  if (typeof record.truncated !== 'boolean') return null;
  return { jobId, text, truncated: record.truncated, bytes };
}
