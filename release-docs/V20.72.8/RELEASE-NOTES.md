# VN Simulator V20.72.8 — Speech Provider & Fish Audio Reliability

## Baseline

- Parent: `VN-Simulator-V20.72.7-Root-Cause-Closure.zip`
- Parent SHA-256: `a802d2ecf99eb1f088bb91e099aebc2fd346a609edb7cf2929b75c1d995d8c9c`
- App version: `20.72.8`
- Save schema: `28` (unchanged)
- Game save contract schema: unchanged

## Scope

This is a speech-only maintenance update. It does not change text generation, dual-mode rules, story/interaction/cruise dispatch, narrative transaction boundaries, world simulation, character/relationship systems, save schema, or media playback/favorites behavior.

## 1. Shared speech configuration in setup and in-game settings

- The same `SpeechConfigPanel` is now mounted independently of the selected text-model platform, including Gemini, AIHubMix, TokenFlux and custom OpenAI-compatible text providers.
- Speech API URL, API key, speech model and voice/reference ID are independent from text provider selection. Switching text providers no longer resets speech settings.
- Any OpenAI-compatible speech provider can be configured by entering its API base URL and key.
- Model IDs can be added manually and are saved in a browser-local catalog keyed by normalized provider API URL.
- Voice IDs/reference IDs can be added manually and are saved separately for each provider URL + model combination. The chosen voice is remembered for that provider/model.
- Existing SiliconFlow CosyVoice model and preset voice choices remain available as defaults for that endpoint/model.
- The panel includes connection testing, voice testing and `刷新语音状态`. Refresh clears only transient speech failures and speech-prefixed global error feedback; it does not delete credentials, provider/model/voice choices, or game saves.
- The in-game Settings save action also clears stale speech-only feedback after saving the current settings.

## 2. Fish Audio native protocol and isolated transport

- Fish Audio is detected by the `api.fish.audio` hostname and uses its native `POST /v1/tts` protocol.
- Fish request: Bearer authorization, `model` HTTP header, JSON `{ text, reference_id, format: "mp3" }`.
- Fish endpoint input accepts the host root, `/v1`, or full `/v1/tts` path and normalizes to `/v1/tts`.
- Fish requests use the Vite same-origin `/__fish-audio` proxy in the source-install development runtime.
- The proxy has a dedicated `HttpsAgent({ keepAlive: false, maxSockets: 1 })`: it does not reuse idle TLS sockets and serializes active Fish upstream sockets within the Vite process. Each completed request closes its upstream connection.
- The Fish proxy strips browser `Origin` and `Referer` headers and does not add an extra `Accept` header. This change is scoped only to Fish proxy requests.
- Local proxy errors are returned with a distinguishable marker and readable diagnostic; they are not misreported as invalid API credentials.
- Fish automatic retries are limited to explicit retryable HTTP statuses with bounded backoff. Ambiguous network failures are not blindly replayed because the provider may already have processed/billed the request.

## 3. Provider-specific request deadlines

| Provider | Text size | Client deadline |
|---|---:|---:|
| Fish Audio | 0–13,999 UTF-8 bytes | 300 seconds |
| Fish Audio | 14,000 UTF-8 bytes and above | 600 seconds |
| SiliconFlow and other OpenAI-compatible providers | all sizes | Existing 120 seconds |

- Fish text size is measured with `TextEncoder` UTF-8 byte length, not JavaScript character count.
- The timeout remains active through `response.blob()` so the full audio response body is covered.
- Fish Vite proxy limits are `proxyTimeout: 610_000` and `timeout: 620_000`, above the 600-second client deadline.
- OpenAI-compatible request URL, headers, body and 120-second deadline remain unchanged. SiliconFlow timeout diagnostics remain provider-generic/OpenAI-compatible and do not mention Fish Audio.

## 4. Erotic interaction speech status and manual retry

- Automatic speech remains a post-commit presentation projection: the narrative transaction commits first; only then does `schedulePostCommitEroticSpeech()` call `generateSpeech()`.
- A transient, in-memory status keyed by stable segment ID shows `语音生成中…` and a segment-specific failure message. This status is not persisted, snapshotted, or added to the save schema.
- Every erotic interaction segment shows `重新生成语音`, whether automatic speech succeeded, failed, or has not yet been generated.
- Manual retry calls `regenerateEroticSpeechForSegment(segment.id)`, reads the latest saved speech settings, and passes the original committed segment prose to the same `generateSpeech()` function used by automatic generation.
- Manual retry does not invoke text generation, dispatch a game action, create a turn, or mutate world/character/relationship/time state.
- Audio is attached only to the original segment ID after rollback-capable game transactions become idle. The old Blob URL is released only after a replacement has attached successfully. If retry fails, existing text and old audio remain intact.

## 5. Protected boundaries

- No changes to `services/turnTransaction.ts`, `services/persistentStorage.ts`, `services/saveManager.ts`, `services/authoritativeMutation.ts`, `services/dualModeValidator.ts`, `domain/incrementalTextRepair.ts`, `domain/storyAudioProjection.ts`, `types.ts`, `stores/useSettingsStore.ts`, or `components/SetupScreen.tsx`.
- `SCHEMA_VERSION` remains 28. No save migration or data deletion is introduced.
- `actionHandler.ts` changes are limited to speech status and speech-only retry around the existing post-commit TTS projection; the narrative commit call site and `speechEligible` mode guard remain unchanged.
