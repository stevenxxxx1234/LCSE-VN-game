/**
 * Transient UI-only state for post-commit speech generation.
 * It is deliberately kept outside persisted game/settings stores and turn snapshots.
 */
export type SpeechGenerationStatus = 'generating' | 'failed';

export interface SpeechGenerationEntry {
    status: SpeechGenerationStatus;
    message?: string;
    startedAt: number;
}

export type SpeechGenerationSnapshot = Readonly<Record<string, SpeechGenerationEntry>>;

type Listener = () => void;
const listeners = new Set<Listener>();
let snapshot: SpeechGenerationSnapshot = Object.freeze({});
const MAX_TRACKED_SEGMENTS = 100;

function publish(next: Record<string, SpeechGenerationEntry>): void {
    const entries = Object.entries(next);
    if (entries.length > MAX_TRACKED_SEGMENTS) {
        const removable = entries
            .filter(([, entry]) => entry.status === 'failed')
            .sort((a, b) => a[1].startedAt - b[1].startedAt);
        while (entries.length > MAX_TRACKED_SEGMENTS && removable.length) {
            const [id] = removable.shift()!;
            delete next[id];
            entries.splice(entries.findIndex(([key]) => key === id), 1);
        }
    }
    snapshot = Object.freeze(next);
    listeners.forEach(listener => listener());
}

export function subscribeSpeechGeneration(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function getSpeechGenerationSnapshot(): SpeechGenerationSnapshot {
    return snapshot;
}

export function markSpeechGenerating(segmentId: string): void {
    if (!segmentId) return;
    publish({
        ...snapshot,
        [segmentId]: { status: 'generating', startedAt: Date.now() },
    });
}

export function markSpeechFailed(segmentId: string, message: string): void {
    if (!segmentId) return;
    const previous = snapshot[segmentId];
    publish({
        ...snapshot,
        [segmentId]: {
            status: 'failed',
            message: message || '语音生成失败，未收到更多错误信息。',
            startedAt: previous?.startedAt ?? Date.now(),
        },
    });
}

export function clearSpeechGeneration(segmentId: string): void {
    if (!segmentId || !snapshot[segmentId]) return;
    const next = { ...snapshot };
    delete next[segmentId];
    publish(next);
}

/** Clears historical failed markers while preserving requests still in flight. */
export function clearFailedSpeechGenerations(): number {
    const entries = Object.entries(snapshot);
    const failedCount = entries.filter(([, entry]) => entry.status === 'failed').length;
    if (!failedCount) return 0;
    const next = Object.fromEntries(entries.filter(([, entry]) => entry.status === 'generating'));
    publish(next);
    return failedCount;
}

export function isSpeechConfigurationErrorMessage(message: string): boolean {
    return message.startsWith('语音生成失败：') || message.startsWith('语音生成未启动：');
}
