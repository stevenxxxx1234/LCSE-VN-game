/** Attach generated speech to the exact story segment without creating a new turn mutation. */
export interface StoryAudioSegment { id: string; audioUrl?: string }

export function attachAudioToStorySegment<T extends StoryAudioSegment>(
  history: readonly T[],
  segmentId: string,
  audioUrl: string,
): T[] {
  if (!segmentId || !audioUrl || !history.some(segment => segment.id === segmentId)) return history as T[];
  return history.map(segment => segment.id === segmentId ? { ...segment, audioUrl } : segment);
}
