/**
 * Provider-specific Fish Audio reliability helpers. The Vite proxy provides the
 * process-wide one-socket queue; this queue serializes calls in each browser tab.
 * We retry only explicit retryable HTTP responses, never opaque fetch TypeErrors,
 * because the latter may occur after the provider has already processed/billed a
 * request and replaying it could create duplicate synthesis jobs.
 */
export const MAX_FISH_SPEECH_RETRIES = 2;
export const FISH_SPEECH_RETRY_BASE_DELAY_MS = 1_000;
export const FISH_SPEECH_RETRY_MAX_DELAY_MS = 8_000;

// Fish Audio has one fixed end-to-end client deadline for every request.
// Keep the text argument for source/API compatibility; its length is irrelevant.
export const FISH_SPEECH_REQUEST_TIMEOUT_MS = 1_700_000;
export const SPEECH_REQUEST_MAX_TIMEOUT_MS = FISH_SPEECH_REQUEST_TIMEOUT_MS;

export function getSpeechRequestTimeoutMs(_text?: string): number {
    return FISH_SPEECH_REQUEST_TIMEOUT_MS;
}

export function isRetryableFishSpeechStatus(status: number): boolean {
    return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

export function getFishSpeechRetryDelayMs(
    retryNumber: number,
    retryAfterHeader: string | null = null,
    now = Date.now(),
    random = Math.random,
): number {
    if (retryAfterHeader) {
        const seconds = Number(retryAfterHeader.trim());
        if (Number.isFinite(seconds) && seconds >= 0) {
            return Math.min(FISH_SPEECH_RETRY_MAX_DELAY_MS, Math.round(seconds * 1_000));
        }
        const retryAt = Date.parse(retryAfterHeader);
        if (Number.isFinite(retryAt)) {
            return Math.max(0, Math.min(FISH_SPEECH_RETRY_MAX_DELAY_MS, retryAt - now));
        }
    }
    const exponent = Math.max(0, Math.min(10, retryNumber - 1));
    const baseDelay = FISH_SPEECH_RETRY_BASE_DELAY_MS * (2 ** exponent);
    const jitter = Math.floor(Math.max(0, Math.min(0.999999, random())) * 250);
    return Math.min(FISH_SPEECH_RETRY_MAX_DELAY_MS, baseDelay + jitter);
}

/** Serializes tasks without leaving the queue rejected after an earlier failure. */
export function createSerialPromiseQueue() {
    let tail: Promise<unknown> = Promise.resolve();
    return function enqueue<T>(task: () => Promise<T>): Promise<T> {
        const result = tail.then(task, task);
        tail = result.then(() => undefined, () => undefined);
        return result;
    };
}
