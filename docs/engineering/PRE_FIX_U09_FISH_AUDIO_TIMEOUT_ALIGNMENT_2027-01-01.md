# PRE-FIX-U09 — Fish Audio Timeout Alignment

- Unit: PRE-FIX-U09
- Requirement: PRE72-021 (with PRE72-019 and PRE72-020)
- Status: FIXED_AND_VERIFIED against the repository source and automated provider-path tests.
- Branch: `audit/pre-v20.72-final-remediation-20270101`
- Baseline: immutable commit `d70412edb9012e87a57eee6c9c00780d75d5f64a8e80edaa960e9aa4f5dd81d5`
- Scope: Fish Audio only. No scene flow, prompt, retry, billing, provider selection, credentials or OpenAI-compatible behavior changes.

## Reproduced baseline defect

The immutable PRE candidate used:
- Fish Audio browser/client deadline: 600 seconds (`600_000 ms`).
- Fish Audio Vite upstream proxy timeout: 610 seconds (`610_000 ms`).
- Fish Audio Vite proxy request timeout: 620 seconds (`620_000 ms`).
- Timeout UI diagnostic explicitly reported a 600-second deadline.

Both automatic post-commit erotic-segment audio generation and manual regeneration converge on `generateSpeech` and `generateSpeechFromRequest`, so the shared client deadline was the correct single point of change. The Vite proxy has its own provider-specific margins.

## Implemented change

| Layer | Before | After |
|---|---:|---:|
| Fish Audio client generation deadline | 600 s | **1700 s** |
| Fish Audio upstream proxy timeout | 610 s | **1710 s** |
| Fish Audio proxy request timeout | 620 s | **1720 s** |
| OpenAI-compatible TTS deadline | 120 s | **120 s (unchanged)** |

Files changed:
- `services/speechRequestReliability.ts`
- `services/ttsService.ts`
- `vite.config.ts`
- `tests/speech-request-reliability.test.mjs`
- `tests/fish-audio-proxy-transport.test.mjs`
- `tests/speech-config-source-guards.test.mjs`

The timeout diagnostic now reports 1700 seconds. The Fish-only proxy retains its dedicated HTTPS agent, serial transport, retry rules and upstream error handling. The client deadline continues to cover both the fetch and complete audio response body. No 600-second value remains in the active Fish timeout configuration.

## Verification

Command:

```bash
npm run test:speech-config
```

Result: **PASS**. The script ran:
1. speech configuration preference tests;
2. speech provider adapter tests;
3. speech generation status tests;
4. speech configuration source guards;
5. Fish Audio proxy transport tests;
6. Fish Audio request timeout/retry/serial queue tests;
7. manual erotic speech regeneration regression tests.

The test suite confirms exact client/proxy timeout constants, the 1700-second timeout message, the provider-specific route, preserved OpenAI-compatible 120-second timeout, retry/queue behavior and manual regeneration's no-new-narrative guarantee.

## Limits

No live Fish Audio request was sent. These tests verify application timeout wiring and the local proxy configuration; they cannot guarantee Fish Audio's own service availability, account quota, network quality or actual response duration.

## Closure

PRE72-019, PRE72-020 and PRE72-021 are closed for the source paths covered by this unit. No unrelated game flow or provider behavior was changed.
