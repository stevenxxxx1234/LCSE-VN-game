# Protected Core File SHA-256 Comparison

Baseline: V20.72.5 extracted source
Working: V20.72.6 candidate source

| File | SHA-256 | Result |
|---|---|---|
| `services/turnTransaction.ts` | `2a661950f68ef2cc6b4bd24c50b975b4092d69998096d6f92383cfc07c866625` | UNCHANGED |
| `services/domainEventJournal.ts` | `04d6bf3a64a588eda1078e9b48706baeb7c80fae7226a52a32fc7a2b9f1bb35d` | UNCHANGED |
| `services/indexedDbCore.ts` | `e51d234ba5a2d88216154d2dfccfdfa945f17925c7f18a03f7b699f2f8df0917` | UNCHANGED |
| `services/saveManager.ts` | `fc68894111692e76ed7a2a9e67a96148d8ddd76c0946a5468283bae4b3e000af` | UNCHANGED |
| `services/turnSnapshotContract.ts` | `e7102ca54b7b9956cd246e43441ecbc37f97c829b5ccab3792f53d11530267b9` | UNCHANGED |
| `services/authoritativeMutation.ts` | `b5ff5e7f4d07dd89e9fd4e3aa12363cea9512e59cca91565d7d65f03a62a50f1` | UNCHANGED |
| `domain/characterTimelineRules.ts` | `65e6af09a10f9530d49a117b134f4e2a3468170f78fb0ab32665ea74bfc6c355` | UNCHANGED |

`services/actionHandler.ts` was intentionally changed only in the pre-commit narrative candidate repair path and in one compatibility projection that uses the shared Character-store spirit reconciliation. Story/interaction/cruise dispatch branches and the dual-mode validator were not changed. See release notes and tests.

Save schema remains 28. `CURRENT_GAME_SCHEMA_VERSION` remains 30.
