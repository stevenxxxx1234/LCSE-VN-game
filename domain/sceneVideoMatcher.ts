import type { VideoFile } from '../types';

function normalize(value: unknown): string {
    return String(value || '').trim().toLowerCase()
        .replace(/\.(mp4|webm|mov|m4v|mkv|avi)$/iu, '')
        .replace(/[\s_-]+/gu, '')
        .replace(/[，,、。.!！?？:：;；()（）\[\]【】{}]+/gu, '');
}

function hanCharacterCounts(value: string): Map<string, number> {
    const counts = new Map<string, number>();
    for (const character of String(value || '').match(/\p{Script=Han}/gu) || []) {
        counts.set(character, (counts.get(character) || 0) + 1);
    }
    return counts;
}

/**
 * Legacy deterministic scorer retained for compatibility and diagnostics.
 * Actual playback uses the two-character randomized selector below.
 */
function meaningfulFileParts(fileName: string): string[] {
    const stem = String(fileName || '').replace(/\.(mp4|webm|mov|m4v|mkv|avi)$/iu, '');
    const parts = stem.split(/[\s._-]+|[，,、|()[\]（）【】{}]+/u)
        .map(normalize)
        .filter(part => part.length >= 2 && !['视频', '片段', '默认', '素材', 'media', 'video', 'clip'].includes(part));
    const cjkFragments: string[] = [];
    for (const run of stem.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+/gu) || []) {
        const chars = Array.from(normalize(run));
        for (let size = 3; size <= Math.min(8, chars.length); size += 1) {
            for (let start = 0; start + size <= chars.length; start += 1) cjkFragments.push(chars.slice(start, start + size).join(''));
        }
    }
    return [...new Set([normalize(stem), ...parts, ...cjkFragments].filter(part => part.length >= 2))];
}

function scoreNormalizedScene(video: Pick<VideoFile, 'name'>, scene: string, normalizedLocation: string): number {
    if (!scene) return 0;
    const parts = meaningfulFileParts(video.name);
    let score = 0;
    for (const part of parts) {
        if (normalizedLocation.length >= 2 && (normalizedLocation.includes(part) || part.includes(normalizedLocation))) {
            score = Math.max(score, 100 + Math.min(part.length, 40));
        } else if (scene.includes(part)) {
            score = Math.max(score, 10 + Math.min(part.length, 40));
        }
    }
    return score;
}

export function scoreVideoForScene(video: Pick<VideoFile, 'name'>, sceneText: string, sceneLocation = ''): number {
    const safeLocation = String(sceneLocation || '').slice(0, 160);
    const scene = normalize(`${safeLocation}\n${String(sceneText || '').slice(0, 30_000)}`);
    return scoreNormalizedScene(video, scene, normalize(safeLocation));
}

/**
 * Return uploaded videos whose filename contains at least two distinct Han
 * characters also present in the current scene text/location. Digits, Latin
 * letters and punctuation never contribute to the match count.
 */
export function findSceneMatchingVideos<T extends Pick<VideoFile, 'id' | 'name'>>(
    videos: readonly T[], sceneText: string, sceneLocation = '',
): T[] {
    const sceneCharacters = hanCharacterCounts(`${String(sceneLocation || '').slice(0, 160)}\n${String(sceneText || '').slice(0, 30_000)}`);
    if ([...sceneCharacters.values()].reduce((sum, count) => sum + count, 0) < 2) return [];
    return videos.filter(video => {
        const filename = String(video.name || '').replace(/\.(mp4|webm|mov|m4v|mkv|avi)$/iu, '');
        const filenameCharacters = hanCharacterCounts(filename);
        let common = 0;
        for (const [character, count] of filenameCharacters) {
            common += Math.min(count, sceneCharacters.get(character) || 0);
            if (common >= 2) return true;
        }
        return false;
    });
}

/** Randomly choose matching files, falling back to the whole collection when
 * there is no eligible match. `attemptIndex` 0 and 1 are the only two attempts
 * allowed to search by filename; attempt 2+ always uses the whole collection. */
export function selectVideoForSceneAttempt<T extends Pick<VideoFile, 'id' | 'name'>>(
    videos: readonly T[],
    sceneText: string,
    sceneLocation = '',
    attemptIndex = 0,
    playedIds: readonly number[] = [],
    random: () => number = Math.random,
): T | null {
    if (!videos.length) return null;
    const matching = attemptIndex < 2 ? findSceneMatchingVideos(videos, sceneText, sceneLocation) : [];
    const sourcePool = matching.length ? matching : [...videos];
    const played = new Set(playedIds);
    let candidates = sourcePool.filter(video => !played.has(video.id));
    if (!candidates.length && matching.length) {
        // Do not repeat the first matched clip just because no second match exists;
        // fall back to another unused item in the entire collection when possible.
        candidates = videos.filter(video => !played.has(video.id));
    }
    if (!candidates.length) candidates = [...sourcePool]; // one-video collections may repeat
    const raw = Number(random());
    const safe = Number.isFinite(raw) ? Math.min(0.999999999, Math.max(0, raw)) : 0;
    return candidates[Math.floor(safe * candidates.length)] || candidates[0] || null;
}

/** Deterministic diagnostic helper kept for existing integrations/tests. */
export function selectBestVideoForScene<T extends Pick<VideoFile, 'id' | 'name'>>(
    videos: readonly T[], sceneText: string, sceneLocation = '',
): T | null {
    return findSceneMatchingVideos(videos, sceneText, sceneLocation)
        .slice().sort((a, b) => a.id - b.id)[0] || null;
}

/** Same named physical scene retains one playback session across story segments. */
export function createSceneVideoLockKey(input: { segmentId: string; sceneLocation?: string }): string {
    const location = normalize(String(input.sceneLocation || '').slice(0, 160));
    if (location) return `scene:${location}`;
    return `segment:${String(input.segmentId || 'unknown')}`;
}
