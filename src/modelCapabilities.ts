import type { Reasoning } from './types.js';

export interface ModelDescriptor {
  id: string;
  model: string;
  name: string;
  default: boolean;
  efforts: string[];
  defaultEffort: string;
  reasoningSupport?: 'selectable' | 'unsupported' | 'unknown';
  supportsImageInput?: boolean;
  inputModalities?: string[];
  serviceTiers?: { id: string; name: string; description?: string }[];
}
