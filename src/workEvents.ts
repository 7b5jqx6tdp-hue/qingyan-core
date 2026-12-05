export type WorkKind = 'command' | 'file-change' | 'tool' | 'plan' | 'subagent' | 'artifact' | 'reasoning';
export type WorkStatus = 'running' | 'completed' | 'failed' | 'declined' | 'unknown';
export interface WorkFile { path: string; kind: string; movePath?: string | null; diff: string }
export interface WorkItem {
  id: string; kind: WorkKind; title: string; status: WorkStatus;
  detail: string | null; output: string | null; files: WorkFile[]; truncated: boolean;
}
export type WorkEvent = { kind: 'item'; item: WorkItem } | { kind: 'output'; id: string; text: string; truncated: boolean } | { kind: 'diff'; text: string; truncated: boolean };
export interface ProcessPosition { id:string; textOffset:number }
export const STRUCTURED_PLAN_ITEM='work:plan-steps';
export interface WorkPlanStep { content:string; status:string }
export interface WorkViewState { planSteps?: readonly WorkPlanStep[]; planTruncated?:boolean; answerStart?:number; positions?:readonly ProcessPosition[]; items: readonly WorkItem[]; diff: string; truncated: boolean }
