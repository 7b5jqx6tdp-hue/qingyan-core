export interface TurnAttachment {
  kind: 'image' | 'file';
  name: string;
  path: string;
  mediaType?: string;
  bytes?: number;
  source?: 'attachment' | 'reference';
}
