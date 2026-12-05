export type Reasoning = string;

export interface TokenCounts { inputTokens: number; outputTokens: number; /** 后端没有明确报告缓存字段时缺失，不要用 0 代替。 */ cachedInputTokens?: number; totalTokens: number }
